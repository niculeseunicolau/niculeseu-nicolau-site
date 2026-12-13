-- Phase 7A: executable agent tools with idempotent, auditable task execution.
-- External messaging, payments, booking confirmation and contracts remain disabled.
CREATE TABLE IF NOT EXISTS task_tool_executions (
 id TEXT PRIMARY KEY,
 task_run_id TEXT NOT NULL REFERENCES task_runs(id) ON DELETE CASCADE,
 task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
 agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
 call_index INTEGER NOT NULL,
 tool_key TEXT NOT NULL,
 idempotency_key TEXT NOT NULL UNIQUE,
 arguments_hash TEXT NOT NULL,
 arguments_summary_json TEXT NOT NULL DEFAULT '{}',
 result_json TEXT,
 status TEXT NOT NULL CHECK(status IN ('running','completed','failed')),
 error_text TEXT,
 lease_expires_at TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 finished_at TEXT,
 UNIQUE(task_run_id,call_index)
);
CREATE INDEX IF NOT EXISTS idx_task_tool_executions_task ON task_tool_executions(task_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_tool_executions_run ON task_tool_executions(task_run_id,call_index);

INSERT OR IGNORE INTO agent_tool_catalog
 (tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled)
VALUES
 ('web.search','research','Pesquisar na web através do plano Tavily gratuito; devolver URLs e excertos verificáveis.',
  '{"type":"object","properties":{"query":{"type":"string","minLength":4,"maxLength":400}},"required":["query"],"additionalProperties":false}',
  'low',0,1);

UPDATE agent_tool_catalog
SET enabled=1,requires_human_approval=0,
 input_schema_json='{"type":"object","properties":{"query":{"type":"string","minLength":3,"maxLength":500}},"required":["query"],"additionalProperties":false}',
 updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tool_key='knowledge.search';

UPDATE agent_tool_catalog
SET enabled=1,requires_human_approval=0,
 input_schema_json='{"type":"object","properties":{"name":{"type":"string","minLength":2,"maxLength":160},"email":{"type":"string","minLength":5,"maxLength":254},"company":{"type":"string","maxLength":160},"service":{"type":"string","minLength":2,"maxLength":160},"message":{"type":"string","minLength":5,"maxLength":4000}},"required":["name","email","service","message"],"additionalProperties":false}',
 updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tool_key='crm.lead.create';

INSERT OR IGNORE INTO agent_tool_permissions
 (agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'knowledge.search','allow',1,'{}','founder'
FROM agents WHERE status='active';

INSERT OR IGNORE INTO agent_tool_permissions
 (agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'crm.lead.create','allow',1,'{}','founder'
FROM agents WHERE status='active' AND code IN ('SALES','SUPPORT');

INSERT OR IGNORE INTO agent_tool_permissions
 (agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'web.search','allow',1,'{}','founder'
FROM agents WHERE status='active' AND code IN ('SCOUT','RESEARCH');

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0012_agent_execution_tools',NULL,
 'Adds idempotent agent tool execution, approved internal CRM/knowledge tools and optional Tavily research. External side effects remain disabled.');
