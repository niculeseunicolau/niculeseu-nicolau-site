-- Phase 38: free-tier private audio synthesis through Gemini 3.8 Flash-Lite TTS.
-- The output is stored as a private child asset of the media asset linked to the task.
-- No external publication or paid fallback is allowed.
INSERT INTO agent_tool_catalog(
  tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled,updated_at
) VALUES(
  'audio.synthesize','media',
  'Gera uma locução WAV privada a partir de texto usando Gemini 3.8 Flash-Lite TTS no Free Tier. Guarda o resultado na biblioteca privada, ligado ao ficheiro da tarefa. Não publica nem envia conteúdo.',
  '{"type":"object","properties":{"text":{"type":"string","minLength":5,"maxLength":4000},"voice":{"type":"string","enum":["Kore","Puck","Charon","Fenrir","Aoede"]},"style":{"type":"string","maxLength":240},"language":{"type":"string","maxLength":60}},"required":["text"],"additionalProperties":false}',
  'low',0,1,strftime('%Y-%m-%dT%H:%M:%fZ','now')
)
ON CONFLICT(tool_key) DO UPDATE SET
  description=excluded.description,
  input_schema_json=excluded.input_schema_json,
  risk_level='low',
  requires_human_approval=0,
  enabled=1,
  updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now');

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,updated_at)
SELECT id,'audio.synthesize','allow',1,strftime('%Y-%m-%dT%H:%M:%fZ','now')
FROM agents WHERE code='PRODUCER';

UPDATE agent_tool_permissions
SET permission='allow',enabled=1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tool_key='audio.synthesize' AND agent_id IN (SELECT id FROM agents WHERE code='PRODUCER');

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0038_free_audio_synthesis',NULL,
 'Adds private Gemini 3.8 Flash-Lite TTS Free Tier synthesis for PRODUCER, stored as a task-linked private media library asset; no publishing or paid fallback.');
