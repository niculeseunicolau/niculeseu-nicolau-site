import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
MOTHERSHIP = (ROOT / "worker" / "mothership.js").read_text(encoding="utf-8")
WEBCHAT = (ROOT / "webchat.html").read_text(encoding="utf-8")
MIGRATION = (ROOT / "migrations" / "0021_event_driven_read_tools.sql").read_text(encoding="utf-8")


class AuditCustomerOperationsTests(unittest.TestCase):
    def test_conversation_reader_requires_explicit_consent(self):
        self.assertIn('if(conversation.consent_status!=="granted")throw new Error("CUSTOMER_CONVERSATION_CONSENT_NOT_GRANTED")', WORKER)
        self.assertIn('c.consent_status,c.last_message_at', WORKER)

    def test_human_reply_is_server_gated_by_consent_and_closed_state(self):
        self.assertIn('conversation.status==="closed"||conversation.consent_status!=="granted"', WORKER)
        self.assertIn("customer.conversation_human_reply", WORKER)

    def test_public_webchat_only_returns_consented_human_replies(self):
        self.assertIn('conversation.consent_status!=="granted"', WORKER)
        self.assertIn("sender_type=\'human\' AND direction=\'outbound\'", WORKER)
        self.assertIn("pollHumanReplies", WEBCHAT)
        self.assertIn('const API=""', WEBCHAT)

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
        self.assertIn('const UNIMPLEMENTED_TOOLS = new Set(["image.generate", "audio.transcribe"])', MOTHERSHIP)


if __name__ == "__main__":
    unittest.main()
