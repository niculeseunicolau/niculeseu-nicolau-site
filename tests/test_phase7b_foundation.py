from __future__ import annotations

import hashlib
import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0013_founder_reviewable_company_knowledge.sql"
EXPECTED_ID = "5530ff59-7d7f-4d0a-b120-f89810295d76"


class Phase7BFoundationValidation(unittest.TestCase):
    def make_database(self) -> sqlite3.Connection:
        db = sqlite3.connect(":memory:")
        db.executescript("""
        CREATE TABLE knowledge_items (
          id TEXT PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL,
          department TEXT NOT NULL DEFAULT 'Geral', source_type TEXT NOT NULL DEFAULT 'founder',
          source_id TEXT, access_level TEXT NOT NULL, knowledge_type TEXT NOT NULL,
          status TEXT NOT NULL, source_reference TEXT, valid_from TEXT, valid_until TEXT,
          version INTEGER NOT NULL, tags_json TEXT NOT NULL, content_hash TEXT,
          created_by TEXT NOT NULL
        );
        CREATE TABLE knowledge_item_versions (
          id TEXT PRIMARY KEY, knowledge_item_id TEXT NOT NULL, version INTEGER NOT NULL,
          title TEXT NOT NULL, content TEXT NOT NULL, metadata_json TEXT NOT NULL,
          created_by TEXT NOT NULL, change_note TEXT NOT NULL,
          UNIQUE(knowledge_item_id, version)
        );
        CREATE TABLE d1_migrations (
          migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT
        );
        """)
        return db

    def test_company_profile_is_source_backed_and_requires_founder_review(self) -> None:
        sql = MIGRATION.read_text(encoding="utf-8")
        db = self.make_database()
        db.executescript(sql)
        item = db.execute(
            "SELECT title, content, status, access_level, knowledge_type, content_hash "
            "FROM knowledge_items WHERE id = ?", (EXPECTED_ID,)
        ).fetchone()
        self.assertIsNotNone(item)
        title, content, status, access, kind, stored_hash = item
        self.assertEqual(status, "draft")
        self.assertEqual(access, "company")
        self.assertEqual(kind, "company_profile")
        self.assertEqual(stored_hash, hashlib.sha256((title + "\\n" + content).encode("utf-8")).hexdigest())
        self.assertIn("README.md", sql)
        self.assertIn("não uma confirmação de registo legal", content)
        self.assertIn("Não inventar nem assumir esses dados.", content)
        self.assertEqual(
            db.execute("SELECT COUNT(*) FROM knowledge_item_versions WHERE knowledge_item_id = ?", (EXPECTED_ID,)).fetchone()[0],
            1,
        )

    def test_migration_is_idempotent_and_never_auto_approves(self) -> None:
        sql = MIGRATION.read_text(encoding="utf-8")
        db = self.make_database()
        db.executescript(sql)
        db.executescript(sql)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM knowledge_items").fetchone()[0], 1)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM knowledge_item_versions").fetchone()[0], 1)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM d1_migrations").fetchone()[0], 1)
        self.assertEqual(db.execute("SELECT status FROM knowledge_items WHERE id = ?", (EXPECTED_ID,)).fetchone()[0], "draft")


if __name__ == "__main__":
    unittest.main()
