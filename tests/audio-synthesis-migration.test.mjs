import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const migration = readFileSync(new URL('../migrations/0043_audio_synthesis_catalog_reconciliation.sql', import.meta.url), 'utf8');

function createDatabase({ existingTool = false } = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE agents(id TEXT PRIMARY KEY, code TEXT NOT NULL);
    CREATE TABLE agent_tool_catalog(
      tool_key TEXT PRIMARY KEY, category TEXT NOT NULL, description TEXT NOT NULL,
      input_schema_json TEXT NOT NULL DEFAULT '{}',
      risk_level TEXT NOT NULL CHECK(risk_level IN ('low','medium','high','critical')),
      requires_human_approval INTEGER NOT NULL DEFAULT 1,
      enabled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE agent_tool_permissions(
      agent_id TEXT NOT NULL, tool_key TEXT NOT NULL, permission TEXT NOT NULL DEFAULT 'deny',
      enabled INTEGER NOT NULL DEFAULT 0, scope_json TEXT NOT NULL DEFAULT '{}',
      granted_by TEXT, created_at TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT '',
      PRIMARY KEY(agent_id,tool_key)
    );
    CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT NOT NULL);
    INSERT INTO agents(id,code) VALUES ('producer-id','PRODUCER'),('scout-id','SCOUT');
    INSERT INTO agent_tool_permissions(agent_id,tool_key,permission,enabled)
      VALUES ('producer-id','audio.synthesize','deny',0),('scout-id','audio.synthesize','allow',1);
  `);
  if (existingTool) {
    db.exec(`INSERT INTO agent_tool_catalog(tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled)
      VALUES('audio.synthesize','media','stale','{}','low',1,0)`);
  }
  return db;
}

for (const existingTool of [false, true]) {
  test(`migration reconciles audio synthesis when catalogue row exists: ${existingTool}`, () => {
    const db = createDatabase({ existingTool });
    db.exec(migration);
    db.exec(migration);
    const tool = db.prepare("SELECT category,description,input_schema_json,risk_level,requires_human_approval,enabled FROM agent_tool_catalog WHERE tool_key='audio.synthesize'").get();
    assert.equal(tool.category, 'media');
    assert.match(tool.description, /Standard Free Tier/);
    assert.equal(JSON.parse(tool.input_schema_json).required[0], 'text');
    assert.equal(tool.risk_level, 'low');
    assert.equal(tool.requires_human_approval, 0);
    assert.equal(tool.enabled, 1);
    const producerGrant = db.prepare("SELECT permission,enabled FROM agent_tool_permissions WHERE agent_id='producer-id' AND tool_key='audio.synthesize'").get();
    assert.equal(producerGrant.permission, 'allow');
    assert.equal(producerGrant.enabled, 1);
    assert.equal(db.prepare("SELECT enabled FROM agent_tool_permissions WHERE agent_id='scout-id' AND tool_key='audio.synthesize'").get().enabled, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS total FROM d1_migrations WHERE migration_id='0043_audio_synthesis_catalog_reconciliation'").get().total, 1);
    db.close();
  });
}
