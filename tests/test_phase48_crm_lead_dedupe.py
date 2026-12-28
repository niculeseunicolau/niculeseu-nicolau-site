from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class CrmLeadDedupeIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.worker = (ROOT / "worker/index.js").read_text(encoding="utf-8")
        cls.adapter = (ROOT / "worker/crm-leads.js").read_text(encoding="utf-8")
        cls.admin = (ROOT / "admin.html").read_text(encoding="utf-8")

    def test_website_and_agent_lead_creation_share_atomic_dedupe_service(self):
        self.assertIn('import { createOrReuseLead } from "./crm-leads.js";', self.worker)
        self.assertGreaterEqual(self.worker.count("createOrReuseLead(env,"), 2)
        self.assertIn("INSERT_LEAD_IF_NO_ACTIVE_MATCH_SQL", self.adapter)
        self.assertIn("WHERE NOT EXISTS", self.adapter)

    def test_website_duplicate_does_not_enqueue_another_sales_task(self):
        route = self.worker.split('if(url.pathname==="/api/contact"&&request.method==="POST")', 1)[1].split('const publicChatMatch', 1)[0]
        self.assertIn("if(saved.created)", route)
        self.assertIn("if(saved.created){", route)
        self.assertIn("return json({ok:true,duplicate:true},200)", route)

    def test_website_consent_and_agent_unknown_consent_are_not_conflated(self):
        route = self.worker.split('if(url.pathname==="/api/contact"&&request.method==="POST")', 1)[1].split('const publicChatMatch', 1)[0]
        agent = self.worker.split('if(toolKey==="crm.lead.create")', 1)[1].split('if(toolKey==="crm.lead.read")', 1)[0]
        self.assertIn('consent_status:"unknown"', route)
        self.assertIn('privacy_notice_version:"2026-12-18-v2"', route)
        self.assertIn('privacy_notice_accepted:body.privacy_notice_accepted===true', route)
        self.assertIn('source:"agent"', agent)
        self.assertIn('if (lead.consent_status === "granted") throw new Error("CRM_LEAD_CONSENT_EVENT_REQUIRED")', self.adapter)
        self.assertIn('const consent = lead.consent_status === "withdrawn" ? "withdrawn" : "unknown";', self.adapter)
        self.assertIn('RECORD_LEAD_PRIVACY_NOTICE_SQL', self.adapter)
        self.assertNotIn("GRANT_LEAD_CONSENT_SQL", self.adapter)

    def test_crm_ui_displays_source_and_campaign_attribution(self):
        self.assertIn("x.utm_source,x.utm_medium,x.utm_campaign", self.admin)
        self.assertIn("Origem:", self.admin)

    def test_dedupe_uses_email_service_and_active_retention_without_touching_existing_rows(self):
        self.assertIn('lower(trim(email))=lower(trim(?))', self.adapter)
        self.assertIn('lower(trim(service))=lower(trim(?))', self.adapter)
        self.assertIn("COALESCE(retention_until", self.adapter)
        self.assertIn("+30 days", self.adapter)
        self.assertIn("created: false, duplicate: true", self.adapter)


if __name__ == "__main__":
    unittest.main()
