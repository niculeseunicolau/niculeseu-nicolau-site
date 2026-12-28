import test from "node:test";
import assert from "node:assert/strict";
import { executeAgentTool } from "../worker/index.js";

function makeDb() {
  const rows = new Map();
  const documents = [];
  const DB = {
    prepare(sql) {
      const statement = { sql, values: [], bind(...values) { this.values = values; return this; },
        async run() {
          if (sql.startsWith("INSERT OR IGNORE INTO task_tool_executions")) {
            const [id, task_run_id, task_id, agent_id, call_index, tool_key, idempotency_key, arguments_hash, arguments_summary_json, status, lease_expires_at] = [...this.values.slice(0, 9), "running", this.values[9]];
            if (!rows.has(idempotency_key)) rows.set(idempotency_key, { id, task_run_id, task_id, agent_id, call_index, tool_key, idempotency_key, arguments_hash, arguments_summary_json, status, lease_expires_at, result_json: null, error_text: null });
          } else if (sql.includes("UPDATE task_tool_executions SET status='running'")) {
            const row = [...rows.values()].find(item => item.id === this.values[1]);
            const reclaimable = row && (row.status === "failed" || (row.status === "running" && row.lease_expires_at && row.lease_expires_at <= this.values[2]));
            if (reclaimable) { row.status = "running"; row.lease_expires_at = this.values[0]; row.error_text = null; }
            return { meta: { changes: reclaimable ? 1 : 0 } };
          } else if (sql.includes("UPDATE task_tool_executions SET status='failed'")) {
            const row = [...rows.values()].find(item => item.id === this.values[1]);
            if (row) { row.status = "failed"; row.error_text = this.values[0]; }
          }
          return { meta: { changes: 1 } };
        },
        async first() {
          if (sql.includes("SELECT id,arguments_hash,status,result_json,lease_expires_at FROM task_tool_executions")) return rows.get(this.values[0]) || null;
          return null;
        }
      };
      return statement;
    },
    async batch(statements) {
      const result = JSON.parse(statements[1].values[0]);
      const row = [...rows.values()].find(item => item.id === statements[1].values[1]);
      const leaseMatches = row && row.status === "running" && row.lease_expires_at === statements[1].values[2];
      if (!leaseMatches) return [{ meta: { changes: 0 } }, { meta: { changes: 0 } }];
      row.status = "completed"; row.result_json = JSON.stringify(result); row.lease_expires_at = null;
      documents.push({ id: statements[0].values[0], title: statements[0].values[5] });
      return [{ meta: { changes: 1 } }, { meta: { changes: 1 } }];
    }
  };
  return { DB, rows, documents };
}

const task = { id: "task-1", title: "Create document", description: "Create an approved internal document." };
const agent = { agent_id: "agent-1", code: "OPERATIONS", department: "Operations" };
const call = { tool: "document.create", arguments: { title: "Operational brief", content: "This is a sufficiently long internal document body that exceeds the minimum length required for safe document creation and storage.", format: "markdown" } };

test("executes a real document tool call and reuses the idempotent result", async () => {
  const { DB, rows, documents } = makeDb();
  const env = { DB };
  const first = await executeAgentTool(env, agent, task, "run-1", call, 0);
  assert.equal(first.status, "completed");
  assert.equal(first.reused, false);
  assert.equal(documents.length, 1);
  assert.equal(rows.size, 1);
  const second = await executeAgentTool(env, agent, task, "run-1", call, 0);
  assert.equal(second.status, "completed");
  assert.equal(second.reused, true);
  assert.deepEqual(second.result, first.result);
  assert.equal(documents.length, 1, "idempotent replay must not create a second document");
});

test("rejects changed arguments for the same idempotency key", async () => {
  const { DB } = makeDb();
  await executeAgentTool({ DB }, agent, task, "run-1", call, 0);
  const changed = { ...call, arguments: { ...call.arguments, title: "Different title" } };
  await assert.rejects(() => executeAgentTool({ DB }, agent, task, "run-1", changed, 0), /TOOL_IDEMPOTENCY_ARGUMENT_MISMATCH/);
});


test("only one concurrent worker can reclaim an expired tool execution lease", async () => {
  const { DB, rows, documents } = makeDb();
  const env = { DB };
  await executeAgentTool(env, agent, task, "run-1", call, 0);
  const row = [...rows.values()][0];
  row.status = "running";
  row.result_json = null;
  row.lease_expires_at = "2000-01-01T00:00:00.000Z";
  const attempts = await Promise.allSettled([
    executeAgentTool(env, agent, task, "run-2", call, 0),
    executeAgentTool(env, agent, task, "run-3", call, 0)
  ]);
  assert.equal(attempts.filter(item => item.status === "fulfilled").length, 1);
  assert.equal(attempts.filter(item => item.status === "rejected" && /TOOL_EXECUTION_IN_PROGRESS/.test(String(item.reason))).length, 1);
  assert.equal(documents.length, 2, "only one retry may execute the tool side effect");
});
