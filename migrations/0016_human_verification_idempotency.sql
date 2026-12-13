-- Phase 8 hardening: one human certification per execution.
CREATE UNIQUE INDEX IF NOT EXISTS idx_task_verifications_human_run
 ON task_verifications(task_id,run_id)
 WHERE verifier_type='human' AND run_id IS NOT NULL;
INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0016_human_verification_idempotency',NULL,
 'Prevents duplicate human certification records for the same task execution.');
