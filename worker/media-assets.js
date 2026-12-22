import { validateMediaAsset } from "./media.js";
import { acquireB2StorageWriteLock, releaseB2StorageWriteLock, isBackblazeB2Active, resolveMediaBucket, checkB2StorageHeadroom } from "./media-storage.js";

const MAX_BYTES = Object.freeze({ image: 10 * 1024 * 1024, audio: 25 * 1024 * 1024 });
const TYPES = Object.freeze({
  image: new Set(["image/png", "image/jpeg", "image/webp"]),
  audio: new Set(["audio/wav", "audio/mpeg", "audio/mp4", "audio/ogg", "audio/webm"])
});

function response(json, data, status = 200) {
  return json(data, status);
}

async function readBoundedBody(request, maxBytes) {
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > maxBytes) throw new Error("MEDIA_SIZE_LIMIT_EXCEEDED");
  if (!request.body) throw new Error("MEDIA_BINARY_INPUT_REQUIRED");
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel("size limit exceeded").catch(() => {});
        throw new Error("MEDIA_SIZE_LIMIT_EXCEEDED");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function normalizeIdempotencyKey(value) {
  const key = String(value || "").trim();
  if (!/^[A-Za-z0-9._:-]{8,120}$/.test(key)) throw new Error("MEDIA_IDEMPOTENCY_KEY_REQUIRED");
  return key;
}

async function sha256(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function findExisting(env, ownerId, idempotencyKey) {
  return env.DB.prepare(
    "SELECT id,kind,content_type,size_bytes,sha256,status,created_at FROM media_assets WHERE owner_id=? AND idempotency_key=?"
  ).bind(ownerId, idempotencyKey).first();
}

export async function handleMediaAssetRequest({ env, request, url, session, json, logSecurity }) {
  const collectionPath = "/api/admin/media-assets";
  if (url.pathname !== collectionPath && !/^\/api\/admin\/media-assets\/[0-9a-f-]{36}(?:\/content)?$/i.test(url.pathname)) return null;
  if (!session || session.role !== "founder") return response(json, { error: "Forbidden" }, 403);
  const ownerId = String(session.actor_id || "").trim();
  if (!ownerId) return response(json, { error: "MEDIA_OWNER_ID_REQUIRED" }, 403);
  const mediaBucket = resolveMediaBucket(env);

  if (request.method === "POST" && url.pathname === collectionPath) {
    try {
    if (!mediaBucket || typeof mediaBucket.put !== "function") {
      return response(json, { error: "MEDIA_STORAGE_NOT_CONFIGURED" }, 503);
    }
    const kind = String(request.headers.get("X-Media-Kind") || "").toLowerCase();
    const contentType = String(request.headers.get("Content-Type") || "").toLowerCase().split(";")[0].trim();
    const idempotencyKey = normalizeIdempotencyKey(request.headers.get("X-Request-Id"));
    if (!TYPES[kind] || !TYPES[kind].has(contentType)) {
      return response(json, { error: "MEDIA_CONTENT_TYPE_NOT_ALLOWED" }, 415);
    }
    const bytes = await readBoundedBody(request, MAX_BYTES[kind]);
    const validated = validateMediaAsset({ bytes, contentType, kind });
    const digest = await sha256(validated.bytes);
    const existing = await findExisting(env, ownerId, idempotencyKey);
    if (existing) {
      if (existing.sha256 !== digest) return response(json, { error: "MEDIA_IDEMPOTENCY_CONFLICT" }, 409);
      if (existing.status === "quarantined") return response(json, { error: "MEDIA_ASSET_RECOVERY_REQUIRED" }, 503);
      if (existing.status !== "stored") return response(json, { error: "MEDIA_IDEMPOTENCY_KEY_CONSUMED" }, 409);
      const uploadAudit = await env.DB.prepare(
        "SELECT id FROM security_audit_log WHERE event_type='media.asset_uploaded' AND resource_id=? AND outcome='success' LIMIT 1"
      ).bind(existing.id).first();
      if (!uploadAudit) return response(json, { error: "MEDIA_AUDIT_PERSISTENCE_FAILED" }, 503);
      return response(json, { asset: existing, reused: true }, 200);
    }

    const lockRequired = isBackblazeB2Active(env);
    const b2Lock = lockRequired ? await acquireB2StorageWriteLock(env.DB, ownerId) : null;
    if (lockRequired && !b2Lock) return response(json, { error: "B2_STORAGE_WRITE_LOCK_UNAVAILABLE_OR_BUSY" }, 503);
    try {
      const capacity = await checkB2StorageHeadroom(env, env.DB, validated.size_bytes);
      if (!capacity.allowed) {
        return response(json, {
          error: capacity.reason || "B2_FREE_STORAGE_GUARD_LIMIT_REACHED",
          storage: capacity
        }, capacity.reason ? 503 : 413);
      }
      const id = crypto.randomUUID();
      const key = "media/" + kind + "/" + id;
      await mediaBucket.put(key, validated.bytes, {
        httpMetadata: { contentType: validated.content_type, cacheControl: "private, no-store" },
        customMetadata: { owner_id: ownerId, asset_id: id, kind, sha256: digest }
      });
      try {
        const inserted = await env.DB.prepare(
          "INSERT OR IGNORE INTO media_assets(id,owner_id,kind,object_key,content_type,size_bytes,sha256,idempotency_key,status) VALUES(?,?,?,?,?,?,?,?, 'stored')"
        ).bind(id, ownerId, kind, key, validated.content_type, validated.size_bytes, digest, idempotencyKey).run();
        if (Number(inserted.meta?.changes || 0) !== 1) {
          await mediaBucket.delete(key).catch(() => {});
          const raced = await findExisting(env, ownerId, idempotencyKey);
          if (raced && raced.sha256 === digest) return response(json, { asset: raced, reused: true }, 200);
          return response(json, { error: "MEDIA_IDEMPOTENCY_CONFLICT" }, 409);
        }
      } catch (error) {
        await mediaBucket.delete(key).catch(() => {});
        throw error;
      }
      try {
        await logSecurity(env, {
          type: "media.asset_uploaded", actor_type: "founder", actor_id: ownerId, role: session.role,
          outcome: "success", resource_type: "media_asset", resource_id: id,
          request_id: idempotencyKey, metadata: { kind, content_type: validated.content_type, size_bytes: validated.size_bytes, sha256: digest }
        });
      } catch {
        await env.DB.prepare(
          "UPDATE media_assets SET status='quarantined' WHERE id=? AND owner_id=? AND status='stored'"
        ).bind(id, ownerId).run().catch(() => {});
        throw new Error("MEDIA_AUDIT_PERSISTENCE_FAILED");
      }
      return response(json, {
        asset: { id, kind, content_type: validated.content_type, size_bytes: validated.size_bytes, sha256: digest, status: "stored" },
        reused: false
      }, 201);
    } finally {
      if (b2Lock) await releaseB2StorageWriteLock(env.DB, b2Lock);
    }
    } catch (error) {
      const code = String(error?.message || error);
      const status = code === "MEDIA_SIZE_LIMIT_EXCEEDED" ? 413
        : code === "MEDIA_CONTENT_TYPE_NOT_ALLOWED" || code === "MEDIA_FILE_SIGNATURE_MISMATCH" ? 415
        : code === "MEDIA_AUDIT_PERSISTENCE_FAILED" ? 503
        : code.startsWith("MEDIA_") ? 422 : 503;
      return response(json, { error: code.startsWith("MEDIA_") ? code : "MEDIA_UPLOAD_FAILED" }, status);
    }
  }

  if (request.method === "GET" && url.pathname === collectionPath) {
    const rows = await env.DB.prepare(
      "SELECT id,kind,content_type,size_bytes,sha256,status,created_at FROM media_assets WHERE owner_id=? ORDER BY created_at DESC LIMIT 100"
    ).bind(ownerId).all();
    return response(json, {
      assets: rows.results || [],
      storage_ready: Boolean(mediaBucket && typeof mediaBucket.put === "function" && typeof mediaBucket.get === "function" && typeof mediaBucket.delete === "function")
    });
  }

  const contentMatch = url.pathname.match(/^\/api\/admin\/media-assets\/([0-9a-f-]{36})\/content$/i);
  if (request.method === "GET" && contentMatch) {
    if (!mediaBucket || typeof mediaBucket.get !== "function") {
      return response(json, { error: "MEDIA_STORAGE_NOT_CONFIGURED" }, 503);
    }
    const asset = await env.DB.prepare(
      "SELECT id,owner_id,object_key,content_type,size_bytes,sha256,status FROM media_assets WHERE id=? AND owner_id=?"
    ).bind(contentMatch[1], ownerId).first();
    if (!asset || asset.status !== "stored") return response(json, { error: "Media asset not found" }, 404);
    let uploadAudit;
    try {
      uploadAudit = await env.DB.prepare(
        "SELECT id FROM security_audit_log WHERE event_type='media.asset_uploaded' AND resource_id=? AND outcome='success' LIMIT 1"
      ).bind(asset.id).first();
    } catch {
      return response(json, { error: "MEDIA_AUDIT_LOOKUP_FAILED" }, 503);
    }
    if (!uploadAudit) return response(json, { error: "MEDIA_AUDIT_PERSISTENCE_FAILED" }, 503);
    const object = await mediaBucket.get(asset.object_key);
    if (!object) return response(json, { error: "Media object not found" }, 404);
    try {
      await logSecurity(env, {
        type: "media.asset_accessed", actor_type: "founder", actor_id: asset.owner_id, role: session.role,
        outcome: "success", resource_type: "media_asset", resource_id: asset.id,
        request_id: request.headers.get("CF-Ray") || null,
        metadata: { content_type: asset.content_type, size_bytes: asset.size_bytes }
      });
    } catch {
      return response(json, { error: "MEDIA_AUDIT_PERSISTENCE_FAILED" }, 503);
    }
    return new Response(object.body, {
      status: 200,
      headers: {
        "Content-Type": asset.content_type,
        "Content-Length": String(asset.size_bytes),
        "Cache-Control": "private, no-store",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin"
      }
    });
  }

  const match = url.pathname.match(/^\/api\/admin\/media-assets\/([0-9a-f-]{36})$/i);
  if (request.method === "DELETE" && match) {
    if (!mediaBucket || typeof mediaBucket.delete !== "function") {
      return response(json, { error: "MEDIA_STORAGE_NOT_CONFIGURED" }, 503);
    }
    const asset = await env.DB.prepare(
      "SELECT id,owner_id,object_key,status FROM media_assets WHERE id=? AND owner_id=?"
    ).bind(match[1], ownerId).first();
    if (!asset) return response(json, { error: "Media asset not found" }, 404);
    if (asset.status === "deleted") {
      try {
        await logSecurity(env, {
          type: "media.asset_delete_reconciled", actor_type: "founder", actor_id: ownerId, role: session.role,
          outcome: "success", resource_type: "media_asset", resource_id: asset.id,
          request_id: request.headers.get("X-Request-Id") || request.headers.get("CF-Ray") || null
        });
      } catch {
        return response(json, { error: "MEDIA_AUDIT_PERSISTENCE_FAILED" }, 503);
      }
      return response(json, { asset: { id: asset.id, status: "deleted" }, reused: true });
    }
    if (asset.status !== "stored" && asset.status !== "quarantined") {
      return response(json, { error: "MEDIA_ASSET_STATE_NOT_DELETABLE" }, 409);
    }
    if (asset.status === "stored") {
      try {
        await logSecurity(env, {
          type: "media.asset_delete_requested", actor_type: "founder", actor_id: ownerId, role: session.role,
          outcome: "info", resource_type: "media_asset", resource_id: asset.id,
          request_id: request.headers.get("X-Request-Id") || request.headers.get("CF-Ray") || null
        });
      } catch {
        return response(json, { error: "MEDIA_AUDIT_PERSISTENCE_FAILED" }, 503);
      }
      try {
        const changed = await env.DB.prepare(
          "UPDATE media_assets SET status='quarantined' WHERE id=? AND owner_id=? AND status='stored'"
        ).bind(asset.id, ownerId).run();
        if (Number(changed.meta?.changes || 0) !== 1) {
          const current = await env.DB.prepare(
            "SELECT status FROM media_assets WHERE id=? AND owner_id=?"
          ).bind(asset.id, ownerId).first();
          if (!current || (current.status !== "quarantined" && current.status !== "deleted")) {
            return response(json, { error: "MEDIA_ASSET_STATE_CONFLICT" }, 409);
          }
          if (current.status === "deleted") {
            try {
              await logSecurity(env, {
                type: "media.asset_delete_reconciled", actor_type: "founder", actor_id: ownerId, role: session.role,
                outcome: "success", resource_type: "media_asset", resource_id: asset.id,
                request_id: request.headers.get("X-Request-Id") || request.headers.get("CF-Ray") || null
              });
            } catch {
              return response(json, { error: "MEDIA_AUDIT_PERSISTENCE_FAILED" }, 503);
            }
            return response(json, { asset: { id: asset.id, status: "deleted" }, reused: true });
          }
        }
      } catch {
        return response(json, { error: "MEDIA_METADATA_UPDATE_FAILED" }, 503);
      }
    }
    try {
      await mediaBucket.delete(asset.object_key);
      await env.DB.prepare(
        "UPDATE media_assets SET status='deleted' WHERE id=? AND owner_id=? AND status='quarantined'"
      ).bind(asset.id, ownerId).run();
    } catch {
      return response(json, { error: "MEDIA_DELETE_RECOVERY_REQUIRED" }, 503);
    }
    try {
      await logSecurity(env, {
        type: "media.asset_deleted", actor_type: "founder", actor_id: ownerId, role: session.role,
        outcome: "success", resource_type: "media_asset", resource_id: asset.id,
        request_id: request.headers.get("X-Request-Id") || request.headers.get("CF-Ray") || null
      });
    } catch {
      return response(json, { error: "MEDIA_AUDIT_PERSISTENCE_FAILED" }, 503);
    }
    return response(json, { asset: { id: asset.id, status: "deleted" }, reused: false });
  }
  if (request.method === "GET" && match) {
    const asset = await env.DB.prepare(
      "SELECT id,kind,content_type,size_bytes,sha256,status,created_at FROM media_assets WHERE id=? AND owner_id=?"
    ).bind(match[1], ownerId).first();
    return asset ? response(json, { asset }) : response(json, { error: "Media asset not found" }, 404);
  }
  return response(json, { error: "Method not allowed" }, 405);
}
