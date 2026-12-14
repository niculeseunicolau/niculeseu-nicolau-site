-- Phase 11: Pechoty Motherboard — one control plane, two isolated AI channels.
-- All providers are fail-closed until account-level free-only conditions are confirmed.
ALTER TABLE agents ADD COLUMN motherboard_lane TEXT NOT NULL DEFAULT 'standard'
 CHECK(motherboard_lane IN ('standard','advanced'));
UPDATE agents SET motherboard_lane='advanced'
WHERE code IN ('MOTHER','ANALYST','MARKETING','PRODUCER','SALES','OPERATIONS');

ALTER TABLE tasks ADD COLUMN data_classification TEXT NOT NULL DEFAULT 'internal'
 CHECK(data_classification IN ('public','internal','confidential'));

ALTER TABLE task_runs ADD COLUMN motherboard_lane TEXT NOT NULL DEFAULT 'standard'
 CHECK(motherboard_lane IN ('standard','advanced'));
ALTER TABLE task_runs ADD COLUMN route_key TEXT;
ALTER TABLE task_runs ADD COLUMN data_classification TEXT NOT NULL DEFAULT 'internal'
 CHECK(data_classification IN ('public','internal','confidential'));

CREATE TABLE IF NOT EXISTS motherboard_channels (
 channel_key TEXT PRIMARY KEY CHECK(channel_key IN ('standard','advanced')),
 label TEXT NOT NULL,
 description TEXT NOT NULL,
 max_prompt_chars INTEGER NOT NULL CHECK(max_prompt_chars BETWEEN 1000 AND 100000),
 max_output_tokens INTEGER NOT NULL CHECK(max_output_tokens BETWEEN 256 AND 12000),
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused')),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

INSERT OR IGNORE INTO motherboard_channels
(channel_key,label,description,max_prompt_chars,max_output_tokens,status)
VALUES
('standard','Canal Standard','Pesquisa, texto, síntese, classificação, tradução e tarefas estruturadas de baixa complexidade.',24000,2400,'active'),
('advanced','Canal Advanced','Raciocínio, análise, programação, planeamento e produção especializada.',48000,4800,'active');

CREATE TABLE IF NOT EXISTS motherboard_model_routes (
 route_key TEXT PRIMARY KEY,
 channel_key TEXT NOT NULL REFERENCES motherboard_channels(channel_key) ON DELETE RESTRICT,
 provider TEXT NOT NULL CHECK(provider IN ('gemini','groq','workers_ai')),
 model_id TEXT NOT NULL,
 priority INTEGER NOT NULL CHECK(priority BETWEEN 1 AND 100),
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 UNIQUE(channel_key,provider,model_id)
);

INSERT OR IGNORE INTO motherboard_model_routes
(route_key,channel_key,provider,model_id,priority,enabled)
VALUES
('standard-workers-glm47','standard','workers_ai','@cf/zai-org/glm-4.7-flash',1,1),
('standard-gemini-flashlite','standard','gemini','gemini-3.5-flash-lite',2,1),
('standard-groq-gptoss20b','standard','groq','openai/gpt-oss-20b',3,1),
('advanced-workers-glm47','advanced','workers_ai','@cf/zai-org/glm-4.7-flash',1,1),
('advanced-gemini-flash38','advanced','gemini','gemini-3.8-flash',2,1),
('advanced-groq-gptoss20b','advanced','groq','openai/gpt-oss-20b',3,1);

CREATE TABLE IF NOT EXISTS motherboard_daily_usage (
 usage_date TEXT NOT NULL,
 provider TEXT NOT NULL,
 model_id TEXT NOT NULL,
 channel_key TEXT NOT NULL REFERENCES motherboard_channels(channel_key) ON DELETE RESTRICT,
 requests_reserved INTEGER NOT NULL DEFAULT 0 CHECK(requests_reserved>=0),
 requests_completed INTEGER NOT NULL DEFAULT 0 CHECK(requests_completed>=0),
 input_characters INTEGER NOT NULL DEFAULT 0 CHECK(input_characters>=0),
 output_characters INTEGER NOT NULL DEFAULT 0 CHECK(output_characters>=0),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(usage_date,provider,model_id,channel_key)
);
CREATE INDEX IF NOT EXISTS idx_motherboard_usage_date ON motherboard_daily_usage(usage_date,provider);

CREATE TABLE IF NOT EXISTS generated_artifacts (
 id TEXT PRIMARY KEY,
 task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
 task_run_id TEXT REFERENCES task_runs(id) ON DELETE SET NULL,
 agent_id TEXT REFERENCES agents(id) ON DELETE SET NULL,
 artifact_type TEXT NOT NULL CHECK(artifact_type IN ('document','website_preview','image','audio','transcript','video_package','other')),
 file_name TEXT NOT NULL,
 mime_type TEXT NOT NULL,
 content_text TEXT,
 content_base64 TEXT,
 byte_length INTEGER NOT NULL CHECK(byte_length BETWEEN 0 AND 1500000),
 content_hash TEXT NOT NULL,
 metadata_json TEXT NOT NULL DEFAULT '{}',
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 expires_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_generated_artifacts_task ON generated_artifacts(task_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_generated_artifacts_type ON generated_artifacts(artifact_type,created_at DESC);

CREATE TABLE IF NOT EXISTS repository_pr_requests (
 id TEXT PRIMARY KEY,
 task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
 agent_id TEXT REFERENCES agents(id) ON DELETE SET NULL,
 title TEXT NOT NULL,
 body TEXT NOT NULL,
 files_json TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'awaiting_founder_review'
  CHECK(status IN ('awaiting_founder_review','created','rejected','failed')),
 pull_request_url TEXT,
 error_text TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 reviewed_by TEXT,
 reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_repository_pr_requests_status ON repository_pr_requests(status,created_at DESC);

INSERT OR IGNORE INTO agent_tool_catalog
(tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled)
VALUES
('document.create','documents','Criar artefactos Markdown, HTML, TXT, JSON ou CSV no arquivo privado da Pechoty.',
 '{"type":"object","properties":{"title":{"type":"string","minLength":2,"maxLength":140},"format":{"type":"string","enum":["markdown","html","txt","json","csv"]},"content":{"type":"string","minLength":1,"maxLength":900000}},"required":["title","format","content"],"additionalProperties":false}',
 'low',0,1),
('website.preview','production','Guardar uma pré-visualização HTML isolada, sem executar JavaScript nem publicar.',
 '{"type":"object","properties":{"title":{"type":"string","minLength":2,"maxLength":140},"html":{"type":"string","minLength":50,"maxLength":900000}},"required":["title","html"],"additionalProperties":false}',
 'medium',0,1),
('media.prepare_video','production','Criar pacote audiovisual com guião, cenas, locução, textos e checklist; não gera vídeo.',
 '{"type":"object","properties":{"title":{"type":"string","minLength":2,"maxLength":140},"objective":{"type":"string","minLength":5,"maxLength":1500},"audience":{"type":"string","minLength":2,"maxLength":500},"duration_seconds":{"type":"integer","minimum":5,"maximum":3600},"format":{"type":"string","minLength":2,"maxLength":80},"script":{"type":"string","minLength":20,"maxLength":30000},"scenes":{"type":"array","maxItems":80,"items":{"type":"object","properties":{"number":{"type":"integer","minimum":1},"duration_seconds":{"type":"number","minimum":1,"maximum":600},"visual":{"type":"string","maxLength":1200},"voiceover":{"type":"string","maxLength":3000},"on_screen_text":{"type":"string","maxLength":500},"sound":{"type":"string","maxLength":500}},"required":["number","duration_seconds","visual"],"additionalProperties":false}}},"required":["title","objective","audience","duration_seconds","format","script","scenes"],"additionalProperties":false}',
 'medium',0,1),
('image.generate','media','Gerar imagem por FLUX.1 Schnell em Workers AI; quota gratuita confirmada obrigatória.',
 '{"type":"object","properties":{"prompt":{"type":"string","minLength":5,"maxLength":1800},"steps":{"type":"integer","minimum":1,"maximum":4}},"required":["prompt"],"additionalProperties":false}',
 'medium',0,1),
('audio.transcribe','media','Transcrever áudio previamente carregado no arquivo privado da Pechoty; não aceita URLs externas.',
 '{"type":"object","properties":{"audio_artifact_id":{"type":"string","minLength":36,"maxLength":36}},"required":["audio_artifact_id"],"additionalProperties":false}',
 'medium',0,1),
('repository.create_pr','development','Criar pedido de pull request em revisão do fundador; não cria nem integra PR automaticamente.',
 '{"type":"object","properties":{"title":{"type":"string","minLength":5,"maxLength":180},"body":{"type":"string","minLength":20,"maxLength":8000},"files":{"type":"array","minItems":1,"maxItems":12,"items":{"type":"object","properties":{"path":{"type":"string","minLength":1,"maxLength":240},"content":{"type":"string","minLength":1,"maxLength":900000}},"required":["path","content"],"additionalProperties":false}}},"required":["title","body","files"],"additionalProperties":false}',
 'high',0,1);

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'document.create','allow',1,'{}','founder' FROM agents WHERE status='active';

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'website.preview','allow',1,'{}','founder' FROM agents
WHERE status='active' AND code IN ('MOTHER','ADMIN','OPERATIONS','CREATOR','MARKETING');

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'media.prepare_video','allow',1,'{}','founder' FROM agents
WHERE status='active' AND code IN ('CREATOR','PRODUCER','MARKETING');

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'image.generate','allow',1,'{}','founder' FROM agents
WHERE status='active' AND code IN ('CREATOR','PRODUCER','MARKETING');

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'audio.transcribe','allow',1,'{}','founder' FROM agents
WHERE status='active' AND code IN ('CREATOR','PRODUCER','SUPPORT');

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,scope_json,granted_by)
SELECT id,'repository.create_pr','allow',1,'{"human_approval_required":true}','founder'
FROM agents WHERE status='active' AND code IN ('MOTHER','ADMIN','OPERATIONS');

INSERT OR IGNORE INTO role_permissions(role,permission_key,enabled)
VALUES
('founder','motherboard.read',1),
('founder','artifacts.read',1),
('founder','artifacts.upload',1),
('founder','repository.pr.create',1);

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0017_motherboard_two_lane_runtime',NULL,
 'Creates Pechoty Motherboard, two channels, model allowlists, fail-closed quota ledger, private artifact store and explicit agent tool permissions.');
