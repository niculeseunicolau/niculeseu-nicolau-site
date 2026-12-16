from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]


class Phase21CommandCenterTests(unittest.TestCase):
    def setUp(self):
        self.worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        self.admin = (ROOT / "admin.html").read_text(encoding="utf-8")

    def test_command_center_endpoint_is_read_only(self):
        route = self.worker.split('if(url.pathname==="/api/admin/command-center"', 1)[1].split(
            'if(url.pathname==="/api/admin/overview"', 1
        )[0]
        self.assertIn('request.method==="GET"', route)
        self.assertIn("SELECT", route)
        self.assertNotIn("INSERT INTO", route)
        self.assertNotIn("UPDATE ", route)
        self.assertNotIn("DELETE FROM", route)
        self.assertIn("production_migrations_blocked:pendingMigrations.length>0", route)
        self.assertIn("pending_migrations:pendingMigrations", route)
        permissions = self.worker.split("function permissionFor", 1)[1].split("async function logSecurity", 1)[0]
        self.assertIn('if(m==="GET"&&path==="/api/admin/command-center")return "overview.read";', permissions)

    def test_endpoint_handles_pending_media_migrations(self):
        route = self.worker.split('if(url.pathname==="/api/admin/command-center"', 1)[1].split(
            'if(url.pathname==="/api/admin/overview"', 1
        )[0]
        self.assertIn("sqlite_master", route)
        self.assertIn('tables.has("media_library_assets")', route)
        self.assertIn('tables.has("media_asset_analyses")', route)
        self.assertIn('tables.has("media_asset_drafts")', route)
        self.assertIn("mediaMigrationReady?await env.DB.prepare", route)

    def test_command_center_ui_uses_live_endpoint_and_existing_pages(self):
        self.assertIn('id="commandCenter"', self.admin)
        self.assertIn('id="commandCenterActions"', self.admin)
        self.assertIn('req("/api/admin/command-center")', self.admin)
        loader = self.admin.split("async function loadCommandCenter()", 1)[1].split(
            "async function requestCommandAiPlan()", 1
        )[0]
        self.assertIn('''data-command-page="'+item.page+'"''', loader)
        for page in ("overview", "tasks", "media", "integrations", "training", "agents"):
            self.assertIn('"'+page+'"', loader)
        self.assertIn('"approvalsCard"', loader)
        self.assertIn('''data-command-target="'+item.target+'"''', loader)
        self.assertIn("sem inferência de IA", loader)

    def test_command_center_does_not_trigger_external_actions(self):
        loader = self.admin.split("async function loadCommandCenter()", 1)[1].split(
            "async function requestCommandAiPlan()", 1
        )[0]
        self.assertNotIn("method:\"POST\"", loader)
        self.assertNotIn("GenUI", loader)
        self.assertIn("sem inferência de IA", loader.lower())
        self.assertIn("production_migrations_blocked", self.worker)

    def test_exactly_twelve_agent_roster_remains_the_contract(self):
        self.assertIn("roster_expected:12", self.worker)
        self.assertIn("A Pechoty mantém exactamente os 12 agentes oficiais", self.worker)

    def test_qwen_and_ollama_are_absent_from_runtime_configuration(self):
        runtime_files = list((ROOT / "worker").glob("*.js")) + [
            ROOT / "admin.html",
            ROOT / "wrangler.toml",
        ]
        for path in runtime_files:
            source = path.read_text(encoding="utf-8")
            self.assertIsNone(
                re.search(r"\b(?:qwen|ollama)\b", source, re.IGNORECASE),
                f"Unexpected legacy model reference in {path.relative_to(ROOT)}",
            )


if __name__ == "__main__":
    unittest.main()
