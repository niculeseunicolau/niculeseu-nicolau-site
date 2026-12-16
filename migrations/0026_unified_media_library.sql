-- Phase 17: unified private media library, multipart uploads and editorial workflow.
-- Additive: preserves the legacy media_assets table and every existing record.
CREATE TABLE IF NOT EXISTS media_library_assets (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('image','audio','video','document')),
 object_key TEXT NOT NULL UNIQUE,
 content_type TEXT NOT NULL,
 original_filename TEXT NOT NULL,
 size_bytes INTEGER NOT NULL CHECK(size_bytes>0 AND size_bytes<=1073741824),
 sha256 TEXT,
 idempotency_key TEXT NOT NULL,
 upload_id TEXT,
 status TEXT NOT NULL DEFAULT 'pending_upload' CHECK(status IN ('pending_upload','stored','quarantined','deleted','failed')),
 parent_asset_id TEXT REFERENCES media_library_assets(id) ON DELETE SET NULL,
 is_derived INTEGER NOT NULL DEFAULT 0 CHECK(is_derived IN (0,1)),
 metadata_json TEXT NOT NULL DEFAULT '{}',
 upload_expires_at TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 UNIQUE(owner_id,idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_media_library_owner_created ON media_library_assets(owner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_library_status_created ON media_library_assets(status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_library_parent ON media_library_assets(parent_asset_id,created_at);

CREATE TABLE IF NOT EXISTS media_library_upload_parts (
 asset_id TEXT NOT NULL REFERENCES media_library_assets(id) ON DELETE CASCADE,
 part_number INTEGER NOT NULL CHECK(part_number BETWEEN 1 AND 10000),
 etag TEXT NOT NULL,
 size_bytes INTEGER NOT NULL CHECK(size_bytes>0),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(asset_id,part_number)
);

CREATE TABLE IF NOT EXISTS media_asset_analyses (
 id TEXT PRIMARY KEY,
 asset_id TEXT NOT NULL UNIQUE REFERENCES media_library_assets(id) ON DELETE CASCADE,
 task_id TEXT NOT NULL UNIQUE REFERENCES tasks(id) ON DELETE RESTRICT,
 status TEXT NOT NULL CHECK(status IN ('queued','running','needs_review','approved','failed')),
 analysis_json TEXT NOT NULL DEFAULT '{}',
 summary_text TEXT NOT NULL DEFAULT '',
 provider TEXT,
 model_id TEXT,
 review_note TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS media_asset_drafts (
 id TEXT PRIMARY KEY,
 asset_id TEXT NOT NULL REFERENCES media_library_assets(id) ON DELETE CASCADE,
 platform TEXT NOT NULL CHECK(platform IN ('tiktok','youtube','instagram','facebook','whatsapp')),
 task_id TEXT NOT NULL UNIQUE REFERENCES tasks(id) ON DELETE RESTRICT,
 title TEXT NOT NULL DEFAULT '',
 post_text TEXT NOT NULL DEFAULT '',
 script_text TEXT NOT NULL DEFAULT '',
 hashtags_json TEXT NOT NULL DEFAULT '[]',
 visual_direction TEXT NOT NULL DEFAULT '',
 metadata_json TEXT NOT NULL DEFAULT '{}',
 status TEXT NOT NULL CHECK(status IN ('queued','draft','needs_review','approved','rejected','failed')),
 version INTEGER NOT NULL DEFAULT 1,
 reviewed_by TEXT,
 reviewed_at TEXT,
 review_note TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 UNIQUE(asset_id,platform)
);
CREATE INDEX IF NOT EXISTS idx_media_asset_drafts_status ON media_asset_drafts(status,updated_at DESC);

CREATE TABLE IF NOT EXISTS media_task_links (
 task_id TEXT PRIMARY KEY REFERENCES tasks(id) ON DELETE CASCADE,
 asset_id TEXT NOT NULL REFERENCES media_library_assets(id) ON DELETE CASCADE,
 analysis_id TEXT REFERENCES media_asset_analyses(id) ON DELETE SET NULL,
 draft_id TEXT REFERENCES media_asset_drafts(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_media_task_links_asset ON media_task_links(asset_id);

INSERT OR IGNORE INTO role_permissions(role,permission_key,enabled)
VALUES('founder','media.manage',1);

INSERT OR IGNORE INTO agent_tool_catalog
 (tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled)
VALUES
 ('media.inspect','media','Inspeccionar ficheiro multimédia privado e derivados autorizados ligados à tarefa. Não publica nem altera o original.',
  '{"type":"object","properties":{"asset_id":{"type":"string","format":"uuid"},"objective":{"type":"string","minLength":3,"maxLength":800}},"required":["asset_id","objective"],"additionalProperties":false}',
  'low',0,1);

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'media.inspect','allow',1,'{"scope":"linked_asset_only"}','founder'
FROM agents WHERE status='active' AND code='PRODUCER';

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0026_unified_media_library',NULL,'Adds private multipart media library, analysis and platform-specific editorial drafts without altering legacy media records.');
