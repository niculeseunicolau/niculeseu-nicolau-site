import test from "node:test";
import assert from "node:assert/strict";
import { handleNanoBananaJobRequest, validateNanoBananaOutputUrl } from "../worker/nano-banana-jobs.js";

function fakeDb(job) {
  return {
    prepare() {
      return {
        bind() {
          return {
            async first() { return job; },
            async run() { return { meta: { changes: 1 } }; }
          };
        }
      };
    }
  };
}

test("output URL accepts only explicitly allowlisted HTTPS hosts", () => {
  const env = { NANOBANANA_OUTPUT_HOSTS: "cdn.example.test,images.example.test" };
  assert.equal(validateNanoBananaOutputUrl("https://cdn.example.test/image.png", env).hostname, "cdn.example.test");
  assert.throws(() => validateNanoBananaOutputUrl("https://unknown.example.test/image.png", env), /NANOBANANA_RESULT_HOST_NOT_ALLOWED/);
});

test("output URL rejects HTTP, credentials, ports, IP literals and fragments", () => {
  const env = { NANOBANANA_OUTPUT_HOSTS: "cdn.example.test,127.0.0.1" };
  const urls = [
    "http://cdn.example.test/image.png",
    "https://user:pass@cdn.example.test/image.png",
    "https://cdn.example.test:8443/image.png",
    "https://127.0.0.1/image.png",
    "https://localhost/image.png",
    "https://cdn.example.test/image.png#fragment"
  ];
  for (const url of urls) assert.throws(() => validateNanoBananaOutputUrl(url, env));
});

test("output URL fails closed without a configured hostname allowlist", () => {
  assert.throws(() => validateNanoBananaOutputUrl("https://cdn.example.test/image.png", {}), /NANOBANANA_RESULT_HOST_NOT_ALLOWED/);
});

test("job approval requires the explicit approve boolean and never calls the provider otherwise", async () => {
  const id = "123e4567-e89b-42d3-a456-426614174000";
  let fetchCalls = 0;
  const env = { DB: fakeDb({
    id, requested_by: "founder", agent_code: "PRODUCER", operation: "image_generation",
    provider: "nano_banana", model_id: "nano-banana-2", provider_operation_id: null,
    status: "awaiting_approval", input_json: JSON.stringify({ prompt: "test image" }),
    result_json: null, metadata_json: "{}", approval_required: 1, approved_by: null,
    approved_at: null, retention_expires_at: "2027-01-19T00:00:00Z"
  }) };
  const request = new Request("https://example.test/api/admin/media-jobs/" + id + "/approve", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approve: false })
  });
  const response = await handleNanoBananaJobRequest({
    env, request, url: new URL(request.url), session: { role: "founder", actor_id: "founder" },
    json: (body, status = 200) => Response.json(body, { status }),
    logSecurity: async () => {},
    fetchImpl: async () => { fetchCalls++; throw new Error("must not be called"); }
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "EXPLICIT_APPROVAL_REQUIRED" });
  assert.equal(fetchCalls, 0);
});

test("approval refuses to start a billable task until output host allowlist is configured", async () => {
  const id = "123e4567-e89b-42d3-a456-426614174000";
  let fetchCalls = 0;
  const env = {
    NANOBANANA_API_KEY: "test-key",
    NANOBANANA_FREE_CREDITS_CONFIRMED: "true",
    NANOBANANA_PAID_OVERAGE_DISABLED: "true",
    NANOBANANA_IMAGE_ENABLED: "true",
    NANOBANANA_EXECUTION_APPROVED: "true",
    MEDIA_BUCKET: { put: async () => {}, get: async () => {}, delete: async () => {} },
    DB: fakeDb({
      id, requested_by: "founder", agent_code: "PRODUCER", operation: "image_generation",
      provider: "nano_banana", model_id: "nano-banana-2", provider_operation_id: null,
      status: "awaiting_approval", input_json: JSON.stringify({ prompt: "test image" }),
      result_json: null, metadata_json: "{}", approval_required: 1, approved_by: null,
      approved_at: null, retention_expires_at: "2027-01-19T00:00:00Z"
    })
  };
  const request = new Request("https://example.test/api/admin/media-jobs/" + id + "/approve", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approve: true })
  });
  const response = await handleNanoBananaJobRequest({
    env, request, url: new URL(request.url), session: { role: "founder", actor_id: "founder" },
    json: (body, status = 200) => Response.json(body, { status }),
    logSecurity: async () => {},
    fetchImpl: async () => { fetchCalls++; throw new Error("must not be called"); }
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, "NANOBANANA_OUTPUT_HOST_ALLOWLIST_REQUIRED");
  assert.equal(fetchCalls, 0);
});
