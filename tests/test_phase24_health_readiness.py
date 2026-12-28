from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
SOURCE = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")


class HealthReadinessTests(unittest.TestCase):
    def test_health_distinguishes_storage_configuration_from_full_verification(self):
        self.assertIn('media_storage:!mediaStorageConfigured(env)?"not_configured":isBackblazeB2Active(env)&&!b2StorageUsageVerified(env)?"configured_usage_unverified":"configured"', SOURCE)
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
            "0037_free_audio_transcription",
            "0038_free_audio_synthesis",
            "0039_disable_paid_gemini_tts",
            "0040_restore_free_gemini_tts",
            "0042_openrouter_free_request_guard",
            "0043_audio_synthesis_catalog_reconciliation",
            "0044_whatsapp_inbound_webhook",
            "0045_b2_storage_write_lock",
            "0046_founder_advisor_manual_only",
            "0047_reconcile_disabled_tool_grants",
            "0048_enterprise_crm",
        ):
            with self.subTest(migration=migration):
                self.assertIn(migration, SOURCE)

    def test_health_checks_audio_tool_catalog_and_exact_agent_grants(self):
        for marker in (
            "audioTranscribeTool",
            "audioTranscribeGrants",
            "audioTranscribeUnexpectedGrants",
            "audioSynthesisTool",
            "audioSynthesisProducerGrants",
            "audioSynthesisUnexpectedGrants",
            "phase43_audio_synthesis_catalog",
        ):
            with self.subTest(marker=marker):
                self.assertIn(marker, SOURCE)
        self.assertIn("Number(audioTranscribeGrants?.total||0)!==4", SOURCE)
        self.assertIn("Number(audioSynthesisProducerGrants?.total||0)!==1", SOURCE)

    def test_health_requires_whatsapp_inbound_migration(self):
        self.assertIn("phase44_whatsapp_inbound", SOURCE)
        self.assertIn("0044_whatsapp_inbound_webhook", SOURCE)
        self.assertIn("0045_b2_storage_write_lock", SOURCE)
        self.assertIn("0046_founder_advisor_manual_only", SOURCE)
        self.assertIn("phase46_founder_advisor_manual_only", SOURCE)
        self.assertIn("phase31_founder_advisor", SOURCE)
        self.assertIn("phase31_founder_advisor", SOURCE)
        self.assertIn("phase33_campaign_attribution", SOURCE)
        self.assertIn("phase34_provider_health_openrouter", SOURCE)
        self.assertIn("Number(activeAgentRoster?.business||0)!==12", SOURCE)
        self.assertIn("Number(activeAgentRoster?.personal||0)!==1", SOURCE)
        self.assertIn("phase45_b2_storage_lock", SOURCE)
        self.assertIn('phase45:["b2_storage_write_locks"]', SOURCE)
        self.assertIn('tables.has("b2_storage_write_locks")', SOURCE)

    def test_health_requires_phase47_disabled_grants_and_phase48_enterprise_crm(self):
        for marker in (
            "phase47Required",
            "0047_reconcile_disabled_tool_grants",
            "unsafeDisabledCatalogEntries",
            "unsafeDisabledPermissionEntries",
            "phase47_disabled_tool_grants",
            "phase48Required",
            "0048_enterprise_crm",
            "phase48_enterprise_crm",
        ):
            with self.subTest(marker=marker):
                self.assertIn(marker, SOURCE)
        for table in (
            "crm_accounts",
            "crm_contacts",
            "crm_consent_events",
            "crm_services",
            "crm_opportunities",
            "crm_activities",
            "crm_proposals",
            "crm_post_sale_records",
        ):
            with self.subTest(table=table):
                self.assertIn(table, SOURCE)
        self.assertIn("Number(unsafeDisabledCatalogEntries?.total||0)>0", SOURCE)
        self.assertIn("Number(unsafeDisabledPermissionEntries?.total||0)>0", SOURCE)
        self.assertIn('missingTablesFor("phase48").length', SOURCE)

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
        self.assertIn('provider==="backblaze_b2"?(b2ReadOnlyComplete?"read_only":b2Complete?"success":"partial")', SOURCE)
        self.assertIn("AUDITORIA PARCIAL · VALIDAÇÃO PENDENTE", SOURCE)

    def test_public_health_response_distinguishes_core_health_from_feature_readiness(self):
        route = SOURCE.split('if(url.pathname==="/health"&&request.method==="GET"){', 1)[1].split('if(url.pathname==="/api/webhooks/whatsapp"', 1)[0]
        helper = (ROOT / "worker/health.mjs").read_text(encoding="utf-8")
        self.assertIn('const health=buildHealthReport', route)
        self.assertIn('json(health,blockers.length?503:200)', route)
        self.assertIn('status: core.length ? "degraded" : features.length ? "partial" : "ok"', helper)
        self.assertIn('feature_blockers: features', helper)
        self.assertIn('core_blocker_count: core.length', helper)
        self.assertIn('json({status:"unavailable"},503)', route)
        for field in ("checks,missing_migrations", "missing_tables:missingTables", "detail:String(error"):
            self.assertNotIn(field, route)
            self.assertNotIn(field, helper)
        self.assertIn("pending_migrations:pendingMigrations", SOURCE)

    def test_health_recognizes_r2_and_backblaze_b2_storage(self):
        self.assertIn('import { b2StorageUsageVerified, checkB2StorageHeadroom, getB2VersionedStorageUsage, isBackblazeB2Active, mediaStorageConfigured, resolveMediaBucket, createBackblazeB2Adapter, hasBackblazeB2Config } from "./media-storage.js";', SOURCE)
        self.assertIn("ai_provider_free_quota_policy", SOURCE)
        self.assertIn("media_storage_not_configured", SOURCE)
        self.assertIn('media_storage:!mediaStorageConfigured(env)?"not_configured":isBackblazeB2Active(env)&&!b2StorageUsageVerified(env)?"configured_usage_unverified":"configured"', SOURCE)
        self.assertIn("const mediaBucket=resolveMediaBucket(env);", SOURCE)
        self.assertIn('storage_provider:env.MEDIA_BUCKET?"r2":mediaStorageConfigured(env)?"backblaze_b2":"not_configured"', SOURCE)
        self.assertNotIn("r2_media_storage_not_configured", SOURCE)
        self.assertIn("configured_ai_providers:providerCount", SOURCE)
        self.assertIn("summarizeProviderReadiness", SOURCE)
        self.assertIn('SELECT provider,channel,last_success_at,circuit_open_until FROM provider_health', SOURCE)
        self.assertIn('ai_provider:providerReadiness.status', SOURCE)
        self.assertNotIn('ai_provider:providerCount?"ready":"blocked"', SOURCE)
        self.assertIn('INDEPENDENT_VERIFIER_ENABLED', SOURCE)
        self.assertIn('independent_training_evaluator:!evaluatorEnabled?"disabled_by_policy":evaluatorReady?"verified_recently":"configured_unverified"', SOURCE)


if __name__ == "__main__":
    unittest.main()
