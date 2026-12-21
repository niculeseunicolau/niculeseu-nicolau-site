import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { cloudinaryConfigured, getCloudinaryUsageSnapshot, syncPrivateMediaToCloudinary } from "../worker/cloudinary.js";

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

test("private B2 media is sent to Cloudinary as authenticated remote upload after a live Free-plan quota check", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), init });
    if (String(url).endsWith("/usage")) return new Response(JSON.stringify({
      plan: "Free",
      credits: { usage: 0.17, limit: 25 },
      media_limits: { image_max_size_bytes: 10485760 }
    }), { status: 200, headers: { "content-type": "application/json" } });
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
      id: "media-123", kind: "image", size_bytes: 2048,
      object_key: "library/image/media-123/photo.png", status: "stored"
    });
    assert.equal(requests.length, 2);
    assert.match(requests[0].url, /\/usage$/);
    const requestUrl = requests[1].url;
    const requestBody = requests[1].init.body;
    assert.match(requestUrl, /\/image\/upload$/);
    assert.equal(requestBody.get("file"), "https://private-b2.example/signed-object");
    assert.equal(requestBody.get("type"), "authenticated");
    assert.equal(requestBody.get("public_id"), "pechoty/media/media-123");
    assert.equal(requestBody.get("api_key"), env.CLOUDINARY_API_KEY);
    assert.match(requestBody.get("signature"), /^[a-f0-9]{40}$/);
    assert.equal(result.status, "synced_private");
    assert.equal(result.asset_id, "asset-cloudinary-1");
    assert.equal(result.quota_check.plan, "Free");
    assert.equal("secure_url" in result, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Cloudinary sync refuses unverified assets and buckets without private URL signing", async () => {
  const unverified = await syncPrivateMediaToCloudinary(env, { presignGet: async () => "https://x" }, {
    id: "media-1", kind: "image", size_bytes: 100,
    object_key: "x", status: "pending_upload"
  });
  assert.deepEqual(unverified, { status: "blocked", reason: "MEDIA_ASSET_NOT_VERIFIED_AND_STORED" });
  const noSigner = await syncPrivateMediaToCloudinary(env, {}, {
    id: "media-1", kind: "image", size_bytes: 100,
    object_key: "x", status: "stored"
  });
  assert.deepEqual(noSigner, { status: "blocked", reason: "PRIVATE_B2_PRESIGNED_READ_UNAVAILABLE" });
});

test("Cloudinary provider rejection is reported without exposing credentials or source URL", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/usage")) return new Response(JSON.stringify({
      plan: "Free", credits: { usage: 0.17, limit: 25 }, media_limits: {}
    }), { status: 200, headers: { "content-type": "application/json" } });
    return new Response(JSON.stringify({ error: { code: "not_allowed" } }), { status: 403 });
  };
  try {
    const result = await syncPrivateMediaToCloudinary(env, { presignGet: async () => "https://private.example/signed" }, {
      id: "media-2", kind: "video", size_bytes: 4096,
      object_key: "library/video/media-2/clip.mp4", status: "stored"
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

test("Cloudinary blocks uploads when the live plan is not Free", async () => {
  const originalFetch = globalThis.fetch;
  let uploadCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/usage")) return new Response(JSON.stringify({
      plan: "Advanced", credits: { usage: 1, limit: 200 },
      media_limits: { image_max_size_bytes: 10485760 }
    }), { status: 200, headers: { "content-type": "application/json" } });
    uploadCalls++;
    return new Response("{}", { status: 200 });
  };
  try {
    const result = await syncPrivateMediaToCloudinary(env, { presignGet: async () => "https://private.example/signed" }, {
      id: "media-3", kind: "image", object_key: "library/image/media-3/photo.png",
      size_bytes: 4096, status: "stored"
    });
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, "CLOUDINARY_FREE_PLAN_REQUIRED");
    assert.equal(uploadCalls, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test("Cloudinary blocks uploads when remaining credits cannot cover storage plus reserve", async () => {
  const originalFetch = globalThis.fetch;
  let uploadCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/usage")) return new Response(JSON.stringify({
      plan: "Free", credits: { usage: 24.9995, limit: 25 },
      media_limits: { image_max_size_bytes: 10485760 }
    }), { status: 200, headers: { "content-type": "application/json" } });
    uploadCalls++;
    return new Response("{}", { status: 200 });
  };
  try {
    const result = await syncPrivateMediaToCloudinary(env, { presignGet: async () => "https://private.example/signed" }, {
      id: "media-4", kind: "image", object_key: "library/image/media-4/photo.png",
      size_bytes: 4096, status: "stored"
    });
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, "CLOUDINARY_FREE_CREDITS_INSUFFICIENT");
    assert.equal(uploadCalls, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test("Cloudinary usage snapshot requires a valid live authenticated response", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.match(String(url), /\/usage$/);
    assert.match(init.headers.Authorization, /^Basic /);
    return new Response(JSON.stringify({
      plan: "Free", credits: { usage: 0.17, limit: 25 },
      media_limits: { image_max_size_bytes: 10485760 }
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const snapshot = await getCloudinaryUsageSnapshot(env);
    assert.equal(snapshot.status, "available");
    assert.equal(snapshot.plan, "Free");
    assert.equal(snapshot.credits_remaining, 24.83);
  } finally { globalThis.fetch = originalFetch; }
});
