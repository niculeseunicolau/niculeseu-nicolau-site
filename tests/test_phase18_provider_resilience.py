import pathlib
import sqlite3
import json
import subprocess
import tomllib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0027_provider_resilience.sql"


class Phase18ProviderResilienceTests(unittest.TestCase):
    def test_provider_health_migration_creates_durable_circuit_state(self):
        db = sqlite3.connect(":memory:")
        db.executescript("CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT);")
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        columns = {row[1] for row in db.execute("PRAGMA table_info(provider_health)")}
        for field in ("provider", "channel", "consecutive_failures", "failures_total", "successes_total", "last_latency_ms", "last_status_code", "last_error", "circuit_open_until"):
            self.assertIn(field, columns)
        db.execute("INSERT INTO provider_health(provider,channel) VALUES('zai','standard')")
        db.execute("INSERT INTO provider_health(provider,channel) VALUES('zai','vision')")
        db.execute("UPDATE provider_health SET consecutive_failures=4,circuit_open_until='2099-01-01 00:00:00' WHERE provider='zai' AND channel='standard'")
        self.assertEqual(db.execute("SELECT consecutive_failures FROM provider_health WHERE provider='zai'").fetchone()[0], 4)

    def test_all_external_http_providers_use_shared_retry_policy(self):
        index = (ROOT / "worker/index.js").read_text(encoding="utf-8")
        vision = (ROOT / "worker/media-inspect.js").read_text(encoding="utf-8")
        health = (ROOT / "worker/provider-health.js").read_text(encoding="utf-8")
        for marker in ("fetchWithRetry(", "providerCircuitIsOpen(", "recordProviderHealth("):
            self.assertIn(marker, index)
        self.assertIn("fetchWithRetry", vision)
        self.assertIn("AI_PROVIDER_CIRCUIT_OPEN", index)
        health = (ROOT / "worker/provider-health.js").read_text(encoding="utf-8")
        self.assertIn("circuit_open_until", health)

    def test_provider_post_retries_do_not_repeat_ambiguous_inference(self):
        http = (ROOT / "worker/provider-http.js").read_text(encoding="utf-8")
        self.assertIn("SAFE_METHODS", http)
        self.assertIn('method==="POST"&&error?.status===429', http)
        self.assertIn("SAFE_METHODS.has(method)", http)

    def test_openrouter_usage_migration_preserves_existing_rows_and_accepts_provider(self):
        db = sqlite3.connect(":memory:")
        db.executescript("CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT);")
        base = (ROOT / "migrations" / "0023_provider_usage_daily_telemetry.sql").read_text(encoding="utf-8")
        db.executescript(base)
        db.execute("INSERT INTO provider_usage_daily(usage_date,provider,model,channel,requests_total,requests_succeeded) VALUES(?,?,?,?,?,?)", ("2026-12-16","gemini","gemini-3.5-flash-lite","standard",4,4))
        migration = (ROOT / "migrations" / "0028_openrouter_provider_usage.sql").read_text(encoding="utf-8")
        db.executescript(migration)
        self.assertEqual(db.execute("SELECT requests_total FROM provider_usage_daily WHERE provider=?", ("gemini",)).fetchone()[0], 4)
        db.execute("INSERT INTO provider_usage_daily(usage_date,provider,model,channel,requests_total) VALUES(?,?,?,?,?)", ("2026-12-16","openrouter","openrouter/free","advanced",1))
        self.assertEqual(db.execute("SELECT provider FROM provider_usage_daily WHERE provider=?", ("openrouter",)).fetchone()[0], "openrouter")

    def test_production_and_preview_provider_cost_gates_fail_closed(self):
        config = tomllib.loads((ROOT / "wrangler.toml").read_text(encoding="utf-8"))
        production=config["vars"]
        preview=config["previews"]["vars"]
        for key in ("GEMINI_FREE_QUOTA_CONFIRMED", "GEMINI_PAID_OVERAGE_DISABLED", "GEMINI_MODEL_GEMINI_35_FLASH_LITE_FREE_CONFIRMED", "GEMINI_MODEL_GEMINI_38_FLASH_FREE_CONFIRMED", "GEMINI_TRANSCRIPTION_FREE_QUOTA_CONFIRMED", "GEMINI_TTS_FREE_QUOTA_CONFIRMED", "GEMINI_TTS_PAID_OVERAGE_DISABLED", "ZAI_FREE_QUOTA_CONFIRMED", "ZAI_PAID_OVERAGE_DISABLED", "ZAI_MODEL_GLM_47_FLASH_FREE_CONFIRMED", "ZAI_MODEL_GLM_45_FLASH_FREE_CONFIRMED", "ZAI_MODEL_GLM_46V_FLASH_FREE_CONFIRMED"):
            self.assertEqual(production[key], "true", key)
            self.assertEqual(preview[key], "false", key)
        for key in ("GEMINI_BILLING_MODE", "GEMINI_TTS_BILLING_MODE", "ZAI_BILLING_MODE"):
            self.assertEqual(production[key], "free", key)
            self.assertEqual(preview[key], "unknown", key)
        for section in (production,preview):
            self.assertEqual(section["INDEPENDENT_VERIFIER_ENABLED"], "false")
            self.assertEqual(section["INDEPENDENT_VERIFIER_DAILY_LIMIT"], "0")
            openrouter = json.loads(section["OPENROUTER_POLICY_JSON"])
            self.assertEqual(openrouter["billing_mode"], "unknown")
            self.assertFalse(openrouter["free_quota_confirmed"])
            self.assertFalse(openrouter["paid_overage_disabled"])
            self.assertFalse(openrouter["standard_model_free_confirmed"])
            self.assertFalse(openrouter["advanced_model_free_confirmed"])
            self.assertFalse(openrouter["standard_zdr_confirmed"])
        self.assertEqual(config["vars"]["GEMINI_MODEL_GEMINI_38_FLASH_FREE_CONFIRMED"], "true")
        self.assertEqual(config["vars"]["GEMINI_TRANSCRIPTION_FREE_QUOTA_CONFIRMED"], "true")
        self.assertEqual(config["vars"]["GEMINI_TTS_FREE_QUOTA_CONFIRMED"], "true")

    def test_provider_http_and_worker_syntax(self):
        for relative in ("worker/provider-http.js", "worker/index.js", "worker/media-inspect.js"):
            result = subprocess.run(["node", "--check", str(ROOT / relative)], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, f"{relative}: {result.stderr}")

    def test_integrations_ui_exposes_health_and_blocks_ineligible_provider_tests(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn("healthSummary", html)
        self.assertIn("execution_enabled===false", html)
        self.assertIn("circuit_open", html)


if __name__ == "__main__":
    unittest.main()
