-- Phase 44: idempotent WhatsApp Cloud API inbound conversation mapping.
-- No outbound delivery, credentials or automatic customer replies are enabled.
CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_whatsapp_external_thread
ON customer_conversations(workspace_id,external_thread_id)
WHERE channel='whatsapp' AND external_thread_id IS NOT NULL;

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0044_whatsapp_inbound_webhook',NULL,
 'Adds a unique per-workspace WhatsApp thread key for signed inbound webhook ingestion; outbound delivery remains disabled and messages are queued for human review.');
