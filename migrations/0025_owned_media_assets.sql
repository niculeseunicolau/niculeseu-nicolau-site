-- Phase 11C: private media asset ownership and idempotent upload registry.
-- Additive only. Does not alter existing documents, tasks, agents or user data.
CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('image','audio')),
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 26214400),
  sha256 TEXT NOT NULL CHECK (length(sha256)=64),
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'stored' CHECK (status IN ('stored','quarantined','deleted')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(owner_id,idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_media_assets_owner_created ON media_assets(owner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_assets_status_created ON media_assets(status,created_at DESC);

INSERT OR IGNORE INTO role_permissions(role,permission_key,enabled)
VALUES('founder','media.manage',1);

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0025_owned_media_assets',NULL,'Adds founder-owned private media asset metadata, ownership isolation and idempotent upload registry.');
