-- Phase 5 webchat runtime guardrails. Additive and isolated from production until approved.
CREATE TABLE IF NOT EXISTS customer_webchat_rate_limits (
 id TEXT PRIMARY KEY,
 workspace_id TEXT NOT NULL REFERENCES client_workspaces(id) ON DELETE CASCADE,
 ip_hash TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_webchat_rate_ip_date ON customer_webchat_rate_limits(workspace_id,ip_hash,created_at);
INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
SELECT '0009_webchat_runtime_guardrails',NULL,'Rate limiting for public webchat inbound traffic'
WHERE EXISTS(SELECT 1 FROM d1_migrations WHERE migration_id='0008_sales_complete_playbook');
