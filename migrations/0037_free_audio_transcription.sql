-- Phase 37: free-tier audio transcription through Gemini 3.5 Flash-Lite.
-- Only private assets already linked to the current task may be transcribed.
-- No image/video/audio generation or paid fallback is enabled.
UPDATE agent_tool_catalog
SET description='Transcribe um ficheiro de áudio privado ligado à tarefa usando Gemini 3.5 Flash-Lite no Free Tier. Produz texto; não gera áudio nem publica conteúdo.',
    input_schema_json='{"type":"object","properties":{"asset_id":{"type":"string","format":"uuid"},"objective":{"type":"string","minLength":3,"maxLength":800}},"required":["asset_id","objective"],"additionalProperties":false}',
    risk_level='low',
    requires_human_approval=0,
    enabled=1,
    updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tool_key='audio.transcribe';

UPDATE agent_tool_permissions
SET permission='allow',enabled=1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tool_key='audio.transcribe'
  AND agent_id IN (SELECT id FROM agents WHERE code IN ('SCOUT','RESEARCH','ANALYST','PRODUCER'));

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0037_free_audio_transcription',NULL,
 'Enables the existing audio.transcribe tool for SCOUT, RESEARCH, ANALYST and PRODUCER using private task-linked assets and Gemini 3.5 Flash-Lite Free Tier; generation remains disabled.');
