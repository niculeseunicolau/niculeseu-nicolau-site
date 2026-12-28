import test from "node:test";
import assert from "node:assert/strict";
import { buildHealthReport } from "../worker/health.mjs";

test("health reports partial rather than full readiness when optional capabilities are blocked", () => {
  const report = buildHealthReport({
    coreBlockers: [],
    featureBlockers: ["b2_versioned_storage_usage_unverified"],
    capabilities: {
      ai_provider: "ready",
      media_storage: "configured_read_only",
      b2_writes: "blocked_usage_unverified"
    }
  });
  assert.equal(report.status, "partial");
  assert.equal(report.core_status, "ok");
  assert.equal(report.feature_status, "partial");
  assert.equal(report.core_blocker_count, 0);
  assert.deepEqual(report.feature_blockers, ["b2_versioned_storage_usage_unverified"]);
  assert.equal(report.capabilities.b2_writes, "blocked_usage_unverified");
});

test("health returns degraded when a core blocker exists, even if features are ready", () => {
  const report = buildHealthReport({
    coreBlockers: ["phase48_enterprise_crm"],
    featureBlockers: [],
    capabilities: { ai_provider: "ready" }
  });
  assert.equal(report.status, "degraded");
  assert.equal(report.core_status, "degraded");
  assert.equal(report.feature_status, "ready");
  assert.equal(report.core_blocker_count, 1);
});

test("health returns ok only when core and feature readiness are both clear", () => {
  const report = buildHealthReport({
    coreBlockers: [],
    featureBlockers: [],
    capabilities: { ai_provider: "ready", media_storage: "configured" }
  });
  assert.equal(report.status, "ok");
  assert.equal(report.core_status, "ok");
  assert.equal(report.feature_status, "ready");
  assert.deepEqual(report.feature_blockers, []);
});

test("health blocker codes are bounded, unique and do not echo arbitrary detail", () => {
  const report = buildHealthReport({
    coreBlockers: ["database", "database", "Authorization: Bearer secret"],
    featureBlockers: ["b2_versioned_storage_usage_unverified", "b2_versioned_storage_usage_unverified"]
  });
  assert.deepEqual(report.feature_blockers, ["b2_versioned_storage_usage_unverified"]);
  assert.deepEqual(report.core_blocker_count, 1);
});

test("provider readiness does not equate an eligible model route with a successful inference", async () => {
  const { summarizeProviderReadiness } = await import("../worker/health.mjs");
  const report = summarizeProviderReadiness({
    eligibleRoutes: [{ provider: "gemini", channel: "standard" }],
    healthRows: [],
    now: Date.parse("2026-12-28T22:00:00.000Z")
  });
  assert.equal(report.status, "eligible_unverified");
  assert.equal(report.eligible_route_count, 1);
  assert.equal(report.verified_recent_route_count, 0);
  assert.equal(report.unverified_route_count, 1);
});

test("provider readiness reports partial verification when only one eligible lane has recent success", async () => {
  const { summarizeProviderReadiness } = await import("../worker/health.mjs");
  const report = summarizeProviderReadiness({
    eligibleRoutes: [
      { provider: "gemini", channel: "standard" },
      { provider: "gemini", channel: "advanced" },
      { provider: "zai", channel: "advanced" }
    ],
    healthRows: [
      { provider: "gemini", channel: "advanced", last_success_at: "2026-12-28T21:50:00.000Z", circuit_open_until: null },
      { provider: "gemini", channel: "standard", last_success_at: "2026-12-19T08:06:51.759Z", circuit_open_until: null },
      { provider: "zai", channel: "advanced", last_success_at: null, circuit_open_until: null }
    ],
    now: Date.parse("2026-12-28T22:00:00.000Z")
  });
  assert.equal(report.status, "partially_verified");
  assert.equal(report.eligible_route_count, 3);
  assert.equal(report.verified_recent_route_count, 1);
  assert.equal(report.unverified_route_count, 2);
  assert.equal(report.verified_provider_count, 1);
});

test("provider readiness requires every eligible lane to have a recent success and closed circuit", async () => {
  const { summarizeProviderReadiness } = await import("../worker/health.mjs");
  const report = summarizeProviderReadiness({
    eligibleRoutes: [
      { provider: "gemini", channel: "standard" },
      { provider: "zai", channel: "advanced" }
    ],
    healthRows: [
      { provider: "gemini", channel: "standard", last_success_at: "2026-12-28T21:55:00.000Z", circuit_open_until: null },
      { provider: "zai", channel: "advanced", last_success_at: "2026-12-28T21:56:00.000Z", circuit_open_until: "2026-12-28 22:10:00" }
    ],
    now: Date.parse("2026-12-28T22:00:00.000Z")
  });
  assert.equal(report.status, "partially_verified");
  assert.equal(report.verified_recent_route_count, 1);
  assert.equal(report.unverified_route_count, 1);
});

test("provider readiness fails closed for malformed timestamps and has no eligible-route state", async () => {
  const { summarizeProviderReadiness } = await import("../worker/health.mjs");
  const empty = summarizeProviderReadiness({ eligibleRoutes: [], healthRows: [] });
  assert.equal(empty.status, "no_eligible_route");
  const malformed = summarizeProviderReadiness({
    eligibleRoutes: [{ provider: "zai", channel: "standard" }],
    healthRows: [{ provider: "zai", channel: "standard", last_success_at: "not-a-date", circuit_open_until: "unknown" }]
  });
  assert.equal(malformed.status, "eligible_unverified");
  assert.equal(malformed.verified_recent_route_count, 0);
});
