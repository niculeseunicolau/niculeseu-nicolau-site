from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class Phase32OperatingCentreTests(unittest.TestCase):
    def setUp(self):
        self.worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        self.retention = (ROOT / "worker" / "retention.js").read_text(encoding="utf-8")
        self.migration = (ROOT / "migrations" / "0032_operational_retention_traffic_and_governance.sql").read_text(encoding="utf-8")
        self.admin = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.index = (ROOT / "index.html").read_text(encoding="utf-8")
        self.app = (ROOT / "app.js").read_text(encoding="utf-8")
        self.terms = (ROOT / "termos.html").read_text(encoding="utf-8")
        self.privacy = (ROOT / "privacidade.html").read_text(encoding="utf-8")
        self.governance = (ROOT / "docs" / "AGENT_GOVERNANCE.md").read_text(encoding="utf-8")
        self.skills = (ROOT / "docs" / "AGENT_SKILLS_REGISTER.md").read_text(encoding="utf-8")

    def test_retention_is_30_days_and_runs_before_agent_hours(self):
        self.assertIn("const RETENTION_DAYS = 30", self.retention)
        self.assertIn("cleanupOperationalRetention(env)", self.worker)
        self.assertLess(
            self.worker.index("cleanupOperationalRetention(env)"),
            self.worker.index('if(hour<7||hour>=23)')
        )
        self.assertIn('crons = ["*/5 * * * *"]', (ROOT / "wrangler.toml").read_text(encoding="utf-8"))
        self.assertNotIn("+90 days", self.worker)
        self.assertNotIn("+90 days", self.retention)

    def test_retention_preserves_task_identity_and_audit_evidence(self):
        self.assertIn("UPDATE tasks SET", self.retention)
        self.assertIn("archived_by='retention_policy'", self.retention)
        self.assertIn("archive_reason='retention_30_days'", self.retention)
        self.assertNotIn("DELETE FROM tasks", self.retention)
        self.assertNotIn("DELETE FROM task_runs", self.retention)
        self.assertIn("UPDATE task_runs SET input_text='[redacted: 30-day retention]'", self.retention)
        self.assertIn("UPDATE task_tool_executions SET arguments_summary_json='{}'", self.retention)
        self.assertIn("lower(event_type) NOT LIKE 'security.%'", self.retention)
        self.assertIn("NOT LIKE '%consent%'", self.retention)
        self.assertIn("NOT LIKE '%approval%'", self.retention)
        self.assertIn("NOT LIKE '%contract%'", self.retention)
        self.assertIn("NOT LIKE '%payment%'", self.retention)
        self.assertIn("NOT LIKE '%legal%'", self.retention)
        self.assertIn("NOT LIKE '%privacy%'", self.retention)

    def test_retention_job_is_idempotent_and_preserves_live_work(self):
        self.assertIn("INSERT OR IGNORE INTO retention_runs(run_date)", self.retention)
        self.assertIn("already_processed_today", self.retention)
        self.assertIn("status IN ('pending','failed','completed','cancelled')", self.retention)
        self.assertIn("lease_expires_at <= ", self.retention)
        self.assertIn("NOT EXISTS (SELECT 1 FROM customer_appointments", self.retention)
        self.assertIn("a.status IN ('requested','confirmed')", self.retention)
        self.assertIn("status IN ('new','contacted','qualified','proposal_sent','lost')", self.retention)

    def test_migration_is_additive_and_updates_existing_thirteen_agents(self):
        self.assertIn("CREATE TABLE IF NOT EXISTS retention_runs", self.migration)
        self.assertIn("ALTER TABLE leads ADD COLUMN retention_until TEXT", self.migration)
        self.assertIn("privacy_notice_version TEXT", self.migration)
        self.assertIn("privacy_notice_accepted_at TEXT", self.migration)
        self.assertEqual(self.migration.count("UPDATE agents"), 13)
        for code in (
            "MOTHER", "FOUNDER_ADVISOR", "SCOUT", "RESEARCH", "ANALYST",
            "CREATOR", "MARKETING", "SALES", "PRODUCER", "SUPPORT",
            "COMMUNITY", "OPERATIONS", "ADMIN"
        ):
            self.assertIn("WHERE code = '" + code + "'", self.migration)
        self.assertNotIn("INSERT INTO agents", self.migration)
        self.assertNotIn("DELETE FROM agents", self.migration)
        self.assertIn("status = 'draft'", self.migration)
        self.assertIn("approved_by = NULL", self.migration)
        self.assertIn("approved_at = NULL", self.migration)

    def test_public_contact_requires_an_explicit_privacy_acknowledgement(self):
        self.assertIn("body.privacy_notice_accepted!==true", self.worker)
        self.assertIn("privacy_notice_version", self.worker)
        crm_leads = (ROOT / "worker" / "crm-leads.js").read_text(encoding="utf-8")
        self.assertIn("privacy_notice_accepted_at", crm_leads)
        self.assertIn("privacy_notice_accepted_at=strftime", crm_leads)
        self.assertIn('id="privacyConsent"', self.index)
        self.assertIn('href="/privacidade.html"', self.index)
        self.assertIn('privacy_notice_accepted: data.get("privacyConsent") === "on"', self.app)
        self.assertIn("não representa uma resposta automática", self.app)

    def test_public_consent_gate_is_at_contact_boundary_not_model_router(self):
        run_model = self.worker.split("async function runModel", 1)[1].split("const INDEPENDENT_VERIFIER_SCHEMA", 1)[0]
        contact = self.worker.split('if(url.pathname==="/api/contact"&&request.method==="POST"){', 1)[1].split("const publicChatMatch=", 1)[0]
        self.assertNotIn("body.privacy_notice_accepted", run_model)
        self.assertIn("body.privacy_notice_accepted!==true", contact)
    def test_legal_documents_use_angolan_law_and_do_not_invent_identity(self):
        for marker in ("Lei n.º 22/11", "Lei n.º 23/11", "Lei n.º 15/03"):
            self.assertIn(marker, self.privacy)
        self.assertIn("Regulamento Geral sobre a Protecção de Dados", self.privacy)
        self.assertIn("[A PREENCHER]", self.terms)
        self.assertIn("[A PREENCHER]", self.privacy)
        self.assertIn("validação jurídica pendente", self.terms)
        self.assertIn("versão de trabalho", self.privacy)
        self.assertIn("30 dias", self.privacy)
        self.assertIn("Lei n.º 15/03", self.terms)

    def test_command_centre_routes_team_to_live_work_not_fake_activity(self):
        self.assertIn("Da estratégia à execução.", self.admin)
        self.assertIn('id="page-traffic"', self.admin)
        self.assertIn('id="departmentOfficeGrid"', self.admin)
        self.assertIn('req("/api/admin/tasks")', self.admin)
        self.assertIn('task?.status==="in_progress"', self.admin)
        self.assertIn("document.addEventListener(\"click\",event=>{const button=event.target.closest(\"[data-open-page]\")", self.admin)
        self.assertIn("@media(prefers-reduced-motion:reduce)", self.admin)
        self.assertIn("holo-person", self.admin)

    def test_traffic_page_creates_internal_marketing_brief_only(self):
        self.assertIn('id="trafficBriefForm"', self.admin)
        self.assertIn('code||"").toUpperCase()==="MARKETING"', self.admin)
        self.assertIn('req("/api/admin/tasks"', self.admin)
        self.assertIn("não foi iniciada qualquer campanha", self.admin)
        self.assertIn("não publicar, activar anúncios, carregar saldo ou assumir despesas", self.admin)
        self.assertIn("Meta Ads Manager", self.admin)
        self.assertIn("Google Ads", self.admin)
        self.assertIn("TikTok Ads Manager", self.admin)

    def test_agent_regulations_and_real_skills_are_present(self):
        self.assertIn("aprovação expressa e registada do Fundador", self.governance)
        self.assertIn("30 dias", self.governance)
        self.assertIn("Lei angolana n.º 22/11", self.skills)
        self.assertIn("SPIN", self.skills)
        self.assertIn("UTMs", self.skills)
        self.assertIn("OWASP Top 10", self.skills)
        self.assertIn("NIST Cybersecurity Framework 2.0", self.skills)


if __name__ == "__main__":
    unittest.main()
