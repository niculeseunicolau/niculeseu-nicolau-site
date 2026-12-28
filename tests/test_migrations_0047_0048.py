from pathlib import Path
import sqlite3
import unittest

ROOT = Path(__file__).resolve().parents[1]
MIG_0047 = ROOT / "migrations" / "0047_reconcile_disabled_tool_grants.sql"
MIG_0048 = ROOT / "migrations" / "0048_enterprise_crm.sql"
DOWN_0047 = ROOT / "migrations" / "rollbacks" / "0047_reconcile_disabled_tool_grants.down.sql"
DOWN_0048 = ROOT / "migrations" / "rollbacks" / "0048_enterprise_crm.down.sql"


class Migrations0047And0048Tests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript("""
        CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT NOT NULL);
        CREATE TABLE agents(id TEXT PRIMARY KEY, code TEXT UNIQUE, status TEXT NOT NULL DEFAULT 'active');
        INSERT INTO agents(id, code) VALUES('a-creator','CREATOR'),('a-marketing','MARKETING'),('a-producer','PRODUCER'),('a-sales','SALES');
        CREATE TABLE agent_tool_catalog(
          tool_key TEXT PRIMARY KEY, category TEXT NOT NULL, description TEXT NOT NULL,
          input_schema_json TEXT NOT NULL DEFAULT '{}',
          risk_level TEXT NOT NULL, requires_human_approval INTEGER NOT NULL DEFAULT 1,
          enabled INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        );
        INSERT INTO agent_tool_catalog(tool_key,category,description,risk_level,requires_human_approval,enabled) VALUES
          ('image.generate','media','disabled image tool','medium',0,1),
          ('booking.confirm','booking','disabled booking','high',1,1),
          ('booking.request.create','booking','disabled booking request','medium',1,0),
          ('payment.execute','finance','disabled payment','critical',1,0),
          ('messaging.send','comms','disabled messaging','high',1,0),
          ('crm.lead.read','crm','enabled lead read','low',0,1);
        CREATE TABLE agent_tool_permissions(
          agent_id TEXT NOT NULL REFERENCES agents(id), tool_key TEXT NOT NULL,
          permission TEXT NOT NULL DEFAULT 'deny', enabled INTEGER NOT NULL DEFAULT 0,
          scope_json TEXT NOT NULL DEFAULT '{}', granted_by TEXT,
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          PRIMARY KEY(agent_id, tool_key)
        );
        INSERT INTO agent_tool_permissions(agent_id,tool_key,permission,enabled) VALUES
          ('a-creator','image.generate','allow',1),
          ('a-marketing','image.generate','allow',1),
          ('a-producer','image.generate','allow',1),
          ('a-sales','crm.lead.read','allow',1);
        CREATE TABLE leads(
          id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL,
          company TEXT, service TEXT NOT NULL, message TEXT NOT NULL,
          locale TEXT NOT NULL DEFAULT 'pt', status TEXT NOT NULL DEFAULT 'new',
          source TEXT NOT NULL DEFAULT 'website',
          retention_until TEXT, consent_status TEXT NOT NULL DEFAULT 'unknown',
          privacy_notice_version TEXT, privacy_notice_accepted_at TEXT,
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        );
        INSERT INTO leads(id,name,email,company,service,message) VALUES
          ('00000000-0000-4000-8000-000000000001','Cliente Teste','teste@example.invalid','Empresa Teste','crm_qualificacao_leads','Necessidade de teste para validar preservacao de historico.');
        CREATE TABLE client_workspaces(id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active');
        INSERT INTO client_workspaces(id,name) VALUES('11111111-1111-4111-8111-111111111111','Workspace Teste');
        """)

    def tearDown(self):
        self.db.close()

    def test_0047_reconciles_disabled_tool_grants_and_preserves_enabled_tools(self):
        sql = MIG_0047.read_text(encoding="utf-8")
        self.db.executescript(sql)
        # Re-apply for idempotency
        self.db.executescript(sql)

        disabled_catalog = dict(self.db.execute(
            "SELECT tool_key, enabled FROM agent_tool_catalog"
        ).fetchall())
        for key in ("image.generate", "booking.confirm", "booking.request.create", "payment.execute", "messaging.send"):
            self.assertEqual(disabled_catalog[key], 0, f"{key} must be disabled")
        self.assertEqual(disabled_catalog["crm.lead.read"], 1)

        img_perms = self.db.execute(
            "SELECT permission, enabled FROM agent_tool_permissions WHERE tool_key='image.generate'"
        ).fetchall()
        self.assertEqual(len(img_perms), 3)  # History rows preserved
        for perm, enabled in img_perms:
            self.assertEqual((perm, enabled), ("deny", 0))

        # Unrelated active grant remains untouched
        lead_perm = self.db.execute(
            "SELECT permission, enabled FROM agent_tool_permissions WHERE tool_key='crm.lead.read' AND agent_id='a-sales'"
        ).fetchone()
        self.assertEqual(lead_perm, ("allow", 1))

    def test_0048_is_additive_idempotent_and_seeds_no_invented_prices(self):
        sql = MIG_0048.read_text(encoding="utf-8")
        self.db.executescript(sql)
        self.db.executescript(sql)

        # Existing data untouched
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM leads").fetchone()[0], 1)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM client_workspaces").fetchone()[0], 1)

        # All 8 CRM tables exist
        tables = {row[0] for row in self.db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        for expected in (
            "crm_accounts", "crm_contacts", "crm_consent_events", "crm_services",
            "crm_opportunities", "crm_activities", "crm_proposals",
            "crm_post_sale_records"
        ):
            self.assertIn(expected, tables)

        # Zero invented prices/costs/margins/SLAs on seeded offers
        offers = self.db.execute(
            "SELECT code, approved_price_minor, estimated_cost_minor, estimated_margin_bps, estimated_delivery_days, price_status FROM crm_services"
        ).fetchall()
        self.assertEqual(len(offers), 3)
        for code, price, cost, margin, days, status in offers:
            self.assertIsNone(price, f"{code} must not invent price")
            self.assertIsNone(cost, f"{code} must not invent cost")
            self.assertIsNone(margin, f"{code} must not invent margin")
            self.assertIsNone(days, f"{code} must not invent SLA")
            self.assertEqual(status, "pending_founder_approval")

        trigger_names = {r[0] for r in self.db.execute("SELECT name FROM sqlite_master WHERE type='trigger'")}
        self.assertIn("trg_crm_consent_events_no_update", trigger_names)
        self.assertIn("trg_crm_consent_events_no_delete", trigger_names)
        self.db.execute(
            """INSERT INTO crm_consent_events(id,subject_type,subject_id,purpose,channel,status,notice_version,occurred_at,source,evidence,recorded_by)
               VALUES('consent-immutable','contact','synthetic-contact','CRM follow-up','email','granted','v1','2026-12-28T10:00:00Z','test','synthetic evidence','test')"""
        )
        with self.assertRaisesRegex(sqlite3.IntegrityError, "CRM_CONSENT_EVENTS_APPEND_ONLY"):
            self.db.execute("UPDATE crm_consent_events SET evidence='tampered' WHERE id='consent-immutable'")
        with self.assertRaisesRegex(sqlite3.IntegrityError, "CRM_CONSENT_EVENTS_APPEND_ONLY"):
            self.db.execute("DELETE FROM crm_consent_events WHERE id='consent-immutable'")

    def test_0048_enforces_unique_lead_opportunity_conversion_and_contact_email_per_account(self):
        self.db.executescript(MIG_0048.read_text(encoding="utf-8"))
        self.db.execute("INSERT INTO crm_accounts(id,name,normalized_name,created_by) VALUES('acc-1','Empresa','empresa','founder')")
        self.db.execute("INSERT INTO crm_contacts(id,account_id,full_name,email,normalized_email,created_by) VALUES('cnt-1','acc-1','Ana','a@b.ao','a@b.ao','founder')")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO crm_contacts(id,account_id,full_name,email,normalized_email,created_by) VALUES('cnt-2','acc-1','Ana 2','a@b.ao','a@b.ao','founder')")
        self.db.execute("INSERT INTO crm_opportunities(id,account_id,lead_id,title,created_by) VALUES('opp-1','acc-1','00000000-0000-4000-8000-000000000001','Opp 1','founder')")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO crm_opportunities(id,account_id,lead_id,title,created_by) VALUES('opp-2','acc-1','00000000-0000-4000-8000-000000000001','Opp 2','founder')")

    def test_rollbacks_remove_new_tables_without_touching_legacy_data(self):
        self.db.executescript(MIG_0047.read_text(encoding="utf-8"))
        self.db.executescript(MIG_0048.read_text(encoding="utf-8"))
        self.db.executescript(DOWN_0048.read_text(encoding="utf-8"))
        self.db.executescript(DOWN_0047.read_text(encoding="utf-8"))

        tables = {row[0] for row in self.db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        self.assertNotIn("crm_accounts", tables)
        self.assertNotIn("crm_contacts", tables)
        self.assertNotIn("crm_consent_events", tables)
        self.assertNotIn("crm_opportunities", tables)
        self.assertIn("leads", tables)
        self.assertIn("client_workspaces", tables)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM leads").fetchone()[0], 1)
        # Rollback 0047 must NOT re-enable image.generate
        self.assertEqual(
            self.db.execute("SELECT enabled FROM agent_tool_catalog WHERE tool_key='image.generate'").fetchone()[0],
            0
        )


if __name__ == "__main__":
    unittest.main()
