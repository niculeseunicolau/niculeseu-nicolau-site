import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  wouldCreateDependencyCycle,
  classifyTaskFailure,
  checkExecutionBudget,
  reserveTaskRunProvider,
  classifyTaskExecutionResponse,
  buildExecutionDiagnostics
} from "../worker/execution-guard.js";
import { buildToolResultSynthesisPrompt } from "../worker/agent-output.js";

test("buildToolResultSynthesisPrompt emits real newlines, not literal backslash-n", () => {
  const prompt = buildToolResultSynthesisPrompt({
    basePrompt: "Base instruction",
    taskBrief: "Brief text",
    draft: "Draft text",
    toolResults: [{ tool: "crm.lead.read", status: "completed", result: { lead_id: "123" } }]
  });
  assert.ok(!prompt.includes("\\n\\n"), "prompt must not contain literal \\n\\n sequences");
  assert.ok(prompt.includes("\n\n"), "prompt must contain actual newline separators");
});

test("wouldCreateDependencyCycle catches self-cycles and multi-hop cycles", () => {
  const edges = [
    { task_id: "b", depends_on_task_id: "a" },
    { task_id: "c", depends_on_task_id: "b" }
  ];
  assert.equal(wouldCreateDependencyCycle(edges, "a", "a"), true);
  assert.equal(wouldCreateDependencyCycle(edges, "a", "c"), true);
  assert.equal(wouldCreateDependencyCycle(edges, "d", "c"), false);
  assert.equal(wouldCreateDependencyCycle(edges, "d", "a"), false);
});

test("classifyTaskFailure distinguishes blocked, format, quota, policy, timeout and idempotency errors", () => {
  assert.equal(classifyTaskFailure("DEPENDENCY_FAILED: parent failed", 0, 3).category, "dependency_blocked");
  assert.equal(classifyTaskFailure("AGENT_DELIVERABLE_TYPE_INVALID: bogus", 1, 3).category, "invalid_deliverable_format");
  assert.equal(classifyTaskFailure("AI_NO_FREE_QUOTA_CONFIRMED_PROVIDER", 1, 3).category, "provider_policy_blocked");
  assert.equal(classifyTaskFailure("HTTP 429 rate limit exceeded", 1, 3).category, "provider_quota_or_availability");
  assert.equal(classifyTaskFailure("HTTP 429 rate limit exceeded", 1, 3).retryable, true);
  assert.equal(classifyTaskFailure("HTTP 429 rate limit exceeded", 3, 3).retryable, false);
  assert.equal(classifyTaskFailure("Execution lease expired", 1, 3).category, "timeout_or_lease_expired");
  assert.equal(classifyTaskFailure("TOOL_IDEMPOTENCY_ARGUMENT_MISMATCH: web.search", 1, 3).retryable, false);
  assert.equal(classifyTaskFailure("AGENT_TOOL_IMPLEMENTATION_MISSING: image.generate", 1, 3).category, "tool_unimplemented");
  assert.equal(classifyTaskFailure("DOCUMENT_CREATE_ARGUMENTS_INVALID", 1, 3).category, "invalid_tool_arguments");
  assert.equal(classifyTaskFailure("AGENT_TOOL_SCHEMA_INVALID: document.create", 1, 3).category, "invalid_tool_schema");
  assert.equal(classifyTaskFailure("AGENT_TOOL_SCHEMA_INVALID: document.create", 1, 3).retryable, false);
  assert.equal(classifyTaskFailure("AGENT_TOOL_ARGUMENTS_INVALID: document.create", 1, 3).retryable, true);
  assert.equal(classifyTaskFailure("MEDIA_CAPABILITY_BLOCKED:vision:data_policy_accepted", 1, 3).category, "media_policy_blocked");
  assert.equal(classifyTaskFailure("MEDIA_CAPABILITY_BLOCKED:vision:data_policy_accepted", 1, 3).retryable, false);
});

test("checkExecutionBudget enforces concurrency, daily agent, daily provider, and monthly provider limits", async () => {
  const makeDb = ({ inProgress = 0, agentDaily = 0, provDaily = 0, provMonthly = 0 }) => ({
    prepare(sql) {
      return {
        bind() { return this; },
        async first() {
          if (sql.includes("status='in_progress'")) return { total: inProgress };
          if (sql.includes("usage_date=date('now')")) return { total: provDaily };
          if (sql.includes("substr(usage_date,1,7)")) return { total: provMonthly };
          if (sql.includes("FROM task_runs")) return { total: agentDaily };
          return { total: 0 };
        }
      };
    }
  });

  assert.equal((await checkExecutionBudget({ DB: makeDb({ inProgress: 2 }) })).reason, "CONCURRENCY_LIMIT_REACHED");
  assert.equal((await checkExecutionBudget({ DB: makeDb({ agentDaily: 12 }) }, { agentId: "sales" })).reason, "AGENT_DAILY_LIMIT_REACHED");
  assert.equal((await checkExecutionBudget({ DB: makeDb({ provDaily: 40 }) }, { provider: "gemini" })).reason, "PROVIDER_DAILY_LIMIT_REACHED");
  assert.equal((await checkExecutionBudget({ DB: makeDb({ provMonthly: 600 }) }, { provider: "gemini" })).reason, "PROVIDER_MONTHLY_LIMIT_REACHED");
  assert.equal((await checkExecutionBudget({ DB: makeDb({}) }, { agentId: "sales", provider: "gemini" })).allowed, true);
});

test("reserveTaskRunProvider atomically switches a running task within daily and monthly caps", async () => {
  let capturedSql = "";
  let capturedParams = [];
  const db = {
    prepare(sql) {
      capturedSql = sql;
      return {
        bind(...params) { capturedParams = params; return this; },
        async run() { return { meta: { changes: 1 } }; }
      };
    }
  };
  const result = await reserveTaskRunProvider({ DB: db }, { runId: "run-1", provider: "zai", model: "glm-4.7-flash" });
  assert.equal(result.allowed, true);
  assert.equal(result.provider, "zai");
  assert.equal(result.model, "glm-4.7-flash");
  assert.match(capturedSql, /UPDATE task_runs SET provider=\?,model_id=\? WHERE id=\? AND status='running'/);
  assert.match(capturedSql, /provider_usage_daily/);
  assert.match(capturedSql, /id<>\?/);
  assert.deepEqual(capturedParams.slice(0, 3), ["zai", "glm-4.7-flash", "run-1"]);
  assert.equal(capturedParams[6], 40);
  assert.equal(capturedParams[10], 600);
});

test("reserveTaskRunProvider fails closed when the provider cap is reached or D1 is unavailable", async () => {
  const blocked = await reserveTaskRunProvider({ DB: { prepare() { return { bind() { return this; }, async run() { return { meta: { changes: 0 } }; } }; } } }, { runId: "run-1", provider: "zai" });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, "PROVIDER_BUDGET_RESERVATION_BLOCKED");
  const unavailable = await reserveTaskRunProvider({ DB: { prepare() { throw new Error("D1 unavailable"); } } }, { runId: "run-1", provider: "zai" });
  assert.equal(unavailable.allowed, false);
  assert.equal(unavailable.reason, "PROVIDER_BUDGET_RESERVATION_UNAVAILABLE");
  const invalid = await reserveTaskRunProvider({ DB: {} }, { provider: "zai" });
  assert.equal(invalid.reason, "PROVIDER_BUDGET_RESERVATION_INPUT_INVALID");
});

test("checkExecutionBudget fails closed when DB check throws", async () => {
  const res = await checkExecutionBudget({ DB: { prepare() { throw new Error("D1 down"); } } });
  assert.equal(res.allowed, false);
  assert.equal(res.reason, "BUDGET_CHECK_UNAVAILABLE");
});


test("checkExecutionBudget fails closed when provider telemetry is unavailable", async () => {
  const db = {
    prepare(sql) {
      return {
        bind() { return this; },
        async first() {
          if (sql.includes("status='in_progress'")) return { total: 0 };
          if (sql.includes("provider_usage_daily")) throw new Error("telemetry unavailable");
          return { total: 0 };
        }
      };
    }
  };
  const result = await checkExecutionBudget({ DB: db }, { provider: "gemini" });
  assert.equal(result.allowed, false);
  assert.equal(result.reason, "BUDGET_CHECK_UNAVAILABLE");
});

test("scheduler outcome classifier never counts initiation or an unverified result as success", () => {
  assert.deepEqual(classifyTaskExecutionResponse(200, { ok: true, verification: { status: "passed" } }), { status: "completed", reason: null });
  assert.equal(classifyTaskExecutionResponse(200, { ok: true, verification: { status: "needs_human_review" } }).status, "pending_review");
  assert.equal(classifyTaskExecutionResponse(200, { ok: true }).status, "failed");
  assert.equal(classifyTaskExecutionResponse(200, { ok: true, verification: { status: "failed" } }).status, "failed");
  assert.equal(classifyTaskExecutionResponse(409, { error: "CONCURRENCY_LIMIT_REACHED" }).status, "blocked");
  assert.equal(classifyTaskExecutionResponse(502, { error: "Task execution failed" }).status, "failed");
});

test("worker scheduler passes the selected provider and inspects executeTask response", () => {
  const src = fs.readFileSync(new URL("../worker/index.js", import.meta.url), "utf8");
  assert.ok(src.includes("checkExecutionBudget(env,{agentId:candidate.agent_id,provider:runtime.provider})"));
  assert.ok(src.includes("const outcome=classifyTaskExecutionResponse(response?.status||502,payload)"));
  assert.ok(src.includes("const executionResults=[]"));
  assert.ok(src.includes("DEFAULT_EXECUTION_LIMITS.max_concurrent_tasks"));
  assert.ok(src.includes("env.DB.batch(["));
  assert.ok(src.includes("return {...preferred,provider,model,allowFallback:preferred.allowFallback};"));
  assert.ok(src.includes("reserveTaskRunProvider(env,{runId:options.taskRunId,provider:candidate,model:candidateModel})"));
  assert.ok(src.includes("taskRunId:runId"));
  assert.ok(src.includes("fallback_from:result.fallback_from||null"));
  assert.ok(src.includes("allowFallback:true,jsonMode:true,jsonSchema:AGENT_ACTION_PLAN_SCHEMA"));
  assert.ok(src.includes('attemptedProviders=new Set([String(result.provider||""),String(result.fallback_from||""),String(repairedResult.provider||""),String(repairedResult.fallback_from||"")].filter(Boolean))'));
});

test("buildExecutionDiagnostics surfaces audited 71/96/0 pattern and catalog/permission mismatches non-destructively", async () => {
  const db = {
    prepare(sql) {
      return {
        async all() {
          if (sql.includes("FROM tasks t LEFT JOIN agents")) {
            return {
              results: [
                { id: "t1", title: "Pesquisa", status: "failed", attempt_count: 3, max_attempts: 3, last_error: "HTTP 429 quota exceeded", agent_code: "SCOUT" },
                { id: "t2", title: "Copy", status: "pending", attempt_count: 0, max_attempts: 3, last_error: "DEPENDENCY_FAILED: parent", agent_code: "CREATOR" }
              ]
            };
          }
          if (sql.includes("GROUP BY lower(trim(t.title))")) {
            return { results: [{ norm_title: "pesquisa", agent_id: "a1", total: 2 }] };
          }
          if (sql.includes("FROM agent_tool_catalog")) {
            return {
              results: [
                { tool_key: "crm.lead.read", enabled: 1, requires_human_approval: 0, risk_level: "low" },
                { tool_key: "image.generate", enabled: 0, requires_human_approval: 0, risk_level: "medium" },
                { tool_key: "payment.execute", enabled: 0, requires_human_approval: 1, risk_level: "critical" }
              ]
            };
          }
          if (sql.includes("WHERE p.enabled=1 AND c.enabled=0")) {
            return { results: [{ tool_key: "image.generate", agent_code: "CREATOR", grant_enabled: 1, catalog_enabled: 0 }] };
          }
          return { results: [] };
        },
        async first() {
          if (sql.includes("FROM task_runs")) return { total: 96, completed: 40, failed: 56 };
          if (sql.includes("FROM task_tool_executions")) return { total: 0, completed: 0, failed: 0 };
          return { total: 0 };
        }
      };
    }
  };
  const diag = await buildExecutionDiagnostics({ DB: db });
  assert.equal(diag.non_destructive, true);
  assert.equal(diag.history_preserved, true);
  assert.equal(diag.task_runs.total, 96);
  assert.equal(diag.task_tool_executions.total, 0);
  assert.equal(diag.zero_tool_executions_alert, true);
  assert.equal(diag.failure_categories.provider_quota_or_availability, 1);
  assert.equal(diag.failure_categories.dependency_blocked, 1);
  assert.equal(diag.catalog_permission_mismatches.length, 1);
  assert.equal(diag.tool_states.find(t => t.tool_key === "image.generate").operational_state, "bloqueado");
  assert.equal(diag.tool_states.find(t => t.tool_key === "payment.execute").operational_state, "pendente_de_aprovacao");
});

test("worker/index.js excludes FOUNDER_ADVISOR from scheduler and fixes document markup regex", () => {
  const src = fs.readFileSync(new URL("../worker/index.js", import.meta.url), "utf8");
  assert.ok(src.includes('if(normalized==="FOUNDER_ADVISOR")return false;'));
  assert.ok(src.includes("a.code<>'FOUNDER_ADVISOR' WHERE t.status IN ('pending','failed')"));
  assert.ok(src.includes("if(/<script\\b|<iframe\\b|javascript:/i.test(content))"));
  assert.ok(!src.includes("if(/<script\\\\b|<iframe\\\\b|javascript:/i.test(content))"));
  assert.ok(src.includes('error_code:message.split(/[\\s:]/,1)[0].slice(0,80)'));
});
