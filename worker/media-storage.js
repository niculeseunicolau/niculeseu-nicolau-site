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

export function hasTigrisConfig(env = {}) {
  return Boolean(env.TIGRIS_BUCKET_NAME && env.TIGRIS_ACCESS_KEY_ID && env.TIGRIS_SECRET_ACCESS_KEY);
}

export function mediaStorageConfigured(env = {}) {
  return Boolean(env.MEDIA_BUCKET) || hasTigrisConfig(env) || hasBackblazeB2Config(env);
}

export function isBackblazeB2Active(env = {}) {
  return !env.MEDIA_BUCKET && !hasTigrisConfig(env) && hasBackblazeB2Config(env);
}

export function isTigrisActive(env = {}) {
  return !env.MEDIA_BUCKET && hasTigrisConfig(env);
}

export const B2_FREE_STORAGE_GUARD_BYTES = 8 * 1024 * 1024 * 1024;
export const TIGRIS_FREE_STORAGE_GUARD_BYTES = 4 * 1024 * 1024 * 1024;
export const TIGRIS_FREE_CLASS_A_REQUEST_GUARD = 8000;
export const TIGRIS_FREE_CLASS_B_REQUEST_GUARD = 80000;

export async function reserveTigrisRequest(db, method) {
  const verb = String(method || "GET").toUpperCase();
  if (verb === "DELETE") return { tracked: false, allowed: true };
  if (!db || typeof db.prepare !== "function") throw new Error("TIGRIS_USAGE_GUARD_UNAVAILABLE");
  const classB = verb === "GET" || verb === "HEAD";
  const column = classB ? "class_b_requests" : "class_a_requests";
  const limit = classB ? TIGRIS_FREE_CLASS_B_REQUEST_GUARD : TIGRIS_FREE_CLASS_A_REQUEST_GUARD;
  const month = new Date().toISOString().slice(0, 7);
  const sql = "INSERT INTO tigris_storage_usage_monthly(usage_month,class_a_requests,class_b_requests) " +
    "VALUES(?,?,?) ON CONFLICT(usage_month) DO UPDATE SET " + column + "=" + column + "+1," +
    "updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE " + column + " < ? RETURNING " + column;
  try {
    const row = await db.prepare(sql).bind(month, classB ? 0 : 1, classB ? 1 : 0, limit).first();
    if (!row) throw new Error("TIGRIS_FREE_" + (classB ? "CLASS_B" : "CLASS_A") + "_REQUEST_GUARD_REACHED");
    return { tracked: true, allowed: true, month, request_class: classB ? "B" : "A", count: row[column] };
  } catch (error) {
    if (String(error?.message || error).startsWith("TIGRIS_FREE_")) throw error;
    throw new Error("TIGRIS_USAGE_GUARD_UNAVAILABLE");
  }
}

async function storedMediaBytes(db) {
  const usage = await db.prepare(
    "SELECT " +
    "COALESCE((SELECT SUM(size_bytes) FROM media_assets WHERE status IN ('stored','quarantined')),0) + " +
    "COALESCE((SELECT SUM(size_bytes) FROM media_library_assets WHERE status IN ('pending_upload','stored','quarantined')),0) " +
    "AS stored_bytes"
  ).first();
  return Math.max(0, Number(usage?.stored_bytes || 0));
}

export async function checkTigrisStorageHeadroom(env = {}, db, incomingBytes = 0) {
  if (!isTigrisActive(env)) return { allowed: true, provider: env.MEDIA_BUCKET ? "r2" : "unconfigured" };
  if (!db || typeof db.prepare !== "function") return { allowed: false, reason: "TIGRIS_STORAGE_QUOTA_CHECK_UNAVAILABLE" };
  try {
    const storedBytes = await storedMediaBytes(db);
    const requestBytes = Math.max(0, Number(incomingBytes || 0));
    return {
      allowed: storedBytes + requestBytes <= TIGRIS_FREE_STORAGE_GUARD_BYTES,
      provider: "tigris",
      stored_bytes: storedBytes,
      requested_bytes: requestBytes,
      limit_bytes: TIGRIS_FREE_STORAGE_GUARD_BYTES,
      remaining_bytes: Math.max(0, TIGRIS_FREE_STORAGE_GUARD_BYTES - storedBytes)
    };
  } catch {
    return { allowed: false, reason: "TIGRIS_STORAGE_QUOTA_CHECK_FAILED" };
  }
}

export async function checkB2StorageHeadroom(env = {}, db, incomingBytes = 0) {
  if (isTigrisActive(env)) return checkTigrisStorageHeadroom(env, db, incomingBytes);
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
  const pathStyle = String(env.B2_PATH_STYLE || "true").toLowerCase() !== "false";
  if (String(env.TIGRIS_ACCESS_KEY_ID || "").trim()) {
    if (accessKey.length !== 32 || !accessKey.startsWith("tid_")) {
      throw new Error("TIGRIS_ACCESS_KEY_ID_INVALID_LENGTH_OR_FORMAT");
    }
    if (!String(env.TIGRIS_SECRET_ACCESS_KEY || "").startsWith("tsec_")) {
      throw new Error("TIGRIS_SECRET_ACCESS_KEY_INVALID_FORMAT");
    }
  }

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
      response = await fetch(url.toString(), {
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
    await response.text().catch(() => "");
    throw new Error("B2_S3_" + operation + "_FAILED:" + status);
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

  return Object.freeze({
    put,
    get,
    head,
    delete: remove,
    createMultipartUpload,
    resumeMultipartUpload
  });
}

export function createTigrisAdapter(env = {}, db = env.DB) {
  if (!hasTigrisConfig(env)) throw new Error("TIGRIS_CONFIGURATION_INCOMPLETE");
  const accessKey = String(env.TIGRIS_ACCESS_KEY_ID).trim();
  const secretKey = String(env.TIGRIS_SECRET_ACCESS_KEY);
  if (accessKey.length !== 32 || !accessKey.startsWith("tid_")) {
    throw new Error("TIGRIS_ACCESS_KEY_ID_INVALID_LENGTH_OR_FORMAT");
  }
  if (!secretKey.startsWith("tsec_")) {
    throw new Error("TIGRIS_SECRET_ACCESS_KEY_INVALID_FORMAT");
  }
  const base = createBackblazeB2Adapter({
    B2_S3_ENDPOINT: String(env.TIGRIS_S3_ENDPOINT || "https://t3.storage.dev"),
    B2_REGION: String(env.TIGRIS_REGION || "auto"),
    B2_BUCKET_NAME: env.TIGRIS_BUCKET_NAME,
    B2_KEY_ID: env.TIGRIS_ACCESS_KEY_ID,
    B2_APPLICATION_KEY: env.TIGRIS_SECRET_ACCESS_KEY,
    B2_PATH_STYLE: "false",
    B2_REQUEST_GUARD: method => reserveTigrisRequest(db, method)
  });
  const safe = fn => async (...args) => {
    try { return await fn(...args); }
    catch (error) { throw new Error(String(error?.message || error).replace(/\bB2_/g, "TIGRIS_")); }
  };
  return Object.freeze({
    put: safe(base.put.bind(base)),
    get: safe(base.get.bind(base)),
    head: safe(base.head.bind(base)),
    delete: safe(base.delete.bind(base)),
    createMultipartUpload: async (...args) => {
      const upload = await safe(base.createMultipartUpload.bind(base))(...args);
      return Object.freeze({
        uploadId: upload.uploadId,
        uploadPart: safe(upload.uploadPart.bind(upload)),
        complete: safe(upload.complete.bind(upload)),
        abort: safe(upload.abort.bind(upload))
      });
    }
  });
}

export function resolveMediaBucket(env = {}) {
  if (env.MEDIA_BUCKET) return env.MEDIA_BUCKET;
  if (hasTigrisConfig(env)) return createTigrisAdapter(env, env.DB);
  if (hasBackblazeB2Config(env)) return createBackblazeB2Adapter(env);
  return null;
}
