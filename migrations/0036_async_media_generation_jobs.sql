-- Phase 36: durable per-operation media generation jobs.
-- Provider execution remains disabled until reviewed adapters and free-only billing
-- controls are verified. Existing tasks and pipelines remain the orchestration layer.
CREATE TABLE IF NOT EXISTS media_generation_jobs (
 id TEXT PRIMARY KEY,
 project_id TEXT,
 parent_job_id TEXT REFERENCES media_generation_jobs(id) ON DELETE SET NULL,
 task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
 asset_id TEXT REFERENCES media_library_assets(id) ON DELETE SET NULL,
 output_asset_id TEXT REFERENCES media_library_assets(id) ON DELETE SET NULL,
 agent_code TEXT NOT NULL,
 operation TEXT NOT NULL CHECK(operation IN ('image_generation','video_generation','voice_generation','transcription','quality_validation')),
 step_key TEXT NOT NULL,
 provider TEXT NOT NULL,
 model_id TEXT NOT NULL,
 provider_operation_id TEXT,
 object_key TEXT,
 status TEXT NOT NULL CHECK(status IN ('queued','processing','validating','completed','failed','blocked','cancelled','awaiting_approval')),
 attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(attempt_count>=0),
 max_attempts INTEGER NOT NULL DEFAULT 3 CHECK(max_attempts BETWEEN 1 AND 5),
 idempotency_key TEXT NOT NULL UNIQUE,
 request_hash TEXT NOT NULL,
 input_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(input_json)),
 result_json TEXT CHECK(result_json IS NULL OR json_valid(result_json)),
 metadata_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(metadata_json)),
 estimated_cost_micros INTEGER CHECK(estimated_cost_micros IS NULL OR estimated_cost_micros>=0),
 actual_cost_micros INTEGER CHECK(actual_cost_micros IS NULL OR actual_cost_micros>=0),
 currency TEXT NOT NULL DEFAULT 'USD' CHECK(length(currency)=3),
 approval_required INTEGER NOT NULL DEFAULT 1 CHECK(approval_required IN (0,1)),
 approved_by TEXT,
 approved_at TEXT,
 blocked_reason TEXT,
 error_code TEXT,
 error_text TEXT,
 lease_owner TEXT,
 lease_expires_at TEXT,
 requested_by TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>=1),
 retention_expires_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now','+30 days')),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 started_at TEXT,
 finished_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_media_generation_jobs_status_created ON media_generation_jobs(status,created_at);
CREATE INDEX IF NOT EXISTS idx_media_generation_jobs_project_created ON media_generation_jobs(project_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_generation_jobs_asset_created ON media_generation_jobs(asset_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_generation_jobs_task ON media_generation_jobs(task_id);
CREATE INDEX IF NOT EXISTS idx_media_generation_jobs_provider_operation ON media_generation_jobs(provider,provider_operation_id);
ALTER TABLE retention_runs ADD COLUMN media_jobs_redacted INTEGER NOT NULL DEFAULT 0;

INSERT OR IGNORE INTO d1_migrations(migration_id,checksum,description)
VALUES('0036_async_media_generation_jobs',NULL,
 'Adds durable, idempotent per-operation media job records with cost, provider, asset, approval and 30-day retention metadata. Provider calls remain disabled until adapters and free-only controls are verified.');
