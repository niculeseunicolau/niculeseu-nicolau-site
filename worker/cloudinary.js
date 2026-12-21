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

/**
 * Copies an already-verified private B2 object into Cloudinary using an
 * authenticated delivery type. The original remains in B2 and no public
 * delivery URL is created or returned.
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
    synced_at: new Date().toISOString()
  };
}
