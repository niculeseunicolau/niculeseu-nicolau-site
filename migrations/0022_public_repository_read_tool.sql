-- Phase 11C: bounded, read-only access to the Pechoty public source repository.
-- No repository writes, code execution, secrets, or private-repository access.
INSERT OR IGNORE INTO agent_tool_catalog
 (tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled)
VALUES
 ('repo.read_file','repository','Read a bounded UTF-8 file from the allowlisted public Pechoty repository. Read-only; no code execution or repository writes.',
  '{"type":"object","properties":{"path":{"type":"string","minLength":1,"maxLength":240}},"required":["path"],"additionalProperties":false}',
  'low',0,1);

UPDATE agent_tool_catalog
SET enabled=1,requires_human_approval=0,
 description='Read a bounded UTF-8 file from the allowlisted public Pechoty repository. Read-only; no code execution or repository writes.',
 input_schema_json='{"type":"object","properties":{"path":{"type":"string","minLength":1,"maxLength":240}},"required":["path"],"additionalProperties":false}',
 updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tool_key='repo.read_file';

INSERT OR IGNORE INTO agent_tool_permissions
 (agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'repo.read_file','allow',1,'{"repository":"niculeseunicolau/niculeseu-nicolau-site","read_only":true,"max_file_bytes":16000}','migration:0022'
FROM agents
WHERE status='active' AND code IN ('MOTHER','SCOUT','RESEARCH','ANALYST','OPERATIONS','ADMIN');

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0022_public_repository_read_tool',NULL,
 'Adds a bounded, read-only file reader for the allowlisted public Pechoty repository; no code execution or write permissions.');
