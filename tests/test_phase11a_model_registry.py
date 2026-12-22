import json
import pathlib
import subprocess
import tomllib
import unittest


ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKER = ROOT / "worker" / "index.js"
WRANGLER = ROOT / "wrangler.toml"


class Phase11AModelRegistryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.worker = WORKER.read_text(encoding="utf-8")
        cls.wrangler = WRANGLER.read_text(encoding="utf-8")
        cls.mothership = (ROOT / "worker" / "mothership.js").read_text(encoding="utf-8")

    def test_registry_contains_only_existing_providers(self):
        for provider in ('gemini', 'zai', 'openrouter'):
            self.assertIn(provider + ':Object.freeze(', self.worker)

    def test_free_quota_confirmation_is_required_for_routing(self):
        self.assertIn('configuredValue(flags[0]) !== "true" || configuredValue(flags[1]) !== "free"', self.mothership)
        self.assertIn('modelFreeQuotaIsConfirmed(env, provider, channel, model)', self.mothership)
        for flag in ("GEMINI_FREE_QUOTA_CONFIRMED", "ZAI_FREE_QUOTA_CONFIRMED"):
            self.assertIn(flag + ' = "true"', self.wrangler)

    def test_groq_and_workers_ai_are_removed_from_active_routing(self):
        self.assertNotIn('groq: "', self.mothership)
        self.assertNotIn('workers_ai: "', self.mothership)
        self.assertNotIn("groq:Object.freeze(", self.worker)
        self.assertNotIn("workers_ai:Object.freeze(", self.worker)
        self.assertNotIn("GROQ_", self.wrangler)
        for flag in (
            'WORKERS_AI_FREE_QUOTA_CONFIRMED = "false"',
            'WORKERS_AI_BILLING_MODE = "unknown"',
            'WORKERS_AI_PAID_OVERAGE_DISABLED = "false"',
        ):
            self.assertIn(flag, self.wrangler)
        self.assertIn('if(provider==="workers_ai"){', self.worker)
        self.assertNotIn('workers_ai:Object.freeze(', self.worker)
        self.assertIn('provider:"workers_ai"', self.worker)

    def test_legacy_agent_provider_assignments_are_normalized_before_ui_and_execution(self):
        self.assertIn('const storedProvider=String(agent.model_provider||"").trim().toLowerCase()', self.worker)
        self.assertIn('model_provider:provider,model_id:preferredModel||agent.model_id', self.worker)

    def test_fallback_is_limited_to_eligible_configured_providers(self):
        self.assertIn('const available=configuredModelProviders(env,channel);', self.worker)
        self.assertIn('...fallbackOrder.filter(candidate=>available.includes(candidate))', self.worker)
        self.assertIn('if(!order.length)throw new Error("AI_NO_FREE_QUOTA_CONFIRMED_PROVIDER");', self.worker)

    def test_model_registry_is_exposed_without_secrets(self):
        self.assertIn('model_registry:getModelRegistrySnapshot(env)', self.worker)
        self.assertIn('free_quota_status:standardEligible||advancedEligible?', self.worker)
        self.assertIn('"z-ai/glm-5.3:free": "OPENROUTER_MODEL_GLM_53_FREE_CONFIRMED"', self.mothership)
        self.assertIn('"nvidia/nemotron-3-ultra-550b-a55b:free": "OPENROUTER_MODEL_NEMOTRON_3_ULTRA_FREE_CONFIRMED"', self.mothership)


        parsed = tomllib.loads(self.wrangler)
        production_policy = json.loads(parsed["vars"]["OPENROUTER_POLICY_JSON"])
        preview_policy = json.loads(parsed["previews"]["vars"]["OPENROUTER_POLICY_JSON"])
        self.assertEqual(production_policy["billing_mode"], "unknown")
        self.assertFalse(production_policy["free_quota_confirmed"])
        self.assertFalse(production_policy["paid_overage_disabled"])
        self.assertFalse(production_policy["standard_model_free_confirmed"])
        self.assertFalse(production_policy["advanced_model_free_confirmed"])
        self.assertFalse(production_policy["standard_zdr_confirmed"])
        self.assertFalse(production_policy["nemotron_data_policy_accepted"])
        self.assertFalse(preview_policy["standard_model_free_confirmed"])
        self.assertFalse(preview_policy["advanced_model_free_confirmed"])
        self.assertFalse(preview_policy["nemotron_data_policy_accepted"])
        self.assertIn("modelDataPolicyIsAllowed", self.mothership)
        self.assertIn("OPENROUTER_NEMOTRON_DATA_POLICY_ACCEPTED", self.mothership)
        self.assertIn('model_quota_confirmed_but_provider_policy_blocked', self.worker)
        self.assertIn('model_free_quota_unconfirmed', self.worker)
        self.assertNotIn('GEMINI_API_KEY:', self.worker)
        self.assertNotIn('GROQ_API_KEY:', self.worker)


    def test_gemini_free_tier_models_are_explicitly_configured(self):
        self.assertIn('GEMINI_STANDARD_MODEL = "gemini-3.5-flash-lite"', self.wrangler)
        self.assertNotIn('GROQ_API_KEY = "', self.wrangler)
        self.assertNotIn("GROQ_API_KEY:", self.worker)
        self.assertIn('GEMINI_ADVANCED_MODEL = "gemini-3.8-flash"', self.wrangler)
        self.assertIn('GEMINI_FREE_QUOTA_CONFIRMED = "true"', self.wrangler)
        self.assertIn('GEMINI_BILLING_MODE = "free"', self.wrangler)
        self.assertIn('GEMINI_PAID_OVERAGE_DISABLED = "true"', self.wrangler)
        self.assertIn('GEMINI_MODEL_GEMINI_35_FLASH_LITE_FREE_CONFIRMED = "true"', self.wrangler)
        self.assertIn('GEMINI_MODEL_GEMINI_38_FLASH_FREE_CONFIRMED = "true"', self.wrangler)
        self.assertIn('GEMINI_MODEL_GEMINI_4_HYDROGEN_FREE_CONFIRMED = "false"', self.wrangler)

    def test_gemini_lite_is_standard_and_flash_38_is_advanced(self):
        self.assertIn('gemini: "gemini-3.5-flash-lite"', self.mothership)
        self.assertIn('gemini: "gemini-3.8-flash"', self.mothership)
        self.assertNotIn('gemini: "gemini-4-hydrogen"', self.mothership)

    def test_admin_displays_both_gemini_execution_channels(self):
        admin = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('STANDARD: "+(i.gemini?.fast_model||"gemini-3.5-flash-lite")', admin)
        self.assertIn('ADVANCED: "+(i.gemini?.complex_model||"gemini-3.8-flash")', admin)

    def test_agent_cards_display_effective_fallback_provider_and_model(self):
        self.assertIn("effective_provider:effectiveProvider", self.worker)
        self.assertIn("effective_model_channel:executionChannel", self.worker)
        self.assertIn("effective_model:effectiveModel||preferredModel||agent.model_id", self.worker)
        self.assertIn("effective_model_ready:Boolean(effectiveProvider)", self.worker)
        self.assertIn("providerFallbackOrder(provider).find", self.worker)
        admin = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('a.effective_provider||"nenhum"', admin)
        self.assertIn('a.effective_model_channel||"standard"', admin)
        self.assertIn("a.effective_model||a.model_id", admin)
        self.assertNotIn('esc(a.model_id||"gemini-3.8-flash")', admin)

    def test_provider_fallback_order_is_shared_by_runtime_and_admin(self):
        self.assertIn("export function providerFallbackOrder(requested)", self.mothership)
        self.assertIn("const fallbackOrder=providerFallbackOrder(requested);", self.worker)

    def test_worker_javascript_syntax(self):
        result = subprocess.run(
            ["node", "--check", str(WORKER)],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main()
