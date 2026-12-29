function uniqueCodes(values) {
  return [...new Set((Array.isArray(values) ? values : [])
    .map(value => String(value || "").trim())
    .filter(value => /^[a-z0-9_:-]{1,100}$/i.test(value)))];
}


const DEFAULT_PROVIDER_VERIFICATION_WINDOW_MS = 24 * 60 * 60 * 1000;

function parseHealthTimestamp(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Reports evidence from successful provider requests, not from environment
 * variables or model-catalogue entries. Every eligible provider/channel lane
 * must have a recent success and no open/unknown circuit to count as verified.
 */
export function summarizeProviderReadiness({
  eligibleRoutes = [],
  healthRows = [],
  now = Date.now(),
  maxAgeMs = DEFAULT_PROVIDER_VERIFICATION_WINDOW_MS
} = {}) {
  const routes = [...new Map((Array.isArray(eligibleRoutes) ? eligibleRoutes : [])
    .map(route => ({
      provider: String(route?.provider || "").trim().toLowerCase(),
      channel: String(route?.channel || "").trim().toLowerCase()
    }))
    .filter(route => /^[a-z0-9_-]{1,40}$/.test(route.provider)
      && ["standard", "advanced"].includes(route.channel))
    .map(route => [`${route.provider}:${route.channel}`, route])).values()];
  const rows = Array.isArray(healthRows) ? healthRows : [];
  const nowMs = Number.isFinite(Number(now)) ? Number(now) : Date.now();
  const ageLimit = Math.max(60_000, Math.min(7 * 24 * 60 * 60 * 1000, Number(maxAgeMs) || DEFAULT_PROVIDER_VERIFICATION_WINDOW_MS));
  const verified = [];
  let latestSuccessMs = null;

  for (const route of routes) {
    const row = rows.find(item => String(item?.provider || "").toLowerCase() === route.provider
      && String(item?.channel || "").toLowerCase() === route.channel);
    const successMs = parseHealthTimestamp(row?.last_success_at);
    const circuitValue = row?.circuit_open_until;
    const circuitMs = circuitValue ? parseHealthTimestamp(String(circuitValue).replace(" ", "T") + (String(circuitValue).includes("Z") ? "" : "Z")) : null;
    const circuitUnknown = Boolean(circuitValue) && circuitMs === null;
    const circuitOpen = Boolean(circuitValue) && (circuitUnknown || circuitMs > nowMs);
    const recentSuccess = successMs !== null && successMs <= nowMs && nowMs - successMs <= ageLimit;
    if (recentSuccess && !circuitOpen) {
      verified.push(route);
      latestSuccessMs = latestSuccessMs === null ? successMs : Math.max(latestSuccessMs, successMs);
    }
  }

  const verifiedProviders = new Set(verified.map(route => route.provider));
  const verifiedCount = verified.length;
  const status = routes.length === 0
    ? "no_eligible_route"
    : verifiedCount === 0
      ? "eligible_unverified"
      : verifiedCount === routes.length
        ? "verified_recently"
        : "partially_verified";

  return {
    status,
    eligible_route_count: routes.length,
    verified_recent_route_count: verifiedCount,
    unverified_route_count: routes.length - verifiedCount,
    verified_provider_count: verifiedProviders.size,
    latest_success_at: latestSuccessMs === null ? null : new Date(latestSuccessMs).toISOString(),
    verification_window_hours: Math.round(ageLimit / (60 * 60 * 1000))
  };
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
