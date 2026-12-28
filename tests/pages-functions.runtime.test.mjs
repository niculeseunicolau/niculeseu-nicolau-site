import test from "node:test";
import assert from "node:assert/strict";
import { onRequest } from "../functions/api/[[path]].js";

const originalFetch = globalThis.fetch;

test.afterEach(() => { globalThis.fetch = originalFetch; });

test("accepts the exact origin of a custom Pages deployment and forwards canonical Worker origin", async () => {
  let captured;
  globalThis.fetch = async request => {
    captured = request;
    return new Response("ok", { status: 200 });
  };
  const request = new Request("https://office.example.com/api/auth/session", {
    headers: { Origin: "https://office.example.com", "Sec-Fetch-Site": "same-origin" }
  });
  const response = await onRequest({ request });
  assert.equal(response.status, 200);
  assert.equal(new URL(captured.url).hostname, "niculeseu-company-api.niculeseunicolau.workers.dev");
  assert.equal(captured.headers.get("Origin"), "https://niculeseu-nicolau-site.pages.dev");
});

test("rejects a foreign browser origin before contacting the Worker", async () => {
  let called = false;
  globalThis.fetch = async () => { called = true; return new Response("unexpected"); };
  const request = new Request("https://office.example.com/api/admin/overview", {
    headers: { Origin: "https://attacker.example", "Sec-Fetch-Site": "cross-site" }
  });
  const response = await onRequest({ request });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "ORIGIN_NOT_ALLOWED");
  assert.equal(called, false);
});

test("rejects unsafe requests without an Origin header", async () => {
  let called = false;
  globalThis.fetch = async () => { called = true; return new Response("unexpected"); };
  const request = new Request("https://office.example.com/api/auth/logout", { method: "POST", body: "{}" });
  const response = await onRequest({ request });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "ORIGIN_REQUIRED");
  assert.equal(called, false);
});

test("uses the Pages service binding when one is configured", async () => {
  let bindingCalled = false;
  globalThis.fetch = async () => { throw new Error("network fallback must not be used"); };
  const request = new Request("https://preview.office.example.com/api/health", {
    headers: { Origin: "https://preview.office.example.com" }
  });
  const response = await onRequest({
    request,
    env: { PECHOTY_COMPANY_API: { fetch: async upstream => {
      bindingCalled = true;
      assert.equal(new URL(upstream.url).hostname, "niculeseu-company-api.niculeseunicolau.workers.dev");
      return new Response("bound", { status: 200 });
    } } }
  });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "bound");
  assert.equal(bindingCalled, true);
});

test("keeps the server-to-server WhatsApp webhook exception isolated", async () => {
  let captured;
  globalThis.fetch = async request => { captured = request; return new Response("ok"); };
  const request = new Request("https://office.example.com/api/webhooks/whatsapp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ test: true })
  });
  const response = await onRequest({ request });
  assert.equal(response.status, 200);
  assert.equal(new URL(captured.url).pathname, "/api/webhooks/whatsapp");
  assert.equal(captured.headers.get("Origin"), null);
});
