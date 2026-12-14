import pathlib
import subprocess
import unittest


ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKER = ROOT / "worker" / "index.js"
MOTHERBOARD = ROOT / "worker" / "motherboard.js"
TOOLS = ROOT / "worker" / "motherboard-tools.js"
WRANGLER = ROOT / "wrangler.toml"
MIGRATION = ROOT / "migrations" / "0017_motherboard_two_lane_runtime.sql"


class Phase11AModelRegistryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.worker = WORKER.read_text(encoding="utf-8")
        cls.motherboard = MOTHERBOARD.read_text(encoding="utf-8")
        cls.tools = TOOLS.read_text(encoding="utf-8")
        cls.wrangler = WRANGLER.read_text(encoding="utf-8")
        cls.migration = MIGRATION.read_text(encoding="utf-8")

    def test_registry_uses_allowlisted_models_only(self):
        for provider in ("gemini", "groq", "workers_ai"):
            self.assertIn(provider + ":Object.freeze(", self.worker)
        self.assertIn("@cf/zai-org/glm-4.7-flash", self.motherboard)
        self.assertIn("gemini-3.5-flash-lite", self.motherboard)
        self.assertIn("gemini-3.8-flash", self.motherboard)
        self.assertIn("openai/gpt-oss-20b", self.motherboard)
        self.assertNotIn("gemini-4-hydrogen", self.worker)
        self.assertNotIn("llama-3.3-70b-versatile", self.worker)

    def test_two_lanes_have_explicit_agent_mapping(self):
        expected = (
            "MOTHER", "ANALYST", "MARKETING", "PRODUCER", "SALES", "OPERATIONS",
            "ADMIN", "COMMUNITY", "CREATOR", "RESEARCH", "SCOUT", "SUPPORT",
        )
        for agent in expected:
            self.assertIn(agent + ":", self.motherboard)
        self.assertIn('architecture: "single-control-plane-two-isolated-channels"', self.motherboard)

    def test_all_external_model_routes_fail_closed_by_default(self):
        for flag in (
            "GEMINI_FREE_QUOTA_CONFIRMED",
            "GROQ_FREE_QUOTA_CONFIRMED",
            "WORKERS_AI_FREE_QUOTA_CONFIRMED",
            "WORKERS_FREE_PLAN_CONFIRMED",
            "WORKERS_AI_IMAGE_FREE_QUOTA_CONFIRMED",
            "WORKERS_AI_AUDIO_FREE_QUOTA_CONFIRMED",
            "TAVILY_FREE_QUOTA_CONFIRMED",
        ):
            self.assertIn(flag + ' = "false"', self.wrangler)
        self.assertIn("MOTHERBOARD_NO_VERIFIED_FREE_MODEL", self.motherboard)
        self.assertIn("MOTHERBOARD_DAILY_PROVIDER_LIMIT_REACHED", self.motherboard)
        self.assertIn("TAVILY_FREE_QUOTA_NOT_CONFIRMED", self.worker)

    def test_no_paid_or_unapproved_fallback(self):
        self.assertIn('options.allowFallback===false?[]:route.fallbacks', self.worker)
        self.assertIn("isMotherboardProviderReady", self.motherboard)
        self.assertIn("textModels", self.motherboard)
        self.assertIn("zeroRetentionModels", self.motherboard)
        self.assertIn("WORKERS_FREE_PLAN_CONFIRMED", self.motherboard)
        self.assertIn("paid_fallback: false", self.motherboard)

    def test_tool_adapters_are_real_and_permission_gated(self):
        for tool in (
            "document.create", "website.preview", "media.prepare_video",
            "image.generate", "audio.transcribe", "repository.create_pr",
        ):
            self.assertIn(tool, self.migration)
            self.assertIn(tool, self.tools)
        self.assertIn("validateWebsitePreview", self.tools)
        self.assertIn("env.AI.run(IMAGE_MODEL", self.tools)
        self.assertIn("env.AI.run(AUDIO_MODEL", self.tools)
        self.assertIn("awaiting_founder_review", self.tools)
        self.assertIn("AGENT_TOOL_NOT_AUTHORIZED", self.worker)

    def test_artifact_access_is_authenticated_and_preview_is_sandboxed(self):
        self.assertIn("artifactMatch=url.pathname.match", self.worker)
        self.assertIn("artifactMatch=url.pathname.match", self.worker)
        self.assertIn("artifacts.read", self.worker)
        self.assertIn("Content-Security-Policy", self.worker)
        self.assertIn("script-src 'none'", self.worker)
        self.assertIn("1000000", self.worker)

    def test_migration_adds_single_database_control_plane(self):
        for table in (
            "motherboard_channels", "motherboard_model_routes",
            "motherboard_daily_usage", "generated_artifacts", "repository_pr_requests",
        ):
            self.assertIn("CREATE TABLE IF NOT EXISTS " + table, self.migration)
        self.assertIn("ALTER TABLE agents ADD COLUMN motherboard_lane", self.migration)
        self.assertIn("ALTER TABLE tasks ADD COLUMN data_classification", self.migration)
        self.assertIn("ALTER TABLE task_runs ADD COLUMN route_key", self.migration)
        self.assertIn("model_id TEXT NOT NULL", self.migration)
        self.assertIn("PRIMARY KEY(usage_date,provider,model_id,channel_key)", self.migration)

    def test_worker_javascript_syntax(self):
        for path in (WORKER, MOTHERBOARD, TOOLS):
            result = subprocess.run(
                ["node", "--check", str(path)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(result.returncode, 0, f"{path.name}: {result.stderr}")


if __name__ == "__main__":
    unittest.main()
