-- Phase 8: independent verification state and immutable verification history.
-- Existing completed tasks remain needs_human_review; no historical output is auto-certified.
ALTER TABLE tasks ADD COLUMN verification_status TEXT NOT NULL DEFAULT 'needs_human_review'
 CHECK (verification_status IN ('pending','passed','failed','needs_human_review'));

CREATE TABLE IF NOT EXISTS task_verifications (
 id TEXT PRIMARY KEY,
 task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
 run_id TEXT REFERENCES task_runs(id) ON DELETE SET NULL,
 status TEXT NOT NULL CHECK(status IN ('pending','passed','failed','needs_human_review')),
 verifier_type TEXT NOT NULL CHECK(verifier_type IN ('deterministic','independent_agent','human')),
 verifier_version TEXT NOT NULL,
 criteria_json TEXT NOT NULL DEFAULT '[]',
 result_json TEXT NOT NULL,
 reviewed_by TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_task_verifications_task ON task_verifications(task_id,created_at);
CREATE INDEX IF NOT EXISTS idx_tasks_verification_dispatch ON tasks(status,verification_status,priority,available_at,created_at);

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0015_independent_task_verification',NULL,
 'Adds explicit task verification state and immutable verification history; legacy completed tasks require review.');

-- Only the founder may certify a task after reviewing its evidence.
INSERT OR IGNORE INTO role_permissions(role,permission_key,enabled) VALUES('founder','tasks.verify',1);
