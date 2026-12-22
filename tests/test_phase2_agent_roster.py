from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
EXPECTED_BUSINESS_AGENTS = {
    "MOTHER", "SCOUT", "RESEARCH", "ANALYST", "MARKETING", "CREATOR",
    "SALES", "SUPPORT", "COMMUNITY", "PRODUCER", "OPERATIONS", "ADMIN",
}


class Phase2AgentRosterTests(unittest.TestCase):
    def test_exactly_twelve_business_agents_are_seeded_without_duplicates(self):
        seeded = []
        for relative in ("migrations/0002_ai_office.sql", "migrations/0003_operational_intelligence.sql"):
            sql = (ROOT / relative).read_text(encoding="utf-8")
            seeded.extend(re.findall(r"\('agent-[^']+','([A-Z_]+)'", sql))
        self.assertEqual(len(seeded), 12)
        self.assertEqual(set(seeded), EXPECTED_BUSINESS_AGENTS)
        self.assertEqual(len(set(seeded)), len(seeded))

    def test_personal_advisor_is_a_separate_thirteenth_identity(self):
        sql = (ROOT / "migrations/0031_founder_personal_advisor.sql").read_text(encoding="utf-8")
        self.assertIn("'FOUNDER_ADVISOR'", sql)
        self.assertIn("FOUNDER_ADVISOR", (ROOT / "worker/index.js").read_text(encoding="utf-8"))

    def test_phase2_document_maps_skills_to_existing_roster(self):
        document = (ROOT / "docs/operating-model/phase-2-agent-operating-architecture.md").read_text(encoding="utf-8")
        for code in EXPECTED_BUSINESS_AGENTS:
            self.assertIn(f"`{code}`", document)
        self.assertIn("FASE 2 ENCERRADA", document)
        self.assertIn("não identidades adicionais", document)


if __name__ == "__main__":
    unittest.main()
