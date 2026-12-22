import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SQL = (Path(__file__).resolve().parents[1] / "migrations" / "0030_specialist_agents_and_workflows.sql").read_text(encoding="utf-8")

class SpecialistMigrationTests(unittest.TestCase):
    def test_reuses_existing_agents(self):
        self.assertIn("WHERE code IN ('ANALYST','COMMUNITY','CREATOR','OPERATIONS','RESEARCH','SALES')", SQL)
        self.assertNotIn("INSERT INTO agents", SQL)
        self.assertNotIn("DELETE FROM agents", SQL)
    def test_specialist_mapping_uses_existing_schema_status(self):
        self.assertNotIn("mapping_status='specialist_mapped'", SQL)
        self.assertIn("mapping_status='legacy_mapped'", SQL)

    def test_independent_verifier_is_disabled_until_provider_billing_is_verified(self):
        wrangler = (ROOT / "wrangler.toml").read_text(encoding="utf-8")
        normal, preview = wrangler.split("[previews.vars]", 1)
        self.assertIn('INDEPENDENT_VERIFIER_ENABLED = "false"', normal)
        self.assertIn('INDEPENDENT_VERIFIER_DAILY_LIMIT = "0"', normal)
        self.assertIn('INDEPENDENT_VERIFIER_ENABLED = "false"', preview)
        self.assertIn('INDEPENDENT_VERIFIER_DAILY_LIMIT = "0"', preview)

    def test_provider_retirement_uses_supported_status(self):
        self.assertIn("status='disabled'", SQL)
        self.assertNotIn("status='retired'", SQL)

    def test_four_workflows_exist(self):
        for key in ("idea_to_copy","legal_review","financial_review","customer_negotiation"):
            self.assertIn("'" + key + "'", SQL)
    def test_no_external_message_or_payment_grants(self):
        self.assertIn('"read_only":true', SQL)
        self.assertNotIn("messaging.send','allow',1", SQL)
        self.assertNotIn("payment.execute','allow',1", SQL)

if __name__ == "__main__":
    unittest.main()
