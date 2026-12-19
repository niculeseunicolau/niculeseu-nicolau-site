import test from "node:test";
import assert from "node:assert/strict";
import {
  checkNanoBananaImageTask,
  createNanoBananaImageTask,
  estimateNanoBananaCredits,
  nanoBananaReadiness,
  normalizeNanoBananaImageInput
} from "../worker/nano-banana.js";

const enabledEnv = {
  NANOBANANA_API_KEY: "test-secret",
  NANOBANANA_FREE_CREDITS_CONFIRMED: "true",
  NANOBANANA_PAID_OVERAGE_DISABLED: "true",
  NANOBANANA_IMAGE_ENABLED: "true",
  NANOBANANA_EXECUTION_APPROVED: "true"
};

test("Nano Banana remains closed unless key, free credits, overage protection and feature flag are confirmed", async () => {
  const calls = [];
  const fetchImpl = async (...args) => { calls.push(args); return new Response("{}"); };
  const readiness = nanoBananaReadiness({});
  assert.equal(readiness.ready, false);
  assert.equal(readiness.provider_calls_enabled, false);
  await assert.rejects(() => createNanoBananaImageTask({}, { prompt: "test" }, { fetchImpl }), /NANOBANANA_API_KEY_MISSING/);
  await assert.rejects(() => createNanoBananaImageTask({ ...enabledEnv, NANOBANANA_PAID_OVERAGE_DISABLED: "false" }, { prompt: "test" }, { fetchImpl }), /NANOBANANA_PAID_OVERAGE_NOT_DISABLED/);
  assert.equal(calls.length, 0);
});

test("Nano Banana create uses documented Bearer auth, model and async create endpoint", async () => {
  let captured;
  const result = await createNanoBananaImageTask(enabledEnv, {
    prompt: "A cinematic Angolan cultural festival poster",
    aspect_ratio: "4:5",
    resolution: "1k"
  }, {
    fetchImpl: async (url, init) => {
      captured = { url, init, body: JSON.parse(init.body) };
      return new Response(JSON.stringify({ data: { task_id: "task-12345678", model: "nano-banana-2", status: "processing", credits: 10 } }), { status: 201 });
    }
  });
  assert.equal(captured.url, "https://nanobanana.io/api/v1/create");
  assert.equal(captured.init.headers.Authorization, "Bearer test-secret");
  assert.equal(captured.body.model, "nano-banana-2");
  assert.deepEqual(captured.body.input, { prompt: "A cinematic Angolan cultural festival poster", aspect_ratio: "4:5", resolution: "1k" });
  assert.equal(result.task_id, "task-12345678");
  assert.equal(result.credits, 10);
  assert.equal(result.estimated_credits, 10);
});

test("Nano Banana credit estimates match documented resolution tiers", () => {
  assert.equal(estimateNanoBananaCredits({ resolution: "1k" }), 10);
  assert.equal(estimateNanoBananaCredits({ resolution: "2k" }), 15);
  assert.equal(estimateNanoBananaCredits({ resolution: "4k" }), 20);
});

test("Nano Banana rejects unsafe or unsupported image inputs before network access", () => {
  assert.throws(() => normalizeNanoBananaImageInput({ prompt: "x", resolution: "16k" }), /NANOBANANA_RESOLUTION_INVALID/);
  assert.throws(() => normalizeNanoBananaImageInput({ prompt: "x", images: ["http://example.com/a.png"] }), /NANOBANANA_REFERENCE_IMAGE_URL_INVALID/);
  assert.throws(() => normalizeNanoBananaImageInput({ prompt: "x", images: ["https://user:pass@example.com/a.png"] }), /NANOBANANA_REFERENCE_IMAGE_URL_INVALID/);
  assert.throws(() => normalizeNanoBananaImageInput({ prompt: "x".repeat(5001) }), /NANOBANANA_PROMPT_INVALID/);
  assert.throws(() => normalizeNanoBananaImageInput({ prompt: "x", images: Array(15).fill("https://example.com/a.png") }), /NANOBANANA_REFERENCE_IMAGES_INVALID/);
});

test("Nano Banana check returns only validated HTTPS result URLs and enforces task identity", async () => {
  const result = await checkNanoBananaImageTask(enabledEnv, "task-12345678", {
    fetchImpl: async (url, init) => {
      assert.equal(url, "https://nanobanana.io/api/v1/check");
      assert.deepEqual(JSON.parse(init.body), { task_id: "task-12345678" });
      return new Response(JSON.stringify({ data: { id: "task-12345678", status: "completed", model: "nano-banana-2", data: { results: ["https://cdn.example.org/generated.png"], processing_time: 18 } } }));
    }
  });
  assert.equal(result.status, "completed");
  assert.deepEqual(result.results, ["https://cdn.example.org/generated.png"]);
  await assert.rejects(() => checkNanoBananaImageTask(enabledEnv, "task-12345678", {
    fetchImpl: async () => new Response(JSON.stringify({ data: { id: "another-task", status: "processing" } }))
  }), /NANOBANANA_TASK_ID_MISMATCH/);
});

test("Nano Banana failed task is terminal and does not fabricate a result", async () => {
  const result = await checkNanoBananaImageTask(enabledEnv, "task-12345678", {
    fetchImpl: async () => new Response(JSON.stringify({ data: { id: "task-12345678", status: "failed", failed_reason: "Provider rejected prompt", data: null } }))
  });
  assert.equal(result.status, "failed");
  assert.deepEqual(result.results, []);
  assert.equal(result.failed_reason, "Provider rejected prompt");
});
