function uniqueCodes(values) {
  return [...new Set((Array.isArray(values) ? values : [])
    .map(value => String(value || "").trim())
    .filter(value => /^[a-z0-9_:-]{1,100}$/i.test(value)))];
}

/**
 * Distinguishes core service health from optional feature readiness.
 * A feature policy block must never be reported as full platform readiness.
 */
export function buildHealthReport({
  coreBlockers = [],
  featureBlockers = [],
  capabilities = {}
} = {}) {
  const core = uniqueCodes(coreBlockers);
  const features = uniqueCodes(featureBlockers);
  const coreStatus = core.length ? "degraded" : "ok";
  const featureStatus = features.length ? "partial" : "ready";
  return {
    status: core.length ? "degraded" : features.length ? "partial" : "ok",
    core_status: coreStatus,
    feature_status: featureStatus,
    core_blocker_count: core.length,
    feature_blockers: features,
    capabilities: capabilities && typeof capabilities === "object" && !Array.isArray(capabilities)
      ? capabilities
      : {}
  };
}
