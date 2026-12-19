const API_BASE = "https://nanobanana.io/api/v1";
const MODEL = "nano-banana-2";
const ASPECT_RATIOS = new Set(["auto","1:1","2:3","3:2","3:4","4:3","4:5","5:4","9:16","16:9","21:9","1:4","4:1","1:8","8:1"]);
const RESOLUTION_CREDITS = Object.freeze({ "1k": 10, "2k": 15, "4k": 20 });

function flag(value) {
  return String(value || "").trim().toLowerCase() === "true";
}

export function nanoBananaReadiness(env = {}) {
  const apiKeyConfigured = Boolean(String(env.NANOBANANA_API_KEY || "").trim());
  const freeCreditsConfirmed = flag(env.NANOBANANA_FREE_CREDITS_CONFIRMED);
  const paidOverageDisabled = flag(env.NANOBANANA_PAID_OVERAGE_DISABLED);
  const imageEnabled = flag(env.NANOBANANA_IMAGE_ENABLED);
  const executionApproved = flag(env.NANOBANANA_EXECUTION_APPROVED);
  const ready = apiKeyConfigured && freeCreditsConfirmed && paidOverageDisabled && imageEnabled && executionApproved;
  return {
    provider: "nano_banana",
    model: MODEL,
    adapter_implemented: true,
    api_key_configured: apiKeyConfigured,
    free_credits_confirmed: freeCreditsConfirmed,
    paid_overage_disabled: paidOverageDisabled,
    image_enabled: imageEnabled,
    execution_approved: executionApproved,
    ready,
    provider_calls_enabled: false,
    reason: !apiKeyConfigured ? "NANOBANANA_API_KEY_MISSING"
      : !freeCreditsConfirmed ? "NANOBANANA_FREE_CREDITS_NOT_CONFIRMED"
      : !paidOverageDisabled ? "NANOBANANA_PAID_OVERAGE_NOT_DISABLED"
      : !imageEnabled ? "NANOBANANA_IMAGE_FEATURE_DISABLED"
      : !executionApproved ? "NANOBANANA_EXECUTION_APPROVAL_REQUIRED"
      : "NANOBANANA_EXECUTION_ROUTE_NOT_ENABLED"
  };
}

export function estimateNanoBananaCredits(input = {}) {
  const resolution = String(input.resolution || "1k").toLowerCase();
  if (!Object.hasOwn(RESOLUTION_CREDITS, resolution)) throw new Error("NANOBANANA_RESOLUTION_INVALID");
  return RESOLUTION_CREDITS[resolution];
}

export function normalizeNanoBananaImageInput(input = {}) {
  const prompt = String(input.prompt || "").trim();
  if (!prompt || prompt.length > 5000) throw new Error("NANOBANANA_PROMPT_INVALID");
  const aspectRatio = String(input.aspect_ratio || "1:1").trim();
  if (!ASPECT_RATIOS.has(aspectRatio)) throw new Error("NANOBANANA_ASPECT_RATIO_INVALID");
  const resolution = String(input.resolution || "1k").toLowerCase();
  if (!Object.hasOwn(RESOLUTION_CREDITS, resolution)) throw new Error("NANOBANANA_RESOLUTION_INVALID");
  const images = input.images == null ? [] : input.images;
  if (!Array.isArray(images) || images.length > 14) throw new Error("NANOBANANA_REFERENCE_IMAGES_INVALID");
  const normalizedImages = images.map(value => {
    let url;
    try { url = new URL(String(value)); } catch { throw new Error("NANOBANANA_REFERENCE_IMAGE_URL_INVALID"); }
    if (url.protocol !== "https:" || url.username || url.password || url.port || !url.hostname || url.hostname === "localhost" || url.hostname.endsWith(".local") || /^\\[?[0-9a-f:.]+\\]?$/i.test(url.hostname)) {
      throw new Error("NANOBANANA_REFERENCE_IMAGE_URL_INVALID");
    }
    return url.toString();
  });
  return {
    prompt,
    aspect_ratio: aspectRatio,
    resolution,
    ...(normalizedImages.length ? { images: normalizedImages } : {})
  };
}

async function providerRequest(env, path, payload, fetchImpl) {
  const readiness = nanoBananaReadiness(env);
  if (!readiness.ready) throw new Error(readiness.reason);
  if (!flag(env.NANOBANANA_EXECUTION_APPROVED)) throw new Error("NANOBANANA_EXECUTION_APPROVAL_REQUIRED");
  const response = await fetchImpl(API_BASE + path, {
    method: "POST",
    redirect: "error",
    headers: {
      Authorization: "Bearer " + String(env.NANOBANANA_API_KEY),
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
  const raw = await response.text();
  let parsed;
  try { parsed = JSON.parse(raw); } catch { throw new Error("NANOBANANA_RESPONSE_INVALID_JSON"); }
  if (!response.ok) throw new Error("NANOBANANA_HTTP_" + response.status);
  if (!parsed || typeof parsed !== "object" || !parsed.data || typeof parsed.data !== "object") {
    throw new Error("NANOBANANA_RESPONSE_SCHEMA_INVALID");
  }
  return parsed.data;
}

/**
 * Creates one asynchronous image task. This function is deliberately not
 * called by the media queue until a founder-approved execution route exists.
 */
export async function createNanoBananaImageTask(env, input, options = {}) {
  const normalized = normalizeNanoBananaImageInput(input);
  const data = await providerRequest(env, "/create", {
    model: MODEL,
    input: normalized
  }, options.fetchImpl || fetch);
  const taskId = String(data.task_id || "").trim();
  if (!taskId || taskId.length > 160) throw new Error("NANOBANANA_TASK_ID_MISSING");
  const credits = Number(data.credits);
  if (!Number.isSafeInteger(credits) || credits < 0) throw new Error("NANOBANANA_CREDITS_RESPONSE_INVALID");
  return {
    task_id: taskId,
    model: String(data.model || MODEL),
    status: String(data.status || "processing"),
    credits,
    estimated_credits: estimateNanoBananaCredits(normalized)
  };
}

/** Checks an existing task without creating or charging for a new generation. */
export async function checkNanoBananaImageTask(env, taskId, options = {}) {
  const id = String(taskId || "").trim();
  if (!id || id.length > 160) throw new Error("NANOBANANA_TASK_ID_INVALID");
  const data = await providerRequest(env, "/check", { task_id: id }, options.fetchImpl || fetch);
  const returnedId = String(data.id || "").trim();
  if (!returnedId || returnedId !== id) throw new Error("NANOBANANA_TASK_ID_MISMATCH");
  const status = String(data.status || "").toLowerCase();
  if (!["processing","completed","failed"].includes(status)) throw new Error("NANOBANANA_TASK_STATUS_INVALID");
  const results = data.data?.results;
  const urls = status === "completed" && Array.isArray(results) ? results.map(value => {
    let url;
    try { url = new URL(String(value)); } catch { throw new Error("NANOBANANA_RESULT_URL_INVALID"); }
    if (url.protocol !== "https:" || url.username || url.password || url.port) throw new Error("NANOBANANA_RESULT_URL_INVALID");
    return url.toString();
  }) : [];
  if (status === "completed" && urls.length === 0) throw new Error("NANOBANANA_RESULT_MISSING");
  return {
    task_id: returnedId,
    model: String(data.model || MODEL),
    status,
    results: urls,
    failed_reason: status === "failed" ? String(data.failed_reason || "NANOBANANA_TASK_FAILED").slice(0, 500) : null,
    processing_time: Number.isFinite(Number(data.data?.processing_time)) ? Number(data.data.processing_time) : null
  };
}

export const NANO_BANANA_MODEL = MODEL;
export const NANO_BANANA_CREDIT_RATES = RESOLUTION_CREDITS;
