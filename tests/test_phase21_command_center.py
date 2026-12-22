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

    def test_command_center_checks_the_complete_migration_chain_through_0046(self):
        route = self.worker.split('if(url.pathname==="/api/admin/command-center"', 1)[1].split(
            'if(url.pathname==="/api/admin/overview"', 1
        )[0]
        for migration in (
            "0019_operational_archive_editorial_and_retry_recovery",
            "0020_social_hub_dispatch",
            "0021_event_driven_read_tools",
            "0022_public_repository_read_tool",
            "0023_provider_usage_daily_telemetry",
            "0024_reusable_production_pipelines",
            "0025_owned_media_assets",
            "0026_unified_media_library",
            "0027_provider_resilience",
            "0028_openrouter_provider_usage",
            "0029_tigris_storage_usage",
            "0030_specialist_agents_and_workflows",
            "0031_founder_personal_advisor",
            "0032_operational_retention_traffic_and_governance",
            "0033_traffic_attribution_and_campaigns",
            "0034_provider_health_openrouter",
            "0035_tavily_keyless_extract",
            "0036_async_media_generation_jobs",
            "0037_free_audio_transcription",
            "0038_free_audio_synthesis",
            "0039_disable_paid_gemini_tts",
            "0040_restore_free_gemini_tts",
            "0041_platform_service_catalog",
            "0042_openrouter_free_request_guard",
            "0043_audio_synthesis_catalog_reconciliation",
            "0044_whatsapp_inbound_webhook",
            "0045_b2_storage_write_lock",
            "0046_founder_advisor_manual_only",
        ):
            self.assertIn(migration, route)
        self.assertIn("requiredMigrations.filter(id=>!appliedMigrations.has(id))", route)

    def test_endpoint_handles_pending_media_migrations(self):
        route = self.worker.split('if(url.pathname==="/api/admin/command-center"', 1)[1].split(
            'if(url.pathname==="/api/admin/overview"', 1
        )[0]
        self.assertIn("sqlite_master", route)
        self.assertIn('tables.has("media_library_assets")', route)
        self.assertIn('tables.has("media_asset_analyses")', route)
        self.assertIn('tables.has("media_asset_drafts")', route)
        self.assertIn("mediaMigrationReady?await env.DB.prepare", route)

    def test_gemini_integration_options_use_the_canonical_standard_advanced_policy(self):
        integrations = self.worker.split('if(url.pathname==="/api/admin/integrations"', 1)[1]
        self.assertIn("const geminiModelTestOptions=buildGeminiModelTestOptions(env);", integrations)
        self.assertNotIn('model:"gemini-4-hydrogen"', integrations)
        self.assertNotIn('model:"gemini-3.8-flash",channel:"standard"', integrations)

    def test_command_center_exposes_audio_catalog_and_grant_readiness(self):
        route = self.worker.split('if(url.pathname==="/api/admin/command-center"', 1)[1].split(
            'if(url.pathname==="/api/admin/overview"', 1
        )[0]
        for marker in (
            "audioReadiness",
            "transcription_catalog_ready",
            "transcription_enabled_grants",
            "transcription_unexpected_grants",
            "synthesis_catalog_ready",
            "synthesis_producer_grants",
            "synthesis_unexpected_grants",
            "provider_calls_enabled:false",
        ):
            with self.subTest(marker=marker):
                self.assertIn(marker, route)
        self.assertIn("a.code IN ('SCOUT','RESEARCH','ANALYST','PRODUCER')", route)
        self.assertIn("a.code='PRODUCER'", route)
        self.assertIn("a.code<>'PRODUCER'", route)

    def test_command_center_surfaces_audio_permission_gaps_without_running_providers(self):
        loader = self.admin.split("async function loadCommandCenter()", 1)[1].split(
            "async function requestCommandAiPlan()", 1
        )[0]
        self.assertIn("data.audio?.transcription_catalog_ready!==true", loader)
        self.assertIn("data.audio?.synthesis_catalog_ready!==true", loader)
        self.assertIn("chamadas a fornecedores continuam desligadas", loader)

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
        self.assertIn("production_migrations_blocked", self.worker)

    def test_twelve_company_agents_plus_one_personal_advisor_remain_the_contract(self):
        self.assertIn("business_roster_expected:12", self.worker)
        self.assertIn("personal_roster_expected:1", self.worker)
        self.assertIn("FOUNDER_ADVISOR", self.worker)
        self.assertIn("business_active", self.worker)
        self.assertIn("personal_active", self.worker)
        self.assertIn("A Pechoty mantém 12 agentes empresariais e um especialista pessoal", self.worker)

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

    def test_command_center_is_a_separate_page_from_the_overview_landing(self):
        overview = self.admin.split('id="page-overview"', 1)[1].split('id="page-command"', 1)[0]
        self.assertNotIn('id="commandCenter"', overview)
        self.assertIn('id="page-command"', self.admin)
        self.assertIn('data-default-page="command"', self.admin)
        self.assertIn('[["command","Centro de Comando"]', self.admin)
        self.assertIn('if(page==="command")loadCommandCenter();', self.admin)
        self.assertNotIn('await loadCommandCenter();', self.admin.split("async function loadOverview()", 1)[1].split("function agentAvatar", 1)[0])

    def test_notion_integration_is_restricted_to_authenticated_read_only_access(self):
        worker = self.worker
        self.assertIn('import { testNotionConnection, searchNotion, readNotionPage } from "./notion.js";', worker)
        self.assertIn('path==="/api/admin/integrations/notion/search")return "integrations.read"', worker)
        self.assertIn('notionPageMatch=url.pathname.match', worker)
        self.assertIn('if(session.role!=="founder")return json({error:"NOTION_ACCESS_FOUNDER_ONLY"},403);', worker)
        self.assertIn('path==="/api/admin/integrations/notion/test")return "integrations.test"', worker)
        notion = (ROOT / "worker" / "notion.js").read_text(encoding="utf-8")
        self.assertIn('const NOTION_VERSION = "2022-06-28";', notion)
        self.assertIn('writes_enabled: false', notion)
        self.assertNotIn('"/pages"', notion)


if __name__ == "__main__":
    unittest.main()
