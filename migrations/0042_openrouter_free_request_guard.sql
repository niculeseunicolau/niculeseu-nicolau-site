-- Phase 20: reserve OpenRouter free-model requests before inference.
-- Store only request metadata; never store prompts, completions, tokens or credentials.
CREATE TABLE IF NOT EXISTS openrouter_request_reservations (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK(provider='openrouter'),
  model TEXT NOT NULL,
  channel TEXT NOT NULL CHECK(channel IN ('standard','advanced')),
  usage_date TEXT NOT NULL,
  reserved_at TEXT NOT NULL,
  completed_at TEXT,
  status TEXT NOT NULL CHECK(status IN ('reserved','succeeded','failed'))
);
CREATE INDEX IF NOT EXISTS idx_openrouter_reservations_day
  ON openrouter_request_reservations(provider,usage_date,reserved_at);
CREATE INDEX IF NOT EXISTS idx_openrouter_reservations_minute
  ON openrouter_request_reservations(provider,reserved_at);
INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0042_openrouter_free_request_guard','0042:openrouter-free-request-guard:v1',
 'Adds a privacy-minimal reservation ledger for the 50/day and 20/minute OpenRouter Free quota. Platform caps are lower at 40/day and 15/minute; failed attempts remain counted.');
