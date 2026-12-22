import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")
MOTHERSHIP = (ROOT / "worker" / "mothership.js").read_text(encoding="utf-8")
WEBCHAT = (ROOT / "webchat.html").read_text(encoding="utf-8")
MIGRATION = (ROOT / "migrations" / "0021_event_driven_read_tools.sql").read_text(encoding="utf-8")


class AuditCustomerOperationsTests(unittest.TestCase):
    def test_conversation_reader_requires_explicit_consent(self):
        self.assertIn('conversation.channel==="whatsapp"&&conversation.consent_status==="unknown"&&["SUPPORT","MOTHER"].includes(String(agent.code||"").toUpperCase())', WORKER)
        self.assertIn('conversation.consent_status!=="granted"&&!inboundServiceRead', WORKER)
        self.assertIn('CUSTOMER_CONVERSATION_CONSENT_NOT_GRANTED', WORKER)
        self.assertIn('c.consent_status,c.last_message_at', WORKER)

    def test_human_reply_is_server_gated_by_consent_and_closed_state(self):
        self.assertIn('conversation.status==="closed"||conversation.consent_status!=="granted"', WORKER)
        self.assertIn("customer.conversation_human_reply", WORKER)

    def test_public_webchat_only_returns_consented_human_replies(self):
        self.assertIn('conversation.consent_status!=="granted"', WORKER)
        self.assertIn("sender_type=\'human\' AND direction=\'outbound\'", WORKER)
        self.assertIn("pollHumanReplies", WEBCHAT)
        self.assertIn('const API=""', WEBCHAT)

    def test_public_webchat_queues_human_review_without_ai_reply(self):
        public_route = WORKER[WORKER.index('const publicChatMatch='):WORKER.index('if(!url.pathname.startsWith("/api/admin/"))')]
        self.assertIn('queued_for_human_review:reviewQueued', public_route)
        self.assertIn('reviewQueued=reviewResult?.queued===true', public_route)
        self.assertIn('sender_type=\'human\' AND direction=\'outbound\'', public_route)
        self.assertIn('eventKey:"webchat_review:"+inboundMessageId', public_route)
        self.assertNotIn('runModel(env,"gemini"', public_route)
        self.assertNotIn("delivery_status) VALUES(?,?,'outbound',?,'agent','sent')", public_route)

    def test_public_webchat_persists_each_inbound_message_once(self):
        public_route = WORKER[WORKER.index('const publicChatMatch='):WORKER.index('if(!url.pathname.startsWith("/api/admin/"))')]
        self.assertEqual(public_route.count("const inboundMessageId=uuid();"), 1)
        self.assertEqual(public_route.count("INSERT INTO customer_messages"), 1)
        self.assertIn("bind(inboundMessageId,conversation.id,message)", public_route)

    def test_research_training_requires_successful_tavily_test(self):
        admin = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('integrations?.integrations?.tavily?.test_status==="success"', admin)

    def test_new_read_tools_are_scoped_and_disabled_side_effects_are_not_added(self):
        self.assertIn("'crm.lead.read'", MIGRATION)
        self.assertIn("'customer.conversation.read'", MIGRATION)
        self.assertIn('code IN (\'SALES\',\'ANALYST\',\'MOTHER\')', MIGRATION)
        self.assertIn('code IN (\'SUPPORT\',\'MOTHER\')', MIGRATION)
        self.assertIn('"crm.lead.read": ["SALES", "ANALYST", "MOTHER"]', MOTHERSHIP)
        self.assertIn('"customer.conversation.read": ["SUPPORT", "MOTHER", "SALES", "COMMUNITY"]', MOTHERSHIP)
        self.assertIn('const UNIMPLEMENTED_TOOLS = new Set(["image.generate"])', MOTHERSHIP)


if __name__ == "__main__":
    unittest.main()


class TrainingGovernanceWorkflowTests(unittest.TestCase):
    def test_commercial_execution_contract_is_injected_into_normal_agent_work(self):
        self.assertIn("buildCommercialExecutionContract(agent.code)", WORKER)
        self.assertIn("if(commercialContract)lines.push(commercialContract)", WORKER)
        self.assertIn("DIRECÇÃO COMERCIAL E MONETIZAÇÃO", (ROOT / "worker" / "commercial-training.js").read_text(encoding="utf-8"))

    def test_founder_advisor_has_a_restricted_personal_knowledge_scope(self):
        scope = (ROOT / "worker" / "knowledge-access.js").read_text(encoding="utf-8")
        self.assertIn("access_level='restricted' AND department='Fundador'", scope)
        self.assertIn("const accessScope=approvedKnowledgeScope(agentCode,department)", WORKER)
        self.assertIn("loadApprovedContext(env,agent.department,task.title+\" \"+task.description,agent.code)", WORKER)
        self.assertIn('String(agent.code||"").toUpperCase()==="FOUNDER_ADVISOR"&&session.role!=="founder"', WORKER)
        self.assertIn("code<>'FOUNDER_ADVISOR'", WORKER)
        self.assertIn('currentSessionRole==="founder"||String(a.code||"").toUpperCase()!=="FOUNDER_ADVISOR"', ADMIN)

    def test_personal_advisor_data_is_hidden_from_company_roles(self):
        self.assertIn("code<>'FOUNDER_ADVISOR'", WORKER)
        self.assertIn('personalTaskFilter=session.role==="founder"?"":" AND (a.code IS NULL OR a.code<>\'FOUNDER_ADVISOR\')', WORKER)
        self.assertIn("a.code<>'FOUNDER_ADVISOR'", WORKER)
        self.assertIn("e.department<>'Fundador'", WORKER)
        self.assertIn("h.payload_json NOT LIKE '%FOUNDER_ADVISOR%'", WORKER)
        self.assertIn("COALESCE(a.code,'')<>'FOUNDER_ADVISOR'", WORKER)
        self.assertIn("WHERE (?=1 OR a.code<>'FOUNDER_ADVISOR')", WORKER)
        self.assertIn("delete agentCapabilities.FOUNDER_ADVISOR", WORKER)
        self.assertIn("m.department<>'Fundador'", WORKER)
        self.assertIn("e.metadata_json NOT LIKE '%FOUNDER_ADVISOR%'", WORKER)
        self.assertIn("e.resource_type='task'", WORKER)
        self.assertIn("delete agentToolCapabilities.FOUNDER_ADVISOR", WORKER)
        self.assertIn("FOUNDER_ADVISOR_PERSONAL_SCOPE_REQUIRES_FOUNDER_DIRECT_TASK", WORKER)

    def test_personal_advisor_execution_and_admin_changes_are_founder_only(self):
        self.assertIn('actorRole!=="founder"||triggerType!=="manual"', WORKER)
        self.assertIn('FOUNDER_ADVISOR_FOUNDER_ONLY', WORKER)
        self.assertIn('current.code==="FOUNDER_ADVISOR"&&session.role!=="founder"', WORKER)
        self.assertIn('task.code==="FOUNDER_ADVISOR"&&session.role!=="founder"', WORKER)
        self.assertIn('code==="FOUNDER_ADVISOR"&&session.role!=="founder"', WORKER)
        self.assertIn("FOUNDER_ADVISOR_PERSONAL_SCOPE_REQUIRES_FOUNDER_DIRECT_TASK", WORKER)

    def test_training_decision_uses_deterministic_latest_run_order(self):
        route = WORKER.split("const trainingDecisionMatch=", 1)[1].split("const trainingMatch=", 1)[0]
        self.assertIn("ORDER BY m.version DESC,m.created_at DESC,m.id DESC LIMIT 1", route)
        self.assertIn("ORDER BY created_at DESC,id DESC LIMIT 1", route)

    def test_training_curriculum_requires_founder_decision_after_independent_pass(self):
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        ui = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('trainingDecisionMatch', worker)
        self.assertIn('TRAINING_FOUNDER_APPROVAL_REQUIRED', worker)
        self.assertIn('trainingRunIsApprovalReady', worker)
        self.assertIn('data-training-decision', ui)
        self.assertIn('Aprovar currículo', ui)
        self.assertIn('Activar currículo', ui)
