-- Phase 6: governed company knowledge and approved operational memory.
-- Additive only: preserve all legacy knowledge, conversations, tasks and events.
ALTER TABLE knowledge_items ADD COLUMN knowledge_type TEXT NOT NULL DEFAULT 'general'
 CHECK(knowledge_type IN ('company_profile','service','pricing','policy','sop','decision','market_research','customer_context','brand_guideline','general'));
ALTER TABLE knowledge_items ADD COLUMN status TEXT NOT NULL DEFAULT 'draft'
 CHECK(status IN ('draft','approved','rejected','archived'));
ALTER TABLE knowledge_items ADD COLUMN source_reference TEXT;
ALTER TABLE knowledge_items ADD COLUMN valid_from TEXT;
ALTER TABLE knowledge_items ADD COLUMN valid_until TEXT;
ALTER TABLE knowledge_items ADD COLUMN reviewed_by TEXT;
ALTER TABLE knowledge_items ADD COLUMN reviewed_at TEXT;
ALTER TABLE knowledge_items ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE knowledge_items ADD COLUMN tags_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE knowledge_items ADD COLUMN content_hash TEXT;
ALTER TABLE knowledge_items ADD COLUMN created_by TEXT NOT NULL DEFAULT 'founder';

CREATE TABLE IF NOT EXISTS knowledge_item_versions (
 id TEXT PRIMARY KEY,
 knowledge_item_id TEXT NOT NULL REFERENCES knowledge_items(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL,
 title TEXT NOT NULL,
 content TEXT NOT NULL,
 metadata_json TEXT NOT NULL DEFAULT '{}',
 created_by TEXT NOT NULL,
 change_note TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 UNIQUE(knowledge_item_id,version)
);
-- Preserve the pre-Phase-6 state of every legacy knowledge row as version 1.
-- Legacy entries remain drafts until the Founder revalidates their content.
INSERT OR IGNORE INTO knowledge_item_versions
 (id,knowledge_item_id,version,title,content,metadata_json,created_by,change_note)
SELECT
 'legacy-'||id,id,version,title,content,
 json_object('knowledge_type',knowledge_type,'department',department,
             'access_level',access_level,'source_type',source_type,
             'source_reference',source_reference,'valid_from',valid_from,
             'valid_until',valid_until,'tags_json',tags_json),
 created_by,'Snapshot histórico importado na migração 0011'
FROM knowledge_items;
CREATE INDEX IF NOT EXISTS idx_knowledge_status_scope ON knowledge_items(status,access_level,department,updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_knowledge_validity ON knowledge_items(status,valid_from,valid_until);

CREATE TABLE IF NOT EXISTS operational_memory (
 id TEXT PRIMARY KEY,
 memory_type TEXT NOT NULL CHECK(memory_type IN ('decision','lesson','task_outcome','preference','process')),
 title TEXT NOT NULL,
 content TEXT NOT NULL,
 department TEXT NOT NULL DEFAULT 'Geral',
 access_level TEXT NOT NULL DEFAULT 'company' CHECK(access_level IN ('company','department','restricted')),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved','rejected','archived')),
 source_type TEXT NOT NULL DEFAULT 'founder',
 source_id TEXT,
 source_reference TEXT,
 confidence REAL CHECK(confidence IS NULL OR (confidence>=0 AND confidence<=1)),
 tags_json TEXT NOT NULL DEFAULT '[]',
 version INTEGER NOT NULL DEFAULT 1,
 content_hash TEXT,
 expires_at TEXT,
 created_by TEXT NOT NULL DEFAULT 'founder',
 reviewed_by TEXT,
 reviewed_at TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_operational_memory_status_scope ON operational_memory(status,access_level,department,updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_operational_memory_expiry ON operational_memory(status,expires_at);

CREATE TABLE IF NOT EXISTS operational_memory_versions (
 id TEXT PRIMARY KEY,
 memory_id TEXT NOT NULL REFERENCES operational_memory(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL,
 title TEXT NOT NULL,
 content TEXT NOT NULL,
 metadata_json TEXT NOT NULL DEFAULT '{}',
 created_by TEXT NOT NULL,
 change_note TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 UNIQUE(memory_id,version)
);

-- Version records are append-only. Corrections create a new version.
CREATE TRIGGER IF NOT EXISTS knowledge_item_versions_no_update
BEFORE UPDATE ON knowledge_item_versions
BEGIN SELECT RAISE(ABORT,'Knowledge versions are immutable'); END;
CREATE TRIGGER IF NOT EXISTS knowledge_item_versions_no_delete
BEFORE DELETE ON knowledge_item_versions
BEGIN SELECT RAISE(ABORT,'Knowledge versions are immutable'); END;
CREATE TRIGGER IF NOT EXISTS operational_memory_versions_no_update
BEFORE UPDATE ON operational_memory_versions
BEGIN SELECT RAISE(ABORT,'Operational memory versions are immutable'); END;
CREATE TRIGGER IF NOT EXISTS operational_memory_versions_no_delete
BEFORE DELETE ON operational_memory_versions
BEGIN SELECT RAISE(ABORT,'Operational memory versions are immutable'); END;

-- Approval is deliberately Founder-only.
INSERT OR IGNORE INTO role_permissions(role,permission_key,enabled) VALUES
 ('founder','knowledge.approve',1),
 ('operator','knowledge.approve',0),
 ('auditor','knowledge.approve',0);

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0011_central_knowledge_operational_memory',NULL,
 'Adds governed knowledge lifecycle, immutable knowledge versions and founder-approved operational memory');
