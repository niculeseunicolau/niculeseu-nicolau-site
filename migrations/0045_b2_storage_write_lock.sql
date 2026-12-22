-- Phase 45: serialize B2 writes while the version-aware storage guard is checked.
-- The lease expires automatically after process interruption; no object data is stored here.
CREATE TABLE IF NOT EXISTS b2_storage_write_locks (
  lock_key TEXT PRIMARY KEY CHECK(lock_key='global'),
  token TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_b2_storage_write_locks_expiry
ON b2_storage_write_locks(expires_at);

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0045_b2_storage_write_lock',NULL,
 'Adds a single expiring D1 lease to serialize B2 storage checks and writes; does not change or delete media data.');
