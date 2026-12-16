from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
SOURCE = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")


class HealthReadinessTests(unittest.TestCase):
    def test_health_checks_every_migration_after_social_hub(self):
        for migration in (
            "0021_event_driven_read_tools",
            "0022_public_repository_read_tool",
            "0023_provider_usage_daily_telemetry",
            "0024_reusable_production_pipelines",
            "0025_owned_media_assets",
            "0026_unified_media_library",
            "0027_provider_resilience",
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
        ):
            with self.subTest(table=table):
                self.assertIn(table, SOURCE)
        self.assertIn("Number(activeTemplates?.total||0)<5", SOURCE)

    def test_health_reports_feature_blockers_without_claiming_ai_or_r2_ready(self):
        self.assertIn("ai_provider_free_quota_policy", SOURCE)
        self.assertIn("r2_media_storage_not_configured", SOURCE)
        self.assertIn('media_storage:env.MEDIA_BUCKET?"ready":"not_configured"', SOURCE)
        self.assertIn("configured_ai_providers:providerCount", SOURCE)


if __name__ == "__main__":
    unittest.main()
