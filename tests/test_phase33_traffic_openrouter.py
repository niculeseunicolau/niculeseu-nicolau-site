from pathlib import Path
import sqlite3
import unittest

ROOT = Path(__file__).resolve().parents[1]


class Phase33TrafficAndOpenRouterTests(unittest.TestCase):
    def setUp(self):
        self.worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        self.admin = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.app = (ROOT / "app.js").read_text(encoding="utf-8")
        self.index = (ROOT / "index.html").read_text(encoding="utf-8")
        self.privacy = (ROOT / "privacidade.html").read_text(encoding="utf-8")
        self.migration = (ROOT / "migrations" / "0033_traffic_attribution_and_campaigns.sql").read_text(encoding="utf-8")

    def test_campaign_migration_is_additive_and_sqlite_compatible(self):
        connection = sqlite3.connect(":memory:")
        connection.executescript(
            "CREATE TABLE leads(id TEXT PRIMARY KEY);"
            "CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT);"
        )
        connection.executescript(self.migration)
        columns = {row[1] for row in connection.execute("PRAGMA table_info(leads)")}
        self.assertTrue({
            "utm_source", "utm_medium", "utm_campaign",
            "utm_content", "utm_term", "landing_path"
        }.issubset(columns))
        self.assertIsNotNone(connection.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name='marketing_campaigns'"
        ).fetchone())
        connection.execute(
            "INSERT INTO marketing_campaigns(id,name,channel,objective,landing_url,utm_source,utm_medium,utm_campaign,created_by) "
            "VALUES('1','Campanha teste','organic','Leads','https://example.test','site','organic','campaign-test','founder')"
        )
        with self.assertRaises(sqlite3.IntegrityError):
            connection.execute(
                "INSERT INTO marketing_campaigns(id,name,channel,objective,landing_url,utm_source,utm_medium,utm_campaign,created_by) "
                "VALUES('2','Duplicada','organic','Leads','https://example.test','site','organic','campaign-test','founder')"
            )
        migration_row = connection.execute(
            "SELECT checksum FROM d1_migrations WHERE migration_id='0033_traffic_attribution_and_campaigns'"
        ).fetchone()
        self.assertEqual(migration_row[0], "0033:traffic-attribution-and-campaigns:v1")
        connection.close()

    def test_campaign_api_is_protected_and_does_not_activate_ads(self):
        self.assertIn('path==="/api/admin/traffic/campaigns")return "leads.read"', self.worker)
        self.assertIn('path==="/api/admin/traffic/campaigns")return "leads.update"', self.worker)
        self.assertIn('external_campaign_created:false,advertising_activated:false', self.worker)
        self.assertIn('if(session.role!=="founder")return json({error:"Only the Founder may create campaigns."},403)', self.worker)
        self.assertIn('if(session.role!=="founder")return json({error:"Only the Founder may update campaigns."},403)', self.worker)
        self.assertIn('metrics_source:"local D1;', self.worker)
        self.assertIn('SELECT COUNT(*) FROM leads l WHERE l.utm_campaign=c.utm_campaign', self.worker)
        self.assertIn('["planned","running","paused","completed"]', self.worker)

    def test_utm_capture_requires_the_contact_form_consent_gate(self):
        contact = self.worker.split('if(url.pathname==="/api/contact"&&request.method==="POST"){', 1)[1].split(
            "const publicChatMatch=", 1
        )[0]
        self.assertIn("body.privacy_notice_accepted!==true", contact)
        self.assertIn("const rawAttribution=body.attribution", contact)
        self.assertIn("hasAttribution?utmCampaign:null", contact)
        crm_leads = (ROOT / "worker" / "crm-leads.js").read_text(encoding="utf-8")
        self.assertIn("'now','+30 days'", crm_leads)
        self.assertIn("privacy_notice_accepted_at", crm_leads)
        self.assertIn("new URLSearchParams(window.location.search)", self.app)
        self.assertIn("hasCampaignAttribution", self.app)
        self.assertIn("attribution }", self.app)
        self.assertNotIn("localStorage", self.app.split("const campaignParams", 1)[1].split("const originalLabel", 1)[0])
        self.assertIn('2026-12-18-v2', contact)

    def test_campaign_metrics_are_reported_only_when_entered(self):
        self.assertIn('spend_actual_aoa INTEGER CHECK(spend_actual_aoa IS NULL OR spend_actual_aoa >= 0)', self.migration)
        self.assertIn('impressions INTEGER CHECK(impressions IS NULL OR impressions >= 0)', self.migration)
        self.assertIn('attributed_leads', self.worker)
        self.assertIn('Custo por lead CRM', self.admin)
        self.assertIn('CTR calculado', self.admin)
        self.assertIn('ROAS calculado', self.admin)
        self.assertIn('métricas de plataforma: introdução manual', self.admin)

    def test_openrouter_is_selectable_for_founder_chat_and_orchestration(self):
        self.assertIn('["gemini","zai","openrouter"].includes(requestedProvider)', self.worker)
        self.assertIn('requestedProvider!=="gemini"&&session.role!=="founder"', self.worker)
        self.assertIn('allowFallback:requestedProvider==="gemini"', self.worker)
        self.assertIn('getProviderModel(env,requestedProvider,"complex",orchestrationChannel)', self.worker)
        self.assertIn('id="chatProvider"', self.admin)
        self.assertIn('id="objectiveProvider"', self.admin)
        self.assertIn('value="openrouter"', self.admin)

    def test_agent_model_provider_changes_are_founder_only(self):
        self.assertIn('!["gemini","zai","openrouter"].includes(provider)', self.worker)
        self.assertIn('provider!==null&&session.role!=="founder"', self.worker)
        self.assertIn('data-agent-provider-save', self.admin)
        self.assertIn('model_provider:select.value', self.admin)

    def test_privacy_notice_describes_utm_capture_without_persistent_tracking(self):
        self.assertIn("parâmetros UTM", self.privacy)
        self.assertIn("só são guardados juntamente com o pedido", self.privacy)
        self.assertIn("Não são usados para seguir visitas entre páginas", self.privacy)
        self.assertIn("não depende de cookies", self.privacy)
        self.assertIn("origem da campanha (UTM)", self.index)
        self.assertIn("origem da campanha (UTM)", self.app)


if __name__ == "__main__":
    unittest.main()
