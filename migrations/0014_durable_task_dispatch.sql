ALTER TABLE tasks ADD COLUMN parent_task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL;
ALTER TABLE tasks ADD COLUMN correlation_id TEXT;
ALTER TABLE tasks ADD COLUMN acceptance_criteria_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE tasks ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tasks ADD COLUMN max_attempts INTEGER NOT NULL DEFAULT 3;
ALTER TABLE tasks ADD COLUMN available_at TEXT;
ALTER TABLE tasks ADD COLUMN claimed_by TEXT;
ALTER TABLE tasks ADD COLUMN claimed_at TEXT;
ALTER TABLE tasks ADD COLUMN lease_expires_at TEXT;
ALTER TABLE tasks ADD COLUMN last_error TEXT;
ALTER TABLE tasks ADD COLUMN completed_at TEXT;
ALTER TABLE tasks ADD COLUMN result_json TEXT;
ALTER TABLE tasks ADD COLUMN idempotency_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_idempotency ON tasks(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_dispatch ON tasks(status,priority,available_at,created_at);
CREATE INDEX IF NOT EXISTS idx_tasks_lease ON tasks(status,lease_expires_at);
CREATE INDEX IF NOT EXISTS idx_tasks_correlation ON tasks(correlation_id,created_at);
CREATE TABLE IF NOT EXISTS task_dependencies (
 id TEXT PRIMARY KEY,
 task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
 depends_on_task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE RESTRICT,
 created_by TEXT NOT NULL DEFAULT 'system',
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 CHECK(task_id<>depends_on_task_id),
 UNIQUE(task_id,depends_on_task_id)
);
CREATE INDEX IF NOT EXISTS idx_task_dependencies_parent ON task_dependencies(depends_on_task_id,task_id);
ALTER TABLE task_runs ADD COLUMN attempt_number INTEGER NOT NULL DEFAULT 1;
ALTER TABLE task_runs ADD COLUMN correlation_id TEXT;
ALTER TABLE task_runs ADD COLUMN trigger_type TEXT NOT NULL DEFAULT 'manual';
CREATE INDEX IF NOT EXISTS idx_task_runs_correlation ON task_runs(correlation_id,started_at);
INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0014_durable_task_dispatch',NULL,
 'Adds durable task dependencies, acceptance criteria, idempotency, retries, leases, correlation IDs and scheduled dispatch support.');
