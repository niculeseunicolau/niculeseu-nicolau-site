-- Phase 12: safe task archival and founder-governed editorial packages.
-- Additive only. Historical tasks and knowledge remain untouched.
ALTER TABLE tasks ADD COLUMN archived_at TEXT;
ALTER TABLE tasks ADD COLUMN archived_by TEXT;
ALTER TABLE tasks ADD COLUMN archive_reason TEXT;
CREATE INDEX IF NOT EXISTS idx_tasks_archive_review_queue
 ON tasks(archived_at,status,verification_status,created_at);

INSERT OR IGNORE INTO role_permissions(role,permission_key,enabled)
VALUES('founder','tasks.archive',1);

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

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0017_operational_archive_and_editorial_packages',NULL,
 'Adds auditable founder-only task archival and governed editorial packages; no publishing or billing integration is activated.');
