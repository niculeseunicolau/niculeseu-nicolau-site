import { summarizeOperationalError } from "./operational-errors.js";
import { checkNanoBananaImageTask, createNanoBananaImageTask, nanoBananaReadiness } from "./nano-banana.js";
import { resolveMediaBucket, checkB2StorageHeadroom } from "./media-storage.js";
import { validateMediaAsset } from "./media.js";
import { createMediaProvenanceManifest } from "./media-provenance.js";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const reply = (json, data, status = 200) => json(data, status);
const parse = (value, fallback = {}) => { try { return JSON.parse(value || ""); } catch { return fallback; } };

function safeHostList(env) {
  return String(env.NANOBANANA_OUTPUT_HOSTS || "")
    .split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
}

export function validateNanoBananaOutputUrl(value, env = {}) {
  let url;
  try { url = new URL(String(value)); } catch { throw new Error("NANOBANANA_RESULT_URL_INVALID"); }
  const host = url.hostname.toLowerCase();
  const allowed = safeHostList(env);
  if (
    url.protocol !== "https:" || url.username || url.password || url.port ||
    url.hash || !host || !allowed.includes(host) ||
    host === "localhost" || host.endsWith(".local") ||
    /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) ||
    host.includes(":")
  ) {
    const error = new Error("NANOBANANA_RESULT_HOST_NOT_ALLOWED");
    error.output_host = host;
    throw error;
  }
  return url;
}

async function readBounded(response, maxBytes) {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new Error("NANOBANANA_RESULT_TOO_LARGE");
  if (!response.body) throw new Error("NANOBANANA_RESULT_BODY_MISSING");
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel("image size limit exceeded").catch(() => {});
        throw new Error("NANOBANANA_RESULT_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

async function sha256(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function storeGeneratedImage({ env, session, job, resultUrl, credits, logSecurity, fetchImpl }) {
  const url = validateNanoBananaOutputUrl(resultUrl, env);
  const bucket = resolveMediaBucket(env);
  if (!bucket || typeof bucket.put !== "function" || typeof bucket.get !== "function" || typeof bucket.delete !== "function") {
    throw new Error("MEDIA_STORAGE_NOT_CONFIGURED");
  }
  const capacity = await checkB2StorageHeadroom(env, env.DB, MAX_IMAGE_BYTES);
  if (!capacity.allowed) throw new Error(capacity.reason || "B2_FREE_STORAGE_GUARD_LIMIT_REACHED");

  const downloaded = await (fetchImpl || fetch)(url.toString(), {
    method: "GET",
    redirect: "error",
    headers: { Accept: "image/png,image/jpeg,image/webp" }
  });
  if (!downloaded.ok) throw new Error("NANOBANANA_RESULT_DOWNLOAD_HTTP_" + downloaded.status);
  const contentType = String(downloaded.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!IMAGE_TYPES.has(contentType)) throw new Error("NANOBANANA_RESULT_CONTENT_TYPE_INVALID");
  const bytes = await readBounded(downloaded, MAX_IMAGE_BYTES);
  const validated = validateMediaAsset({ bytes, contentType, kind: "image" });
  const digest = await sha256(validated.bytes);
  const assetId = crypto.randomUUID();
  const objectKey = "library/image/" + assetId + "/generated." + (contentType === "image/jpeg" ? "jpg" : contentType === "image/webp" ? "webp" : "png");
  const ownerId = String(session.actor_id);
  const idempotencyKey = "nano-banana:" + job.id;
  const existing = await env.DB.prepare(
    "SELECT id,status,sha256 FROM media_library_assets WHERE owner_id=? AND idempotency_key=?"
  ).bind(ownerId, idempotencyKey).first();
  if (existing) {
    if (existing.status === "stored" && existing.sha256 === digest) {
      return { id: existing.id, status: "stored", content_type: contentType, size_bytes: validated.size_bytes, sha256: digest, reused: true };
    }
    throw new Error("NANOBANANA_OUTPUT_IDEMPOTENCY_CONFLICT");
  }

  const provenance = await createMediaProvenanceManifest({
    asset: { id: assetId, kind: "image", content_type: contentType, size_bytes: validated.size_bytes },
    bytes: validated.bytes,
    storageProvider: env.MEDIA_BUCKET ? "cloudflare_r2" : "backblaze_b2",
    verifiedAt: new Date().toISOString()
  });
  const metadata = {
    origin: "generated",
    provider: "nano_banana",
    model: "nano-banana-2",
    media_job_id: job.id,
    provider_operation_id: job.provider_operation_id,
    credits_charged: Number.isSafeInteger(Number(credits)) ? Number(credits) : null,
    provenance
  };

  await bucket.put(objectKey, validated.bytes, {
    httpMetadata: { contentType, cacheControl: "private, no-store" },
    customMetadata: { owner_id: ownerId, asset_id: assetId, kind: "image", sha256: digest, provider: "nano_banana" }
  });
  try {
    const readback = await bucket.get(objectKey);
    if (!readback) throw new Error("NANOBANANA_OUTPUT_READBACK_MISSING");
    const storedBytes = new Uint8Array(await readback.arrayBuffer());
    if (storedBytes.byteLength !== validated.size_bytes || await sha256(storedBytes) !== digest) {
      throw new Error("NANOBANANA_OUTPUT_READBACK_MISMATCH");
    }
    await env.DB.prepare(
      "INSERT INTO media_library_assets(id,owner_id,kind,object_key,content_type,original_filename,size_bytes,sha256,idempotency_key,status,metadata_json,is_derived) VALUES(?,?,'image',?,?,?,?,?,?,'stored',?,0)"
    ).bind(assetId, ownerId, objectKey, contentType, "nano-banana-" + job.id + (contentType === "image/jpeg" ? ".jpg" : contentType === "image/webp" ? ".webp" : ".png"), validated.size_bytes, digest, idempotencyKey, JSON.stringify(metadata)).run();
  } catch (error) {
    await bucket.delete(objectKey).catch(() => {});
    throw error;
  }

  try {
    await logSecurity(env, {
      type: "media.asset_generated",
      actor_type: "founder",
      actor_id: ownerId,
      role: session.role,
      outcome: "success",
      resource_type: "media_library_asset",
      resource_id: assetId,
      metadata: { provider: "nano_banana", model: "nano-banana-2", media_job_id: job.id, size_bytes: validated.size_bytes, content_type: contentType, sha256: digest }
    });
  } catch {
    await env.DB.prepare(
      "UPDATE media_library_assets SET status='quarantined',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND owner_id=? AND status='stored'"
    ).bind(assetId, ownerId).run().catch(() => {});
    throw new Error("MEDIA_AUDIT_PERSISTENCE_FAILED");
  }
  return { id: assetId, status: "stored", content_type: contentType, size_bytes: validated.size_bytes, sha256: digest, reused: false };
}

async function markJobError(env, id, code, detail) {
  await env.DB.prepare(
    "UPDATE media_generation_jobs SET error_code=?,error_text=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),version=version+1 WHERE id=?"
  ).bind(String(code).slice(0, 120), summarizeOperationalError(detail || code).slice(0, 500), id).run();
}

export async function handleNanoBananaJobRequest({ env, request, url, session, json, logSecurity, fetchImpl }) {
  const match = url.pathname.match(/^\/api\/admin\/media-jobs\/([0-9a-f-]{36})\/(approve|check)$/i);
  if (!match) return null;
  if (!session || session.role !== "founder" || !session.actor_id) return reply(json, { error: "FOUNDER_SESSION_REQUIRED" }, 403);
  if (request.method !== "POST") return reply(json, { error: "METHOD_NOT_ALLOWED" }, 405);
  const [, id, action] = match;
  const job = await env.DB.prepare(
    "SELECT id,requested_by,agent_code,operation,provider,model_id,provider_operation_id,status,input_json,result_json,metadata_json,approval_required,approved_by,approved_at,retention_expires_at FROM media_generation_jobs WHERE id=?"
  ).bind(id).first();
  if (!job) return reply(json, { error: "MEDIA_JOB_NOT_FOUND" }, 404);
  if (job.provider !== "nano_banana" || job.operation !== "image_generation" || job.model_id !== "nano-banana-2") {
    return reply(json, { error: "NANOBANANA_JOB_SCOPE_INVALID" }, 422);
  }

  if (action === "approve") {
    let body;
    try { body = await request.json(); } catch { return reply(json, { error: "INVALID_JSON" }, 400); }
    if (body?.approve !== true) return reply(json, { error: "EXPLICIT_APPROVAL_REQUIRED" }, 400);
    if (job.status !== "awaiting_approval" || Number(job.approval_required) !== 1 || job.approved_at) {
      return reply(json, { error: "MEDIA_JOB_NOT_AWAITING_APPROVAL" }, 409);
    }
    const readiness = nanoBananaReadiness(env);
    if (!readiness.ready) return reply(json, { error: readiness.reason, readiness }, 503);
    if (safeHostList(env).length === 0) return reply(json, { error: "NANOBANANA_OUTPUT_HOST_ALLOWLIST_REQUIRED", detail: "Configure os domínios HTTPS exactos de saída antes de autorizar uma geração cobrada." }, 503);
    const bucket = resolveMediaBucket(env);
    if (!bucket || typeof bucket.put !== "function" || typeof bucket.get !== "function") {
      return reply(json, { error: "MEDIA_STORAGE_NOT_CONFIGURED" }, 503);
    }
    const capacity = await checkB2StorageHeadroom(env, env.DB, MAX_IMAGE_BYTES);
    if (!capacity.allowed) return reply(json, { error: capacity.reason || "B2_FREE_STORAGE_GUARD_LIMIT_REACHED", storage: capacity }, 503);

    const changed = await env.DB.prepare(
      "UPDATE media_generation_jobs SET status='processing',approved_by=?,approved_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),attempt_count=1,started_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),blocked_reason=NULL,error_code=NULL,error_text=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),version=version+1 WHERE id=? AND status='awaiting_approval' AND approval_required=1 AND approved_at IS NULL AND provider_operation_id IS NULL"
    ).bind(String(session.actor_id), id).run();
    if (Number(changed.meta?.changes || 0) !== 1) return reply(json, { error: "MEDIA_JOB_APPROVAL_RACE" }, 409);

    let created;
    try {
      created = await createNanoBananaImageTask(env, parse(job.input_json, {}), { fetchImpl });
    } catch (error) {
      const code = summarizeOperationalError(error);
      // A timeout or malformed response can occur after the provider accepted and charged the request.
      // Never retry create automatically; the remote outcome must be reconciled manually.
      await env.DB.prepare(
        "UPDATE media_generation_jobs SET status='failed',error_code='NANOBANANA_CREATE_OUTCOME_UNKNOWN',error_text=?,finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),version=version+1 WHERE id=? AND status='processing' AND provider_operation_id IS NULL"
      ).bind(code.slice(0, 500), id).run();
      await logSecurity(env, { type: "media.nano_banana_create_failed", actor_type: "founder", actor_id: session.actor_id, role: session.role, outcome: "error", resource_type: "media_generation_job", resource_id: id, reason: "NANOBANANA_CREATE_OUTCOME_UNKNOWN" }).catch(() => {});
      return reply(json, { error: "NANOBANANA_CREATE_OUTCOME_UNKNOWN", detail: code, retry_allowed: false }, 502);
    }
    await env.DB.prepare(
      "UPDATE media_generation_jobs SET provider_operation_id=?,metadata_json=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),version=version+1 WHERE id=? AND status='processing'"
    ).bind(created.task_id, JSON.stringify({ ...parse(job.metadata_json, {}), credits_charged: created.credits, estimated_credits: created.estimated_credits, provider_status: created.status, model: created.model }), id).run();
    await logSecurity(env, {
      type: "media.nano_banana_approved_and_started",
      actor_type: "founder",
      actor_id: session.actor_id,
      role: session.role,
      outcome: "success",
      resource_type: "media_generation_job",
      resource_id: id,
      metadata: { task_id: created.task_id, model: created.model, credits: created.credits, estimated_credits: created.estimated_credits }
    });
    return reply(json, { id, status: "processing", provider_operation_id: created.task_id, credits_charged: created.credits, estimated_credits: created.estimated_credits, polling: "manual", retry_allowed: false }, 202);
  }

  if (action === "check") {
    if (!["processing", "validating"].includes(job.status)) return reply(json, { error: "MEDIA_JOB_NOT_CHECKABLE", status: job.status }, 409);
    const metadata = parse(job.metadata_json, {});
    let providerResult = null;
    let resultUrls = Array.isArray(parse(job.result_json, {}).results) ? parse(job.result_json, {}).results : [];
    if (job.status === "processing") {
      if (!job.provider_operation_id) return reply(json, { error: "NANOBANANA_PROVIDER_TASK_ID_MISSING" }, 409);
      try {
        providerResult = await checkNanoBananaImageTask(env, job.provider_operation_id, { fetchImpl });
      } catch (error) {
        const code = summarizeOperationalError(error);
        await markJobError(env, id, code, code);
        return reply(json, { error: code, status: "processing", retry_allowed: true }, 502);
      }
      if (providerResult.status === "processing") {
        await env.DB.prepare(
          "UPDATE media_generation_jobs SET metadata_json=?,error_code=NULL,error_text=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),version=version+1 WHERE id=? AND status='processing'"
        ).bind(JSON.stringify({ ...metadata, provider_status: "processing", processing_time: providerResult.processing_time }), id).run();
        return reply(json, { id, status: "processing", retry_allowed: true, polling: "manual" }, 202);
      }
      if (providerResult.status === "failed") {
        await env.DB.prepare(
          "UPDATE media_generation_jobs SET status='failed',error_code='NANOBANANA_TASK_FAILED',error_text=?,finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),version=version+1 WHERE id=? AND status='processing'"
        ).bind(summarizeOperationalError(providerResult.failed_reason || "NANOBANANA_TASK_FAILED").slice(0, 500), id).run();
        await logSecurity(env, { type: "media.nano_banana_task_failed", actor_type: "founder", actor_id: session.actor_id, role: session.role, outcome: "error", resource_type: "media_generation_job", resource_id: id });
        return reply(json, { id, status: "failed", error: "NANOBANANA_TASK_FAILED" }, 200);
      }
      if (providerResult.results.length !== 1) {
        await markJobError(env, id, "NANOBANANA_RESULT_COUNT_UNSUPPORTED", "A integração suporta exactamente uma imagem por tarefa nesta versão.");
        return reply(json, { id, status: "processing", error: "NANOBANANA_RESULT_COUNT_UNSUPPORTED", result_count: providerResult.results.length }, 422);
      }
      resultUrls = providerResult.results;
      await env.DB.prepare(
        "UPDATE media_generation_jobs SET status='validating',result_json=?,metadata_json=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),version=version+1 WHERE id=? AND status='processing'"
      ).bind(JSON.stringify({ results: resultUrls }), JSON.stringify({ ...metadata, provider_status: "completed", processing_time: providerResult.processing_time }), id).run();
    }

    if (resultUrls.length !== 1) return reply(json, { error: "NANOBANANA_RESULT_NOT_AVAILABLE", status: "validating" }, 409);
    try {
      const latest = await env.DB.prepare(
        "SELECT id,provider_operation_id,metadata_json FROM media_generation_jobs WHERE id=?"
      ).bind(id).first();
      const currentMeta = parse(latest?.metadata_json, {});
      const credits = currentMeta.credits_charged;
      const asset = await storeGeneratedImage({
        env, session, job: { ...job, provider_operation_id: latest?.provider_operation_id || job.provider_operation_id },
        resultUrl: resultUrls[0], credits, logSecurity, fetchImpl
      });
      const resultJson = { asset_id: asset.id, content_type: asset.content_type, size_bytes: asset.size_bytes, sha256: asset.sha256, credits_charged: credits };
      const completed = await env.DB.prepare(
        "UPDATE media_generation_jobs SET status='completed',output_asset_id=?,object_key=(SELECT object_key FROM media_library_assets WHERE id=?),result_json=?,error_code=NULL,error_text=NULL,finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),version=version+1 WHERE id=? AND status='validating'"
      ).bind(asset.id, asset.id, JSON.stringify(resultJson), id).run();
      if (Number(completed.meta?.changes || 0) !== 1) throw new Error("NANOBANANA_JOB_COMPLETION_STATE_CONFLICT");
      let completionAuditRecorded = true;
      try {
        await logSecurity(env, { type: "media.nano_banana_completed", actor_type: "founder", actor_id: session.actor_id, role: session.role, outcome: "success", resource_type: "media_generation_job", resource_id: id, metadata: { asset_id: asset.id, sha256: asset.sha256, size_bytes: asset.size_bytes } });
      } catch { completionAuditRecorded = false; }
      return reply(json, { id, status: "completed", output_asset: asset, credits_charged: credits, completion_audit_recorded: completionAuditRecorded }, 200);
    } catch (error) {
      const code = summarizeOperationalError(error);
      await markJobError(env, id, code, code);
      return reply(json, { id, status: "validating", error: code, output_host: error?.output_host || null, retry_allowed: true, note: "O resultado remoto foi preservado no registo do trabalho; repetir esta verificação não cria uma nova geração." }, 503);
    }
  }
  return reply(json, { error: "METHOD_NOT_ALLOWED" }, 405);
}
