import { b2StorageUsageVerified, isBackblazeB2Active } from "./media-storage.js";
const on=value=>String(value??"").trim().toLowerCase()==="true";

/**
 * Pechoty media safety boundary.
 * Audio transcription uses Gemini 3.5 Flash-Lite only after explicit free-tier,
 * data-policy, overage and private-storage gates pass.
 * Image/video generation remains disabled until a genuinely free provider exists.
 */
export const MEDIA_MODELS = Object.freeze({
  image: null,
  vision: "glm-4.6v-flash",
  transcription: "gemini-3.5-flash-lite",
  synthesis: "gemini-3.8-flash-lite-tts"
});

export const MEDIA_LIMITS = Object.freeze({
  imagePromptCharacters: 4000,
  imageBytes: 10 * 1024 * 1024,
  audioBytes: 25 * 1024 * 1024,
  transcriptionBytes: 14 * 1024 * 1024,
  synthesisTextCharacters: 4000,
  audioOutputBytes: 14 * 1024 * 1024
});

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const AUDIO_TYPES = new Set(["audio/wav", "audio/x-wav", "audio/mpeg", "audio/mp4", "audio/aac", "audio/ogg", "audio/webm", "audio/flac"]);

export function mediaCapabilityStatus(env = {}, kind) {
  if (!Object.prototype.hasOwnProperty.call(MEDIA_MODELS, kind)) {
    return { enabled: false, state: "unsupported_media_kind", model: null };
  }
  if (kind === "vision") {
    const checks = {
      provider_credential_configured: Boolean(env.ZAI_API_KEY),
      free_quota_confirmed: on(env.ZAI_FREE_QUOTA_CONFIRMED),
      billing_mode_free: env.ZAI_BILLING_MODE === "free",
      paid_overage_disabled: on(env.ZAI_PAID_OVERAGE_DISABLED),
      model_free_quota_confirmed: on(env.ZAI_MODEL_GLM_46V_FLASH_FREE_CONFIRMED),
      data_policy_accepted: on(env.ZAI_FREE_TIER_DATA_POLICY_ACCEPTED)
    };
    const enabled = Object.values(checks).every(Boolean);
    return {
      enabled,
      state: enabled ? "ready" : !checks.data_policy_accepted ? "blocked_data_policy" : "blocked_free_tier_policy",
      provider: "zai",
      model: MEDIA_MODELS.vision,
      checks,
      provider_calls_enabled: enabled,
      tool_exposed: enabled
    };
  }
  if (kind === "synthesis") {
    const checks = {
      media_storage_free_tier_configured: isBackblazeB2Active(env),
      media_storage_usage_verified: b2StorageUsageVerified(env),
      provider_credential_configured: Boolean(env.GEMINI_API_KEY),
      free_quota_confirmed: on(env.GEMINI_FREE_QUOTA_CONFIRMED),
      billing_mode_free: env.GEMINI_BILLING_MODE === "free",
      paid_overage_disabled: on(env.GEMINI_PAID_OVERAGE_DISABLED),
      free_tier_data_policy_accepted: on(env.GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED),
      model_free_quota_confirmed: on(env.GEMINI_MODEL_GEMINI_38_FLASH_LITE_TTS_FREE_CONFIRMED),
      synthesis_free_quota_confirmed: on(env.GEMINI_TTS_FREE_QUOTA_CONFIRMED),
      synthesis_billing_mode_free: env.GEMINI_TTS_BILLING_MODE === "free",
      synthesis_paid_overage_disabled: on(env.GEMINI_TTS_PAID_OVERAGE_DISABLED)
    };
    const enabled = Object.values(checks).every(Boolean);
    return {
      enabled,
      state: enabled ? "ready" : !checks.media_storage_usage_verified ? "blocked_storage_usage_unverified" : "blocked_free_tier_policy",
      provider: "gemini",
      model: MEDIA_MODELS.synthesis,
      checks,
      provider_calls_enabled: enabled,
      tool_exposed: enabled
    };
  }
  if (kind === "transcription") {
    const checks = {
      media_storage_free_tier_configured: isBackblazeB2Active(env),
      provider_credential_configured: Boolean(env.GEMINI_API_KEY),
      free_quota_confirmed: on(env.GEMINI_FREE_QUOTA_CONFIRMED),
      billing_mode_free: env.GEMINI_BILLING_MODE === "free",
      paid_overage_disabled: on(env.GEMINI_PAID_OVERAGE_DISABLED),
      free_tier_data_policy_accepted: on(env.GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED),
      model_free_quota_confirmed: on(env.GEMINI_MODEL_GEMINI_35_FLASH_LITE_FREE_CONFIRMED),
      transcription_free_quota_confirmed: on(env.GEMINI_TRANSCRIPTION_FREE_QUOTA_CONFIRMED)
    };
    const enabled = Object.values(checks).every(Boolean);
    return {
      enabled,
      state: enabled ? "ready" : "blocked_free_tier_policy",
      provider: "gemini",
      model: MEDIA_MODELS.transcription,
      checks,
      provider_calls_enabled: enabled,
      tool_exposed: enabled
    };
  }

  return {
    enabled: false,
    state: "blocked_no_free_generation_provider",
    provider: "not_configured",
    model: null,
    checks: { provider_adapter_implemented: false, free_generation_quota_confirmed: false },
    provider_calls_enabled: false,
    tool_exposed: false
  };
}

export function assertMediaCapabilityReady(env, kind) {
  const status = mediaCapabilityStatus(env, kind);
  if (!status.enabled) {
    throw new Error("MEDIA_CAPABILITY_BLOCKED:" + kind + ":" + Object.entries(status.checks || {})
      .filter(([, passed]) => !passed).map(([key]) => key).join(","));
  }
  return status;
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
  if (type === "audio/wav" || type === "audio/x-wav") signatureValid = starts(bytes, [82, 73, 70, 70]) && starts(bytes.subarray(8), [87, 65, 86, 69]);
  if (type === "audio/mpeg") signatureValid = starts(bytes, [73, 68, 51]) || (bytes[0] === 255 && (bytes[1] & 224) === 224);
  if (type === "audio/ogg") signatureValid = starts(bytes, [79, 103, 103, 83]);
  if (type === "audio/webm") signatureValid = starts(bytes, [26, 69, 223, 163]);
  if (type === "audio/mp4") signatureValid = bytes.length >= 12 && starts(bytes.subarray(4), [102, 116, 121, 112]);
  if (type === "audio/aac") signatureValid = bytes.length >= 2 && bytes[0] === 255 && (bytes[1] & 240) === 240;
  if (type === "audio/flac") signatureValid = starts(bytes, [102, 76, 97, 67]);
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
