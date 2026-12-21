import { openRouterPolicyValue } from "./mothership.js";
const MAX_FREE_DAILY_REQUESTS = 50;
const DEFAULT_PLATFORM_DAILY_LIMIT = 40;
const DEFAULT_PLATFORM_PER_MINUTE_LIMIT = 15;

function boundedLimit(value, fallback, maximum) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(maximum, Math.floor(parsed));
}

export async function readOpenRouterFreeQuota(env = {}) {
  if (!String(env.OPENROUTER_API_KEY || "").trim()) {
    return { status: "unavailable", reason: "OPENROUTER_API_KEY_MISSING" };
  }
  let response;
  try {
    response = await fetch("https://openrouter.ai/api/v1/key", {
      method: "GET",
      headers: {
        Authorization: "Bearer " + String(env.OPENROUTER_API_KEY).trim(),
        Accept: "application/json",
        "Cache-Control": "no-store"
      }
    });
  } catch {
    return { status: "unavailable", reason: "OPENROUTER_QUOTA_NETWORK_ERROR" };
  }
  let payload = {};
  try { payload = await response.json(); } catch {}
  if (!response.ok) {
    return { status: "unavailable", reason: "OPENROUTER_QUOTA_HTTP_ERROR", http_status: response.status };
  }
  const data = payload?.data || {};
  if (data.is_free_tier !== true) {
    return {
      status: "blocked",
      reason: "OPENROUTER_ACCOUNT_NOT_ON_UNPURCHASED_FREE_TIER",
      free_tier: typeof data.is_free_tier === "boolean" ? data.is_free_tier : null
    };
  }
  const daily = data.free_model_daily_requests || {};
  const used = Number(daily.used);
  const limit = Number(daily.limit);
  const remaining = Number(daily.remaining);
  if (!Number.isInteger(used) || !Number.isInteger(limit) || !Number.isInteger(remaining) ||
      limit < 1 || limit > MAX_FREE_DAILY_REQUESTS || used < 0 ||
      remaining < 0 || remaining > limit || used + remaining > limit) {
    return {
      status: "blocked",
      reason: "OPENROUTER_FREE_MODEL_QUOTA_NOT_CONFIRMED",
      daily_limit: Number.isFinite(limit) ? limit : null
    };
  }
  return {
    status: "available",
    free_tier: typeof data.is_free_tier === "boolean" ? data.is_free_tier : null,
    used,
    limit,
    remaining,
    checked_at: new Date().toISOString()
  };
}

export async function reserveOpenRouterRequest(env = {}, { model, channel } = {}) {
  const quota = await readOpenRouterFreeQuota(env);
  if (quota.status !== "available") return { status: "blocked", reason: quota.reason, quota };
  if (!env.DB || typeof env.DB.prepare !== "function") {
    return { status: "blocked", reason: "OPENROUTER_QUOTA_LEDGER_UNAVAILABLE", quota };
  }
  let appRequestsRecorded = 0;
  try {
    const ledgerUsage = await env.DB.prepare(
      "SELECT COUNT(*) AS request_count FROM openrouter_request_reservations WHERE provider='openrouter' AND usage_date=date('now')"
    ).first();
    const count = Number(ledgerUsage?.request_count);
    if (!Number.isSafeInteger(count) || count < 0) {
      return { status: "blocked", reason: "OPENROUTER_QUOTA_LEDGER_UNAVAILABLE", quota };
    }
    appRequestsRecorded = count;
  } catch {
    return { status: "blocked", reason: "OPENROUTER_QUOTA_LEDGER_UNAVAILABLE", quota };
  }
  // The provider usage counter already includes completed Pechoty requests.
  // Subtract this app's own ledger count before applying the platform ceiling,
  // otherwise the same requests would be counted twice.
  const externalRequestsUsed = Math.max(0, quota.used - appRequestsRecorded);
  const platformDailyCeiling = boundedLimit(openRouterPolicyValue(env, "OPENROUTER_DAILY_LIMIT"), DEFAULT_PLATFORM_DAILY_LIMIT, 40);
  const dailyLimit = Math.min(quota.remaining, Math.max(0, platformDailyCeiling - externalRequestsUsed));
  const perMinuteLimit = boundedLimit(openRouterPolicyValue(env, "OPENROUTER_RPM_LIMIT"), DEFAULT_PLATFORM_PER_MINUTE_LIMIT, 15);
  if (dailyLimit < 1 || perMinuteLimit < 1) {
    return { status: "blocked", reason: "OPENROUTER_FREE_QUOTA_EXHAUSTED", quota };
  }
  const reservationId = crypto.randomUUID();
  const statement = [
    "INSERT INTO openrouter_request_reservations",
    "(id,provider,model,channel,usage_date,reserved_at,status)",
    "SELECT ?, 'openrouter', ?, ?, date('now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'), 'reserved'",
    "WHERE (SELECT COUNT(*) FROM openrouter_request_reservations",
    "WHERE provider='openrouter' AND usage_date=date('now')) < ?",
    "AND (SELECT COUNT(*) FROM openrouter_request_reservations",
    "WHERE provider='openrouter' AND reserved_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-60 seconds')) < ?"
  ].join(" ");
  try {
    const result = await env.DB.prepare(statement)
      .bind(reservationId, String(model || ""), String(channel || "standard"), dailyLimit, perMinuteLimit)
      .run();
    if (Number(result?.meta?.changes || 0) !== 1) {
      return {
        status: "blocked",
        reason: "OPENROUTER_PLATFORM_RATE_LIMIT_REACHED",
        quota,
        daily_limit: dailyLimit,
        per_minute_limit: perMinuteLimit
      };
    }
  } catch {
    return { status: "blocked", reason: "OPENROUTER_QUOTA_LEDGER_UNAVAILABLE", quota };
  }
  return {
    status: "reserved",
    reservation_id: reservationId,
    quota,
    platform_daily_limit: dailyLimit,
    platform_per_minute_limit: perMinuteLimit
  };
}

export async function finishOpenRouterRequest(env = {}, reservationId, outcome) {
  if (!env.DB || !reservationId) return false;
  const status = outcome === "succeeded" ? "succeeded" : "failed";
  try {
    const result = await env.DB.prepare(
      "UPDATE openrouter_request_reservations SET status=?, completed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='reserved'"
    ).bind(status, String(reservationId)).run();
    return Number(result?.meta?.changes || 0) === 1;
  } catch {
    return false;
  }
}
