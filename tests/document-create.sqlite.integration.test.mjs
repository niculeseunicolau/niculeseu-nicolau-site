import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { executeAgentTool } from "../worker/index.js";

function createD1Adapter() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON");
  sqlite.exec(`
    CREATE TABLE agents (id TEXT PRIMARY KEY);
    CREATE TABLE tasks (id TEXT PRIMARY KEY);
    CREATE TABLE task_runs (id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE);
    CREATE TABLE task_tool_executions (
      id TEXT PRIMARY KEY,
      task_run_id TEXT NOT NULL REFERENCES task_runs(id) ON DELETE CASCADE,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
      call_index INTEGER NOT NULL,
      tool_key TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      arguments_hash TEXT NOT NULL,
      arguments_summary_json TEXT NOT NULL DEFAULT '{}',
      result_json TEXT,
      status TEXT NOT NULL,
      error_text TEXT,
      lease_expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      finished_at TEXT
    );
    CREATE TABLE documents (
      id TEXT PRIMARY KEY,
      task_tool_execution_id TEXT NOT NULL UNIQUE REFERENCES task_tool_executions(id) ON DELETE CASCADE,
      task_run_id TEXT NOT NULL REFERENCES task_runs(id) ON DELETE CASCADE,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
      title TEXT NOT NULL CHECK(length(title) BETWEEN 3 AND 180),
      format TEXT NOT NULL CHECK(format='markdown'),
      content TEXT NOT NULL CHECK(length(content) BETWEEN 80 AND 50000),
      content_hash TEXT NOT NULL,
      content_length INTEGER NOT NULL CHECK(content_length BETWEEN 80 AND 50000),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `);
  sqlite.prepare("INSERT INTO agents(id) VALUES(?)").run("agent-creator");
  sqlite.prepare("INSERT INTO tasks(id) VALUES(?)").run("task-document-create");
  sqlite.prepare("INSERT INTO task_runs(id,task_id) VALUES(?,?)").run("run-document-create-1", "task-document-create");
  sqlite.prepare("INSERT INTO task_runs(id,task_id) VALUES(?,?)").run("run-document-create-2", "task-document-create");

  const DB = {
    prepare(sql) {
      const statement = {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async run() {
          const result = sqlite.prepare(sql).run(...this.values);
          return { meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid || 0) } };
        },
        async first() {
          return sqlite.prepare(sql).get(...this.values) || null;
        },
        async all() {
          return { results: sqlite.prepare(sql).all(...this.values) };
        }
      };
      return statement;
    },
    async batch(statements) {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map(statement => {
          const result = sqlite.prepare(statement.sql).run(...statement.values);
          return { meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid || 0) } };
        });
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    }
  };
  return { DB, sqlite, close: () => sqlite.close() };
}

const agent = { agent_id: "agent-creator", code: "CREATOR", department: "Copywriting e Conteúdo" };
const task = { id: "task-document-create", title: "Documento sintético", description: "Criar artefacto interno de validação." };
const call = {
  tool: "document.create",
  arguments: {
    title: "Relatório de validação",
    format: "markdown",
    content: "Este é um documento sintético de validação com conteúdo suficiente para cumprir os limites reais da tabela documents e permitir confirmar a persistência e a leitura posterior do artefacto."
  }
};

test("document.create persists a durable artifact and re-reads it from SQLite", async () => {
  const { DB, sqlite, close } = createD1Adapter();
  try {
    const first = await executeAgentTool({ DB }, agent, task, "run-document-create-1", call, 0);
    assert.equal(first.status, "completed");
    assert.equal(first.reused, false);
    const stored = sqlite.prepare("SELECT id,title,format,content,content_hash,content_length FROM documents WHERE id=?").get(first.result.document_id);
    assert.ok(stored);
    assert.equal(stored.title, call.arguments.title);
    assert.equal(stored.format, "markdown");
    assert.equal(stored.content, call.arguments.content);
    assert.equal(stored.content_length, call.arguments.content.length);
    assert.equal(sqlite.prepare("SELECT status,result_json FROM task_tool_executions WHERE tool_key='document.create'").get().status, "completed");

    const replay = await executeAgentTool({ DB }, agent, task, "run-document-create-1", call, 0);
    assert.equal(replay.reused, true);
    assert.deepEqual(replay.result, first.result);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS total FROM documents").get().total, 1);
  } finally {
    close();
  }
});

test("document.create permits only one concurrent side effect for the same idempotency key", async () => {
  const { DB, sqlite, close } = createD1Adapter();
  try {
    const outcomes = await Promise.allSettled([
      executeAgentTool({ DB }, agent, task, "run-document-create-1", call, 0),
      executeAgentTool({ DB }, agent, task, "run-document-create-2", call, 0)
    ]);
    assert.equal(outcomes.filter(item => item.status === "fulfilled").length, 1);
    assert.equal(outcomes.filter(item => item.status === "rejected" && /TOOL_EXECUTION_IN_PROGRESS/.test(String(item.reason))).length, 1);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS total FROM documents").get().total, 1);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS total FROM task_tool_executions WHERE status='completed'").get().total, 1);
  } finally {
    close();
  }
});
