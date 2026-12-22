from pathlib import Path
import sqlite3
import unittest

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = [
    ROOT / "migrations" / "0043_audio_synthesis_catalog_reconciliation.sql",
    ROOT / "migrations" / "0044_whatsapp_inbound_webhook.sql",
    ROOT / "migrations" / "0045_b2_storage_write_lock.sql",
    ROOT / "migrations" / "0046_founder_advisor_manual_only.sql",
]


class Phase43To46MigrationIntegrityTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.executescript("""
        CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY,checksum TEXT,description TEXT NOT NULL);
        CREATE TABLE agents(id TEXT PRIMARY KEY,code TEXT UNIQUE,status TEXT NOT NULL DEFAULT 'active');
        INSERT INTO agents(id,code) VALUES('mother','MOTHER'),('producer','PRODUCER'),('scout','SCOUT'),('advisor','FOUNDER_ADVISOR');
        CREATE TABLE agent_tool_catalog(
          tool_key TEXT PRIMARY KEY,category TEXT NOT NULL,description TEXT NOT NULL,
          input_schema_json TEXT NOT NULL DEFAULT '{}',
          risk_level TEXT NOT NULL CHECK(risk_level IN ('low','medium','high','critical')),
          requires_human_approval INTEGER NOT NULL DEFAULT 1 CHECK(requires_human_approval IN (0,1)),
          enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        );
        INSERT INTO agent_tool_catalog(tool_key,category,description,risk_level,requires_human_approval,enabled)
        VALUES('audio.synthesize','media','legacy description','medium',1,0);
        CREATE TABLE agent_tool_permissions(
          agent_id TEXT NOT NULL REFERENCES agents(id),tool_key TEXT NOT NULL,
          permission TEXT NOT NULL DEFAULT 'deny' CHECK(permission IN ('allow','deny')),
          enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),scope_json TEXT NOT NULL DEFAULT '{}',
          granted_by TEXT,created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          PRIMARY KEY(agent_id,tool_key)
        );
        INSERT INTO agent_tool_permissions(agent_id,tool_key,permission,enabled)
        VALUES('producer','audio.synthesize','deny',0),('mother','audio.synthesize','allow',1),('scout','audio.synthesize','allow',1);
        CREATE TABLE client_workspaces(id TEXT PRIMARY KEY);
        INSERT INTO client_workspaces VALUES('workspace-1'),('workspace-2');
        CREATE TABLE customer_conversations(
          id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL REFERENCES client_workspaces(id),
          channel TEXT NOT NULL,external_thread_id TEXT
        );
        INSERT INTO customer_conversations VALUES('conversation-1','workspace-1','whatsapp','thread-1');
        CREATE TABLE agent_automation_schedules(
          schedule_key TEXT PRIMARY KEY,title TEXT NOT NULL,agent_code TEXT NOT NULL,
          frequency TEXT NOT NULL,local_time TEXT NOT NULL,timezone TEXT NOT NULL DEFAULT 'Africa/Luanda',
          enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        );
        INSERT INTO agent_automation_schedules(schedule_key,title,agent_code,frequency,local_time,enabled)
        VALUES('daily_founder_briefing','Founder briefing','FOUNDER_ADVISOR','daily','08:00',1),
              ('daily_mother','Company opening','MOTHER','daily','08:00',1);
        """)

    def tearDown(self):
        self.db.close()

    def apply_all(self):
        for path in MIGRATIONS:
            self.db.executescript(path.read_text(encoding="utf-8"))

    def test_forward_migrations_apply_and_reapply_without_losing_operational_rows(self):
        self.apply_all()
        self.apply_all()
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM agents").fetchone()[0], 4)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM customer_conversations").fetchone()[0], 1)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM agent_automation_schedules").fetchone()[0], 2)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM d1_migrations WHERE migration_id LIKE '004%' ").fetchone()[0], 4)

    def test_audio_synthesis_catalog_is_producer_only_and_uses_final_schema(self):
        self.apply_all()
        catalog = self.db.execute("SELECT enabled,risk_level,requires_human_approval,input_schema_json FROM agent_tool_catalog WHERE tool_key='audio.synthesize'").fetchone()
        self.assertEqual(catalog[0:3], (1, "low", 0))
        self.assertIn('"additionalProperties":false', catalog[3])
        permissions = dict(self.db.execute("SELECT a.code,p.enabled FROM agent_tool_permissions p JOIN agents a ON a.id=p.agent_id WHERE p.tool_key='audio.synthesize'"))
        self.assertEqual(permissions, {"PRODUCER": 1, "MOTHER": 0, "SCOUT": 0})

    def test_whatsapp_thread_index_is_unique_and_partial(self):
        self.apply_all()
        indexes = {row[1]: row[4] for row in self.db.execute("PRAGMA index_list('customer_conversations')")}
        self.assertIn("idx_customer_whatsapp_external_thread", indexes)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO customer_conversations VALUES('conversation-2','workspace-1','whatsapp','thread-1')")
        self.db.execute("INSERT INTO customer_conversations VALUES('conversation-3','workspace-1','webchat','thread-1')")
        self.db.execute("INSERT INTO customer_conversations VALUES('conversation-4','workspace-1','whatsapp',NULL)")
        self.db.execute("INSERT INTO customer_conversations VALUES('conversation-5','workspace-2','whatsapp','thread-1')")

    def test_b2_global_lease_is_unique_and_has_expiry_index(self):
        self.apply_all()
        indexes = {row[1] for row in self.db.execute("PRAGMA index_list('b2_storage_write_locks')")}
        self.assertIn("idx_b2_storage_write_locks_expiry", indexes)
        first = self.db.execute("INSERT OR IGNORE INTO b2_storage_write_locks(lock_key,token,owner_id,expires_at) VALUES('global','token-a','founder','2099-01-01T00:00:00Z')")
        second = self.db.execute("INSERT OR IGNORE INTO b2_storage_write_locks(lock_key,token,owner_id,expires_at) VALUES('global','token-b','founder','2099-01-01T00:00:00Z')")
        self.assertEqual(first.rowcount, 1)
        self.assertEqual(second.rowcount, 0)

    def test_founder_advisor_schedule_is_disabled_without_deleting_history(self):
        self.apply_all()
        schedules = dict(self.db.execute("SELECT agent_code,enabled FROM agent_automation_schedules"))
        self.assertEqual(schedules, {"FOUNDER_ADVISOR": 0, "MOTHER": 1})


if __name__ == "__main__":
    unittest.main()
