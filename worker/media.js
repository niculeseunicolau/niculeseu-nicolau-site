import { mediaStorageConfigured } from "./media-storage.js";
/**
 * Pechoty media safety boundary.
 * This module deliberately contains no provider invocation and exposes no media tool.
 * Provider calls remain blocked until account-level free-plan and overage controls are verified.
 */
export const MEDIA_MODELS = Object.freeze({
  image: "@cf/black-forest-labs/flux-1-schnell",
  transcription: "@cf/openai/whisper"
});

export const MEDIA_LIMITS = Object.freeze({
  imagePromptCharacters: 4000,
  imageBytes: 10 * 1024 * 1024,
  audioBytes: 25 * 1024 * 1024
});

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const AUDIO_TYPES = new Set(["audio/wav", "audio/mpeg", "audio/mp4", "audio/ogg", "audio/webm"]);

function truthyFlag(env, key) {
  return String(env?.[key] ?? "").trim().toLowerCase() === "true";
}

export function mediaCapabilityStatus(env = {}, kind) {
  const model = MEDIA_MODELS[kind];
  if (!model) return { enabled: false, state: "unsupported_media_kind", model: null };
  const checks = {
    workers_ai_binding: Boolean(env.AI),
    media_bucket_binding: mediaStorageConfigured(env),
    provider_free_quota: truthyFlag(env, "WORKERS_AI_FREE_QUOTA_CONFIRMED"),
    provider_billing_free: String(env.WORKERS_AI_BILLING_MODE || "") === "free",
    account_plan_free: truthyFlag(env, "WORKERS_AI_PLAN_FREE_CONFIRMED"),
    paid_overage_disabled: truthyFlag(env, "WORKERS_AI_PAID_OVERAGE_DISABLED"),
    media_quota_confirmed: truthyFlag(env, "WORKERS_AI_MEDIA_FREE_QUOTA_CONFIRMED"),
    model_quota_confirmed: truthyFlag(env, kind === "image"
      ? "WORKERS_AI_MODEL_FLUX_1_SCHNELL_FREE_CONFIRMED"
      : "WORKERS_AI_MODEL_WHISPER_FREE_CONFIRMED")
  };
  const enabled = Object.values(checks).every(Boolean);
  return {
    enabled,
    state: enabled ? "eligible_but_adapter_not_implemented" : "blocked_unverified_or_missing_configuration",
    model,
    checks,
    provider_calls_enabled: false,
    tool_exposed: false
  };
}

export function assertMediaCapabilityReady(env, kind) {
  const status = mediaCapabilityStatus(env, kind);
  // Even fully verified billing does not activate a capability without a reviewed adapter.
  throw new Error(status.enabled
    ? "MEDIA_ADAPTER_NOT_IMPLEMENTED"
    : "MEDIA_CAPABILITY_BLOCKED:" + kind + ":" + Object.entries(status.checks || {})
      .filter(([, passed]) => !passed).map(([key]) => key).join(","));
}

export function validateImagePrompt(value) {
  const prompt = String(value ?? "").trim();
  if (prompt.length < 3 || Array.from(prompt).length > MEDIA_LIMITS.imagePromptCharacters) {
    throw new Error("MEDIA_IMAGE_PROMPT_INVALID");
  }
  return prompt;
}

function bytesOf(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  throw new Error("MEDIA_BINARY_INPUT_REQUIRED");
}

function starts(bytes, signature) {
  return signature.every((byte, index) => bytes[index] === byte);
}

export function validateMediaAsset({ bytes: input, contentType, kind } = {}) {
  const bytes = bytesOf(input);
  const type = String(contentType || "").toLowerCase().split(";")[0].trim();
  const allowed = kind === "image" ? IMAGE_TYPES : kind === "audio" ? AUDIO_TYPES : null;
  const maxBytes = kind === "image" ? MEDIA_LIMITS.imageBytes : kind === "audio" ? MEDIA_LIMITS.audioBytes : 0;
  if (!allowed || !allowed.has(type)) throw new Error("MEDIA_CONTENT_TYPE_NOT_ALLOWED");
  if (!bytes.byteLength || bytes.byteLength > maxBytes) throw new Error("MEDIA_SIZE_LIMIT_EXCEEDED");

  let signatureValid = false;
  if (type === "image/png") signatureValid = starts(bytes, [137, 80, 78, 71, 13, 10, 26, 10]);
  if (type === "image/jpeg") signatureValid = starts(bytes, [255, 216, 255]);
  if (type === "image/webp") signatureValid = starts(bytes, [82, 73, 70, 70]) && starts(bytes.subarray(8), [87, 69, 66, 80]);
  if (type === "audio/wav") signatureValid = starts(bytes, [82, 73, 70, 70]) && starts(bytes.subarray(8), [87, 65, 86, 69]);
  if (type === "audio/mpeg") signatureValid = starts(bytes, [73, 68, 51]) || (bytes[0] === 255 && (bytes[1] & 224) === 224);
  if (type === "audio/ogg") signatureValid = starts(bytes, [79, 103, 103, 83]);
  if (type === "audio/webm") signatureValid = starts(bytes, [26, 69, 223, 163]);
  if (type === "audio/mp4") signatureValid = bytes.length >= 12 && starts(bytes.subarray(4), [102, 116, 121, 112]);
  if (!signatureValid) throw new Error("MEDIA_FILE_SIGNATURE_MISMATCH");

  return { bytes, content_type: type, size_bytes: bytes.byteLength, kind };
}

export async function persistMediaAsset(env, { bytes, contentType, kind, id } = {}) {
  if (!env?.MEDIA_BUCKET || typeof env.MEDIA_BUCKET.put !== "function") {
    throw new Error("MEDIA_STORAGE_NOT_CONFIGURED");
  }
  const validated = validateMediaAsset({ bytes, contentType, kind });
  const safeId = String(id || crypto.randomUUID()).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  if (!safeId) throw new Error("MEDIA_ASSET_ID_INVALID");
  const key = "media/" + kind + "/" + safeId;
  await env.MEDIA_BUCKET.put(key, validated.bytes, {
    httpMetadata: { contentType: validated.content_type, cacheControl: "private, no-store" },
    customMetadata: { kind, size_bytes: String(validated.size_bytes) }
  });
  return { stored: true, key, content_type: validated.content_type, size_bytes: validated.size_bytes };
}
