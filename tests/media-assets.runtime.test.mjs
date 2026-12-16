import test from "node:test";
import assert from "node:assert/strict";
import { handleMediaAssetRequest } from "../worker/media-assets.js";

const png = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]);
const json = (data, status = 200) => new Response(JSON.stringify(data), { status });
const headers = (extra = {}) => ({
  "Content-Type": "image/png",
  "X-Media-Kind": "image",
  "X-Request-Id": "upload-request-0001",
  ...extra
});

function fixture({ auditFails = false, bucketEnabled = true } = {}) {
  const rows = new Map();
  const objects = new Map();
  const events = [];
  const DB = {
    prepare(sql) {
      let params = [];
      return {
        bind(...values) { params = values; return this; },
        async first() {
          if (sql.includes("FROM security_audit_log")) {
            return events.some(event => event.type === "media.asset_uploaded" && event.resource_id === params[0] && event.outcome === "success")
              ? { id: "audit-upload" } : null;
          }
          if (sql.includes("SELECT id,kind,content_type,size_bytes,sha256,status,created_at FROM media_assets")) {
            const row = [...rows.values()].find(x => x.owner_id === params[0] && x.idempotency_key === params[1]);
            return row ? { id: row.id, kind: row.kind, content_type: row.content_type, size_bytes: row.size_bytes, sha256: row.sha256, status: row.status, created_at: row.created_at } : null;
          }
          if (sql.includes("WHERE id=? AND owner_id=?")) {
            const row = rows.get(params[0]);
            return row && row.owner_id === params[1] ? row : null;
          }
          return null;
        },
        async all() {
          return { results: [...rows.values()].filter(x => x.owner_id === params[0]).slice(0, 100) };
        },
        async run() {
          if (sql.startsWith("UPDATE media_assets SET status=")) {
            const row = rows.get(params[0]);
            if (!row || row.owner_id !== params[1]) return { meta: { changes: 0 } };
            const nextStatus = sql.startsWith("UPDATE media_assets SET status='quarantined'") ? "quarantined" : "deleted";
            const expected = nextStatus === "quarantined" ? "stored" : "quarantined";
            if (row.status !== expected) return { meta: { changes: 0 } };
            row.status = nextStatus;
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith("DELETE FROM media_assets")) {
            const row = rows.get(params[0]);
            if (row?.owner_id === params[1]) rows.delete(params[0]);
            return { meta: { changes: 1 } };
          }
          const [id, owner_id, kind, object_key, content_type, size_bytes, sha256, idempotency_key] = params;
          if ([...rows.values()].some(x => x.owner_id === owner_id && x.idempotency_key === idempotency_key)) return { meta: { changes: 0 } };
          rows.set(id, { id, owner_id, kind, object_key, content_type, size_bytes, sha256, idempotency_key, status: "stored", created_at: "2026-12-15T00:00:00Z" });
          return { meta: { changes: 1 } };
        }
      };
    }
  };
  const MEDIA_BUCKET = {
    async put(key, bytes, options) { objects.set(key, { bytes, options }); },
    async get(key) {
      const item = objects.get(key);
      return item ? { body: new Blob([item.bytes]).stream() } : null;
    },
    async delete(key) { objects.delete(key); }
  };
  return { env: { DB, ...(bucketEnabled ? { MEDIA_BUCKET } : {}) }, rows, objects, events, logSecurity: async e => { if (auditFails) throw new Error("audit unavailable"); events.push(e); } };
}

async function call(f, request, actor = "founder", role = "founder") {
  return handleMediaAssetRequest({
    env: f.env, request, url: new URL(request.url),
    session: { actor_id: actor, role }, json,
    logSecurity: async (_env, event) => f.logSecurity(event)
  });
}

test("media upload stores a private object and owner-scoped metadata", async () => {
  const f = fixture();
  const response = await call(f, new Request("https://unit.test/api/admin/media-assets", {
    method: "POST", headers: headers(), body: png
  }));
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.asset.status, "stored");
  assert.equal(f.rows.size, 1);
  assert.equal(f.objects.size, 1);
  assert.equal([...f.objects.values()][0].options.httpMetadata.cacheControl, "private, no-store");
  assert.equal(f.events[0].type, "media.asset_uploaded");
});

test("media list reports private storage readiness truthfully", async () => {
  const ready = fixture();
  const readyResponse = await call(ready, new Request("https://unit.test/api/admin/media-assets"));
  assert.equal(readyResponse.status, 200);
  assert.equal((await readyResponse.json()).storage_ready, true);
  const blocked = fixture({ bucketEnabled: false });
  const blockedResponse = await call(blocked, new Request("https://unit.test/api/admin/media-assets"));
  assert.equal(blockedResponse.status, 200);
  assert.equal((await blockedResponse.json()).storage_ready, false);
});

test("media endpoints reject non-founder sessions", async () => {
  const f = fixture();
  const response = await call(f, new Request("https://unit.test/api/admin/media-assets", { method: "GET" }), "operator-1", "operator");
  assert.equal(response.status, 403);
});

test("media endpoints reject a founder session without an explicit actor identity", async () => {
  const f = fixture();
  const response = await handleMediaAssetRequest({
    env: f.env,
    request: new Request("https://unit.test/api/admin/media-assets"),
    url: new URL("https://unit.test/api/admin/media-assets"),
    session: { role: "founder" },
    json
  });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "MEDIA_OWNER_ID_REQUIRED");
});

test("unsupported methods return 405 after route authorization", async () => {
  const f = fixture();
  const response = await call(f, new Request("https://unit.test/api/admin/media-assets", { method: "PUT" }));
  assert.equal(response.status, 405);
});


test("upload fails closed when R2 is not configured", async () => {
  const f = fixture();
  delete f.env.MEDIA_BUCKET;
  const response = await call(f, new Request("https://unit.test/api/admin/media-assets", {
    method: "POST", headers: headers(), body: png
  }));
  assert.equal(response.status, 503);
});

test("idempotent retry reuses same owner asset and conflicting payload is rejected", async () => {
  const f = fixture();
  const first = await call(f, new Request("https://unit.test/api/admin/media-assets", { method: "POST", headers: headers(), body: png }));
  assert.equal(first.status, 201);
  const retry = await call(f, new Request("https://unit.test/api/admin/media-assets", { method: "POST", headers: headers(), body: png }));
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).reused, true);
  const changed = new Uint8Array([...png, 1]);
  const conflict = await call(f, new Request("https://unit.test/api/admin/media-assets", { method: "POST", headers: headers(), body: changed }));
  assert.equal(conflict.status, 409);
  assert.equal(f.rows.size, 1);
});

test("metadata reads are isolated by owner", async () => {
  const f = fixture();
  await call(f, new Request("https://unit.test/api/admin/media-assets", { method: "POST", headers: headers(), body: png }), "owner-a");
  const list = await call(f, new Request("https://unit.test/api/admin/media-assets"), "owner-b");
  assert.deepEqual((await list.json()).assets, []);
  const id = [...f.rows.keys()][0];
  const detail = await call(f, new Request("https://unit.test/api/admin/media-assets/" + id), "owner-b");
  assert.equal(detail.status, 404);
});

test("oversized and signature-mismatched uploads are rejected before storage", async () => {
  const f = fixture();
  const tooLarge = new Uint8Array(10 * 1024 * 1024 + 1);
  const oversized = await call(f, new Request("https://unit.test/api/admin/media-assets", {
    method: "POST", headers: headers(), body: tooLarge
  }));
  assert.equal(oversized.status, 413);
  const invalid = await call(f, new Request("https://unit.test/api/admin/media-assets", {
    method: "POST", headers: headers(), body: new Uint8Array([1,2,3,4])
  }));
  assert.equal(invalid.status, 415);
  assert.equal(f.objects.size, 0);
});

test("audit failure quarantines the upload and prevents false idempotent success", async () => {
  const f = fixture({ auditFails: true });
  const response = await call(f, new Request("https://unit.test/api/admin/media-assets", { method: "POST", headers: headers(), body: png }));
  assert.equal(response.status, 503);
  assert.equal(f.rows.size, 1);
  const asset = [...f.rows.values()][0];
  assert.equal(asset.status, "quarantined");
  assert.equal(f.objects.size, 1);
  const retry = await call(f, new Request("https://unit.test/api/admin/media-assets", { method: "POST", headers: headers(), body: png }));
  assert.equal(retry.status, 503);
  assert.equal((await retry.json()).error, "MEDIA_ASSET_RECOVERY_REQUIRED");
  const content = await call(f, new Request("https://unit.test/api/admin/media-assets/" + asset.id + "/content"), "founder");
  assert.equal(content.status, 404);
});

test("media deletion is owner-scoped, audited, and retry-safe", async () => {
  const f = fixture();
  const upload = await call(f, new Request("https://unit.test/api/admin/media-assets", {
    method: "POST", headers: headers(), body: png
  }), "owner-a");
  assert.equal(upload.status, 201);
  const id = (await upload.json()).asset.id;
  const denied = await call(f, new Request("https://unit.test/api/admin/media-assets/" + id, { method: "DELETE" }), "owner-b");
  assert.equal(denied.status, 404);
  assert.equal(f.objects.size, 1);
  const deleted = await call(f, new Request("https://unit.test/api/admin/media-assets/" + id, { method: "DELETE" }), "owner-a");
  assert.equal(deleted.status, 200);
  assert.equal((await deleted.json()).asset.status, "deleted");
  assert.equal(f.objects.size, 0);
  assert.equal(f.rows.get(id).status, "deleted");
  assert.ok(f.events.some(event => event.type === "media.asset_delete_requested"));
  assert.ok(f.events.some(event => event.type === "media.asset_deleted"));
  const retry = await call(f, new Request("https://unit.test/api/admin/media-assets/" + id, { method: "DELETE" }), "owner-a");
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).reused, true);
  assert.ok(f.events.some(event => event.type === "media.asset_delete_reconciled"));
});

test("private content retrieval streams only to the owning founder and audits access", async () => {
  const f = fixture();
  const upload = await call(f, new Request("https://unit.test/api/admin/media-assets", { method: "POST", headers: headers(), body: png }), "owner-a");
  assert.equal(upload.status, 201);
  const id = (await upload.json()).asset.id;
  const denied = await call(f, new Request("https://unit.test/api/admin/media-assets/" + id + "/content"), "owner-b");
  assert.equal(denied.status, 404);
  const allowed = await call(f, new Request("https://unit.test/api/admin/media-assets/" + id + "/content"), "owner-a");
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get("Cache-Control"), "private, no-store");
  assert.equal(allowed.headers.get("X-Content-Type-Options"), "nosniff");
  assert.deepEqual(new Uint8Array(await allowed.arrayBuffer()), png);
  assert.equal(f.events.filter(event => event.type === "media.asset_accessed").length, 1);
});
