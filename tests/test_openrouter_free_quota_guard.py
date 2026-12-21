import json
from pathlib import Path
import sqlite3
import tomllib
import unittest

ROOT = Path(__file__).resolve().parents[1]
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
MOTHER = (ROOT / "worker" / "mothership.js").read_text(encoding="utf-8")
QUOTA = (ROOT / "worker" / "openrouter-quota.js").read_text(encoding="utf-8")
MIGRATION = (ROOT / "migrations" / "0042_openrouter_free_request_guard.sql").read_text(encoding="utf-8")
WRANGLER = (ROOT / "wrangler.toml").read_text(encoding="utf-8")
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")


class OpenRouterFreeQuotaGuardTests(unittest.TestCase):
    def test_live_account_quota_is_read_before_inference(self):
        self.assertIn('https://openrouter.ai/api/v1/key', QUOTA)
        self.assertIn('free_model_daily_requests', QUOTA)
        self.assertIn('used', QUOTA)
        self.assertIn('remaining', QUOTA)
        self.assertIn('limit > MAX_FREE_DAILY_REQUESTS', QUOTA)
        self.assertIn('const MAX_FREE_DAILY_REQUESTS = 50', QUOTA)
        self.assertIn('reserveOpenRouterRequest(env,{model:candidateModel,channel})', WORKER)
        self.assertLess(WORKER.index('reserveOpenRouterRequest(env,{model:candidateModel,channel})'),
                        WORKER.index('callModelProvider(env,candidate,candidateModel,prompt,channelOptions)'))

    def test_internal_caps_are_lower_than_provider_free_limits_and_failed_attempts_count(self):
        self.assertIn('DEFAULT_PLATFORM_DAILY_LIMIT = 40', QUOTA)
        self.assertIn('DEFAULT_PLATFORM_PER_MINUTE_LIMIT = 15', QUOTA)
        self.assertIn('OPENROUTER_DAILY_LIMIT', QUOTA)
        self.assertIn('OPENROUTER_RPM_LIMIT', QUOTA)
        self.assertIn("status IN ('reserved','succeeded','failed')", MIGRATION)
        self.assertIn("'succeeded','failed'", MIGRATION)
        self.assertIn('finishOpenRouterRequest(env,openRouterReservationId,"failed")', WORKER)
        self.assertIn('failed attempts remain counted', MIGRATION)

    def test_reservation_ledger_contains_no_prompts_or_credentials(self):
        connection = sqlite3.connect(":memory:")
        connection.execute(
            "CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT)"
        )
        connection.executescript(MIGRATION)
        columns = {row[1] for row in connection.execute("PRAGMA table_info(openrouter_request_reservations)")}
        self.assertEqual(columns, {
            "id", "provider", "model", "channel", "usage_date", "reserved_at", "completed_at", "status"
        })
        row = connection.execute(
            "SELECT checksum FROM d1_migrations WHERE migration_id='0042_openrouter_free_request_guard'"
        ).fetchone()
        self.assertEqual(row[0], "0042:openrouter-free-request-guard:v1")
        connection.close()
        executable_sql = "\\n".join(line.split("--", 1)[0] for line in MIGRATION.splitlines())
        self.assertNotRegex(executable_sql.lower(), r"\\b(prompt|completion|api_key|secret|credential)\\b")

    def test_exact_free_models_are_pinned_and_provider_fallbacks_are_disabled(self):
        self.assertIn('"z-ai/glm-5.3:free"', MOTHER)
        self.assertIn('"nvidia/nemotron-3-ultra-550b-a55b:free"', MOTHER)
        self.assertIn('allow_fallbacks:false', WORKER)
        self.assertIn('routingPolicy.data_collection="deny"', WORKER)
        self.assertIn('routingPolicy.zdr=true', WORKER)
        self.assertIn('maxAttempts:1', WORKER)
        self.assertNotIn('openrouter/free', WORKER)

    def test_nemotron_free_price_does_not_imply_permission_for_private_data(self):
        self.assertIn("export function modelDataPolicyIsAllowed", MOTHER)
        self.assertIn('openRouterPolicyValue(env, "OPENROUTER_STANDARD_ZDR_CONFIRMED") === "true"', MOTHER)
        self.assertIn('dataScope === "public_only" || openRouterPolicyValue(env, "OPENROUTER_NEMOTRON_DATA_POLICY_ACCEPTED") === "true"', MOTHER)
        self.assertIn("OPENROUTER_POLICY_JSON", WRANGLER)
        self.assertIn('data_scope:"public_only"', WORKER)
        self.assertIn('NVIDIA Free: pedidos registados', WORKER)
        self.assertIn('A rota NVIDIA Advanced é exclusivamente para conteúdo público', ADMIN)

    def test_production_confirms_free_models_while_preview_remains_blocked(self):
        parsed = tomllib.loads(WRANGLER)
        production_policy = json.loads(parsed["vars"]["OPENROUTER_POLICY_JSON"])
        preview_policy = json.loads(parsed["previews"]["vars"]["OPENROUTER_POLICY_JSON"])
        self.assertEqual(production_policy["billing_mode"], "free")
        self.assertTrue(production_policy["free_quota_confirmed"])
        self.assertTrue(production_policy["paid_overage_disabled"])
        self.assertTrue(production_policy["standard_model_free_confirmed"])
        self.assertTrue(production_policy["advanced_model_free_confirmed"])
        self.assertTrue(production_policy["standard_zdr_confirmed"])
        self.assertFalse(production_policy["nemotron_data_policy_accepted"])
        self.assertEqual(production_policy["daily_limit"], 40)
        self.assertEqual(production_policy["rpm_limit"], 15)
        self.assertEqual(preview_policy["billing_mode"], "unknown")
        self.assertFalse(preview_policy["free_quota_confirmed"])
        self.assertFalse(preview_policy["paid_overage_disabled"])
        self.assertFalse(preview_policy["standard_model_free_confirmed"])
        self.assertFalse(preview_policy["advanced_model_free_confirmed"])
        self.assertFalse(preview_policy["standard_zdr_confirmed"])
        self.assertFalse(preview_policy["nemotron_data_policy_accepted"])


if __name__ == "__main__":
    unittest.main()
