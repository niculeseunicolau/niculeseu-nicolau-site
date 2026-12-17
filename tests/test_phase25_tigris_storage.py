import pathlib
import sqlite3
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class BackblazeStorageMigrationHistoryTests(unittest.TestCase):
    def test_legacy_tigris_migration_is_additive_and_preserved(self):
        db = sqlite3.connect(":memory:")
        db.executescript(
            "CREATE TABLE d1_migrations("
            "migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT);"
        )
        db.executescript((ROOT / "migrations" / "0023_provider_usage_daily_telemetry.sql").read_text(encoding="utf-8"))
        db.executescript((ROOT / "migrations" / "0028_openrouter_provider_usage.sql").read_text(encoding="utf-8"))
        migration = (ROOT / "migrations" / "0029_tigris_storage_usage.sql").read_text(encoding="utf-8")
        db.executescript(migration)
        columns = {row[1] for row in db.execute("PRAGMA table_info(tigris_storage_usage_monthly)")}
        self.assertEqual(columns, {"usage_month", "class_a_requests", "class_b_requests", "updated_at"})
        self.assertIsNotNone(db.execute(
            "SELECT 1 FROM d1_migrations WHERE migration_id='0029_tigris_storage_usage'"
        ).fetchone())
        self.assertNotRegex(migration.upper(), r"\\bDROP\\s+(TABLE|COLUMN)\\b")

    def test_backblaze_is_the_only_external_s3_adapter(self):
        storage = (ROOT / "worker" / "media-storage.js").read_text(encoding="utf-8")
        self.assertIn("createBackblazeB2Adapter", storage)
        self.assertIn("B2_S3_ENDPOINT", storage)
        self.assertIn("B2_APPLICATION_KEY", storage)
        self.assertNotIn("createTigrisAdapter", storage)
        self.assertNotIn("TIGRIS_ACCESS_KEY_ID", storage)
        wrangler = (ROOT / "wrangler.toml").read_text(encoding="utf-8")
        self.assertIn('B2_S3_ENDPOINT = "https://s3.eu-central-003.backblazeb2.com"', wrangler)
        self.assertIn('B2_REGION = "eu-central-003"', wrangler)
        self.assertIn('B2_BUCKET_NAME = "pechoty2"', wrangler)

    def test_preview_database_is_isolated_from_production(self):
        wrangler = (ROOT / "wrangler.toml").read_text(encoding="utf-8")
        self.assertIn('database_name = "niculeseu-company-crm-restore-20261217"', wrangler)
        self.assertIn('database_id = "5dbbc6e1-3c1e-4203-84fd-5c0ef35b98ef"', wrangler)
        self.assertNotIn('database_id = "fb7a2b4b-5b92-4d2c-8eb5-4b2f875bfa77"\\n\\n[previews.d1_databases]', wrangler)


if __name__ == "__main__":
    unittest.main()
