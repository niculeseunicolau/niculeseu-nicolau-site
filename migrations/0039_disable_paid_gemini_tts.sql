-- Phase 39: disable the incorrectly registered Gemini TTS Free Tier tool.
-- Phase 38 was applied to production before the official pricing check.
-- Keep the catalogue/audit history but revoke execution and agent grants.
UPDATE agent_tool_catalog
SET description='Síntese de voz desactivada: o Gemini 3.8 Flash-Lite TTS não oferece Free Tier. Não executar até existir fornecedor gratuito oficialmente confirmado.',
    enabled=0,
    updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tool_key='audio.synthesize';

UPDATE agent_tool_permissions
SET enabled=0,
    updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tool_key='audio.synthesize';

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0039_disable_paid_gemini_tts',NULL,
 'Disables the incorrectly registered Gemini TTS Free Tier tool and revokes its agent permissions while preserving catalogue history.');
