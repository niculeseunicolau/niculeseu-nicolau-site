-- Phase 11C: durable Markdown document artifacts produced by agents.
-- The artifact is linked to its idempotent tool execution and original task/run.
CREATE TABLE IF NOT EXISTS documents (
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
CREATE INDEX IF NOT EXISTS idx_documents_task_created ON documents(task_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_documents_agent_created ON documents(agent_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_documents_created ON documents(created_at DESC);

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES(
 '0018_document_artifact_store',
 NULL,
 'Adds durable Markdown artifacts linked to agent tool executions, with authenticated list and retrieval endpoints.'
);
