-- Phase 11: shared Mothership control plane with two execution channels.
-- Additive only: preserves all existing tasks and task runs.
ALTER TABLE tasks
 ADD COLUMN execution_channel TEXT NOT NULL DEFAULT 'auto'
 CHECK(execution_channel IN ('auto','standard','advanced'));

ALTER TABLE task_runs
 ADD COLUMN execution_channel TEXT NOT NULL DEFAULT 'standard'
 CHECK(execution_channel IN ('standard','advanced'));

CREATE INDEX IF NOT EXISTS idx_tasks_execution_channel
 ON tasks(execution_channel,status,priority,created_at);

CREATE INDEX IF NOT EXISTS idx_task_runs_execution_channel
 ON task_runs(execution_channel,started_at DESC);

-- Internal document and audiovisual preparation tools are executable without paid media APIs.
INSERT OR IGNORE INTO agent_tool_catalog
 (tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled)
VALUES
 ('document.create','documents','Create a validated Markdown deliverable and persist its content with the task execution in D1.',
  '{"type":"object","properties":{"title":{"type":"string","minLength":3,"maxLength":180},"format":{"type":"string","enum":["markdown"]},"content":{"type":"string","minLength":80,"maxLength":50000}},"required":["title","format","content"],"additionalProperties":false}',
  'low',0,1),
 ('media.prepare_video','production','Prepare a structured video production pack with scenes, durations, visuals, narration and on-screen text; does not render video.',
  '{"type":"object","properties":{"title":{"type":"string","minLength":3,"maxLength":180},"objective":{"type":"string","minLength":10,"maxLength":1000},"duration_seconds":{"type":"integer","minimum":15,"maximum":1800},"scenes":{"type":"array","minItems":1,"maxItems":50,"items":{"type":"object","properties":{"duration_seconds":{"type":"integer","minimum":1,"maximum":600},"visual":{"type":"string","minLength":8,"maxLength":1200},"narration":{"type":"string","maxLength":1800},"on_screen_text":{"type":"string","maxLength":500},"audio":{"type":"string","maxLength":500}},"required":["duration_seconds","visual"],"additionalProperties":false}}},"required":["title","objective","duration_seconds","scenes"],"additionalProperties":false}',
  'medium',0,1),
 ('image.generate','media','Generate and persist an image through a verified Workers AI free quota and private R2 storage.',
  '{"type":"object","properties":{"prompt":{"type":"string","minLength":10,"maxLength":2000},"width":{"type":"integer","minimum":256,"maximum":2048},"height":{"type":"integer","minimum":256,"maximum":2048}},"required":["prompt"],"additionalProperties":false}',
  'medium',0,0),
 ('audio.transcribe','media','Transcribe an audio object from private R2 through a verified Workers AI free quota.',
  '{"type":"object","properties":{"object_key":{"type":"string","minLength":3,"maxLength":512},"language":{"type":"string","maxLength":20}},"required":["object_key"],"additionalProperties":false}',
  'medium',0,0);

INSERT OR IGNORE INTO agent_tool_permissions
 (agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'document.create','allow',1,'{}','founder'
FROM agents WHERE status='active'
 AND code IN ('MOTHER','RESEARCH','ANALYST','CREATOR','MARKETING','SALES','PRODUCER','OPERATIONS','ADMIN');

INSERT OR IGNORE INTO agent_tool_permissions
 (agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'media.prepare_video','allow',1,'{}','founder'
FROM agents WHERE status='active' AND code IN ('CREATOR','PRODUCER');

INSERT OR IGNORE INTO agent_tool_permissions
 (agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'image.generate','allow',1,'{}','founder'
FROM agents WHERE status='active' AND code IN ('CREATOR','MARKETING','PRODUCER');

INSERT OR IGNORE INTO agent_tool_permissions
 (agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'audio.transcribe','allow',1,'{}','founder'
FROM agents WHERE status='active' AND code IN ('SCOUT','RESEARCH','ANALYST','PRODUCER');

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES(
 '0017_mothership_dual_channels',
 NULL,
 'Adds explicit Standard/Advanced execution-channel persistence to tasks and task runs for the shared Pechoty Mothership control plane.'
);
