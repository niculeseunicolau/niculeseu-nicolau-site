import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  createBackblazeB2Adapter,
  hasBackblazeB2Config,
  mediaStorageConfigured,
  resolveMediaBucket,
  checkB2StorageHeadroom,
  B2_FREE_STORAGE_GUARD_BYTES,
} from "../worker/media-storage.js";

globalThis.crypto ||= webcrypto;

const env = {
  B2_S3_ENDPOINT: "https://s3.eu-central-003.backblazeb2.com",
  B2_REGION: "eu-central-003",
  B2_BUCKET_NAME: "pechoty2",
  B2_KEY_ID: "test-key-id",
  B2_APPLICATION_KEY: "test-application-key"
};

async function withFetch(handler, run) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
}

test("B2 configuration is opt-in and R2 binding keeps precedence", () => {
  assert.equal(hasBackblazeB2Config({}), false);
  assert.equal(mediaStorageConfigured({}), false);
  assert.equal(resolveMediaBucket({}), null);

  const r2 = { put() {}, get() {}, delete() {}, createMultipartUpload() {} };
  assert.equal(resolveMediaBucket({ MEDIA_BUCKET: r2, ...env }), r2);
  assert.equal(mediaStorageConfigured({ MEDIA_BUCKET: r2 }), true);
});

test("B2 PutObject uses eu-central-003 SigV4 and preserves private metadata", async () => {
  await withFetch(async (url, init) => {
    const parsed = new URL(url);
    const headers = new Headers(init.headers);
    assert.equal(init.method, "PUT");
    assert.equal(parsed.hostname, "s3.eu-central-003.backblazeb2.com");
    assert.equal(parsed.pathname, "/pechoty2/media/image-1.png");
    assert.match(headers.get("authorization") || "", /^AWS4-HMAC-SHA256 Credential=test-key-id\//);
    assert.equal(headers.get("content-type"), "image/png");
    assert.equal(headers.get("cache-control"), "private, no-store");
    assert.equal(headers.get("x-amz-meta-owner_id"), "founder");
    assert.equal(headers.get("x-amz-content-sha256")?.length, 64);
    assert.equal(new Uint8Array(init.body)[0], 1);
    return new Response(null, { status: 200, headers: { etag: "\"b2-etag\"" } });
  }, async () => {
    const bucket = createBackblazeB2Adapter(env);
    const result = await bucket.put("media/image-1.png", new Uint8Array([1, 2, 3]), {
      httpMetadata: { contentType: "image/png", cacheControl: "private, no-store" },
      customMetadata: { owner_id: "founder" }
    });
    assert.equal(result.size, 3);
    assert.equal(result.etag, "\"b2-etag\"");
  });
});

test("B2 multipart upload supports create, part, completion and abort", async () => {
  const calls = [];
  await withFetch(async (url, init) => {
    const parsed = new URL(url);
    const headers = new Headers(init.headers);
    calls.push({ method: init.method, url: parsed, headers, body: init.body });
    if (init.method === "POST" && parsed.searchParams.has("uploads")) {
      return new Response("<InitiateMultipartUploadResult><UploadId>upload-123</UploadId></InitiateMultipartUploadResult>", { status: 200 });
    }
    if (init.method === "PUT" && parsed.searchParams.has("partNumber")) {
      return new Response(null, { status: 200, headers: { etag: "\"part-etag\"" } });
    }
    if (init.method === "POST" && parsed.searchParams.has("uploadId")) {
      return new Response("<CompleteMultipartUploadResult/>", { status: 200 });
    }
    if (init.method === "DELETE" && parsed.searchParams.has("uploadId")) {
      return new Response(null, { status: 204 });
    }
    throw new Error("Unexpected B2 operation");
  }, async () => {
    const bucket = createBackblazeB2Adapter(env);
    const upload = await bucket.createMultipartUpload("library/video/one.mp4", {
      httpMetadata: { contentType: "video/mp4" },
      customMetadata: { asset_id: "asset-1" }
    });
    assert.equal(upload.uploadId, "upload-123");
    const part = await upload.uploadPart(1, new Uint8Array([9, 8, 7]));
    assert.equal(part.etag, "\"part-etag\"");
    await upload.complete([{ partNumber: 1, etag: part.etag }]);
    await upload.abort();
  });

  assert.equal(calls.length, 4);
  assert.equal(calls[0].url.search, "?uploads=");
  assert.equal(calls[1].url.searchParams.get("partNumber"), "1");
  assert.equal(calls[1].url.searchParams.get("uploadId"), "upload-123");
  assert.ok(new TextDecoder().decode(calls[2].body).includes("<PartNumber>1</PartNumber>"));
  assert.equal(calls[3].method, "DELETE");
});

test("B2 HeadObject, ranged GetObject and DeleteObject implement the R2 media contract", async () => {
  await withFetch(async (url, init) => {
    const parsed = new URL(url);
    const headers = new Headers(init.headers);
    if (init.method === "HEAD") {
      return new Response(null, { status: 200, headers: { "content-length": "4", etag: "\"asset-etag\"", "content-type": "image/png" } });
    }
    if (init.method === "GET") {
      assert.equal(headers.get("range"), "bytes=0-1");
      return new Response(new Uint8Array([1, 2]), { status: 206, headers: { "content-length": "2", "content-type": "image/png" } });
    }
    if (init.method === "DELETE") return new Response(null, { status: 204 });
    throw new Error("Unexpected B2 method " + init.method);
  }, async () => {
    const bucket = createBackblazeB2Adapter(env);
    const head = await bucket.head("library/image/a.png");
    assert.equal(head.size, 4);
    assert.equal(head.httpMetadata.contentType, "image/png");
    const object = await bucket.get("library/image/a.png", { range: { offset: 0, length: 2 } });
    assert.deepEqual([...new Uint8Array(await object.arrayBuffer())], [1, 2]);
    assert.equal(await bucket.delete("library/image/a.png"), true);
  });
});

test("B2 service errors preserve S3 code and message for permission diagnosis", async () => {
  await withFetch(async () => new Response(
    "<Error><Code>AccessDenied</Code><Message>Missing readFiles permission</Message></Error>",
    { status: 403 }
  ), async () => {
    const bucket = createBackblazeB2Adapter(env);
    await assert.rejects(
      () => bucket.head("library/image/denied.png"),
      /B2_S3_HEAD_OBJECT_FAILED:403:AccessDenied:Missing readFiles permission/
    );
  });
});

test("B2 endpoint and object-key validation reject unsafe configuration", async () => {
  assert.throws(() => createBackblazeB2Adapter({ ...env, B2_S3_ENDPOINT: "http://s3.us-west-004.backblazeb2.com" }), /B2_S3_ENDPOINT_INVALID/);
  const bucket = createBackblazeB2Adapter(env);
  await assert.rejects(() => bucket.get("../outside"), /B2_OBJECT_KEY_INVALID/);
});

test("B2 upload guard leaves a safety margin below the 10 GB free storage quota", async () => {
  const dbWithBytes = value => ({
    prepare() {
      return { first: async () => ({ stored_bytes: value }) };
    }
  });
  const allowed = await checkB2StorageHeadroom(env, dbWithBytes(0), 1024 * 1024);
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.limit_bytes, B2_FREE_STORAGE_GUARD_BYTES);
  const blocked = await checkB2StorageHeadroom(env, dbWithBytes(B2_FREE_STORAGE_GUARD_BYTES - 5), 10);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, undefined);
  const failedClosed = await checkB2StorageHeadroom(env, { prepare() { throw new Error("D1 unavailable"); } }, 1);
  assert.equal(failedClosed.allowed, false);
  assert.equal(failedClosed.reason, "B2_STORAGE_QUOTA_CHECK_FAILED");
});



test("Backblaze pechoty2 configuration is selected when no R2 binding exists", () => {
  assert.equal(hasBackblazeB2Config(env), true);
  assert.equal(mediaStorageConfigured(env), true);
  const bucket = createBackblazeB2Adapter(env);
  assert.equal(typeof bucket.put, "function");
  assert.equal(typeof bucket.get, "function");
  assert.equal(typeof bucket.delete, "function");
  assert.equal(resolveMediaBucket(env) !== null, true);
});


test("B2 presigned GET URLs use the configured region, bucket path and short expiry", async () => {
  const bucket = createBackblazeB2Adapter(env);
  const signed = new URL(await bucket.presignGet("library/video/clip one.mp4", 600));
  assert.equal(signed.protocol, "https:");
  assert.equal(signed.hostname, "s3.eu-central-003.backblazeb2.com");
  assert.equal(signed.pathname, "/pechoty2/library/video/clip%20one.mp4");
  assert.equal(signed.searchParams.get("X-Amz-Algorithm"), "AWS4-HMAC-SHA256");
  assert.match(signed.searchParams.get("X-Amz-Credential") || "", /^test-key-id\/\d{8}\/eu-central-003\/s3\/aws4_request$/);
  assert.equal(signed.searchParams.get("X-Amz-Expires"), "600");
  assert.equal(signed.searchParams.get("X-Amz-SignedHeaders"), "host");
  assert.match(signed.searchParams.get("X-Amz-Signature") || "", /^[a-f0-9]{64}$/);
  await assert.rejects(() => bucket.presignGet("library/video/clip.mp4", 30), /B2_PRESIGNED_EXPIRY_INVALID/);
});
