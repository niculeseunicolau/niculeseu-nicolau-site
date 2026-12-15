-- Phase 14: production catch-up for operational archive and editorial packages.
-- The restore-test database received the original 0017 migration; production
-- already uses 0017_mothership_dual_channels and 0018_document_artifact_store.
-- This forward-only migration adds the missing Phase 12 schema without
-- reapplying either historical 0017 migration.
ALTER TABLE tasks ADD COLUMN archived_at TEXT;
ALTER TABLE tasks ADD COLUMN archived_by TEXT;
ALTER TABLE tasks ADD COLUMN archive_reason TEXT;
CREATE INDEX IF NOT EXISTS idx_tasks_archive_review_queue
 ON tasks(archived_at,status,verification_status,created_at);

INSERT OR IGNORE INTO role_permissions(role,permission_key,enabled)
VALUES('founder','tasks.archive',1);
INSERT OR IGNORE INTO role_permissions(role,permission_key,enabled)
VALUES('founder','tasks.retry',1);

CREATE TABLE IF NOT EXISTS editorial_packages (
 id TEXT PRIMARY KEY,
 title TEXT NOT NULL CHECK(length(trim(title))>=3),
 campaign TEXT,
 objective TEXT,
 audience TEXT,
 scheduled_for TEXT,
 channels_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(channels_json)),
 content_json TEXT NOT NULL CHECK(json_valid(content_json)),
 source_references_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(source_references_json)),
 status TEXT NOT NULL DEFAULT 'draft'
   CHECK(status IN ('draft','awaiting_approval','approved','rejected')),
 approval_id TEXT,
 approved_by TEXT,
 approved_at TEXT,
 created_by TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_editorial_packages_schedule
 ON editorial_packages(status,scheduled_for,updated_at);
CREATE INDEX IF NOT EXISTS idx_editorial_packages_campaign
 ON editorial_packages(campaign,created_at);

INSERT OR IGNORE INTO role_permissions(role,permission_key,enabled)
VALUES
 ('founder','editorial_packages.read',1),
 ('founder','editorial_packages.write',1),
 ('founder','editorial_packages.approve',1),
 ('operator','editorial_packages.read',1),
 ('operator','editorial_packages.write',1);

-- Repair only known dependency-only failures from the previous dispatcher.
-- These tasks have no task_runs, so their old attempt counter was not a real run.
UPDATE tasks
 SET status='pending',
     attempt_count=0,
     last_error='DEPENDENCY_FAILED: prerequisite failed or was cancelled; waiting for recovery',
     available_at=NULL,
     updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
 WHERE status='failed'
   AND last_error='A prerequisite task failed or was cancelled'
   AND NOT EXISTS (SELECT 1 FROM task_runs r WHERE r.task_id=tasks.id);

-- Permanently ineligible provider/configuration errors are quarantined from
-- automatic scheduling. Preserve their actual attempt_count and run history.
UPDATE tasks
 SET last_error='PERMANENT: ' || last_error,
     available_at=NULL,
     updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
 WHERE status='failed'
   AND (
     last_error LIKE 'AI_NO_FREE_QUOTA_CONFIRMED_PROVIDER%'
     OR last_error LIKE 'MODEL_FREE_QUOTA_NOT_CONFIRMED%'
     OR last_error LIKE 'MODEL_NOT_ALLOWED_FOR_CHANNEL%'
     OR last_error LIKE 'TAVILY_NOT_CONFIGURED%'
     OR last_error LIKE 'RESEARCH_PROVIDER_NOT_CONFIGURED%'
     OR last_error LIKE 'WEB_SEARCH_TOOL_NOT_GRANTED%'
     OR last_error LIKE 'WEB_RESEARCH_ACTION_REQUIRED%'
     OR last_error LIKE 'TOOL_IDEMPOTENCY_ARGUMENT_MISMATCH%'
     OR last_error LIKE 'CRM_LEAD_DATA_NOT_PRESENT_IN_TASK%'
     OR last_error LIKE 'AGENT_TOOL_IMPLEMENTATION_MISSING%'
   )
   AND last_error NOT LIKE 'PERMANENT:%';

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0019_operational_archive_editorial_and_retry_recovery',NULL,
 'Adds the missing operational archive/editorial schema, repairs dependency-only attempt counters, and quarantines permanent provider failures without altering real run history.');
