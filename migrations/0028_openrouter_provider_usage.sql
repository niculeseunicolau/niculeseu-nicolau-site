-- Phase 19: add OpenRouter to provider usage telemetry without discarding history.
ALTER TABLE provider_usage_daily RENAME TO provider_usage_daily_legacy;
CREATE TABLE provider_usage_daily (
 usage_date TEXT NOT NULL,
 provider TEXT NOT NULL CHECK(provider IN ('gemini','groq','zai','workers_ai','openrouter')),
 model TEXT NOT NULL,
 channel TEXT NOT NULL CHECK(channel IN ('standard','advanced')),
 requests_total INTEGER NOT NULL DEFAULT 0 CHECK(requests_total>=0),
 requests_succeeded INTEGER NOT NULL DEFAULT 0 CHECK(requests_succeeded>=0),
 requests_failed INTEGER NOT NULL DEFAULT 0 CHECK(requests_failed>=0),
 input_characters INTEGER NOT NULL DEFAULT 0 CHECK(input_characters>=0),
 output_characters INTEGER NOT NULL DEFAULT 0 CHECK(output_characters>=0),
 input_tokens_reported INTEGER NOT NULL DEFAULT 0 CHECK(input_tokens_reported>=0),
 output_tokens_reported INTEGER NOT NULL DEFAULT 0 CHECK(output_tokens_reported>=0),
 total_tokens_reported INTEGER NOT NULL DEFAULT 0 CHECK(total_tokens_reported>=0),
 usage_reports INTEGER NOT NULL DEFAULT 0 CHECK(usage_reports>=0),
 duration_ms_total INTEGER NOT NULL DEFAULT 0 CHECK(duration_ms_total>=0),
 duration_ms_max INTEGER NOT NULL DEFAULT 0 CHECK(duration_ms_max>=0),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(usage_date,provider,model,channel)
);
INSERT INTO provider_usage_daily SELECT * FROM provider_usage_daily_legacy;
DROP TABLE provider_usage_daily_legacy;
CREATE INDEX IF NOT EXISTS idx_provider_usage_daily_date ON provider_usage_daily(usage_date DESC);
INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0028_openrouter_provider_usage',NULL,'Allows OpenRouter free-router requests in daily provider telemetry while preserving existing aggregates.');
