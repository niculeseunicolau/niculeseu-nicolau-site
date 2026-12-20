import json
import pathlib
import sqlite3
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0037_free_audio_transcription.sql"


class Phase37FreeAudioTranscriptionTests(unittest.TestCase):
    def test_migration_enables_only_the_existing_audio_transcription_grants(self):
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
          enabled INTEGER NOT NULL, updated_at TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE d1_migrations(
          migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT NOT NULL
        );
        INSERT INTO agents(id,code) VALUES
          ('scout','SCOUT'),('research','RESEARCH'),('analyst','ANALYST'),
          ('producer','PRODUCER'),('creator','CREATOR');
        INSERT INTO agent_tool_catalog(
          tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled
        ) VALUES(
          'audio.transcribe','media','Legacy Workers AI transcription',
          '{"type":"object","properties":{"object_key":{"type":"string"}}}',
          'medium',0,0
        );
        INSERT INTO agent_tool_permissions(agent_id,tool_key,permission,enabled)
        VALUES
          ('scout','audio.transcribe','allow',1),
          ('research','audio.transcribe','allow',1),
          ('analyst','audio.transcribe','allow',1),
          ('producer','audio.transcribe','allow',1),
          ('creator','audio.transcribe','deny',0);
        """)
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        row = db.execute(
          "SELECT description,input_schema_json,risk_level,requires_human_approval,enabled FROM agent_tool_catalog WHERE tool_key='audio.transcribe'"
        ).fetchone()
        self.assertIn("Gemini 3.5 Flash-Lite", row[0])
        schema = json.loads(row[1])
        self.assertEqual(schema["required"], ["asset_id", "objective"])
        self.assertNotIn("object_key", schema["properties"])
        self.assertEqual(row[2:], ("low", 0, 1))
        permissions = dict(db.execute(
          "SELECT a.code,p.enabled FROM agent_tool_permissions p JOIN agents a ON a.id=p.agent_id WHERE p.tool_key='audio.transcribe'"
        ))
        self.assertEqual(permissions, {
          "SCOUT": 1, "RESEARCH": 1, "ANALYST": 1, "PRODUCER": 1, "CREATOR": 0
        })
        self.assertEqual(db.execute(
          "SELECT COUNT(*) FROM d1_migrations WHERE migration_id='0037_free_audio_transcription'"
        ).fetchone()[0], 1)


if __name__ == "__main__":
    unittest.main()
