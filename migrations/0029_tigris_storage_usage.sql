-- Phase 25: guard Tigris free-tier storage and monthly request allowances.
-- The table is additive and does not modify existing media metadata or object keys.
CREATE TABLE IF NOT EXISTS tigris_storage_usage_monthly (
  usage_month TEXT PRIMARY KEY,
  class_a_requests INTEGER NOT NULL DEFAULT 0 CHECK(class_a_requests >= 0),
  class_b_requests INTEGER NOT NULL DEFAULT 0 CHECK(class_b_requests >= 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0029_tigris_storage_usage',NULL,'Tracks Tigris monthly Class A/B requests to enforce free-tier safety margins without storing credentials.');