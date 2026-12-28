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
