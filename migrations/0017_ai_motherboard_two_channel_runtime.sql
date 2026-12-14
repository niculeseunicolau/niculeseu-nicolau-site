-- Phase 11: native AI Motherboard with two controlled execution channels.
-- No new database or compute service is introduced.
ALTER TABLE tasks ADD COLUMN execution_channel TEXT NOT NULL DEFAULT 'auto'
 CHECK (execution_channel IN ('auto','standard','advanced'));

ALTER TABLE task_runs ADD COLUMN execution_channel TEXT
 CHECK (execution_channel IS NULL OR execution_channel IN ('standard','advanced'));
ALTER TABLE task_runs ADD COLUMN route_policy_version TEXT;
ALTER TABLE task_runs ADD COLUMN input_hash TEXT;
ALTER TABLE task_runs ADD COLUMN output_hash TEXT;

CREATE TABLE IF NOT EXISTS ai_artifacts (
 id TEXT PRIMARY KEY,
 task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
 task_run_id TEXT REFERENCES task_runs(id) ON DELETE SET NULL,
 agent_id TEXT REFERENCES agents(id) ON DELETE SET NULL,
 artifact_type TEXT NOT NULL CHECK(artifact_type IN ('document','image','audio_input','transcript','video_package','website_preview')),
 title TEXT NOT NULL,
 file_name TEXT NOT NULL,
 mime_type TEXT NOT NULL,
 content_encoding TEXT NOT NULL CHECK(content_encoding IN ('utf8','base64')),
 content_text TEXT NOT NULL,
 content_hash TEXT NOT NULL,
 created_by TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 CHECK(length(CAST(content_text AS BLOB)) <= 1750000)
);
CREATE INDEX IF NOT EXISTS idx_ai_artifacts_task ON ai_artifacts(task_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_artifacts_run ON ai_artifacts(task_run_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_artifacts_type ON ai_artifacts(artifact_type,created_at DESC);

-- Local request ceilings are intentionally separate from provider-reported Neurons.
-- A request counter is not represented as actual provider quota consumption.
CREATE TABLE IF NOT EXISTS ai_channel_usage (
 usage_date TEXT NOT NULL,
 channel TEXT NOT NULL CHECK(channel IN ('standard','advanced','media')),
 model_id TEXT NOT NULL,
 request_count INTEGER NOT NULL DEFAULT 0 CHECK(request_count >= 0),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(usage_date,channel,model_id)
);
CREATE INDEX IF NOT EXISTS idx_ai_channel_usage_date ON ai_channel_usage(usage_date,channel);

INSERT OR IGNORE INTO agent_tool_catalog
 (tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled)
VALUES
 ('document.create','documents','Cria e guarda um documento interno real na Pechoty, com hash, tipo MIME e ligação autenticada para transferência.',
  '{"type":"object","properties":{"title":{"type":"string","minLength":3,"maxLength":160},"format":{"type":"string","enum":["md","txt","csv","json"]},"content":{"type":"string","minLength":20,"maxLength":180000}},"required":["title","format","content"],"additionalProperties":false}',
  'low',0,1),
 ('image.generate','media','Gera uma imagem com FLUX.1 Schnell através de Workers AI; bloqueada até confirmação do plano e quota gratuita.',
  '{"type":"object","properties":{"title":{"type":"string","minLength":3,"maxLength":160},"prompt":{"type":"string","minLength":10,"maxLength":2048},"seed":{"type":"integer","minimum":0,"maximum":2147483647}},"required":["title","prompt"],"additionalProperties":false}',
  'medium',0,1),
 ('audio.transcribe','media','Transcreve áudio previamente carregado e autorizado na base de artefactos da Pechoty através do Whisper.',
  '{"type":"object","properties":{"artifact_id":{"type":"string","minLength":36,"maxLength":36},"language":{"type":"string","minLength":2,"maxLength":20}},"required":["artifact_id"],"additionalProperties":false}',
  'medium',0,1),
 ('media.prepare_video','production','Cria e guarda um pacote audiovisual estruturado com cenas, locução, texto no ecrã, duração e formato.',
  '{"type":"object","properties":{"title":{"type":"string","minLength":3,"maxLength":160},"platform":{"type":"string","minLength":2,"maxLength":80},"target_seconds":{"type":"integer","minimum":15,"maximum":600},"aspect_ratio":{"type":"string","enum":["9:16","16:9","1:1"]},"language":{"type":"string","minLength":2,"maxLength":30},"scenes":{"type":"array","minItems":1,"maxItems":30,"items":{"type":"object","properties":{"scene":{"type":"integer","minimum":1},"duration_seconds":{"type":"integer","minimum":1,"maximum":120},"visual":{"type":"string","minLength":5,"maxLength":1200},"voiceover":{"type":"string","maxLength":1600},"on_screen_text":{"type":"string","maxLength":500},"audio_notes":{"type":"string","maxLength":500}},"required":["scene","duration_seconds","visual","voiceover"],"additionalProperties":false}}},"required":["title","platform","target_seconds","aspect_ratio","language","scenes"],"additionalProperties":false}',
  'low',0,1),
 ('website.preview','web','Guarda uma pré-visualização HTML estática, isolada por Content Security Policy e sem publicação externa.',
  '{"type":"object","properties":{"title":{"type":"string","minLength":3,"maxLength":160},"html":{"type":"string","minLength":100,"maxLength":120000}},"required":["title","html"],"additionalProperties":false}',
  'medium',0,1);

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'document.create','allow',1,'{}','founder' FROM agents WHERE status='active';

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'media.prepare_video','allow',1,'{}','founder' FROM agents
WHERE status='active' AND code IN ('CREATOR','MARKETING','PRODUCER');

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'website.preview','allow',1,'{}','founder' FROM agents
WHERE status='active' AND code IN ('ADMIN','CREATOR','MARKETING','OPERATIONS','PRODUCER');

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'image.generate','allow',1,'{}','founder' FROM agents
WHERE status='active' AND code IN ('CREATOR','MARKETING','PRODUCER');

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'audio.transcribe','allow',1,'{}','founder' FROM agents
WHERE status='active' AND code IN ('ANALYST','PRODUCER','RESEARCH');

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0017_ai_motherboard_two_channel_runtime',NULL,
 'Adds the single Pechoty AI Motherboard, standard/advanced route metadata, model-level free-only gates, artifact storage, daily request ceilings and capability-scoped media/document tools.');
