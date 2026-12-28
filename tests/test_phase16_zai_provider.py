import pathlib
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKER = ROOT / "worker" / "index.js"
MOTHERSHIP = ROOT / "worker" / "mothership.js"
USAGE = ROOT / "worker" / "usage.js"
WRANGLER = ROOT / "wrangler.toml"
MIGRATION = ROOT / "migrations" / "0023_provider_usage_daily_telemetry.sql"


class Phase16ZaiProviderTests(unittest.TestCase):
    def test_model_registry_uses_direct_zai_not_cloudflare_workers_ai_alias(self):
        worker = WORKER.read_text(encoding="utf-8")
        mother = MOTHERSHIP.read_text(encoding="utf-8")
        wrangler = WRANGLER.read_text(encoding="utf-8")
        self.assertIn('zai:Object.freeze({credential:"ZAI_API_KEY"', worker)
        self.assertIn('zai: "glm-4.7-flash"', mother)
        self.assertIn('zai: "glm-4.5-flash"', mother)
        self.assertIn('ZAI_VISION_MODEL = "glm-4.6v-flash"', wrangler)
        self.assertIn('ZAI_MODEL_GLM_47_FLASH_FREE_CONFIRMED = "false"', wrangler)
        self.assertIn('ZAI_MODEL_GLM_45_FLASH_FREE_CONFIRMED = "false"', wrangler)
        self.assertIn('ZAI_FREE_TIER_DATA_POLICY_ACCEPTED = "false"', wrangler)

    def test_zai_requests_use_bearer_secret_and_official_api_endpoint(self):
        worker = WORKER.read_text(encoding="utf-8")
        self.assertIn('https://api.z.ai/api/paas/v4/chat/completions', worker)
        self.assertIn('"Authorization":"Bearer "+env.ZAI_API_KEY', worker)
        self.assertNotIn('api.z.ai/api/paas/v4/chat/completions?key=', worker)
        self.assertIn('provider==="zai"&&!env.ZAI_API_KEY', worker)

    def test_free_only_model_quota_gates_fail_closed(self):
        mother = MOTHERSHIP.read_text(encoding="utf-8")
        self.assertIn('zai: ["ZAI_FREE_QUOTA_CONFIRMED", "ZAI_BILLING_MODE"]', mother)
        self.assertIn('"glm-4.7-flash": "ZAI_MODEL_GLM_47_FLASH_FREE_CONFIRMED"', mother)
        self.assertIn('"glm-4.5-flash": "ZAI_MODEL_GLM_45_FLASH_FREE_CONFIRMED"', mother)
        script = r"""
import {
  modelAllowedForChannel,
  modelFreeQuotaIsConfirmed,
  providerBillingIsFree,
  providerCredentialIsPresent,
  eligibleProviders,
  CHANNEL_POLICIES
} from "./worker/mothership.js";
const assert=(condition,message)=>{if(!condition)throw new Error(message)};
const env={ZAI_API_KEY:"present",ZAI_FREE_QUOTA_CONFIRMED:"true",ZAI_BILLING_MODE:"free",ZAI_PAID_OVERAGE_DISABLED:"true"};
assert(providerCredentialIsPresent(env,"zai"),"Z.AI secret must be recognized");
assert(providerBillingIsFree(env,"zai"),"Z.AI free pricing policy must be recognized");
assert(CHANNEL_POLICIES.standard.models.zai==="glm-4.7-flash","standard model mismatch");
assert(CHANNEL_POLICIES.advanced.models.zai==="glm-4.5-flash","advanced model mismatch");
assert(modelAllowedForChannel("standard","zai","glm-4.7-flash"),"standard model blocked");
assert(modelAllowedForChannel("advanced","zai","glm-4.5-flash"),"advanced model blocked");
assert(!modelFreeQuotaIsConfirmed(env,"zai","standard","glm-4.7-flash"),"model quota must stay disabled by default");
const modelEnabled={...env,ZAI_MODEL_GLM_47_FLASH_FREE_CONFIRMED:"true"};
assert(modelFreeQuotaIsConfirmed(modelEnabled,"zai","standard","glm-4.7-flash"),"exact model quota flag should enable model");
assert(eligibleProviders(modelEnabled,"standard",{zai:{}},()=> "glm-4.7-flash").length===0,"model quota alone must not bypass data-policy acceptance");
const enabled={...modelEnabled,ZAI_FREE_TIER_DATA_POLICY_ACCEPTED:"true"};
assert(!modelFreeQuotaIsConfirmed(enabled,"zai","advanced","glm-4.5-flash"),"enabling standard model must not enable advanced");
assert(!providerBillingIsFree({...env,ZAI_BILLING_MODE:"unknown"},"zai"),"unknown billing must fail closed");
assert(eligibleProviders(env,"standard",{zai:{}},()=> "glm-4.7-flash").length===0,"model quota gate must block routing");
assert(eligibleProviders(enabled,"standard",{zai:{}},()=> "glm-4.7-flash").includes("zai"),"fully confirmed model should route");
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-"],
            input=script,
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_usage_and_migration_support_zai_without_prompt_retention(self):
        usage = USAGE.read_text(encoding="utf-8")
        migration = MIGRATION.read_text(encoding="utf-8")
        self.assertIn('key==="zai"', usage)
        self.assertIn("('gemini','groq','zai','workers_ai')", migration)
        self.assertNotIn("prompt_text", migration)
        self.assertNotIn("api_key", migration)

    def test_worker_javascript_syntax(self):
        for path in (WORKER, MOTHERSHIP, USAGE):
            result = subprocess.run(
                ["node", "--check", str(path)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(result.returncode, 0, f"{path.name}: {result.stderr}")


if __name__ == "__main__":
    unittest.main()
