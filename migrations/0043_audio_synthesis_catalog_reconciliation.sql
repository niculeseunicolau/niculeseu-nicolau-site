-- Phase 43: reconcile the final audio.synthesize catalogue state.
-- The historical 0038 migration is recorded in production but its source file
-- is absent from the repository. This forward-only repair is idempotent and
-- uses the final contract explicitly restored by 0040. It does not enable
-- synthesis for any agent except PRODUCER or bypass runtime free-tier gates.
INSERT OR IGNORE INTO agent_tool_catalog(
 tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled
) VALUES(
 'audio.synthesize',
 'media',
 'Gera uma locução WAV privada usando Gemini 3.8 Flash-Lite TTS no Standard Free Tier. Guarda o resultado como activo derivado privado, ligado ao asset da tarefa. Não publica nem envia conteúdo; Batch/Flex/Priority não são permitidos.',
 '{"type":"object","properties":{"text":{"type":"string","minLength":5,"maxLength":4000},"voice":{"type":"string","enum":["Kore","Puck","Charon","Fenrir","Aoede"]},"style":{"type":"string","maxLength":240},"language":{"type":"string","maxLength":60}},"required":["text"],"additionalProperties":false}',
 'low',0,1
);

UPDATE agent_tool_catalog
SET description='Gera uma locução WAV privada usando Gemini 3.8 Flash-Lite TTS no Standard Free Tier. Guarda o resultado como activo derivado privado, ligado ao asset da tarefa. Não publica nem envia conteúdo; Batch/Flex/Priority não são permitidos.',
    input_schema_json='{"type":"object","properties":{"text":{"type":"string","minLength":5,"maxLength":4000},"voice":{"type":"string","enum":["Kore","Puck","Charon","Fenrir","Aoede"]},"style":{"type":"string","maxLength":240},"language":{"type":"string","maxLength":60}},"required":["text"],"additionalProperties":false}',
    risk_level='low',
    requires_human_approval=0,
    enabled=1,
    updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tool_key='audio.synthesize';

UPDATE agent_tool_permissions
SET enabled=0,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tool_key='audio.synthesize'
  AND agent_id NOT IN (SELECT id FROM agents WHERE code='PRODUCER');

UPDATE agent_tool_permissions
SET permission='allow',enabled=1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tool_key='audio.synthesize'
  AND agent_id IN (SELECT id FROM agents WHERE code='PRODUCER');

INSERT OR IGNORE INTO agent_tool_permissions(agent_id,tool_key,permission,enabled,updated_at)
SELECT id,'audio.synthesize','allow',1,strftime('%Y-%m-%dT%H:%M:%fZ','now')
FROM agents WHERE code='PRODUCER';

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0043_audio_synthesis_catalog_reconciliation',NULL,
 'Idempotently restores the final audio.synthesize catalogue schema and PRODUCER-only permission when the historical 0038 source is unavailable; runtime free-tier gates remain mandatory.');
