from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")
MIGRATION = (ROOT / "migrations" / "0044_whatsapp_inbound_webhook.sql").read_text(encoding="utf-8")
MODULE = (ROOT / "worker" / "whatsapp.js").read_text(encoding="utf-8")


class WhatsAppInboundWebhookTests(unittest.TestCase):
    def test_webhook_verifies_meta_signature_and_does_not_accept_unverified_posts(self):
        route = WORKER.split('if(url.pathname==="/api/webhooks/whatsapp"&&request.method==="GET")', 1)[1].split(
            'if(origin!==SITE_ORIGIN)', 1
        )[0]
        self.assertIn("readWhatsAppRequestBody(request,1048576)", route)
        self.assertIn("WHATSAPP_WEBHOOK_PAYLOAD_TOO_LARGE", route)
        self.assertIn("verifyWhatsAppSignature(rawBody", route)
        self.assertIn('request.headers.get("X-Hub-Signature-256")', route)
        self.assertIn("WHATSAPP_WEBHOOK_SIGNATURE_INVALID", route)
        self.assertIn("X-Hub-Signature-256", route)
        self.assertIn('payload?.object!=="whatsapp_business_account"', route)
        self.assertIn("hub.verify_token", route)
        self.assertIn("resolveWhatsAppWebhookSecrets(env)", route)
        self.assertIn("WHATSAPP_WEBHOOK_SECRETS_JSON", MODULE)
        self.assertIn("WHATSAPP_APP_SECRET", MODULE)
        self.assertIn("WHATSAPP_VERIFY_TOKEN", MODULE)
        self.assertIn("WHATSAPP_WEBHOOK_SCHEMA_NOT_READY", route)
        self.assertIn("0044_whatsapp_inbound_webhook", route)

    def test_inbound_messages_are_idempotent_and_queued_for_human_review(self):
        self.assertIn("provider_message_id=?", WORKER)
        self.assertIn("INSERT OR IGNORE INTO customer_messages", WORKER)
        self.assertIn('enqueueEventTask(env,"SUPPORT"', WORKER)
        self.assertIn("whatsapp_review:", WORKER)
        self.assertIn("consent_status='withdrawn'", WORKER)
        self.assertIn("VALUES(?,?,'whatsapp',?,?,?,'unknown','waiting_team'", WORKER)
        self.assertIn("customer.whatsapp_consent_withdrawn", WORKER)
        self.assertIn('actor_id:"whatsapp-customer"', WORKER)
        self.assertIn("outbound_enabled:false", WORKER)
        self.assertIn("message.contentTruncated", WORKER)
        self.assertIn("message.content.slice(0,3400)", WORKER)
        self.assertNotIn("graph.facebook.com", WORKER)

    def test_webhook_schema_migration_is_required_before_ingestion(self):
        route = WORKER.split('if(url.pathname==="/api/webhooks/whatsapp"&&request.method==="POST")', 1)[1].split(
            'if(origin!==SITE_ORIGIN)', 1
        )[0]
        self.assertIn("WHATSAPP_WEBHOOK_SCHEMA_NOT_READY", route)
        self.assertIn("0044_whatsapp_inbound_webhook", route)
        self.assertIn("unknown", route)

    def test_unknown_consent_allows_internal_whatsapp_service_read_only_for_support_and_mother(self):
        tool = WORKER.split('if(toolKey==="customer.conversation.read")', 1)[1].split('if(toolKey==="document.create")', 1)[0]
        self.assertIn('conversation.channel==="whatsapp"&&conversation.consent_status==="unknown"', tool)
        self.assertIn('["SUPPORT","MOTHER"].includes(String(agent.code||"").toUpperCase())', tool)
        self.assertIn('conversation.consent_status!=="granted"&&!inboundServiceRead', tool)
        self.assertIn("read_only:true", tool)

    def test_workspace_channel_mapping_is_founder_only_and_secret_gated(self):
        self.assertIn("Only the Founder may configure WhatsApp channels.", WORKER)
        self.assertIn("resolveWhatsAppWebhookSecrets(env).configured", WORKER)
        self.assertIn("meta_whatsapp_cloud", WORKER)
        self.assertIn("phone_number_id", ADMIN)
        self.assertIn("WHATSAPP_WEBHOOK_SECRETS_JSON", WORKER)
        self.assertIn("WHATSAPP_APP_SECRET", MODULE)
        self.assertIn("WHATSAPP_VERIFY_TOKEN", MODULE)

    def test_migration_adds_whatsapp_thread_idempotency_without_outbound_permissions(self):
        self.assertIn("CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_whatsapp_external_thread", MIGRATION)
        self.assertIn("WHERE channel='whatsapp' AND external_thread_id IS NOT NULL", MIGRATION)
        self.assertIn("0044_whatsapp_inbound_webhook", MIGRATION)
        self.assertNotIn("WHATSAPP_ACCESS_TOKEN", MIGRATION)
        self.assertIn("No outbound delivery", MIGRATION)

    def test_webhook_parser_never_treats_status_callbacks_as_inbound_messages(self):
        self.assertIn("value?.messages", MODULE)
        self.assertNotIn("value?.statuses", MODULE)
        self.assertIn("verifyWhatsAppSignature", MODULE)


if __name__ == "__main__":
    unittest.main()
