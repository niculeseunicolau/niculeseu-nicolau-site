from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
SOURCE = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")


class HealthReadinessTests(unittest.TestCase):
    def test_health_distinguishes_storage_configuration_from_full_verification(self):
        self.assertIn('media_storage:mediaStorageConfigured(env)?"configured":"not_configured"', SOURCE)
        self.assertNotIn('media_storage:mediaStorageConfigured(env)?"ready"', SOURCE)

    def test_disabled_scheduler_and_automations_do_not_degrade_health(self):
        self.assertIn('const automationEnabled=String(env.AGENT_AUTOMATIONS_ENABLED||"").toLowerCase()==="true"&&String(env.AGENT_SCHEDULER_EXECUTION_ENABLED||"").toLowerCase()==="true";', SOURCE)
        self.assertIn('phase30_automation:!automationEnabled?"disabled_by_policy":Number(automationSchedules?.total||0)>0?"ready":"pending"', SOURCE)
        self.assertIn('...(checks.phase30_automation==="pending"?["phase30_automation"]:[])', SOURCE)
        self.assertNotIn('checks.phase30_automation!=="ready"', SOURCE)

    def test_health_checks_every_migration_after_social_hub(self):
        for migration in (
            "0021_event_driven_read_tools",
            "0022_public_repository_read_tool",
            "0023_provider_usage_daily_telemetry",
            "0024_reusable_production_pipelines",
            "0025_owned_media_assets",
            "0026_unified_media_library",
            "0027_provider_resilience",
            "0035_tavily_keyless_extract",
            "0036_async_media_generation_jobs",
            "0041_platform_service_catalog",
            "0042_openrouter_free_request_guard",
        ):
            with self.subTest(migration=migration):
                self.assertIn(migration, SOURCE)

    def test_health_checks_new_production_tables_and_pipeline_seeds(self):
        for table in (
            "provider_usage_daily",
            "pipeline_templates",
            "pipeline_runs",
            "pipeline_run_steps",
            "media_assets",
            "media_library_assets",
            "media_library_upload_parts",
            "media_asset_analyses",
            "media_asset_drafts",
            "media_task_links",
            "provider_health",
            "media_generation_jobs",
            "platform_service_catalog",
            "openrouter_request_reservations",
        ):
            with self.subTest(table=table):
                self.assertIn(table, SOURCE)
        self.assertIn("Number(activeTemplates?.total||0)<5", SOURCE)
        self.assertIn("Number(tavilyTools?.total||0)!==2", SOURCE)
        self.assertIn("mediaJobsRetentionReady", SOURCE)
        self.assertIn("column.name===\"media_jobs_redacted\"", SOURCE)

    def test_backblaze_is_not_marked_fully_tested_by_head_object_only(self):
        self.assertIn('const b2Checks=["simple_put_status","multipart_status","write_status","head_status","read_status","delete_status","abort_status"]', SOURCE)
        self.assertIn('provider==="backblaze_b2"?(b2Complete?"success":"partial")', SOURCE)
        self.assertIn("TESTE PARCIAL · VALIDAÇÃO COMPLETA PENDENTE", SOURCE)

    def test_health_recognizes_r2_and_backblaze_b2_storage(self):
        self.assertIn('import { mediaStorageConfigured, resolveMediaBucket, createBackblazeB2Adapter, hasBackblazeB2Config } from "./media-storage.js";', SOURCE)
        self.assertIn("ai_provider_free_quota_policy", SOURCE)
        self.assertIn("media_storage_not_configured", SOURCE)
        self.assertIn('media_storage:mediaStorageConfigured(env)?"configured":"not_configured"', SOURCE)
        self.assertIn("const mediaBucket=resolveMediaBucket(env);", SOURCE)
        self.assertIn('storage_provider:env.MEDIA_BUCKET?"r2":mediaStorageConfigured(env)?"backblaze_b2":"not_configured"', SOURCE)
        self.assertNotIn("r2_media_storage_not_configured", SOURCE)
        self.assertIn("configured_ai_providers:providerCount", SOURCE)


if __name__ == "__main__":
    unittest.main()
