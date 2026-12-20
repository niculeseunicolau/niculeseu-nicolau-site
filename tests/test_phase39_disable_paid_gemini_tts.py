import pathlib
import sqlite3
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0039_disable_paid_gemini_tts.sql"


class Phase39DisablePaidGeminiTTSTests(unittest.TestCase):
    def test_migration_disables_tool_and_revokes_grants_without_deleting_history(self):
        db = sqlite3.connect(":memory:")
        db.executescript("""
        CREATE TABLE agents(id TEXT PRIMARY KEY, code TEXT NOT NULL);
        CREATE TABLE agent_tool_catalog(
          tool_key TEXT PRIMARY KEY, category TEXT NOT NULL, description TEXT NOT NULL,
          input_schema_json TEXT NOT NULL, risk_level TEXT NOT NULL,
          requires_human_approval INTEGER NOT NULL, enabled INTEGER NOT NULL,
          updated_at TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE agent_tool_permissions(
          agent_id TEXT NOT NULL, tool_key TEXT NOT NULL, permission TEXT NOT NULL,
          enabled INTEGER NOT NULL, updated_at TEXT NOT NULL DEFAULT '',
          UNIQUE(agent_id,tool_key)
        );
        CREATE TABLE d1_migrations(
          migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT NOT NULL
        );
        INSERT INTO agents(id,code) VALUES ('producer','PRODUCER');
        INSERT INTO agent_tool_catalog(
          tool_key,category,description,input_schema_json,risk_level,
          requires_human_approval,enabled
        ) VALUES(
          'audio.synthesize','media','old description','{}','low',0,1
        );
        INSERT INTO agent_tool_permissions(agent_id,tool_key,permission,enabled)
          VALUES('producer','audio.synthesize','allow',1);
        INSERT INTO d1_migrations(migration_id,description)
          VALUES('0038_free_audio_synthesis','old migration');
        """)
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        tool = db.execute(
          "SELECT enabled,description FROM agent_tool_catalog WHERE tool_key='audio.synthesize'"
        ).fetchone()
        self.assertEqual(tool[0], 0)
        self.assertIn("não oferece Free Tier", tool[1])
        permission = db.execute(
          "SELECT enabled FROM agent_tool_permissions WHERE tool_key='audio.synthesize'"
        ).fetchone()
        self.assertEqual(permission[0], 0)
        self.assertEqual(db.execute(
          "SELECT COUNT(*) FROM d1_migrations WHERE migration_id='0038_free_audio_synthesis'"
        ).fetchone()[0], 1)
        self.assertEqual(db.execute(
          "SELECT COUNT(*) FROM d1_migrations WHERE migration_id='0039_disable_paid_gemini_tts'"
        ).fetchone()[0], 1)


if __name__ == "__main__":
    unittest.main()
