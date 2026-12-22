import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../worker/pipelines.js", import.meta.url), "utf8");
const { handlePipelineRequest } = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));

const template = {
  template_key: "sample_pipeline", version: 1, name: "Sample",
  definition_json: JSON.stringify({ steps: [
    { key: "research", title: "Research", agent_code: "SCOUT", description: "Research facts", acceptance_criteria: ["Sources documented"], execution_channel: "standard" },
    { key: "review", title: "Review", agent_code: "ANALYST", description: "Review output", acceptance_criteria: ["Evidence checked"], execution_channel: "advanced" }
  ] })
};

function harness({ role = "founder", existing = null, missingAgents = [], verified = 0, total = 2, runStatus = "active", failBatch = false, failLog = false } = {}) {
  const state = { batch: [], events: [], updates: [], reads: [] };
  const DB = {
    prepare(sql) {
      const statement = {
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          state.reads.push(sql);
          if (sql.includes("SELECT id,status FROM pipeline_runs WHERE idempotency_key")) return existing;
          if (sql.includes("FROM pipeline_templates WHERE template_key")) return template;
          if (sql.includes("FROM agents WHERE status='active'")) return { results: ["SCOUT", "ANALYST"].filter(code => !missingAgents.includes(code)).map(code => ({ id: "agent-" + code, code, name: code, department: "Ops" })) };
          if (sql.includes("SELECT id,title,status FROM pipeline_runs")) return { id: "run-1", title: "Run", status: runStatus };
          if (sql.includes("SELECT COUNT(*) AS total")) return { total, verified };
          return null;
        },
        async all() {
          state.reads.push(sql);
          if (sql.includes("SELECT template_key,version,name")) return { results: [template] };
          if (sql.includes("FROM agents WHERE status='active'")) return { results: ["SCOUT", "ANALYST"].filter(code => !missingAgents.includes(code)).map(code => ({ id: "agent-" + code, code, name: code, department: "Ops" })) };
          if (sql.includes("SELECT r.id,r.template_key")) return { results: [] };
          if (sql.includes("SELECT s.pipeline_run_id")) return { results: [] };
          return { results: [] };
        },
        async run() {
          state.updates.push({ sql, values: this.values });
          return { meta: { changes: 1 } };
        }
      };
      return statement;
    },
    async batch(statements) {
      if (failBatch) throw new Error("simulated D1 batch failure");
      state.batch = statements;
      return statements.map(() => ({ meta: { changes: 1 } }));
    }
  };
  const env = { DB };
  const logEvent = async (_env, event) => {
    if (failLog) throw new Error("simulated event log failure");
    state.events.push(event);
  };
  return { env, state, logEvent, session: { role, actor_id: "actor-1" } };
}

async function call(ctx, method, path, body) {
  const request = new Request("https://unit.test" + path, {
    method, headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const response = await handlePipelineRequest({
    env: ctx.env, request, url: new URL(request.url), session: ctx.session,
    json: (data, status = 200) => new Response(JSON.stringify(data), { status }),
    logEvent: ctx.logEvent, summarizeOperationalError: () => "OPERATION_FAILED"
  });
  return { status: response.status, body: await response.json() };
}

test("pipeline templates and runs are readable without write permission", async () => {
  const ctx = harness({ role: "operator" });
  const result = await call(ctx, "GET", "/api/admin/pipelines");
  assert.equal(result.status, 200);
  assert.equal(result.body.templates.length, 1);
  assert.equal(result.body.can_create, false);
  assert.equal(result.body.can_review, false);
});

test("operator cannot create a pipeline", async () => {
  const ctx = harness({ role: "operator" });
  const result = await call(ctx, "POST", "/api/admin/pipelines", {
    template_key: "sample_pipeline", title: "Valid title", objective: "A sufficiently detailed objective", idempotency_key: "request-1"
  });
  assert.equal(result.status, 403);
  assert.equal(ctx.state.batch.length, 0);
});

test("founder creates durable tasks and dependency chain once", async () => {
  const ctx = harness();
  const result = await call(ctx, "POST", "/api/admin/pipelines", {
    template_key: "sample_pipeline", title: "Valid title", objective: "A sufficiently detailed objective", idempotency_key: "request-1"
  });
  assert.equal(result.status, 201);
  assert.equal(result.body.idempotent_reuse, false);
  assert.equal(result.body.task_ids.length, 2);
  assert.equal(ctx.state.batch.length, 6); // run + two tasks + two steps + one dependency
  assert.equal(ctx.state.events.length, 1);
  assert.equal(ctx.state.events[0].payload.external_effects, false);
});

test("repeat submission reuses the existing idempotency record", async () => {
  const ctx = harness({ existing: { id: "existing-run", status: "active" } });
  const result = await call(ctx, "POST", "/api/admin/pipelines", {
    template_key: "sample_pipeline", title: "Valid title", objective: "A sufficiently detailed objective", idempotency_key: "request-1"
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.id, "existing-run");
  assert.equal(result.body.idempotent_reuse, true);
  assert.equal(ctx.state.batch.length, 0);
});

test("pipeline refuses to start when a required agent is unavailable", async () => {
  const ctx = harness({ missingAgents: ["ANALYST"] });
  const result = await call(ctx, "POST", "/api/admin/pipelines", {
    template_key: "sample_pipeline", title: "Valid title", objective: "A sufficiently detailed objective", idempotency_key: "request-2"
  });
  assert.equal(result.status, 409);
  assert.deepEqual(result.body.agents, ["ANALYST"]);
  assert.equal(ctx.state.batch.length, 0);
});

test("review is blocked until every step is independently verified", async () => {
  const ctx = harness({ verified: 1, total: 2 });
  const result = await call(ctx, "POST", "/api/admin/pipelines/11111111-1111-4111-8111-111111111111/approve", { note: "Review evidence is incomplete" });
  assert.equal(result.status, 409);
  assert.equal(ctx.state.updates.length, 0);
});

test("internal approval records no external effect", async () => {
  const ctx = harness({ verified: 2, total: 2 });
  const result = await call(ctx, "POST", "/api/admin/pipelines/11111111-1111-4111-8111-111111111111/approve", { note: "All steps verified with evidence" });
  assert.equal(result.status, 200);
  assert.equal(result.body.status, "approved");
  assert.equal(result.body.external_effects, false);
  assert.equal(ctx.state.events[0].payload.external_effects, false);
});

test("D1 batch failure is never reported as successful creation", async () => {
  const ctx = harness({ failBatch: true });
  const result = await call(ctx, "POST", "/api/admin/pipelines", {
    template_key: "sample_pipeline", title: "Valid title", objective: "A sufficiently detailed objective", idempotency_key: "request-3"
  });
  assert.equal(result.status, 503);
  assert.equal(result.body.ok, undefined);
});

test("event-log failure is never reported as successful creation", async () => {
  const ctx = harness({ failLog: true });
  const result = await call(ctx, "POST", "/api/admin/pipelines", {
    template_key: "sample_pipeline", title: "Valid title", objective: "A sufficiently detailed objective", idempotency_key: "request-4"
  });
  assert.equal(result.status, 503);
  assert.equal(result.body.ok, undefined);
});


test("pipeline failures expose only a sanitized operational category", async () => {
  const ctx = harness({ failBatch: true });
  ctx.env.DB.batch = async () => { throw new Error("Authorization: Bearer do-not-leak user@example.com"); };
  const result = await call(ctx, "POST", "/api/admin/pipelines", {
    template_key: "sample_pipeline", title: "Valid title", objective: "A sufficiently detailed objective", idempotency_key: "request-safe-error"
  });
  assert.equal(result.status, 503);
  assert.equal(result.body.detail, "OPERATION_FAILED");
  assert.doesNotMatch(JSON.stringify(result.body), /Bearer|do-not-leak|@/);
});
