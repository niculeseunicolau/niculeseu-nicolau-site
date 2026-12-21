const encoder = new TextEncoder();

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, "0")).join("");
}

async function sha1(value) {
  return hex(await crypto.subtle.digest("SHA-1", encoder.encode(value)));
}

function cloudinaryResourceType(kind) {
  if (kind === "image") return "image";
  if (kind === "audio" || kind === "video") return "video";
  if (kind === "document") return "raw";
  throw new Error("CLOUDINARY_MEDIA_KIND_UNSUPPORTED");
}

export function cloudinaryConfigured(env = {}) {
  return Boolean(
    String(env.CLOUDINARY_CLOUD_NAME || "").trim() &&
    String(env.CLOUDINARY_API_KEY || "").trim() &&
    String(env.CLOUDINARY_API_SECRET || "").trim()
  );
}

export async function getCloudinaryUsageSnapshot(env = {}) {
  if (!cloudinaryConfigured(env)) {
    return { status: "unavailable", reason: "CLOUDINARY_CREDENTIALS_INCOMPLETE" };
  }
  const cloudName = String(env.CLOUDINARY_CLOUD_NAME).trim();
  const apiKey = String(env.CLOUDINARY_API_KEY).trim();
  const apiSecret = String(env.CLOUDINARY_API_SECRET);
  if (!/^[a-z0-9-]{2,64}$/i.test(cloudName) || !/^[0-9]{4,32}$/.test(apiKey) || apiSecret.length < 8) {
    return { status: "unavailable", reason: "CLOUDINARY_CONFIGURATION_INVALID" };
  }
  let response;
  try {
    response = await fetch(
      "https://api.cloudinary.com/v1_1/" + encodeURIComponent(cloudName) + "/usage",
      { method: "GET", headers: { Authorization: "Basic " + btoa(apiKey + ":" + apiSecret) } }
    );
  } catch {
    return { status: "unavailable", reason: "CLOUDINARY_USAGE_NETWORK_ERROR" };
  }
  let payload = {};
  try { payload = await response.json(); } catch {}
  if (!response.ok || !payload.credits || !Number.isFinite(Number(payload.credits.usage)) ||
      !Number.isFinite(Number(payload.credits.limit)) || !payload.plan) {
    return { status: "unavailable", reason: "CLOUDINARY_USAGE_RESPONSE_INVALID", http_status: response.status };
  }
  return {
    status: "available",
    plan: String(payload.plan),
    credits_usage: Number(payload.credits.usage),
    credits_limit: Number(payload.credits.limit),
    credits_remaining: Math.max(0, Number(payload.credits.limit) - Number(payload.credits.usage)),
    media_limits: payload.media_limits && typeof payload.media_limits === "object" ? payload.media_limits : {},
    last_updated: String(payload.last_updated || ""),
    checked_at: new Date().toISOString()
  };
}

/**
 * Copies an already-verified private B2 object into Cloudinary using an
 * authenticated delivery type. The original remains in B2 and no public
 * delivery URL is created or returned. The live usage endpoint is checked
 * before every upload; only the Free plan with sufficient remaining credits
 * and a supported media size is allowed.
 */
export async function syncPrivateMediaToCloudinary(env = {}, mediaBucket, asset = {}) {
  if (!cloudinaryConfigured(env)) {
    return { status: "not_configured", reason: "CLOUDINARY_CREDENTIALS_INCOMPLETE" };
  }
  if (!mediaBucket || typeof mediaBucket.presignGet !== "function") {
    return { status: "blocked", reason: "PRIVATE_B2_PRESIGNED_READ_UNAVAILABLE" };
  }
  if (asset.status !== "stored" || !asset.object_key || !asset.id) {
    return { status: "blocked", reason: "MEDIA_ASSET_NOT_VERIFIED_AND_STORED" };
  }

  const cloudName = String(env.CLOUDINARY_CLOUD_NAME).trim();
  const apiKey = String(env.CLOUDINARY_API_KEY).trim();
  const apiSecret = String(env.CLOUDINARY_API_SECRET);
  if (!/^[a-z0-9-]{2,64}$/i.test(cloudName) || !/^[0-9]{4,32}$/.test(apiKey) || apiSecret.length < 8) {
    return { status: "blocked", reason: "CLOUDINARY_CONFIGURATION_INVALID" };
  }

  const usage = await getCloudinaryUsageSnapshot(env);
  if (usage.status !== "available") {
    return { status: "blocked", reason: usage.reason || "CLOUDINARY_USAGE_UNAVAILABLE" };
  }
  if (String(usage.plan || "").toLowerCase() !== "free") {
    return { status: "blocked", reason: "CLOUDINARY_FREE_PLAN_REQUIRED", usage };
  }
  const mediaLimits = usage.media_limits || {};
  const limitKey = asset.kind === "image" ? "image_max_size_bytes" :
    (asset.kind === "audio" || asset.kind === "video" ? "video_max_size_bytes" : "raw_max_size_bytes");
  const defaultMaxBytes = asset.kind === "image" || asset.kind === "document" ? 10 * 1024 * 1024 : 100 * 1024 * 1024;
  const maxBytes = Number(mediaLimits[limitKey] || defaultMaxBytes);
  const sizeBytes = Number(asset.size_bytes || 0);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > maxBytes) {
    return { status: "blocked", reason: "CLOUDINARY_MEDIA_SIZE_LIMIT", max_bytes: maxBytes };
  }
  const estimatedStorageCredits = sizeBytes / (1024 * 1024 * 1024);
  const remainingCredits = Number(usage.credits_limit) - Number(usage.credits_usage);
  const minimumReserve = 0.001;
  if (!Number.isFinite(remainingCredits) || remainingCredits < estimatedStorageCredits + minimumReserve) {
    return { status: "blocked", reason: "CLOUDINARY_FREE_CREDITS_INSUFFICIENT", usage };
  }

  const resourceType = cloudinaryResourceType(asset.kind);
  const publicId = "pechoty/media/" + String(asset.id).replace(/[^a-zA-Z0-9_-]/g, "");
  const timestamp = Math.floor(Date.now() / 1000);
  const deliveryType = "authenticated";
  const signature = await sha1(
    "public_id=" + publicId +
    "&timestamp=" + timestamp +
    "&type=" + deliveryType +
    apiSecret
  );
  const sourceUrl = await mediaBucket.presignGet(String(asset.object_key), 600);
  const form = new FormData();
  form.set("file", sourceUrl);
  form.set("api_key", apiKey);
  form.set("timestamp", String(timestamp));
  form.set("public_id", publicId);
  form.set("type", deliveryType);
  form.set("signature", signature);

  let response;
  try {
    response = await fetch(
      "https://api.cloudinary.com/v1_1/" + encodeURIComponent(cloudName) + "/" + resourceType + "/upload",
      { method: "POST", body: form }
    );
  } catch {
    return { status: "failed", reason: "CLOUDINARY_NETWORK_ERROR", retryable: true };
  }

  let payload = {};
  try { payload = await response.json(); } catch {}
  if (!response.ok || !payload.asset_id || !payload.public_id) {
    const providerCode = String(payload?.error?.code || "").slice(0, 80) || null;
    return {
      status: "failed",
      reason: "CLOUDINARY_UPLOAD_REJECTED",
      provider_code: providerCode,
      http_status: response.status,
      retryable: response.status === 408 || response.status === 429 || response.status >= 500
    };
  }

  return {
    status: "synced_private",
    provider: "cloudinary",
    asset_id: String(payload.asset_id),
    public_id: String(payload.public_id),
    resource_type: String(payload.resource_type || resourceType),
    delivery_type: deliveryType,
    version: Number(payload.version || 0) || null,
    format: String(payload.format || "") || null,
    bytes: Number(payload.bytes || 0) || null,
    quota_check: {
      plan: usage.plan,
      credits_usage_before: usage.credits_usage,
      credits_limit: usage.credits_limit,
      estimated_storage_credits: estimatedStorageCredits
    },
    synced_at: new Date().toISOString()
  };
}
