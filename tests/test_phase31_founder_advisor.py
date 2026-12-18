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

    def test_backblaze_diagnostic_checks_multipart_read_and_abort(self):
        self.assertIn('const bucket=createBackblazeB2Adapter(env)', WORKER)
        self.assertIn('await bucket.put(putKey,payloadBytes', WORKER)
        self.assertIn('bucket.createMultipartUpload(multipartKey', WORKER)
        self.assertIn('upload.uploadPart(1,payloadBytes)', WORKER)
        self.assertIn('upload.complete([{partNumber:1,etag:part.etag}])', WORKER)
        self.assertIn('const multipartHead=await bucket.head(multipartKey)', WORKER)
        self.assertIn('const multipartObject=await bucket.get(multipartKey)', WORKER)
        self.assertIn('multipartObject.arrayBuffer()', WORKER)
        self.assertIn('await bucket.delete(putKey)', WORKER)
        self.assertIn('await bucket.delete(multipartKey)', WORKER)
        self.assertIn('bucket.createMultipartUpload(abortKey', WORKER)
        self.assertIn('temporary_objects_removed', WORKER)
        self.assertIn('await abortUpload.abort()', WORKER)
        self.assertIn('InvalidAccessKeyId|Malformed Access Key Id', WORKER)
        self.assertIn('writeFiles', WORKER)
        self.assertIn('readFiles', WORKER)
        self.assertIn('TESTADO · ESCRITA/LEITURA/REMOÇÃO', WORKER)
        self.assertIn('configured=hasBackblazeB2Config(env),active=!env.MEDIA_BUCKET&&configured', WORKER)
        self.assertIn('execution_enabled:configured', WORKER)
        self.assertIn('R2 PRIMÁRIO · B2 DISPONÍVEL PARA DIAGNÓSTICO', WORKER)

    def test_opportunity_workflow_keeps_human_approval(self):
        self.assertIn("'founder_opportunity'", MIGRATION)
        self.assertIn('"agent_code":"FOUNDER_ADVISOR"', MIGRATION)
        self.assertIn('"agent_code":"MOTHER"', MIGRATION)
        self.assertIn("Nenhuma despesa, contrato, publicação ou contacto foi executado.", MIGRATION)

if __name__ == "__main__":
    unittest.main()
