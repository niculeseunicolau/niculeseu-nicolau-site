from pathlib import Path
import re
import sqlite3
import unittest

ROOT = Path(__file__).resolve().parents[1]


class CrmLeadDedupeSqlTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        source = (ROOT / "worker/crm-leads.js").read_text(encoding="utf-8")
        cls.insert_sql = re.search(r"INSERT_LEAD_IF_NO_ACTIVE_MATCH_SQL = `([\s\S]*?)`;", source).group(1)
        cls.find_sql = re.search(r"FIND_ACTIVE_LEAD_MATCH_SQL = `([\s\S]*?)`;", source).group(1)
        cls.notice_sql = re.search(r"RECORD_LEAD_PRIVACY_NOTICE_SQL = `([\s\S]*?)`;", source).group(1)

    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("""CREATE TABLE leads (
            id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL,company TEXT,
            service TEXT NOT NULL,message TEXT NOT NULL,locale TEXT NOT NULL DEFAULT 'pt',
            status TEXT NOT NULL DEFAULT 'new',source TEXT NOT NULL DEFAULT 'website',
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
            retention_until TEXT,utm_source TEXT,utm_medium TEXT,utm_campaign TEXT,
            utm_content TEXT,utm_term TEXT,landing_path TEXT,
            consent_status TEXT NOT NULL DEFAULT 'unknown',privacy_notice_version TEXT,
            privacy_notice_accepted_at TEXT
        )""")

    def tearDown(self):
        self.db.close()

    def values(self, lead_id, email, service, consent="unknown", source="website", version=None, notice_accepted=False):
        accepted = 1 if notice_accepted else 0
        return (lead_id, "Cliente", email, None, service, "Pedido de informação", "pt", source,
                None, None, None, None, None, None, consent, accepted, version if accepted else None,
                accepted, email, service)

    def test_same_email_and_service_reuses_active_record_case_insensitively(self):
        first = self.db.execute(self.insert_sql, self.values("lead-1", "Cliente@Exemplo.com", "Produção", version="privacy-v2", notice_accepted=True))
        self.assertEqual(first.rowcount, 1)
        second = self.db.execute(self.insert_sql, self.values("lead-2", " cliente@exemplo.com ", "produção", "unknown"))
        self.assertEqual(second.rowcount, 0)
        existing = self.db.execute(self.find_sql, (" cliente@exemplo.com ", "produção")).fetchone()
        self.assertEqual(existing[0], "lead-1")
        row = self.db.execute("SELECT consent_status,privacy_notice_version,privacy_notice_accepted_at FROM leads WHERE id='lead-1'").fetchone()
        self.assertEqual(row[0:2], ("unknown", "privacy-v2"))
        self.assertIsNotNone(row[2])

    def test_different_service_can_create_a_separate_lead(self):
        self.db.execute(self.insert_sql, self.values("lead-1", "cliente@example.com", "Produção"))
        result = self.db.execute(self.insert_sql, self.values("lead-2", "cliente@example.com", "Marketing"))
        self.assertEqual(result.rowcount, 1)

    def test_expired_retention_allows_a_new_submission(self):
        self.db.execute(self.insert_sql, self.values("lead-1", "cliente@example.com", "Produção"))
        self.db.execute("UPDATE leads SET retention_until=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day') WHERE id='lead-1'")
        result = self.db.execute(self.insert_sql, self.values("lead-2", "cliente@example.com", "Produção"))
        self.assertEqual(result.rowcount, 1)

    def test_privacy_notice_acknowledgement_updates_only_notice_metadata_on_existing_agent_lead(self):
        self.db.execute(self.insert_sql, self.values("lead-agent", "cliente@example.com", "Produção", source="agent"))
        self.db.execute(self.notice_sql, ("privacy-v2", "lead-agent"))
        consent = self.db.execute("SELECT consent_status,privacy_notice_version,privacy_notice_accepted_at FROM leads WHERE id='lead-agent'").fetchone()
        self.assertEqual(consent[0:2], ("unknown", "privacy-v2"))
        self.assertIsNotNone(consent[2])

    def test_notice_acknowledgement_never_overwrites_existing_withdrawal(self):
        self.db.execute(self.insert_sql, self.values("lead-withdrawn", "withdrawn@example.com", "Produção"))
        self.db.execute("UPDATE leads SET consent_status='withdrawn' WHERE id='lead-withdrawn'")
        self.db.execute(self.notice_sql, ("privacy-v3", "lead-withdrawn"))
        consent = self.db.execute("SELECT consent_status,privacy_notice_version FROM leads WHERE id='lead-withdrawn'").fetchone()
        self.assertEqual(consent, ("withdrawn", "privacy-v3"))

    def test_agent_created_lead_does_not_claim_customer_consent(self):
        self.db.execute(self.insert_sql, self.values("lead-agent", "cliente@example.com", "Produção", source="agent"))
        consent = self.db.execute("SELECT consent_status,privacy_notice_accepted_at FROM leads WHERE id='lead-agent'").fetchone()
        self.assertEqual(consent, ("unknown", None))


if __name__ == "__main__":
    unittest.main()
