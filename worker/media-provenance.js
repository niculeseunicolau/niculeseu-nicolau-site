const encoder = new TextEncoder();

export const MEDIA_PROVENANCE_SCHEMA_VERSION = "1.0.0";
export const MEDIA_PROVENANCE_MAX_HASH_BYTES = 16 * 1024 * 1024;

function bytesOf(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  throw new Error("MEDIA_PROVENANCE_BINARY_INPUT_REQUIRED");
}

function canonicalJson(value) {
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + canonicalJson(value[key])).join(",") + "}";
  }
  const serialized = JSON.stringify(value);
  if (serialized === undefined) throw new Error("MEDIA_PROVENANCE_VALUE_NOT_SERIALIZABLE");
  return serialized;
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", bytesOf(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function createMediaProvenanceManifest({
  asset,
  bytes = null,
  storageProvider = "unknown",
  verifiedAt = new Date().toISOString()
} = {}) {
  if (!asset || !asset.id || !Number.isSafeInteger(Number(asset.size_bytes)) || Number(asset.size_bytes) < 0) {
    throw new Error("MEDIA_PROVENANCE_ASSET_INVALID");
  }
  const size = Number(asset.size_bytes);
  let assetHash = null;
  let integrity;

  if (bytes !== null && bytes !== undefined) {
    const data = bytesOf(bytes);
    if (data.byteLength !== size) throw new Error("MEDIA_PROVENANCE_SIZE_MISMATCH");
    if (size > MEDIA_PROVENANCE_MAX_HASH_BYTES) throw new Error("MEDIA_PROVENANCE_HASH_LIMIT_EXCEEDED");
    assetHash = await sha256Hex(data);
    integrity = {
      status: "verified",
      algorithm: "SHA-256",
      verified_at: String(verifiedAt)
    };
  } else {
    integrity = {
      status: "not_computed_size_limit",
      algorithm: "SHA-256",
      reason: "FILE_EXCEEDS_IN_MEMORY_HASH_LIMIT",
      maximum_hash_bytes: MEDIA_PROVENANCE_MAX_HASH_BYTES,
      verified_at: null
    };
  }

  const manifest = {
    schema_version: MEDIA_PROVENANCE_SCHEMA_VERSION,
    asset: {
      id: String(asset.id),
      kind: String(asset.kind || "unknown"),
      content_type: String(asset.content_type || "application/octet-stream"),
      size_bytes: size,
      sha256: assetHash
    },
    storage: {
      provider: String(storageProvider)
    },
    integrity
  };
  const manifestHash = await sha256Hex(encoder.encode(canonicalJson(manifest)));
  return { ...manifest, manifest_sha256: manifestHash };
}

export function canonicalizeMediaProvenance(value) {
  return canonicalJson(value);
}
