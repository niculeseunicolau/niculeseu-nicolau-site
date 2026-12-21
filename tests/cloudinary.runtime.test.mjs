import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { cloudinaryConfigured, syncPrivateMediaToCloudinary } from "../worker/cloudinary.js";

globalThis.crypto ||= webcrypto;

const env = {
  CLOUDINARY_CLOUD_NAME: "pechotytest",
  CLOUDINARY_API_KEY: "123456789012345",
  CLOUDINARY_API_SECRET: "test-cloudinary-secret"
};

test("Cloudinary configuration requires cloud name, API key and API secret", () => {
  assert.equal(cloudinaryConfigured(env), true);
  assert.equal(cloudinaryConfigured({ CLOUDINARY_CLOUD_NAME: "pechotytest" }), false);
});

test("private B2 media is sent to Cloudinary as authenticated remote upload", async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl;
  let requestBody;
  globalThis.fetch = async (url, init) => {
    requestUrl = String(url);
    requestBody = init.body;
    return new Response(JSON.stringify({
      asset_id: "asset-cloudinary-1",
      public_id: "pechoty/media/media-123",
      resource_type: "image",
      version: 7,
      format: "png",
      bytes: 2048
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const bucket = { async presignGet(key, expires) {
      assert.equal(key, "library/image/media-123/photo.png");
      assert.equal(expires, 600);
      return "https://private-b2.example/signed-object";
    } };
    const result = await syncPrivateMediaToCloudinary(env, bucket, {
      id: "media-123",
      kind: "image",
      object_key: "library/image/media-123/photo.png",
      status: "stored"
    });
    assert.match(requestUrl, /\/image\/upload$/);
    assert.equal(requestBody.get("file"), "https://private-b2.example/signed-object");
    assert.equal(requestBody.get("type"), "authenticated");
    assert.equal(requestBody.get("public_id"), "pechoty/media/media-123");
    assert.equal(requestBody.get("api_key"), env.CLOUDINARY_API_KEY);
    assert.match(requestBody.get("signature"), /^[a-f0-9]{40}$/);
    assert.equal(result.status, "synced_private");
    assert.equal(result.asset_id, "asset-cloudinary-1");
    assert.equal("secure_url" in result, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Cloudinary sync refuses unverified assets and buckets without private URL signing", async () => {
  const unverified = await syncPrivateMediaToCloudinary(env, { presignGet: async () => "https://x" }, {
    id: "media-1", kind: "image", object_key: "x", status: "pending_upload"
  });
  assert.deepEqual(unverified, { status: "blocked", reason: "MEDIA_ASSET_NOT_VERIFIED_AND_STORED" });
  const noSigner = await syncPrivateMediaToCloudinary(env, {}, {
    id: "media-1", kind: "image", object_key: "x", status: "stored"
  });
  assert.deepEqual(noSigner, { status: "blocked", reason: "PRIVATE_B2_PRESIGNED_READ_UNAVAILABLE" });
});

test("Cloudinary provider rejection is reported without exposing credentials or source URL", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { code: "not_allowed" } }), { status: 403 });
  try {
    const result = await syncPrivateMediaToCloudinary(env, { presignGet: async () => "https://private.example/signed" }, {
      id: "media-2", kind: "video", object_key: "library/video/media-2/clip.mp4", status: "stored"
    });
    assert.equal(result.status, "failed");
    assert.equal(result.reason, "CLOUDINARY_UPLOAD_REJECTED");
    assert.equal(result.provider_code, "not_allowed");
    assert.equal(JSON.stringify(result).includes(env.CLOUDINARY_API_SECRET), false);
    assert.equal(JSON.stringify(result).includes("private.example"), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
