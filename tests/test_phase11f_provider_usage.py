import pathlib
import sqlite3
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKER = ROOT / "worker" / "index.js"
ADMIN = ROOT / "admin.html"
MIGRATION = ROOT / "migrations" / "0023_provider_usage_daily_telemetry.sql"


class Phase11FProviderUsageTests(unittest.TestCase):
    def test_provider_usage_normalization_uses_only_provider_reported_counts(self):
        script = r"""
import { normalizeProviderUsage, classifyProviderError } from "./worker/usage.js";
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const zai = normalizeProviderUsage("zai", {usage:{prompt_tokens:10,completion_tokens:4,total_tokens:14}});
assert(zai.input_tokens===10 && zai.output_tokens===4 && zai.total_tokens===14 && zai.usage_reported, "Z.AI usage mapping");
const gemini = normalizeProviderUsage("gemini", {usageMetadata:{promptTokenCount:20,candidatesTokenCount:8,totalTokenCount:28}});
assert(gemini.input_tokens===20 && gemini.output_tokens===8 && gemini.total_tokens===28 && gemini.usage_reported, "Gemini usage mapping");
const openrouter = normalizeProviderUsage("openrouter", {result:{usage:{input_tokens:5,output_tokens:3,total_tokens:8}}});
assert(openrouter.input_tokens===5 && openrouter.output_tokens===3 && openrouter.total_tokens===8 && openrouter.usage_reported, "OpenRouter usage mapping");
const unknown = normalizeProviderUsage("unknown_provider", {response:"ok"});
assert(!unknown.usage_reported && unknown.total_tokens===null, "missing usage stays unknown");
assert(classifyProviderError(new Error("Z.AI HTTP 429"))==="rate_limited_or_quota", "429 classification");
assert(classifyProviderError(new Error("Gemini HTTP 401"))==="authentication_or_permission", "401 classification");
assert(classifyProviderError(new Error("network connection failed"))==="network_error", "network classification");
"""
        result = subprocess.run(["node", "--input-type=module", "-"], input=script, cwd=ROOT, capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_daily_aggregate_migration_is_idempotent_and_preserves_usage_dimensions(self):
        db = sqlite3.connect(":memory:")
        db.executescript("CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY,checksum TEXT,description TEXT NOT NULL);")
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        db.execute("""
        INSERT INTO provider_usage_daily(usage_date,provider,model,channel,requests_total,requests_succeeded,requests_failed,input_characters,output_characters,input_tokens_reported,output_tokens_reported,total_tokens_reported,usage_reports,duration_ms_total,duration_ms_max)
        VALUES('2026-12-15','gemini','gemini-3.8-flash','advanced',1,1,0,100,40,20,10,30,1,500,500)
        """)
        db.execute("""
        INSERT INTO provider_usage_daily(usage_date,provider,model,channel,requests_total,requests_succeeded,requests_failed,input_characters,output_characters,input_tokens_reported,output_tokens_reported,total_tokens_reported,usage_reports,duration_ms_total,duration_ms_max)
        VALUES('2026-12-15','gemini','gemini-3.8-flash','advanced',1,0,1,100,0,0,0,0,0,250,250)
        ON CONFLICT(usage_date,provider,model,channel) DO UPDATE SET
          requests_total=requests_total+excluded.requests_total,
          requests_succeeded=requests_succeeded+excluded.requests_succeeded,
          requests_failed=requests_failed+excluded.requests_failed,
          input_characters=input_characters+excluded.input_characters,
          output_characters=output_characters+excluded.output_characters,
          input_tokens_reported=input_tokens_reported+excluded.input_tokens_reported,
          output_tokens_reported=output_tokens_reported+excluded.output_tokens_reported,
          total_tokens_reported=total_tokens_reported+excluded.total_tokens_reported,
          usage_reports=usage_reports+excluded.usage_reports,
          duration_ms_total=duration_ms_total+excluded.duration_ms_total,
          duration_ms_max=MAX(duration_ms_max,excluded.duration_ms_max)
        """)
        row = db.execute("SELECT requests_total,requests_succeeded,requests_failed,input_tokens_reported,total_tokens_reported,usage_reports,duration_ms_total,duration_ms_max FROM provider_usage_daily").fetchone()
        self.assertEqual(row, (2,1,1,20,30,1,750,500))
        self.assertEqual(db.execute("SELECT COUNT(*) FROM d1_migrations WHERE migration_id='0023_provider_usage_daily_telemetry'").fetchone()[0], 1)
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        self.assertEqual(db.execute("SELECT COUNT(*) FROM provider_usage_daily").fetchone()[0], 1)

    def test_worker_records_only_aggregate_metadata_and_exposes_protected_summary(self):
        worker = WORKER.read_text(encoding="utf-8")
        self.assertIn("normalizeProviderUsage", worker)
        self.assertIn("classifyProviderError", worker)
        self.assertIn("async function recordProviderUsage", worker)
        self.assertIn("provider_usage_daily", worker)
        self.assertIn('provider_usage:providerUsage', worker)
        self.assertIn('path==="/api/admin/mothership")return "integrations.read"', worker)
        self.assertNotIn("prompt_text", worker)
        self.assertNotIn("estimated_cost:", worker)
        admin = ADMIN.read_text(encoding="utf-8")
        self.assertIn('id="mothershipUsageSummary"', admin)
        self.assertIn("Tokens:", admin)
        self.assertIn("Não representa saldo de quota nem custo estimado.", admin)


if __name__ == "__main__":
    unittest.main()
