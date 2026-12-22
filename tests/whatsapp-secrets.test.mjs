import test from "node:test";
import assert from "node:assert/strict";
import { resolveWhatsAppWebhookSecrets } from "../worker/whatsapp.js";

test("WhatsApp webhook secrets resolve from one JSON secret", () => {
  const result = resolveWhatsAppWebhookSecrets({
    WHATSAPP_WEBHOOK_SECRETS_JSON: JSON.stringify({ app_secret: "app-secret-test", verify_token: "verify-token-test" })
  });
  assert.equal(result.appSecret, "app-secret-test");
  assert.equal(result.verifyToken, "verify-token-test");
  assert.equal(result.configured, true);
});

test("legacy WhatsApp secret bindings remain compatible", () => {
  const result = resolveWhatsAppWebhookSecrets({ WHATSAPP_APP_SECRET: "legacy-app", WHATSAPP_VERIFY_TOKEN: "legacy-verify" });
  assert.equal(result.configured, true);
  assert.equal(result.appSecret, "legacy-app");
  assert.equal(result.verifyToken, "legacy-verify");
});

test("individual bindings take precedence and malformed JSON fails closed", () => {
  const result = resolveWhatsAppWebhookSecrets({
    WHATSAPP_WEBHOOK_SECRETS_JSON: "not-json",
    WHATSAPP_APP_SECRET: "legacy-app",
    WHATSAPP_VERIFY_TOKEN: "legacy-verify"
  });
  assert.equal(result.configured, true);
  assert.equal(resolveWhatsAppWebhookSecrets({ WHATSAPP_WEBHOOK_SECRETS_JSON: "not-json" }).configured, false);
  assert.equal(resolveWhatsAppWebhookSecrets({ WHATSAPP_WEBHOOK_SECRETS_JSON: JSON.stringify({ app_secret: "only-one" }) }).configured, false);
});
