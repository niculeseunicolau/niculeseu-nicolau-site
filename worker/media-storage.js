const encoder = new TextEncoder();

function bytesOf(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  if (typeof value === "string") return encoder.encode(value);
  throw new Error("B2_S3_BODY_TYPE_UNSUPPORTED");
}

function hex(value) {
  return Array.from(new Uint8Array(value), item => item.toString(16).padStart(2, "0")).join("");
}

function awsEncode(value) {
  return encodeURIComponent(String(value)).replace(/[!'()*]/g, character =>
    "%" + character.charCodeAt(0).toString(16).toUpperCase()
  );
}

function normalizeHeader(value) {
  return String(value).trim().replace(/\s+/g, " ");
}

async function sha256(value) {
  const input = bytesOf(value);
  return hex(await crypto.subtle.digest("SHA-256", input));
}

async function hmac(key, value) {
  const imported = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", imported, bytesOf(value)));
}

async function signingKey(secret, date, region) {
  const first = await hmac(encoder.encode("AWS4" + secret), date);
  const second = await hmac(first, region);
  const third = await hmac(second, "s3");
  return hmac(third, "aws4_request");
}

function xmlEscape(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function xmlUnescape(value) {
  return String(value).replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

function responseMetadata(headers) {
  const metadata = {};
  const known = [
    ["content-type", "contentType"],
    ["cache-control", "cacheControl"],
    ["content-disposition", "contentDisposition"],
    ["content-encoding", "contentEncoding"],
    ["content-language", "contentLanguage"],
    ["expires", "cacheExpiry"]
  ];
  for (const [header, property] of known) {
    const value = headers.get(header);
    if (value) metadata[property] = value;
  }
  return metadata;
}

function customMetadata(headers) {
  const result = {};
  for (const [key, value] of headers.entries()) {
    if (key.toLowerCase().startsWith("x-amz-meta-")) {
      result[key.slice("x-amz-meta-".length)] = value;
    }
  }
  return result;
}

export function hasBackblazeB2Config(env = {}) {
  return Boolean(
    env.B2_S3_ENDPOINT &&
    env.B2_REGION &&
    env.B2_BUCKET_NAME &&
    env.B2_KEY_ID &&
    env.B2_APPLICATION_KEY
  );
}

export function mediaStorageConfigured(env = {}) {
  return Boolean(env.MEDIA_BUCKET) || hasBackblazeB2Config(env);
}

export function isBackblazeB2Active(env = {}) {
  const requested = String(env.MEDIA_STORAGE_PROVIDER || "").trim().toLowerCase();
  return hasBackblazeB2Config(env) && (requested === "backblaze_b2" || !env.MEDIA_BUCKET);
}

export const B2_FREE_STORAGE_GUARD_BYTES = 8 * 1024 * 1024 * 1024;
async function storedMediaBytes(db) {
  const usage = await db.prepare(
    "SELECT " +
    "COALESCE((SELECT SUM(size_bytes) FROM media_assets WHERE status IN ('stored','quarantined')),0) + " +
    "COALESCE((SELECT SUM(size_bytes) FROM media_library_assets WHERE status IN ('pending_upload','stored','quarantined')),0) " +
    "AS stored_bytes"
  ).first();
  return Math.max(0, Number(usage?.stored_bytes || 0));
}

export async function checkB2StorageHeadroom(env = {}, db, incomingBytes = 0) {
  if (!isBackblazeB2Active(env)) return { allowed: true, provider: env.MEDIA_BUCKET ? "r2" : "unconfigured" };
  if (!db || typeof db.prepare !== "function") {
    return { allowed: false, reason: "B2_STORAGE_QUOTA_CHECK_UNAVAILABLE" };
  }
  try {
    const storedBytes = await storedMediaBytes(db);
    const requestBytes = Math.max(0, Number(incomingBytes || 0));
    return {
      allowed: storedBytes + requestBytes <= B2_FREE_STORAGE_GUARD_BYTES,
      provider: "backblaze_b2",
      stored_bytes: storedBytes,
      requested_bytes: requestBytes,
      limit_bytes: B2_FREE_STORAGE_GUARD_BYTES,
      remaining_bytes: Math.max(0, B2_FREE_STORAGE_GUARD_BYTES - storedBytes)
    };
  } catch {
    return { allowed: false, reason: "B2_STORAGE_QUOTA_CHECK_FAILED" };
  }
}

export function createBackblazeB2Adapter(env = {}) {
  if (!hasBackblazeB2Config(env)) throw new Error("B2_S3_CONFIGURATION_INCOMPLETE");

  const endpoint = new URL(String(env.B2_S3_ENDPOINT));
  if (endpoint.protocol !== "https:" || endpoint.pathname !== "/" || endpoint.search || endpoint.hash) {
    throw new Error("B2_S3_ENDPOINT_INVALID");
  }
  const region = String(env.B2_REGION).trim();
  const bucket = String(env.B2_BUCKET_NAME).trim();
  const accessKey = String(env.B2_KEY_ID).trim();
  const secretKey = String(env.B2_APPLICATION_KEY);
  const fetcher = typeof env.B2_FETCH === "function" ? env.B2_FETCH : fetch;
  const pathStyle = String(env.B2_PATH_STYLE || "true").toLowerCase() !== "false";
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/i.test(bucket)) {
    throw new Error("B2_BUCKET_NAME_INVALID");
  }

  function objectPath(key) {
    const normalized = String(key || "").replace(/^\/+/, "");
    if (!normalized || normalized.split("/").some(part => part === ".." || part === ".")) {
      throw new Error("B2_OBJECT_KEY_INVALID");
    }
    return (pathStyle ? "/" + awsEncode(bucket) : "") + "/" + normalized.split("/").map(awsEncode).join("/");
  }

  function queryString(query = {}) {
    return Object.entries(query)
      .map(([key, value]) => [awsEncode(key), awsEncode(value)])
      .sort((left, right) => left[0].localeCompare(right[0]) || left[1].localeCompare(right[1]))
      .map(([key, value]) => key + "=" + value)
      .join("&");
  }

  async function request(method, key, options = {}) {
    const path = objectPath(key);
    const query = queryString(options.query || {});
    const host = pathStyle ? endpoint.host : bucket + "." + endpoint.host;
    const url = new URL(endpoint.protocol + "//" + host + path + (query ? "?" + query : ""));
    const body = options.body === undefined || options.body === null ? null : bytesOf(options.body);
    const payloadHash = await sha256(body || new Uint8Array());
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const date = amzDate.slice(0, 8);
    const headers = { ...(options.headers || {}) };
    headers["x-amz-date"] = amzDate;
    headers["x-amz-content-sha256"] = payloadHash;

    const normalizedHeaders = {};
    for (const [name, value] of Object.entries(headers)) {
      normalizedHeaders[name.toLowerCase()] = normalizeHeader(value);
    }
    const allHeaders = { host: url.host, ...normalizedHeaders };
    const names = Object.keys(allHeaders).sort();
    const canonicalHeaders = names.map(name => name + ":" + allHeaders[name] + "\n").join("");
    const signedHeaders = names.join(";");
    const canonicalRequest = [
      method.toUpperCase(),
      url.pathname,
      url.search ? url.search.slice(1) : "",
      canonicalHeaders,
      signedHeaders,
      payloadHash
    ].join("\n");
    const scope = date + "/" + region + "/s3/aws4_request";
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      scope,
      await sha256(canonicalRequest)
    ].join("\n");
    const keyBytes = await signingKey(secretKey, date, region);
    const signature = hex(await hmac(keyBytes, stringToSign));
    const authorization = "AWS4-HMAC-SHA256 Credential=" + accessKey + "/" + scope +
      ", SignedHeaders=" + signedHeaders + ", Signature=" + signature;

    const requestHeaders = new Headers(headers);
    requestHeaders.set("Authorization", authorization);
    if (typeof env.B2_REQUEST_GUARD === "function") await env.B2_REQUEST_GUARD(method);
    let response;
    try {
      response = await fetcher(url.toString(), {
        method: method.toUpperCase(),
        headers: requestHeaders,
        body: body && body.byteLength ? body : undefined
      });
    } catch {
      throw new Error("B2_S3_NETWORK_ERROR");
    }
    return response;
  }

  async function ensureSuccess(response, operation) {
    if (response.ok) return response;
    const status = response.status;
    const body = await response.text().catch(() => "");
    const codeMatch = body.match(/<Code>([\s\S]*?)<\/Code>/i);
    const messageMatch = body.match(/<Message>([\s\S]*?)<\/Message>/i);
    const code = codeMatch ? xmlUnescape(codeMatch[1]).trim().replace(/\s+/g, " ").slice(0, 80) : "";
    const message = messageMatch ? xmlUnescape(messageMatch[1]).trim().replace(/\s+/g, " ").slice(0, 140) : "";
    const detail = [String(status), code, message].filter(Boolean).join(":").slice(0, 220);
    throw new Error("B2_S3_" + operation + "_FAILED:" + detail);
  }

  function metadataHeaders(options = {}) {
    const headers = {};
    const http = options.httpMetadata || {};
    if (http.contentType) headers["content-type"] = http.contentType;
    if (http.cacheControl) headers["cache-control"] = http.cacheControl;
    if (http.contentDisposition) headers["content-disposition"] = http.contentDisposition;
    if (http.contentEncoding) headers["content-encoding"] = http.contentEncoding;
    if (http.contentLanguage) headers["content-language"] = http.contentLanguage;
    for (const [key, value] of Object.entries(options.customMetadata || {})) {
      if (!/^[a-z0-9_-]{1,64}$/i.test(key) || /[\r\n]/.test(String(value))) {
        throw new Error("B2_CUSTOM_METADATA_INVALID");
      }
      headers["x-amz-meta-" + key.toLowerCase()] = String(value);
    }
    return headers;
  }

  async function put(key, value, options = {}) {
    const body = bytesOf(value);
    const response = await request("PUT", key, { headers: metadataHeaders(options), body });
    await ensureSuccess(response, "PUT_OBJECT");
    return {
      key: String(key),
      size: body.byteLength,
      etag: response.headers.get("etag") || null
    };
  }

  async function get(key, options = {}) {
    const headers = {};
    if (options.range && Number.isSafeInteger(options.range.offset) && Number.isSafeInteger(options.range.length)) {
      if (options.range.offset < 0 || options.range.length < 1) throw new Error("B2_RANGE_INVALID");
      headers.range = "bytes=" + options.range.offset + "-" + (options.range.offset + options.range.length - 1);
    }
    const response = await request("GET", key, { headers });
    if (response.status === 404) return null;
    await ensureSuccess(response, "GET_OBJECT");
    const http = responseMetadata(response.headers);
    const object = {
      body: response.body,
      size: Number(response.headers.get("content-length") || 0),
      etag: response.headers.get("etag") || null,
      httpMetadata: http,
      customMetadata: customMetadata(response.headers),
      arrayBuffer: () => response.arrayBuffer(),
      writeHttpMetadata(targetHeaders) {
        const mapping = {
          contentType: "Content-Type",
          cacheControl: "Cache-Control",
          contentDisposition: "Content-Disposition",
          contentEncoding: "Content-Encoding",
          contentLanguage: "Content-Language",
          cacheExpiry: "Expires"
        };
        for (const [property, header] of Object.entries(mapping)) {
          if (http[property]) targetHeaders.set(header, http[property]);
        }
      }
    };
    return object;
  }

  async function head(key) {
    const response = await request("HEAD", key);
    if (response.status === 404) return null;
    await ensureSuccess(response, "HEAD_OBJECT");
    return {
      size: Number(response.headers.get("content-length") || 0),
      etag: response.headers.get("etag") || null,
      httpMetadata: responseMetadata(response.headers),
      customMetadata: customMetadata(response.headers)
    };
  }

  async function remove(key) {
    const response = await request("DELETE", key);
    await ensureSuccess(response, "DELETE_OBJECT");
    return true;
  }

  async function createMultipartUpload(key, options = {}) {
    const response = await request("POST", key, {
      query: { uploads: "" },
      headers: metadataHeaders(options)
    });
    await ensureSuccess(response, "CREATE_MULTIPART");
    const xml = await response.text();
    const match = xml.match(/<UploadId>([\s\S]*?)<\/UploadId>/i);
    if (!match) throw new Error("B2_MULTIPART_UPLOAD_ID_MISSING");
    return resumeMultipartUpload(key, xmlUnescape(match[1]));
  }

  function resumeMultipartUpload(key, uploadId) {
    const id = String(uploadId || "").trim();
    if (!id) throw new Error("B2_MULTIPART_UPLOAD_ID_REQUIRED");
    return {
      uploadId: id,
      async uploadPart(partNumber, body) {
        if (!Number.isSafeInteger(partNumber) || partNumber < 1 || partNumber > 10000) {
          throw new Error("B2_MULTIPART_PART_NUMBER_INVALID");
        }
        const response = await request("PUT", key, {
          query: { partNumber, uploadId: id },
          body
        });
        await ensureSuccess(response, "UPLOAD_PART");
        const etag = response.headers.get("etag");
        if (!etag) throw new Error("B2_MULTIPART_ETAG_MISSING");
        return { etag };
      },
      async complete(parts) {
        if (!Array.isArray(parts) || parts.length < 1) throw new Error("B2_MULTIPART_PARTS_REQUIRED");
        const xml = "<CompleteMultipartUpload>" + parts.map(part =>
          "<Part><PartNumber>" + Number(part.partNumber) + "</PartNumber><ETag>" +
          xmlEscape(part.etag) + "</ETag></Part>"
        ).join("") + "</CompleteMultipartUpload>";
        const response = await request("POST", key, {
          query: { uploadId: id },
          headers: { "content-type": "application/xml" },
          body: xml
        });
        await ensureSuccess(response, "COMPLETE_MULTIPART");
        const completionXml = await response.text();
        if (/<(?:Error|ErrorResponse)\b/i.test(completionXml)) {
          throw new Error("B2_MULTIPART_COMPLETION_REJECTED");
        }
        return { completed: true };
      },
      async abort() {
        const response = await request("DELETE", key, { query: { uploadId: id } });
        await ensureSuccess(response, "ABORT_MULTIPART");
        return { aborted: true };
      }
    };
  }

  async function presignGet(key, expires = 600) {
    if (!Number.isInteger(expires) || expires < 60 || expires > 3600) {
      throw new Error("B2_PRESIGNED_EXPIRY_INVALID");
    }
    const path = objectPath(key);
    const host = pathStyle ? endpoint.host : bucket + "." + endpoint.host;
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const date = amzDate.slice(0, 8);
    const scope = date + "/" + region + "/s3/aws4_request";
    const parameters = {
      "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
      "X-Amz-Credential": accessKey + "/" + scope,
      "X-Amz-Date": amzDate,
      "X-Amz-Expires": String(expires),
      "X-Amz-SignedHeaders": "host"
    };
    const query = Object.entries(parameters)
      .map(([name, value]) => [awsEncode(name), awsEncode(value)])
      .sort((left, right) => left[0].localeCompare(right[0]) || left[1].localeCompare(right[1]))
      .map(([name, value]) => name + "=" + value)
      .join("&");
    const canonicalRequest = [
      "GET",
      path,
      query,
      "host:" + host + "\n",
      "host",
      "UNSIGNED-PAYLOAD"
    ].join("\n");
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      scope,
      await sha256(canonicalRequest)
    ].join("\n");
    const keyBytes = await signingKey(secretKey, date, region);
    const signature = hex(await hmac(keyBytes, stringToSign));
    return endpoint.protocol + "//" + host + path + "?" + query + "&X-Amz-Signature=" + signature;
  }

  return Object.freeze({
    put,
    get,
    head,
    delete: remove,
    createMultipartUpload,
    resumeMultipartUpload,
    presignGet
  });
}

export function resolveMediaBucket(env = {}) {
  const requested = String(env.MEDIA_STORAGE_PROVIDER || "").trim().toLowerCase();
  if (requested === "backblaze_b2" && hasBackblazeB2Config(env)) return createBackblazeB2Adapter(env);
  if (env.MEDIA_BUCKET) return env.MEDIA_BUCKET;
  if (hasBackblazeB2Config(env)) return createBackblazeB2Adapter(env);
  return null;
}
