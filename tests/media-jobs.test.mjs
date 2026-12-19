import test from "node:test";
import assert from "node:assert/strict";
import { mediaProviderGate, normalizeMediaJobRequest } from "../worker/media-jobs.js";

test("media provider gate remains closed even when credentials and flags exist", () => {
  const env = {
    GEMINI_API_KEY: "configured",
    GEMINI_FREE_QUOTA_CONFIRMED: "true",
    GEMINI_PAID_OVERAGE_DISABLED: "true",
    MEDIA_IMAGE_ENABLED: "true"
  };
  const gate = mediaProviderGate(env, "image_generation", "gemini", "gemini-image-candidate");
  assert.equal(gate.enabled, false);
  assert.equal(gate.provider_calls_enabled, false);
  assert.equal(gate.reason, "MEDIA_PROVIDER_ADAPTER_NOT_IMPLEMENTED");
});

test("media job request normalizes operation metadata and preserves zero-cost estimate", () => {
  const result = normalizeMediaJobRequest({
    operation: "image_generation",
    agent_code: "PRODUCER",
    step_key: "image_reference",
    provider: "gemini",
    model_id: "gemini-image-candidate",
    idempotency_key: "media-job-0001",
    estimated_cost_micros: 0,
    currency: "USD",
    input: { prompt: "A simple visual reference" }
  });
  assert.equal(result.agentCode, "PRODUCER");
  assert.equal(result.estimate, 0);
  assert.equal(result.provider, "gemini");
  assert.equal(result.input.prompt, "A simple visual reference");
});

test("media job request rejects unbounded retries and malformed idempotency keys", () => {
  const base = {
    operation: "video_generation",
    agent_code: "PRODUCER",
    step_key: "video_segment",
    provider: "gemini",
    model_id: "gemini-video-candidate",
    idempotency_key: "media-job-0002",
    input: {}
  };
  assert.throws(() => normalizeMediaJobRequest({ ...base, max_attempts: 99 }), /MEDIA_JOB_MAX_ATTEMPTS_INVALID/);
  assert.throws(() => normalizeMediaJobRequest({ ...base, idempotency_key: "x" }), /MEDIA_JOB_IDEMPOTENCY_KEY_REQUIRED/);
  assert.throws(() => normalizeMediaJobRequest({ ...base, input: { nested: { api_key: "never-store" } } }), /MEDIA_JOB_INPUT_MUST_NOT_CONTAIN_CREDENTIALS/);
});
