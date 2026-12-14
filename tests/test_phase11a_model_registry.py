import pathlib
import subprocess
import unittest


ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKER = ROOT / "worker" / "index.js"
WRANGLER = ROOT / "wrangler.toml"


class Phase11AModelRegistryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.worker = WORKER.read_text(encoding="utf-8")
        cls.wrangler = WRANGLER.read_text(encoding="utf-8")

    def test_registry_contains_only_existing_providers(self):
        for provider in ('gemini', 'groq', 'workers_ai'):
            self.assertIn(provider + ':Object.freeze(', self.worker)

    def test_free_quota_confirmation_is_required_for_routing(self):
        mothership = (ROOT / "worker" / "mothership.js").read_text(encoding="utf-8")
        self.assertIn('env[flags[0]] !== "true" || env[flags[1]] !== "free"', mothership)
        self.assertIn('WORKERS_AI_PLAN_FREE_CONFIRMED !== "true"', mothership)
        self.assertIn('modelFreeQuotaIsConfirmed(env, provider, channel, model)', mothership)
        for flag in (
            "GEMINI_FREE_QUOTA_CONFIRMED",
            "GROQ_FREE_QUOTA_CONFIRMED",
            "WORKERS_AI_FREE_QUOTA_CONFIRMED",
        ):
            self.assertIn(flag + ' = "false"', self.wrangler)

    def test_fallback_is_limited_to_eligible_configured_providers(self):
        self.assertIn('const available=configuredModelProviders(env,channel);', self.worker)
        self.assertIn('...fallbackOrder.filter(candidate=>available.includes(candidate))', self.worker)
        self.assertIn('if(!order.length)throw new Error("AI_NO_FREE_QUOTA_CONFIRMED_PROVIDER");', self.worker)

    def test_model_registry_is_exposed_without_secrets(self):
        self.assertIn('model_registry:getModelRegistrySnapshot(env)', self.worker)
        self.assertIn('free_quota_status:freeOnly?"provider_policy_confirmed_model_quota_pending":"blocked_or_unverified"', self.worker)
        self.assertNotIn('GEMINI_API_KEY:', self.worker)
        self.assertNotIn('GROQ_API_KEY:', self.worker)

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
