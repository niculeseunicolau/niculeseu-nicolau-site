import test from "node:test";
import assert from "node:assert/strict";
import { mediaProviderGate, normalizeMediaJobRequest, createMediaGenerationJob } from "../worker/media-jobs.js";

test("media provider gate remains closed even when credentials and flags exist", () => {
  const env = {
    GEMINI_API_KEY: "configured",
    GEMINI_FREE_QUOTA_CONFIRMED: "true",
    GEMINI_BILLING_MODE: "free",
    GEMINI_PAID_OVERAGE_DISABLED: "true",
    GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED: "true",
    GEMINI_IMAGE_FREE_QUOTA_CONFIRMED: "true",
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

test("media job idempotency handles a concurrent insert without duplicating work", async () => {
  let idempotencyLookups = 0;
  let requestHash = null;
  const env = {
    DB: {
      prepare(sql) {
        return {
          bind(...args) {
            if (sql.startsWith("SELECT id FROM agents")) {
              return { first: async () => ({ id: "agent-producer" }) };
            }
            if (sql.includes("WHERE idempotency_key=?")) {
              return {
                first: async () => {
                  idempotencyLookups += 1;
                  return idempotencyLookups === 1 ? null : {
                    id: "existing-job",
                    request_hash: requestHash,
                    status: "blocked",
                    blocked_reason: "MEDIA_PROVIDER_ADAPTER_NOT_IMPLEMENTED"
                  };
                }
              };
            }
            if (sql.startsWith("INSERT INTO media_generation_jobs")) {
              requestHash = args[13];
              return { run: async () => { throw new Error("UNIQUE constraint failed: media_generation_jobs.idempotency_key"); } };
            }
            throw new Error("UNEXPECTED_SQL");
          }
        };
      }
    }
  };
  const result = await createMediaGenerationJob(env, {
    operation: "image_generation",
    agent_code: "PRODUCER",
    step_key: "reference_image",
    provider: "gemini",
    model_id: "candidate",
    idempotency_key: "same-request-0001",
    input: { prompt: "Reference" }
  }, "founder");
  assert.equal(result.id, "existing-job");
  assert.equal(result.reused, true);
  assert.equal(result.provider_calls_enabled, false);
});

test("Nano Banana job waits for founder approval while provider gates are configured", async () => {
  const env = {
    NANOBANANA_API_KEY: "configured-test-key",
    NANOBANANA_FREE_CREDITS_CONFIRMED: "true",
    NANOBANANA_PAID_OVERAGE_DISABLED: "true",
    NANOBANANA_IMAGE_ENABLED: "true",
    NANOBANANA_EXECUTION_APPROVED: "true",
    DB: {
      prepare(sql) {
        return {
          bind(...args) {
            if (sql.startsWith("SELECT id FROM agents")) return { first: async () => ({ id: "agent-producer" }) };
            if (sql.includes("WHERE idempotency_key=?")) return { first: async () => null };
            if (sql.startsWith("INSERT INTO media_generation_jobs")) return { run: async () => ({ meta: { changes: 1 } }) };
            throw new Error("UNEXPECTED_SQL");
          }
        };
      }
    }
  };
  const result = await createMediaGenerationJob(env, {
    operation: "image_generation",
    agent_code: "PRODUCER",
    step_key: "image_generation",
    provider: "nano_banana",
    model_id: "nano-banana-2",
    idempotency_key: "nano-banana-job-0001",
    input: { prompt: "A test image" }
  }, "founder");
  assert.equal(result.status, "awaiting_approval");
  assert.equal(result.blocked_reason, null);
  assert.equal(result.approval_required, true);
  assert.equal(result.provider_calls_enabled, false);
});

test("media provider gate does not reuse Gemini quota attestations for Z.AI", () => {
  const gate = mediaProviderGate({
    ZAI_API_KEY: "configured",
    GEMINI_FREE_QUOTA_CONFIRMED: "true",
    GEMINI_BILLING_MODE: "free",
    GEMINI_PAID_OVERAGE_DISABLED: "true",
    GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED: "true"
  }, "image_generation", "zai", "glm-image-candidate");
  assert.equal(gate.free_quota_or_paid_access_confirmed, false);
  assert.equal(gate.provider_calls_enabled, false);
  assert.equal(gate.reason, "ZAI_FREE_QUOTA_NOT_CONFIRMED");
});

test("media provider gate reads OpenRouter's grouped policy and still blocks unapproved media data scope", () => {
  const gate = mediaProviderGate({
    OPENROUTER_API_KEY: "configured",
    OPENROUTER_POLICY_JSON: JSON.stringify({
      billing_mode: "free",
      free_quota_confirmed: true,
      paid_overage_disabled: true
    })
  }, "image_generation", "openrouter", "some-image-model");
  assert.equal(gate.account_key_configured, true);
  assert.equal(gate.billing_mode_free, true);
  assert.equal(gate.free_quota_or_paid_access_confirmed, true);
  assert.equal(gate.paid_overage_disabled, true);
  assert.equal(gate.data_policy_accepted, false);
  assert.equal(gate.provider_calls_enabled, false);
  assert.equal(gate.reason, "OPENROUTER_DATA_POLICY_NOT_ACCEPTED");
});

test("Gemini media jobs require the operation-specific quota attestation", () => {
  const base = {
    GEMINI_API_KEY: "configured",
    GEMINI_FREE_QUOTA_CONFIRMED: "true",
    GEMINI_BILLING_MODE: "free",
    GEMINI_PAID_OVERAGE_DISABLED: "true",
    GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED: "true"
  };
  const blocked = mediaProviderGate(base, "image_generation", "gemini", "image-model");
  assert.equal(blocked.operation_free_quota_confirmed, false);
  assert.equal(blocked.reason, "GEMINI_OPERATION_FREE_QUOTA_NOT_CONFIRMED");
  const eligiblePolicyButMissingAdapter = mediaProviderGate({
    ...base,
    GEMINI_TTS_FREE_QUOTA_CONFIRMED: "true"
  }, "voice_generation", "gemini", "tts-model");
  assert.equal(eligiblePolicyButMissingAdapter.operation_free_quota_confirmed, true);
  assert.equal(eligiblePolicyButMissingAdapter.reason, "MEDIA_PROVIDER_ADAPTER_NOT_IMPLEMENTED");
  assert.equal(eligiblePolicyButMissingAdapter.provider_calls_enabled, false);
});


test("provider-specific Z.AI policy flags are normalized without enabling an unimplemented adapter", () => {
  const gate = mediaProviderGate({
    ZAI_API_KEY: "configured",
    ZAI_BILLING_MODE: "free",
    ZAI_FREE_QUOTA_CONFIRMED: " TRUE ",
    ZAI_PAID_OVERAGE_DISABLED: " true ",
    ZAI_FREE_TIER_DATA_POLICY_ACCEPTED: "TRUE"
  }, "image_generation", "zai", "glm-image-candidate");
  assert.equal(gate.account_key_configured, true);
  assert.equal(gate.billing_mode_free, true);
  assert.equal(gate.free_quota_or_paid_access_confirmed, true);
  assert.equal(gate.paid_overage_disabled, true);
  assert.equal(gate.data_policy_accepted, true);
  assert.equal(gate.reason, "MEDIA_PROVIDER_ADAPTER_NOT_IMPLEMENTED");
  assert.equal(gate.provider_calls_enabled, false);
});
