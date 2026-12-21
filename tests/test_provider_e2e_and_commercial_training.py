import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
CLOUDINARY = (ROOT / "worker" / "cloudinary.js").read_text(encoding="utf-8")
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")
WRANGLER = (ROOT / "wrangler.toml").read_text(encoding="utf-8")
CURRICULUM = (ROOT / "worker" / "commercial-training.js").read_text(encoding="utf-8")


class ProviderE2EAndCommercialTrainingGuardrails(unittest.TestCase):
    def test_cloudinary_queries_live_usage_before_every_private_upload(self):
        self.assertIn('"/usage"', CLOUDINARY)
        self.assertIn('String(usage.plan || "").toLowerCase() !== "free"', CLOUDINARY)
        self.assertIn("CLOUDINARY_FREE_CREDITS_INSUFFICIENT", CLOUDINARY)
        self.assertIn('form.set("type", deliveryType)', CLOUDINARY)
        self.assertIn('const deliveryType = "authenticated"', CLOUDINARY)
        self.assertNotIn("secure_url", CLOUDINARY)

    def test_cloudinary_diagnostic_uses_verified_existing_small_b2_image(self):
        self.assertIn('provider==="cloudinary"', WORKER)
        self.assertIn("kind='image' AND size_bytes<=2097152", WORKER)
        self.assertIn("syncPrivateMediaToCloudinary(env,mediaBucket", WORKER)
        self.assertIn('type:"integration.test_succeeded"', WORKER)
        self.assertIn("Testar sincronização privada", ADMIN)

    def test_workers_ai_uses_real_binding_with_explicit_free_only_gate_and_no_fallback(self):
        self.assertIn('provider==="workers_ai"', WORKER)
        self.assertIn("env.AI.run(model", WORKER)
        self.assertIn("WORKERS_AI_FREE_QUOTA_CONFIRMED", WORKER)
        self.assertIn("WORKERS_AI_BILLING_MODE", WORKER)
        self.assertIn("WORKERS_AI_PAID_OVERAGE_DISABLED", WORKER)
        self.assertIn("fallback:false", WORKER)
        self.assertIn('WORKERS_AI_FREE_QUOTA_CONFIRMED = "false"', WRANGLER)
        self.assertIn('WORKERS_AI_BILLING_MODE = "unknown"', WRANGLER)
        self.assertIn('WORKERS_AI_PAID_OVERAGE_DISABLED = "false"', WRANGLER)
        self.assertIn("Testar env.AI.run()", ADMIN)
        self.assertIn('cards.filter(x=>!["cloudinary","workers_ai"].includes(x[1])||x[2])', ADMIN)

    def test_commercial_curriculum_is_added_to_existing_training_engine(self):
        self.assertIn('from "./commercial-training.js"', WORKER)
        self.assertIn("getCommercialGrowthCurriculum(code)", WORKER)
        self.assertIn("getCommercialGrowthPracticeCase(code)", WORKER)
        self.assertIn("commercial_growth:getCommercialGrowthCurriculum(code)", WORKER)
        self.assertIn("const effectiveCurriculum=getAgentTrainingCurriculum(code)", WORKER)
        self.assertIn("JSON.stringify(effectiveCurriculum)", WORKER)
        self.assertIn("data-training-case-select", ADMIN)
        self.assertIn("JSON.stringify({case_index:caseIndex})", ADMIN)

    def test_personal_adviser_and_company_mothership_have_separate_authority(self):
        self.assertIn('FOUNDER_ADVISOR:', CURRICULUM)
        self.assertIn('MOTHER:', CURRICULUM)
        self.assertIn("não dirige os 12 agentes empresariais", CURRICULUM.lower())
        self.assertIn("não a autoridade final da empresa", CURRICULUM.lower())
        self.assertIn("aprovação específica do Fundador", CURRICULUM)

    def test_all_existing_agent_codes_are_present_without_creating_agent_records(self):
        codes = [
            "ADMIN", "ANALYST", "COMMUNITY", "CREATOR", "FOUNDER_ADVISOR",
            "MARKETING", "MOTHER", "OPERATIONS", "PRODUCER", "RESEARCH",
            "SALES", "SCOUT", "SUPPORT"
        ]
        for code in codes:
            self.assertIn(code + ":", CURRICULUM)
        self.assertNotIn("INSERT INTO agents", CURRICULUM)


if __name__ == "__main__":
    unittest.main()
