import json
import pathlib
import sqlite3
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0040_restore_free_gemini_tts.sql"


class Phase40RestoreFreeGeminiTTSTests(unittest.TestCase):
    def test_migration_restores_only_producer_and_preserves_0039_history(self):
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
        INSERT INTO agents(id,code) VALUES
          ('producer','PRODUCER'),('creator','CREATOR'),('mother','MOTHER');
        INSERT INTO agent_tool_catalog(
          tool_key,category,description,input_schema_json,risk_level,
          requires_human_approval,enabled
        ) VALUES('audio.synthesize','media','disabled','{}','low',0,0);
        INSERT INTO agent_tool_permissions(agent_id,tool_key,permission,enabled)
          VALUES('producer','audio.synthesize','allow',0),
                ('creator','audio.synthesize','allow',1);
        INSERT INTO d1_migrations(migration_id,description)
          VALUES('0039_disable_paid_gemini_tts','previous rollback');
        """)
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        row = db.execute(
          "SELECT description,input_schema_json,risk_level,requires_human_approval,enabled FROM agent_tool_catalog WHERE tool_key='audio.synthesize'"
        ).fetchone()
        self.assertIn("Standard Free Tier", row[0])
        self.assertEqual(json.loads(row[1])["required"], ["text"])
        self.assertEqual(row[2:], ("low", 0, 1))
        grants = dict(db.execute(
          "SELECT a.code,p.enabled FROM agent_tool_permissions p JOIN agents a ON a.id=p.agent_id WHERE p.tool_key='audio.synthesize'"
        ))
        self.assertEqual(grants, {"PRODUCER": 1, "CREATOR": 0})
        self.assertEqual(db.execute(
          "SELECT COUNT(*) FROM d1_migrations WHERE migration_id='0039_disable_paid_gemini_tts'"
        ).fetchone()[0], 1)
        self.assertEqual(db.execute(
          "SELECT COUNT(*) FROM d1_migrations WHERE migration_id='0040_restore_free_gemini_tts'"
        ).fetchone()[0], 1)


if __name__ == "__main__":
    unittest.main()
