import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";
import { onRequest } from "../functions/api/[[path]].js";

const SITE_ORIGIN = "https://niculeseu-nicolau-site.pages.dev";
const WORKER_ORIGIN = "https://niculeseu-company-api.niculeseunicolau.workers.dev";
const PRODUCTION_ENV = { CF_PAGES_BRANCH: "main" };

function withFetch(t, handler) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  t.after(() => { globalThis.fetch = original; });
}

test("Pages proxy rejects a foreign browser Origin before contacting the Worker", async (t) => {
  let calls = 0;
  withFetch(t, async () => { calls += 1; return new Response("unexpected"); });
  const response = await onRequest({ request: new Request(`${SITE_ORIGIN}/api/admin/tasks`, {
    method: "POST",
    headers: { Origin: "https://attacker.example", "Sec-Fetch-Site": "cross-site" },
  }), env: PRODUCTION_ENV });
  assert.equal(response.status, 403);
  assert.equal(calls, 0);
});

test("Pages proxy forwards the canonical browser Origin without changing the canonical value", async (t) => {
  let forwarded;
  withFetch(t, async (request) => { forwarded = request; return new Response("ok"); });
  const response = await onRequest({ request: new Request(`${SITE_ORIGIN}/api/admin/tasks`, {
    method: "POST",
    headers: { Origin: SITE_ORIGIN, "Sec-Fetch-Site": "same-origin" },
  }), env: PRODUCTION_ENV });
  assert.equal(response.status, 200);
  assert.equal(new URL(forwarded.url).origin, WORKER_ORIGIN);
  assert.equal(forwarded.headers.get("Origin"), SITE_ORIGIN);
});

test("Pages proxy does not fabricate Origin for safe same-origin reads", async (t) => {
  let forwarded;
  withFetch(t, async (request) => { forwarded = request; return new Response("ok"); });
  const response = await onRequest({ request: new Request(`${SITE_ORIGIN}/api/admin/session`, {
    method: "GET",
    headers: { "Sec-Fetch-Site": "same-origin" },
  }), env: PRODUCTION_ENV });
  assert.equal(response.status, 200);
  assert.equal(forwarded.headers.get("Origin"), null);
});

test("Pages proxy requires Origin for mutations except the signed WhatsApp webhook", async (t) => {
  let calls = 0;
  withFetch(t, async () => { calls += 1; return new Response("ok"); });
  const denied = await onRequest({ request: new Request(`${SITE_ORIGIN}/api/admin/tasks`, { method: "POST" }), env: PRODUCTION_ENV });
  assert.equal(denied.status, 403);
  assert.equal(calls, 0);

  let forwarded;
  globalThis.fetch = async (request) => { forwarded = request; return new Response("ok"); };
  const webhook = await onRequest({ request: new Request(`${SITE_ORIGIN}/api/webhooks/whatsapp`, { method: "POST" }), env: PRODUCTION_ENV });
  assert.equal(webhook.status, 200);
  assert.equal(forwarded.headers.get("Origin"), null);
});

test("Pages proxy rejects cross-site and sibling-site reads when Origin is absent", async (t) => {
  for (const fetchSite of ["cross-site", "same-site"]) {
    let calls = 0;
    const original = globalThis.fetch;
    globalThis.fetch = async () => { calls += 1; return new Response("unexpected"); };
    const response = await onRequest({ request: new Request(`${SITE_ORIGIN}/api/admin/session`, {
      method: "GET",
      headers: { "Sec-Fetch-Site": fetchSite },
    }), env: PRODUCTION_ENV });
    globalThis.fetch = original;
    assert.equal(response.status, 403, fetchSite);
    assert.equal(calls, 0, fetchSite);
  }
});

test("Worker rejects originless mutations but accepts originless safe reads", async () => {
  const mutation = await worker.fetch(new Request(`${WORKER_ORIGIN}/api/__origin_probe`, { method: "POST" }), {});
  assert.equal(mutation.status, 403);
  const read = await worker.fetch(new Request(`${WORKER_ORIGIN}/api/__origin_probe`, { method: "GET" }), {});
  assert.notEqual(read.status, 403);
});
