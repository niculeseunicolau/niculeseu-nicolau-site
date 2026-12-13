import unittest
from pathlib import Path
import subprocess
import json

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0015_independent_task_verification.sql"
VERIFIER = ROOT / "worker" / "verification.js"

class Phase8VerificationTests(unittest.TestCase):
    def test_migration_adds_review_state_and_audit(self):
        import sqlite3
        db=sqlite3.connect(":memory:")
        db.executescript("""
        PRAGMA foreign_keys=ON;
        CREATE TABLE agents(id TEXT PRIMARY KEY);
        CREATE TABLE tasks(id TEXT PRIMARY KEY,status TEXT NOT NULL DEFAULT 'pending');
        CREATE TABLE task_runs(id TEXT PRIMARY KEY);
        CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY,checksum TEXT,description TEXT);
        INSERT INTO tasks(id,status) VALUES('old','completed');
        """)
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        row=db.execute("SELECT status,verification_status FROM tasks WHERE id='old'").fetchone()
        self.assertEqual(row,("completed","needs_human_review"))
        self.assertIsNotNone(db.execute("SELECT name FROM sqlite_master WHERE name='task_verifications'").fetchone())

    def test_verifier_contract_is_present(self):
        source=VERIFIER.read_text(encoding="utf-8")
        for token in ["CRITERIA_NOT_MACHINE_VERIFIABLE","UNSUPPORTED_CRITERIA","ALL_DETERMINISTIC_CHECKS_PASSED","REQUIRED_FIELDS_MISSING","CITATIONS_MISSING"]:
            self.assertIn(token,source)

if __name__ == "__main__":
    unittest.main()
