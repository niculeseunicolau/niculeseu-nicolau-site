-- Phase 18: persistent provider health and circuit-breaker state.
CREATE TABLE IF NOT EXISTS provider_health (
 provider TEXT NOT NULL CHECK(provider IN ('gemini','groq','zai','workers_ai','tavily')),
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
CREATE INDEX IF NOT EXISTS idx_provider_health_circuit ON provider_health(circuit_open_until);
INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0027_provider_resilience',NULL,'Adds durable provider health, failure counters and circuit-breaker state.');
