-- Phase 15: governed Social Hub outbox and per-network delivery ledger.
-- No credentials are stored here and no external API is invoked by this migration.
CREATE TABLE IF NOT EXISTS social_hub_providers (
 provider_key TEXT PRIMARY KEY,
 connection_mode TEXT NOT NULL CHECK(connection_mode IN ('api','chatgpt_mcp','manual')),
 status TEXT NOT NULL CHECK(status IN ('not_configured','manual_handoff_only','connected','disabled')),
 description TEXT NOT NULL DEFAULT '',
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

INSERT OR IGNORE INTO social_hub_providers(provider_key,connection_mode,status,description)
VALUES
 ('metricool','chatgpt_mcp','manual_handoff_only','Metricool is available through the ChatGPT connector; the Pechoty Worker has no direct Metricool API connection.'),
 ('native_platforms','manual','manual_handoff_only','Manual handoff to official platform studios; no automated publication.'),
 ('buffer','api','not_configured','Optional provider; free plan is limited to three connected channels.'),
 ('zernio','api','not_configured','Optional provider; current free allowance does not cover all five target social accounts.');

CREATE TABLE IF NOT EXISTS social_dispatch_jobs (
 id TEXT PRIMARY KEY,
 editorial_package_id TEXT NOT NULL REFERENCES editorial_packages(id),
 provider_key TEXT NOT NULL REFERENCES social_hub_providers(provider_key),
 idempotency_key TEXT NOT NULL UNIQUE,
 payload_hash TEXT NOT NULL,
 channels_json TEXT NOT NULL CHECK(json_valid(channels_json)),
 scheduled_for TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'awaiting_founder_authorization'
   CHECK(status IN ('awaiting_founder_authorization','authorized_manual_handoff','partially_scheduled','scheduled','partially_published','published','failed','cancelled')),
 created_by TEXT NOT NULL,
 authorized_by TEXT,
 authorized_at TEXT,
 authorization_note TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_social_dispatch_jobs_status
 ON social_dispatch_jobs(status,scheduled_for,created_at);
CREATE INDEX IF NOT EXISTS idx_social_dispatch_jobs_package
 ON social_dispatch_jobs(editorial_package_id,created_at);

CREATE TABLE IF NOT EXISTS social_dispatch_channels (
 id TEXT PRIMARY KEY,
 job_id TEXT NOT NULL REFERENCES social_dispatch_jobs(id) ON DELETE CASCADE,
 channel TEXT NOT NULL CHECK(channel IN ('youtube','instagram','tiktok','facebook','pinterest')),
 status TEXT NOT NULL DEFAULT 'awaiting_manual_handoff'
   CHECK(status IN ('awaiting_manual_handoff','scheduled','published','failed','cancelled')),
 external_post_id TEXT,
 public_url TEXT,
 scheduled_for TEXT,
 published_at TEXT,
 metrics_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(metrics_json)),
 metrics_collected_at TEXT,
 failure_reason TEXT,
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 UNIQUE(job_id,channel)
);
CREATE INDEX IF NOT EXISTS idx_social_dispatch_channels_status
 ON social_dispatch_channels(status,channel,updated_at);

INSERT OR IGNORE INTO role_permissions(role,permission_key,enabled)
VALUES
 ('founder','social_hub.read',1),
 ('founder','social_hub.create',1),
 ('founder','social_hub.authorize',1),
 ('founder','social_hub.record',1),
 ('operator','social_hub.read',1);

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0020_social_hub_dispatch',NULL,
 'Adds an idempotent founder-authorized Social Hub outbox and per-channel manual delivery/metrics ledger; no automatic publication, credentials or billing.');
