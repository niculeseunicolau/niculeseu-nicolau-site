import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = (ROOT / "migrations" / "0031_founder_personal_advisor.sql").read_text(encoding="utf-8")
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
AUTOMATION = (ROOT / "worker" / "automation.js").read_text(encoding="utf-8")
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")
MOTHERSHIP = (ROOT / "worker" / "mothership.js").read_text(encoding="utf-8")
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")

class FounderAdvisorTests(unittest.TestCase):
    def test_adds_one_personal_advisor_without_replacing_company_agents(self):
        self.assertIn("'FOUNDER_ADVISOR'", MIGRATION)
        self.assertIn("'agent-founder-advisor'", MIGRATION)
        self.assertIn("FOUNDER_ADVISOR:{mission:", WORKER)
        self.assertIn("12 agentes empresariais e um especialista pessoal", WORKER)
        self.assertIn("12 agentes da empresa + 1 especialista pessoal", ADMIN)

    def test_personal_advisor_has_research_and_training_profile(self):
        self.assertIn("web_research:true", WORKER)
        self.assertIn("FOUNDER_ADVISOR:[{criterion:", WORKER)
        self.assertIn("FOUNDER_ADVISOR:[\"Pesquisar cinco oportunidades", WORKER)
        self.assertIn("t.tool_key IN ('web.search','knowledge.search'", MIGRATION)
        self.assertIn('FOUNDER_ADVISOR: ["standard", "advanced"]', MOTHERSHIP)
        self.assertIn('"web.search": ["FOUNDER_ADVISOR", "SCOUT"', MOTHERSHIP)
        self.assertNotIn("'crm.lead.read','allow'", MIGRATION)
        self.assertNotIn("'messaging.send','allow',1", MIGRATION)
        self.assertNotIn("'payment.execute','allow',1", MIGRATION)

    def test_daily_opening_runs_at_0700_luanda(self):
        self.assertIn("'daily_founder_briefing','Abertura diária do Fundador','FOUNDER_ADVISOR','daily','07:00','Africa/Luanda',1", MIGRATION)
        self.assertIn('schedule.schedule_key === "daily_founder_briefing"', AUTOMATION)
        self.assertIn("buildFounderOpeningSnapshot(env)", AUTOMATION)
        self.assertIn("SNAPSHOT OPERACIONAL", AUTOMATION)
        self.assertIn("social_metrics_note", AUTOMATION)
        self.assertIn("/api/admin/company-opening", AUTOMATION)
        self.assertIn("session?.role !== \"founder\"", AUTOMATION)
        self.assertIn("automation:daily_founder_briefing:", AUTOMATION)
        self.assertIn("triggerCompanyOpening()", ADMIN)
        self.assertIn("companyOpeningNotice", ADMIN)
        self.assertIn("founder_triggered_manual", AUTOMATION)
        self.assertNotIn("parentTaskId:founder.task_id", AUTOMATION)
        self.assertIn("founder_triggered_manual", AUTOMATION)
        self.assertIn("agent_code<>'FOUNDER_ADVISOR'", AUTOMATION)
        self.assertIn("Prepara um plano editorial empresarial independente", AUTOMATION)
        self.assertNotIn("parentTaskId:founder.task_id", AUTOMATION)

    def test_backblaze_diagnostic_is_version_aware_and_read_only(self):
        self.assertIn("getB2VersionedStorageUsage(env)", WORKER)
        self.assertIn("const bucket=createBackblazeB2Adapter(env)", WORKER)
        self.assertIn('await bucket.head(String(asset.object_key||""))', WORKER)
        self.assertIn('await bucket.get(String(asset.object_key||""),{range:{offset:0,length:1}})', WORKER)
        self.assertIn('write_status:"not_tested"', WORKER)
        self.assertIn('delete_status:"not_tested"', WORKER)
        self.assertIn('version_inventory_status:"success"', WORKER)
        self.assertNotIn("await bucket.put(putKey,payloadBytes", WORKER)
        self.assertNotIn("await bucket.delete(putKey)", WORKER)
        self.assertIn("write_enabled:configured&&usageVerified", WORKER)
        self.assertIn("INVENTÁRIO DE VERSÕES E LEITURA TESTADOS · SÓ LEITURA", WORKER)
        self.assertIn("B2 PRIMÁRIO · AUDITORIA SÓ LEITURA PENDENTE", WORKER)

    def test_opportunity_workflow_keeps_human_approval(self):
        self.assertIn("'founder_opportunity'", MIGRATION)
        self.assertIn('"agent_code":"FOUNDER_ADVISOR"', MIGRATION)
        self.assertIn('"agent_code":"MOTHER"', MIGRATION)
        self.assertIn("Nenhuma despesa, contrato, publicação ou contacto foi executado.", MIGRATION)

if __name__ == "__main__":
    unittest.main()
