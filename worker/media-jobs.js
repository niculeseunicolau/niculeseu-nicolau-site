import { summarizeOperationalError } from "./operational-errors.js";
import { nanoBananaReadiness } from "./nano-banana.js";
import { handleNanoBananaJobRequest } from "./nano-banana-jobs.js";

const OPERATIONS = new Set(["image_generation","video_generation","voice_generation","transcription","quality_validation"]);
const PROVIDERS = new Set(["gemini","zai","openrouter","nano_banana"]);
const MAX_INPUT_BYTES = 30000;

function response(json, data, status = 200) {
  return json(data, status);
}

function stableJson(value) {
  if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + stableJson(value[key])).join(",") + "}";
  return JSON.stringify(value);
}

async function hashRequest(value) {
  const bytes = new TextEncoder().encode(stableJson(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * General-purpose media gate. It never authorizes provider execution.
 * Nano Banana uses a separate route with per-job founder approval and
 * independent readiness, credit and output-storage checks.
 */
function flagOn(value) {
  return String(value || "").trim().toLowerCase() === "true";
}

function readOpenRouterMediaPolicy(env) {
  try {
    const value = JSON.parse(String(env.OPENROUTER_POLICY_JSON || "{}"));
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

export function mediaProviderGate(env = {}, operation, provider, model) {
  if (!OPERATIONS.has(operation)) return { enabled: false, reason: "MEDIA_OPERATION_UNSUPPORTED", provider_calls_enabled: false };
  if (provider === "nano_banana") {
    const apiKeyConfigured = Boolean(env.NANOBANANA_API_KEY);
    const freeCreditsConfirmed = flagOn(env.NANOBANANA_FREE_CREDITS_CONFIRMED);
    const paidOverageDisabled = flagOn(env.NANOBANANA_PAID_OVERAGE_DISABLED);
    const imageEnabled = flagOn(env.NANOBANANA_IMAGE_ENABLED);
    const executionApproved = flagOn(env.NANOBANANA_EXECUTION_APPROVED);
    const validOperation = operation === "image_generation";
    const validModel = model === "nano-banana-2";
    return {
      enabled: false,
      state: "blocked",
      reason: !validOperation ? "NANOBANANA_IMAGE_OPERATION_ONLY"
        : !validModel ? "NANOBANANA_MODEL_UNSUPPORTED"
        : !apiKeyConfigured ? "NANOBANANA_API_KEY_MISSING"
        : !freeCreditsConfirmed ? "NANOBANANA_FREE_CREDITS_NOT_CONFIRMED"
        : !paidOverageDisabled ? "NANOBANANA_PAID_OVERAGE_NOT_DISABLED"
        : !imageEnabled ? "NANOBANANA_IMAGE_FEATURE_DISABLED"
        : !executionApproved ? "NANOBANANA_EXECUTION_APPROVAL_REQUIRED"
        : "NANOBANANA_EXECUTION_ROUTE_NOT_ENABLED",
      provider,
      model,
      adapter_implemented: true,
      account_key_configured: apiKeyConfigured,
      free_quota_or_paid_access_confirmed: freeCreditsConfirmed,
      paid_overage_disabled: paidOverageDisabled,
      provider_calls_enabled: false
    };
  }
  if (!PROVIDERS.has(provider) || !String(model || "").trim()) return { enabled: false, reason: "MEDIA_PROVIDER_OR_MODEL_INVALID", provider_calls_enabled: false };

  let accountKeyConfigured = false;
  let billingModeFree = false;
  let freeQuotaConfirmed = false;
  let paidOverageDisabled = false;
  let dataPolicyAccepted = false;
  let operationQuotaConfirmed = true;

  if (provider === "gemini") {
    accountKeyConfigured = Boolean(env.GEMINI_API_KEY);
    billingModeFree = String(env.GEMINI_BILLING_MODE || "").toLowerCase() === "free";
    freeQuotaConfirmed = flagOn(env.GEMINI_FREE_QUOTA_CONFIRMED);
    paidOverageDisabled = flagOn(env.GEMINI_PAID_OVERAGE_DISABLED);
    dataPolicyAccepted = flagOn(env.GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED);
    const operationQuotaFlag = operation === "image_generation" ? "GEMINI_IMAGE_FREE_QUOTA_CONFIRMED"
      : operation === "video_generation" ? "GEMINI_VIDEO_PAID_ACCESS_CONFIRMED"
      : operation === "voice_generation" ? "GEMINI_TTS_FREE_QUOTA_CONFIRMED"
      : operation === "transcription" ? "GEMINI_TRANSCRIPTION_FREE_QUOTA_CONFIRMED" : "";
    operationQuotaConfirmed = !operationQuotaFlag || flagOn(env[operationQuotaFlag]);
  } else if (provider === "zai") {
    accountKeyConfigured = Boolean(env.ZAI_API_KEY);
    billingModeFree = String(env.ZAI_BILLING_MODE || "").toLowerCase() === "free";
    freeQuotaConfirmed = flagOn(env.ZAI_FREE_QUOTA_CONFIRMED);
    paidOverageDisabled = flagOn(env.ZAI_PAID_OVERAGE_DISABLED);
    dataPolicyAccepted = flagOn(env.ZAI_FREE_TIER_DATA_POLICY_ACCEPTED);
  } else {
    const policy = readOpenRouterMediaPolicy(env);
    accountKeyConfigured = Boolean(env.OPENROUTER_API_KEY);
    billingModeFree = policy.billing_mode === "free";
    freeQuotaConfirmed = policy.free_quota_confirmed === true;
    paidOverageDisabled = policy.paid_overage_disabled === true;
    // OpenRouter media jobs have no approved data-scope mapping yet.
    dataPolicyAccepted = false;
  }

  const reason = !accountKeyConfigured ? provider.toUpperCase() + "_API_KEY_MISSING"
    : !billingModeFree || !freeQuotaConfirmed ? provider.toUpperCase() + "_FREE_QUOTA_NOT_CONFIRMED"
    : !paidOverageDisabled ? provider.toUpperCase() + "_PAID_OVERAGE_NOT_DISABLED"
    : !dataPolicyAccepted ? provider.toUpperCase() + "_DATA_POLICY_NOT_ACCEPTED"
    : !operationQuotaConfirmed ? "GEMINI_OPERATION_FREE_QUOTA_NOT_CONFIRMED"
    : "MEDIA_PROVIDER_ADAPTER_NOT_IMPLEMENTED";

  return {
    enabled: false,
    state: "blocked",
    reason,
    provider,
    model,
    adapter_implemented: false,
    account_key_configured: accountKeyConfigured,
    billing_mode_free: billingModeFree,
    free_quota_or_paid_access_confirmed: freeQuotaConfirmed,
    paid_overage_disabled: paidOverageDisabled,
    data_policy_accepted: dataPolicyAccepted,
    operation_free_quota_confirmed: operationQuotaConfirmed,
    provider_calls_enabled: false
  };
}

function containsCredentialField(value, depth = 0) {
  if (depth > 8) return true;
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).some(([key, item]) =>
    /(?:api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret|authorization|credential)/i.test(key)
    || containsCredentialField(item, depth + 1)
  );
}

export function normalizeMediaJobRequest(body = {}) {
  const operation = String(body.operation || "").trim();
  const agentCode = String(body.agent_code || "").trim().toUpperCase();
  const stepKey = String(body.step_key || "").trim();
  const provider = String(body.provider || "").trim().toLowerCase();
  const model = String(body.model_id || "").trim();
  const idempotencyKey = String(body.idempotency_key || "").trim();
  const input = body.input && typeof body.input === "object" && !Array.isArray(body.input) ? body.input : {};
  const inputJson = JSON.stringify(input);
  if (containsCredentialField(input)) throw new Error("MEDIA_JOB_INPUT_MUST_NOT_CONTAIN_CREDENTIALS");
  const estimate = body.estimated_cost_micros == null ? null : Number(body.estimated_cost_micros);
  const maxAttempts = body.max_attempts == null ? 3 : Number(body.max_attempts);
  const currency = String(body.currency || "USD").trim().toUpperCase();
  if (!OPERATIONS.has(operation)) throw new Error("MEDIA_JOB_OPERATION_INVALID");
  if (!/^[A-Z0-9_-]{2,48}$/.test(agentCode)) throw new Error("MEDIA_JOB_AGENT_INVALID");
  if (!/^[a-z0-9_-]{2,64}$/i.test(stepKey)) throw new Error("MEDIA_JOB_STEP_INVALID");
  if (!PROVIDERS.has(provider) || model.length < 2 || model.length > 120) throw new Error("MEDIA_JOB_PROVIDER_OR_MODEL_INVALID");
  if (!/^[A-Za-z0-9._:-]{8,120}$/.test(idempotencyKey)) throw new Error("MEDIA_JOB_IDEMPOTENCY_KEY_REQUIRED");
  if (inputJson.length > MAX_INPUT_BYTES) throw new Error("MEDIA_JOB_INPUT_TOO_LARGE");
  if (estimate !== null && (!Number.isSafeInteger(estimate) || estimate < 0)) throw new Error("MEDIA_JOB_COST_ESTIMATE_INVALID");
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 5) throw new Error("MEDIA_JOB_MAX_ATTEMPTS_INVALID");
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("MEDIA_JOB_CURRENCY_INVALID");
  for (const key of ["project_id","task_id","asset_id","parent_job_id"]) {
    if (body[key] != null && String(body[key]).length > 128) throw new Error("MEDIA_JOB_" + key.toUpperCase() + "_INVALID");
  }
  return { operation, agentCode, stepKey, provider, model, idempotencyKey, input, inputJson, estimate, maxAttempts, currency };
}

export async function createMediaGenerationJob(env, body, requestedBy) {
  const input = normalizeMediaJobRequest(body);
  const agent = await env.DB.prepare("SELECT id FROM agents WHERE code=? AND status='active'").bind(input.agentCode).first();
  if (!agent) throw new Error("MEDIA_JOB_AGENT_NOT_ACTIVE");
  const request = {
    project_id: body.project_id == null ? null : String(body.project_id),
    parent_job_id: body.parent_job_id == null ? null : String(body.parent_job_id),
    task_id: body.task_id == null ? null : String(body.task_id),
    asset_id: body.asset_id == null ? null : String(body.asset_id),
    agent_code: input.agentCode,
    operation: input.operation,
    step_key: input.stepKey,
    provider: input.provider,
    model_id: input.model,
    input: input.input,
    estimated_cost_micros: input.estimate,
    currency: input.currency,
    max_attempts: input.maxAttempts
  };
  const requestHash = await hashRequest(request);
  const existing = await env.DB.prepare("SELECT id,request_hash,status,blocked_reason FROM media_generation_jobs WHERE idempotency_key=?").bind(input.idempotencyKey).first();
  if (existing) {
    if (existing.request_hash !== requestHash) throw new Error("MEDIA_JOB_IDEMPOTENCY_CONFLICT");
    return { id: existing.id, status: existing.status, blocked_reason: existing.blocked_reason, reused: true, provider_calls_enabled: false };
  }
  const gate = mediaProviderGate(env, input.operation, input.provider, input.model);
  const nanoReadiness = input.provider === "nano_banana" ? nanoBananaReadiness(env) : null;
  const initialStatus = nanoReadiness?.ready ? "awaiting_approval" : "blocked";
  const initialBlockedReason = nanoReadiness?.ready ? null : gate.reason;
  const id = crypto.randomUUID();
  try {
    await env.DB.prepare(
      "INSERT INTO media_generation_jobs(id,project_id,parent_job_id,task_id,asset_id,agent_code,operation,step_key,provider,model_id,status,attempt_count,max_attempts,idempotency_key,request_hash,input_json,estimated_cost_micros,currency,blocked_reason,requested_by,retention_expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,?,?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now','+30 days'))"
    ).bind(id,request.project_id,request.parent_job_id,request.task_id,request.asset_id,input.agentCode,input.operation,input.stepKey,input.provider,input.model,initialStatus,input.maxAttempts,input.idempotencyKey,requestHash,input.inputJson,input.estimate,input.currency,initialBlockedReason,String(requestedBy)).run();
  } catch (error) {
    // A concurrent request may win the unique idempotency key after our first read.
    const concurrent = await env.DB.prepare("SELECT id,request_hash,status,blocked_reason FROM media_generation_jobs WHERE idempotency_key=?").bind(input.idempotencyKey).first().catch(() => null);
    if (!concurrent) throw error;
    if (concurrent.request_hash !== requestHash) throw new Error("MEDIA_JOB_IDEMPOTENCY_CONFLICT");
    return { id: concurrent.id, status: concurrent.status, blocked_reason: concurrent.blocked_reason, reused: true, provider_calls_enabled: false };
  }
  return { id, status: initialStatus, blocked_reason: initialBlockedReason, approval_required: initialStatus === "awaiting_approval", provider: input.provider, model: input.model, operation: input.operation, provider_calls_enabled: false, reused: false };
}

export async function handleMediaJobsRequest({ env, request, url, session, json, logSecurity }) {
  const base = "/api/admin/media-jobs";
  const path = url.pathname;
  const cancelMatch = path.match(/^\/api\/admin\/media-jobs\/([0-9a-f-]{36})\/cancel$/i);
  const nanoResponse = await handleNanoBananaJobRequest({ env, request, url, session, json, logSecurity });
  if (nanoResponse) return nanoResponse;
  if (path !== base && !cancelMatch) return null;
  if (!session || session.role !== "founder" || !session.actor_id) return response(json, { error: "FOUNDER_SESSION_REQUIRED" }, 403);

  if (path === base && request.method === "GET") {
    const assetId = String(url.searchParams.get("asset_id") || "").trim();
    const projectId = String(url.searchParams.get("project_id") || "").trim();
    const status = String(url.searchParams.get("status") || "").trim();
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 50) || 50));
    const where = [], params = [];
    if (assetId) { where.push("asset_id=?"); params.push(assetId); }
    if (projectId) { where.push("project_id=?"); params.push(projectId); }
    if (status) { where.push("status=?"); params.push(status); }
    const sql = "SELECT id,project_id,parent_job_id,task_id,asset_id,output_asset_id,agent_code,operation,step_key,provider,model_id,provider_operation_id,object_key,status,attempt_count,max_attempts,estimated_cost_micros,actual_cost_micros,currency,approval_required,approved_by,approved_at,blocked_reason,error_code,error_text,version,retention_expires_at,created_at,updated_at,started_at,finished_at FROM media_generation_jobs" + (where.length ? " WHERE " + where.join(" AND ") : "") + " ORDER BY created_at DESC LIMIT ?";
    const rows = await env.DB.prepare(sql).bind(...params, limit).all();
    return response(json, { jobs: rows.results || [], provider_calls_enabled: false, retention_days: 30 });
  }

  if (path === base && request.method === "POST") {
    let body;
    try { body = await request.json(); } catch { return response(json, { error: "INVALID_JSON" }, 400); }
    try {
      const result = await createMediaGenerationJob(env, body, session.actor_id);
      await logSecurity(env, { type: "media.job_created", actor_type: "founder", actor_id: session.actor_id, role: session.role, outcome: "success", resource_type: "media_generation_job", resource_id: result.id, metadata: { operation: body.operation, provider: body.provider, model: body.model_id, status: result.status, reused: result.reused } });
      return response(json, result, result.reused ? 200 : 201);
    } catch (error) {
      const rawMessage = String(error?.message || error);
      const message = summarizeOperationalError(error);
      const status = rawMessage === "MEDIA_JOB_AGENT_NOT_ACTIVE" ? 422 : rawMessage === "MEDIA_JOB_IDEMPOTENCY_CONFLICT" ? 409 : 422;
      return response(json, { error: message }, status);
    }
  }

  if (cancelMatch && request.method === "POST") {
    const id = cancelMatch[1];
    const changed = await env.DB.prepare(
      "UPDATE media_generation_jobs SET status='cancelled',finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),lease_owner=NULL,lease_expires_at=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),version=version+1 WHERE id=? AND status IN ('queued','blocked','failed','awaiting_approval')"
    ).bind(id).run();
    if (Number(changed.meta?.changes || 0) !== 1) return response(json, { error: "MEDIA_JOB_NOT_CANCELLABLE" }, 409);
    await logSecurity(env, { type: "media.job_cancelled", actor_type: "founder", actor_id: session.actor_id, role: session.role, outcome: "success", resource_type: "media_generation_job", resource_id: id });
    return response(json, { id, status: "cancelled" });
  }

  return response(json, { error: "METHOD_NOT_ALLOWED" }, 405);
}
