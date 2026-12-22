import test from "node:test";
import assert from "node:assert/strict";
import { agentExecutionPolicy, enqueueDueAgentAutomationSchedules, handleAgentAutomationRequest, isAutomationDue, syncAgentAutomationRuns } from "../worker/automation.js";

test("daily schedules become due at the configured local time", () => {
  const schedule = { frequency: "daily", local_time: "08:00", timezone: "Africa/Luanda", enabled: 1 };
  assert.equal(isAutomationDue(schedule, new Date("2026-12-18T06:59:00Z")), null);
  assert.equal(isAutomationDue(schedule, new Date("2026-12-18T07:00:00Z")), "2026-12-18");
});

test("weekday schedules skip weekends", () => {
  const schedule = { frequency: "weekdays", local_time: "08:00", timezone: "Africa/Luanda", enabled: 1 };
  assert.equal(isAutomationDue(schedule, new Date("2026-12-19T09:00:00Z")), null);
  assert.equal(isAutomationDue(schedule, new Date("2026-12-18T09:00:00Z")), "2026-12-18");
});

test("daily ideation creates a dependent RESEARCH then CREATOR pair once per local date", async () => {
  const calls = [];
  const runs = new Map();
  const db = {
    prepare(sql) {
      const statement = {
        args: [],
        bind(...args) { this.args = args; return this; },
        async all() {
          if (sql.includes("FROM agent_automation_schedules")) {
            return { results: [{ schedule_key: "daily_idea_to_copy", title: "Ideação diária para Copywriter", agent_code: "RESEARCH", frequency: "daily", local_time: "08:00", timezone: "Africa/Luanda", enabled: 1 }] };
          }
          return { results: [] };
        },
        async first() {
          if (sql.includes("FROM agent_automation_runs")) return runs.get(this.args[0] + "|" + this.args[1]) || null;
          return null;
        },
        async run() {
          if (sql.includes("INSERT OR IGNORE INTO agent_automation_runs")) {
            const [id, scheduleKey, runDate, firstTaskId, lastTaskId] = this.args;
            const key = scheduleKey + "|" + runDate;
            if (runs.has(key)) return { meta: { changes: 0 } };
            runs.set(key, { id, first_task_id: firstTaskId, last_task_id: lastTaskId, status: "queued" });
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 1 } };
        }
      };
      return statement;
    }
  };
  const enqueueTask = async (_env, agentCode, details) => {
    calls.push({ agentCode, details });
    return { queued: true, task_id: agentCode === "RESEARCH" ? "research-task" : "copy-task", reused: false };
  };
  const env = { DB: db };
  const now = new Date("2026-12-18T09:00:00Z");
  const first = await enqueueDueAgentAutomationSchedules(env, { now, enqueueTask });
  assert.equal(first.queued, 1);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].agentCode, "RESEARCH");
  assert.equal(calls[1].agentCode, "CREATOR");
  assert.equal(calls[0].details.executionChannel, "advanced");
  assert.equal(calls[1].details.parentTaskId, "research-task");
  const second = await enqueueDueAgentAutomationSchedules(env, { now, enqueueTask });
  assert.equal(second.queued, 0);
  assert.equal(second.skipped, 1);
  assert.equal(calls.length, 2);
});

test("automation ledger synchronisation is safe when its migration is absent", async () => {
  const env = { DB: { prepare() { return { run: async () => { throw new Error("no such table"); } }; } } };
  assert.equal(await syncAgentAutomationRuns(env), false);
  assert.deepEqual(await enqueueDueAgentAutomationSchedules(env, { enqueueTask: async () => ({}) }), {
    status: "schema_unavailable", queued: 0, reused: 0, skipped: 0
  });
});

test("automation status endpoint is read-only and reports missing migration", async () => {
  let queried = "";
  const env = { DB: { prepare(sql) {
    queried = sql;
    return { first: async () => null, all: async () => ({ results: [] }) };
  } } };
  const response = await handleAgentAutomationRequest({
    env,
    request: new Request("https://unit.test/api/admin/automation"),
    url: new URL("https://unit.test/api/admin/automation"),
    json: (data, status = 200) => new Response(JSON.stringify(data), { status })
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, "migration_required");
  assert.match(queried, /sqlite_master/);
});

test("automation status endpoint ignores unrelated methods and paths", async () => {
  const args = {
    env: { DB: { prepare() { throw new Error("must not query"); } } },
    request: new Request("https://unit.test/api/admin/automation", { method: "POST" }),
    url: new URL("https://unit.test/api/admin/automation"),
    json: (data, status = 200) => new Response(JSON.stringify(data), { status })
  };
  assert.equal(await handleAgentAutomationRequest(args), null);
  args.request = new Request("https://unit.test/api/admin/automation/other");
  args.url = new URL("https://unit.test/api/admin/automation/other");
  assert.equal(await handleAgentAutomationRequest(args), null);
});

test("automation sync can reclassify a previously blocked daily run after its prerequisite is repaired", async () => {
  let statement = "";
  const env = {
    DB: {
      prepare(sql) {
        statement = sql;
        return { run: async () => ({ meta: { changes: 1 } }) };
      }
    }
  };
  assert.equal(await syncAgentAutomationRuns(env), true);
  assert.match(statement, /WHERE status NOT IN \('completed','cancelled'\)/);
  assert.doesNotMatch(statement, /WHERE status NOT IN \('completed','cancelled','failed','blocked'\)/);
  assert.match(statement, /THEN 'blocked'/);
  assert.match(statement, /THEN 'needs_human_review'/);
  assert.match(statement, /verification_status IN \('passed','needs_human_review'\)/);
});

test("automation sync clears stale failure text once the last stage has a reviewable delivery", async () => {
  let statement = "";
  const env = {
    DB: {
      prepare(sql) {
        statement = sql;
        return { run: async () => ({ meta: { changes: 1 } }) };
      }
    }
  };
  await syncAgentAutomationRuns(env);
  assert.match(statement, /last_error=CASE WHEN EXISTS/);
  assert.match(statement, /THEN NULL ELSE COALESCE/);
});


test("agent automations, scheduled execution and automatic recovery are disabled unless explicitly enabled", () => {
  assert.deepEqual(agentExecutionPolicy({}), { automations: false, schedulerExecution: false, automaticRecovery: false });
  assert.deepEqual(agentExecutionPolicy({ AGENT_AUTOMATIONS_ENABLED: "true", AGENT_SCHEDULER_EXECUTION_ENABLED: "true", AGENT_AUTO_RECOVERY_ENABLED: "true" }), { automations: true, schedulerExecution: true, automaticRecovery: true });
  assert.deepEqual(agentExecutionPolicy({ AGENT_AUTOMATIONS_ENABLED: "1", AGENT_SCHEDULER_EXECUTION_ENABLED: "yes", AGENT_AUTO_RECOVERY_ENABLED: "TRUE " }), { automations: false, schedulerExecution: false, automaticRecovery: false });
});

test('scheduled automation never queues the personal Founder Advisor', async () => {
  const calls = [];
  const env = {
    DB: {
      prepare(sql) {
        return {
          bind() { return this; },
          async all() {
            if (sql.includes("FROM agent_automation_schedules")) {
              return { results: [
                { schedule_key: "daily_founder_briefing", title: "Founder briefing", agent_code: "FOUNDER_ADVISOR", frequency: "daily", local_time: "07:00", timezone: "Africa/Luanda", enabled: 1 },
                { schedule_key: "daily_idea_to_copy", title: "Daily ideation", agent_code: "RESEARCH", frequency: "daily", local_time: "08:00", timezone: "Africa/Luanda", enabled: 1 }
              ] };
            }
            return { results: [] };
          },
          async first() { return null; },
          async run() { return { meta: { changes: 1 } }; }
        };
      }
    }
  };
  const result = await enqueueDueAgentAutomationSchedules(env, {
    now: new Date("2026-12-18T09:00:00Z"),
    enqueueTask: async (_env, agentCode, details) => {
      calls.push({ agentCode, details });
      return { queued: true, task_id: agentCode === "RESEARCH" ? "research-task" : "copy-task" };
    }
  });
  assert.equal(calls.some(call => call.agentCode === "FOUNDER_ADVISOR"), false);
  assert.equal(calls.length, 2);
  assert.equal(result.queued, 1);
});

test('Founder-triggered daily opening keeps personal and company work independent', async () => {
  const calls = [];
  const env = {
    DB: {
      prepare() {
        return { async all() { return { results: [] }; } };
      }
    }
  };
  const response = await handleAgentAutomationRequest({
    env,
    request: new Request("https://unit.test/api/admin/company-opening", { method: "POST" }),
    url: new URL("https://unit.test/api/admin/company-opening"),
    session: { role: "founder" },
    enqueueTask: async (agentCode, details) => {
      calls.push({ agentCode, details });
      return { queued: true, task_id: agentCode === "FOUNDER_ADVISOR" ? "personal-task" : "company-copy-task" };
    },
    logEvent: async () => {},
    json: (data, status = 200) => new Response(JSON.stringify(data), { status })
  });
  assert.equal(response.status, 202);
  const personal = calls.find(call => call.agentCode === "FOUNDER_ADVISOR");
  const company = calls.find(call => call.agentCode === "CREATOR");
  assert.ok(personal);
  assert.ok(company);
  assert.equal(company.details.parentTaskId, undefined);
  assert.match(company.details.description, /plano editorial empresarial independente/);
  assert.match(company.details.description, /Não uses nem solicites o conteúdo pessoal/);
  assert.doesNotMatch(company.details.description, /como dependência/);
});

test('automation status exposes the personal schedule only to Founder as manual-only', async () => {
  const queries = [];
  const makeEnv = () => ({
    DB: {
      prepare(sql) {
        queries.push(sql);
        return {
          bind(...args) { this.args = args; return this; },
          async first() { return { name: "agent_automation_schedules" }; },
          async all() {
            if (sql.includes("FROM agent_automation_schedules")) return { results: [
              { schedule_key: "daily_founder_briefing", agent_code: "FOUNDER_ADVISOR", enabled: 1, title: "Founder briefing" },
              { schedule_key: "daily_idea_to_copy", agent_code: "RESEARCH", enabled: 1, title: "Company ideation" }
            ] };
            return { results: [] };
          }
        };
      }
    }
  });
  const invoke = async role => {
    const response = await handleAgentAutomationRequest({
      env: makeEnv(),
      request: new Request("https://unit.test/api/admin/automation"),
      url: new URL("https://unit.test/api/admin/automation"),
      session: { role },
      json: (data, status = 200) => new Response(JSON.stringify(data), { status })
    });
    return response.json();
  };
  const operator = await invoke("operator");
  assert.equal(operator.schedules.some(item => item.agent_code === "FOUNDER_ADVISOR"), false);
  const founder = await invoke("founder");
  const personal = founder.schedules.find(item => item.agent_code === "FOUNDER_ADVISOR");
  assert.ok(personal);
  assert.equal(personal.enabled, 0);
  assert.equal(personal.configured_enabled, true);
  assert.equal(personal.execution_mode, "founder_triggered_manual");
});
