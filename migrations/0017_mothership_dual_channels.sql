-- Phase 11: shared Mothership control plane with two execution channels.
-- Additive only: preserves all existing tasks and task runs.
ALTER TABLE tasks
 ADD COLUMN execution_channel TEXT NOT NULL DEFAULT 'auto'
 CHECK(execution_channel IN ('auto','standard','advanced'));

ALTER TABLE task_runs
 ADD COLUMN execution_channel TEXT NOT NULL DEFAULT 'standard'
 CHECK(execution_channel IN ('standard','advanced'));

CREATE INDEX IF NOT EXISTS idx_tasks_execution_channel
 ON tasks(execution_channel,status,priority,created_at);

CREATE INDEX IF NOT EXISTS idx_task_runs_execution_channel
 ON task_runs(execution_channel,started_at DESC);

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES(
 '0017_mothership_dual_channels',
 NULL,
 'Adds explicit Standard/Advanced execution-channel persistence to tasks and task runs for the shared Pechoty Mothership control plane.'
);
