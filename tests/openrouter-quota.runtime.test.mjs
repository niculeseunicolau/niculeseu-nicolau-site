import test from "node:test";
import assert from "node:assert/strict";
import {
  readOpenRouterFreeQuota,
  reserveOpenRouterRequest,
  finishOpenRouterRequest
} from "../worker/openrouter-quota.js";

function installQuotaResponse(data, status=200) {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++;
    assert.equal(String(url), "https://openrouter.ai/api/v1/key");
    assert.equal(init.method, "GET");
    assert.equal(init.headers.Authorization, "Bearer test-openrouter-key");
    return new Response(JSON.stringify({ data }), {
      status,
      headers: { "content-type": "application/json" }
    });
  };
  return { restore: () => { globalThis.fetch = original; }, calls: () => calls };
}

test("OpenRouter live quota reader exposes the real account daily free-model quota", async () => {
  const stub = installQuotaResponse({
    is_free_tier: true,
    free_model_daily_requests: { used: 12, limit: 50, remaining: 38 }
  });
  try {
    const result = await readOpenRouterFreeQuota({ OPENROUTER_API_KEY: "test-openrouter-key" });
    assert.equal(result.status, "available");
    assert.equal(result.free_tier, true);
    assert.equal(result.used, 12);
    assert.equal(result.limit, 50);
    assert.equal(result.remaining, 38);
    assert.match(result.checked_at, /^\d{4}-/);
    assert.equal(stub.calls(), 1);
  } finally { stub.restore(); }
});

test("OpenRouter quota reader blocks accounts that have bought credits", async () => {
  const stub = installQuotaResponse({
    is_free_tier: false,
    free_model_daily_requests: { used: 0, limit: 1000, remaining: 1000 }
  });
  try {
    const result = await readOpenRouterFreeQuota({ OPENROUTER_API_KEY: "test-openrouter-key" });
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, "OPENROUTER_ACCOUNT_NOT_ON_UNPURCHASED_FREE_TIER");
  } finally { stub.restore(); }
});

test("OpenRouter quota reader fails closed on unknown or over-free-tier limits", async () => {
  for (const daily of [
    { used: 0, limit: 1000, remaining: 1000 },
    { used: 5, limit: 50, remaining: 51 },
    { used: 30, limit: 50, remaining: 25 },
    { used: "unknown", limit: 50, remaining: 50 }
  ]) {
    const stub = installQuotaResponse({ is_free_tier: true, free_model_daily_requests: daily });
    try {
      const result = await readOpenRouterFreeQuota({ OPENROUTER_API_KEY: "test-openrouter-key" });
      assert.equal(result.status, "blocked");
      assert.equal(result.reason, "OPENROUTER_FREE_MODEL_QUOTA_NOT_CONFIRMED");
    } finally { stub.restore(); }
  }
});

test("OpenRouter reservation clamps platform limits below provider limits and records only metadata", async () => {
  const stub = installQuotaResponse({
    is_free_tier: true,
    free_model_daily_requests: { used: 5, limit: 50, remaining: 45 }
  });
  let statement = "";
  let bound = [];
  const db = {
    prepare(sql) {
      statement = sql;
      return {
        first: async () => ({ request_count: 0 }),
        bind(...values) {
          bound = values;
          return { run: async () => ({ meta: { changes: 1 } }) };
        }
      };
    }
  };
  try {
    const result = await reserveOpenRouterRequest(
      {
        OPENROUTER_API_KEY: "test-openrouter-key",
        OPENROUTER_DAILY_LIMIT: "500",
        OPENROUTER_RPM_LIMIT: "500",
        DB: db
      },
      { model: "z-ai/glm-5.3:free", channel: "standard" }
    );
    assert.equal(result.status, "reserved");
    assert.equal(result.quota.remaining, 45);
    assert.equal(result.platform_daily_limit, 35);
    assert.equal(result.platform_per_minute_limit, 15);
    assert.equal(bound[1], "z-ai/glm-5.3:free");
    assert.equal(bound[2], "standard");
    assert.equal(bound[3], 35);
    assert.equal(bound[4], 15);
    assert.match(statement, /COUNT\(\*\)/);
    assert.match(statement, /date\('now'\)/);
    assert.match(statement, /-60 seconds/);
    assert.equal(statement.includes("prompt"), false);
  } finally { stub.restore(); }
});

test("OpenRouter daily cap subtracts external usage, not Pechoty requests already in its ledger", async () => {
  const stub = installQuotaResponse({
    is_free_tier: true,
    free_model_daily_requests: { used: 12, limit: 50, remaining: 38 }
  });
  const bound = [];
  let insertSql = "";
  let selectSql = "";
  const db = {
    prepare(sql) {
      if (sql.startsWith("SELECT COUNT(*)")) {
        selectSql = sql;
        return { first: async () => ({ request_count: 5 }) };
      }
      insertSql = sql;
      return {
        bind(...values) {
          bound.push(...values);
          return { run: async () => ({ meta: { changes: 1 } }) };
        }
      };
    }
  };
  try {
    const result = await reserveOpenRouterRequest(
      {
        OPENROUTER_API_KEY: "test-openrouter-key",
        OPENROUTER_POLICY_JSON: JSON.stringify({ daily_limit: 40, rpm_limit: 15 }),
        DB: db
      },
      { model: "z-ai/glm-5.3:free", channel: "standard" }
    );
    // OpenRouter used=12 includes five Pechoty requests, so only seven are external.
    // The app may therefore reserve up to 33 Pechoty requests in total, not 28.
    assert.equal(result.status, "reserved");
    assert.equal(result.platform_daily_limit, 33);
    assert.equal(bound[3], 33);
    assert.equal(bound[4], 15);
    assert.match(selectSql, /COUNT\(\*\)/);
    assert.match(selectSql, /usage_date=date\('now'\)/);
    assert.match(insertSql, /COUNT\(\*\)/);
  } finally { stub.restore(); }
});

test("OpenRouter reservation blocks if the daily ledger cannot be read", async () => {
  const stub = installQuotaResponse({
    is_free_tier: true,
    free_model_daily_requests: { used: 1, limit: 50, remaining: 49 }
  });
  const db = {
    prepare() {
      return {
        first: async () => { throw new Error("read failed"); }
      };
    }
  };
  try {
    const result = await reserveOpenRouterRequest(
      { OPENROUTER_API_KEY: "test-openrouter-key", DB: db },
      { model: "z-ai/glm-5.3:free", channel: "standard" }
    );
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, "OPENROUTER_QUOTA_LEDGER_UNAVAILABLE");
  } finally { stub.restore(); }
});

test("OpenRouter reservation fails closed when the quota ledger is missing or the cap is exhausted", async () => {
  const stub = installQuotaResponse({
    is_free_tier: true,
    free_model_daily_requests: { used: 50, limit: 50, remaining: 0 }
  });
  try {
    const exhausted = await reserveOpenRouterRequest(
      {
        OPENROUTER_API_KEY: "test-openrouter-key",
        DB: {
          prepare(sql) {
            if (sql.startsWith("SELECT COUNT(*)")) return { first: async () => ({ request_count: 0 }) };
            throw new Error("must not write");
          }
        }
      },
      { model: "z-ai/glm-5.3:free", channel: "standard" }
    );
    assert.equal(exhausted.status, "blocked");
    assert.equal(exhausted.reason, "OPENROUTER_FREE_QUOTA_EXHAUSTED");
  } finally { stub.restore(); }

  const stub2 = installQuotaResponse({
    is_free_tier: true,
    free_model_daily_requests: { used: 1, limit: 50, remaining: 49 }
  });
  try {
    const noLedger = await reserveOpenRouterRequest(
      { OPENROUTER_API_KEY: "test-openrouter-key" },
      { model: "z-ai/glm-5.3:free", channel: "standard" }
    );
    assert.equal(noLedger.status, "blocked");
    assert.equal(noLedger.reason, "OPENROUTER_QUOTA_LEDGER_UNAVAILABLE");
  } finally { stub2.restore(); }
});

test("OpenRouter records failed attempts as consumed reservations", async () => {
  let bound = [];
  const env = {
    DB: {
      prepare(sql) {
        assert.match(sql, /UPDATE openrouter_request_reservations/);
        return {
          bind(...values) {
            bound = values;
            return { run: async () => ({ meta: { changes: 1 } }) };
          }
        };
      }
    }
  };
  const result = await finishOpenRouterRequest(env, "reservation-123", "failed");
  assert.equal(result, true);
  assert.equal(bound[0], "failed");
  assert.equal(bound[1], "reservation-123");
});
