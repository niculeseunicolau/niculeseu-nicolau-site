import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")
SCHEMA = json.loads((ROOT / "schemas" / "editorial-package-content.schema.json").read_text(encoding="utf-8"))


class Phase13EditorialWorkflowTests(unittest.TestCase):
    def test_editorial_schema_requires_complete_production_fields(self):
        self.assertEqual(
            SCHEMA["required"],
            ["hook", "script", "seo_caption", "image_prompt", "video_prompt", "visual_search_keywords"],
        )
        self.assertFalse(SCHEMA["additionalProperties"])
        self.assertIn("ab_variants", SCHEMA["properties"])
        self.assertIn("hashtags", SCHEMA["properties"])
        self.assertEqual(SCHEMA["properties"]["visual_search_keywords"]["minItems"], 3)
        self.assertEqual(SCHEMA["properties"]["visual_search_keywords"]["maxItems"], 3)

    def test_worker_validates_channel_and_paid_traffic_variants(self):
        self.assertIn('new Set(["youtube","instagram","tiktok","facebook","pinterest","paid_traffic"])', WORKER)
        self.assertIn('channel==="paid_traffic"&&(!content.ad_copy||!content.ad_angle||!content.audience||content.ab_variants.length<2)', WORKER)
        self.assertIn("sourceReferences=sourceInput.map", WORKER)
        self.assertIn("expected_updated_at", WORKER)
        self.assertIn("Data planeada obrigatória em formato ISO com fuso horário de Luanda.", WORKER)

    def test_editorial_routes_have_read_write_and_founder_approval_permissions(self):
        self.assertIn('return "editorial_packages.read"', WORKER)
        self.assertIn('return "editorial_packages.write"', WORKER)
        self.assertIn('return "editorial_packages.approve"', WORKER)
        self.assertIn('if(session.role!=="founder")return json({error:"Only Founder may approve editorial packages."},403)', WORKER)
        self.assertIn('status!=="awaiting_approval"', WORKER)

    def test_internal_approval_does_not_publish_or_enable_billing(self):
        self.assertIn("external_publish:false,billing_enabled:false", WORKER)
        self.assertNotRegex(WORKER, r"/api/admin/editorial-packages/[^\n]*publish")
        self.assertIn("approval_id=NULL,approved_by=NULL,approved_at=NULL", WORKER)

    def test_admin_supports_channel_specific_content_and_manual_platform_handoff(self):
        for marker in [
            'id="editorialChannel"',
            'id="editorialScheduledFor"',
            'id="editorialHook"',
            'id="editorialScript"',
            'id="editorialCaption"',
            'id="editorialHashtags"',
            'id="editorialImagePrompt"',
            'id="editorialVideoPrompt"',
            'id="editorialAB"',
            "Aprovar pacote",
            "Meta Business Suite",
            "TikTok Studio",
            "Nenhuma campanha, cobrança",
        ]:
            self.assertIn(marker, ADMIN)

    def test_founder_truth_and_viral_playbook_cover_existing_roles(self):
        truth = (ROOT / ".agents" / "knowledge" / "pechoty-operational-truth.md").read_text(encoding="utf-8")
        rules = (ROOT / ".agents" / "AGENTS.md").read_text(encoding="utf-8")
        marketing = (ROOT / ".agents" / "agents" / "pechoty-marketing.md").read_text(encoding="utf-8")
        creator = (ROOT / ".agents" / "agents" / "pechoty-creator.md").read_text(encoding="utf-8")
        producer = (ROOT / ".agents" / "agents" / "pechoty-producer.md").read_text(encoding="utf-8")
        skill = (ROOT / ".agents" / "skills" / "viral-content-production" / "SKILL.md").read_text(encoding="utf-8")
        for source in [truth, rules, marketing, creator, producer, skill]:
            self.assertIn("Informação não confirmada na base oficial; encaminhando para validação.", source)
        for source in [rules, marketing, creator, producer, skill]:
            self.assertIn("needs_human_review", source)
        self.assertIn("Fundador (PCA)", truth)
        self.assertIn("YouTube, Instagram, TikTok, Facebook e Pinterest", truth)
        self.assertIn("0–3s", rules)
        self.assertIn("0–3 seconds", producer)
        self.assertIn("three visual-search keywords", producer)
        self.assertIn("problem→solution→evidence", skill)
        self.assertIn("name: pechoty-producer", producer)
        self.assertNotIn("TAVILY_API_KEY", rules + marketing + creator + producer + skill)
        self.assertNotIn("run_command", marketing + creator + producer)

    def test_antigravity_custom_agents_are_existing_roles_not_new_os_agents(self):
        marketing = (ROOT / ".agents" / "agents" / "pechoty-marketing.md").read_text(encoding="utf-8")
        creator = (ROOT / ".agents" / "agents" / "pechoty-creator.md").read_text(encoding="utf-8")
        rules = (ROOT / ".agents" / "AGENTS.md").read_text(encoding="utf-8")
        self.assertIn("name: pechoty-marketing", marketing)
        self.assertIn("name: pechoty-creator", creator)
        self.assertIn("existing Pechoty OS agent", marketing)
        self.assertIn("existing Pechoty OS agent", creator)
        self.assertIn("deny-by-default", rules)
        self.assertIn("Never publish", marketing)
        self.assertIn("Never publish", creator)
        self.assertNotIn("TAVILY_API_KEY", marketing + creator + rules)
        self.assertNotIn("run_command", marketing + creator)


if __name__ == "__main__":
    unittest.main()
