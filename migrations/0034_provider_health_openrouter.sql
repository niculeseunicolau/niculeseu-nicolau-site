-- Phase 34: let the provider health ledger track every enabled inference provider.
-- Rebuild only this telemetry table, copying every existing row before replacement.
-- All other application data, task history and operational evidence remain untouched.
CREATE TABLE provider_health_new (
 provider TEXT NOT NULL CHECK(provider IN ('gemini','groq','zai','workers_ai','openrouter','tavily')),
 channel TEXT NOT NULL CHECK(channel IN ('standard','advanced','vision')),
 consecutive_failures INTEGER NOT NULL DEFAULT 0 CHECK(consecutive_failures>=0),
 failures_total INTEGER NOT NULL DEFAULT 0 CHECK(failures_total>=0),
 successes_total INTEGER NOT NULL DEFAULT 0 CHECK(successes_total>=0),
 last_attempt_at TEXT,
 last_success_at TEXT,
 last_latency_ms INTEGER,
 last_status_code INTEGER,
 last_error TEXT,
 circuit_open_until TEXT,
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(provider,channel)
);
INSERT INTO provider_health_new (
 provider,channel,consecutive_failures,failures_total,successes_total,
 last_attempt_at,last_success_at,last_latency_ms,last_status_code,last_error,
 circuit_open_until,updated_at
)
SELECT
 provider,channel,consecutive_failures,failures_total,successes_total,
 last_attempt_at,last_success_at,last_latency_ms,last_status_code,last_error,
 circuit_open_until,updated_at
FROM provider_health;
DROP TABLE provider_health;
ALTER TABLE provider_health_new RENAME TO provider_health;
CREATE INDEX IF NOT EXISTS idx_provider_health_circuit ON provider_health(circuit_open_until);
INSERT INTO d1_migrations(migration_id,checksum,description)
VALUES(
 '0034_provider_health_openrouter',
 '0034:provider-health-openrouter:v1',
 'Expands provider health telemetry to OpenRouter while preserving existing provider circuit-breaker state.'
);
