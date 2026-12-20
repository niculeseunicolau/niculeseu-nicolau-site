-- Phase 40: restore verified Gemini 3.8 Flash-Lite TTS Standard Free Tier.
-- Phase 39 disabled this tool based on an incorrect reading of the pricing table.
-- Standard is free; Batch/Flex/Priority remain blocked by Worker configuration.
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
VALUES('0040_restore_free_gemini_tts',NULL,
 'Restores PRODUCER-only private Gemini 3.8 Flash-Lite TTS Standard Free Tier after correcting the official pricing interpretation; paid service tiers remain blocked by Worker gates.');
