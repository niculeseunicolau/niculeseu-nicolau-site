import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0017_operational_archive_and_editorial_packages.sql"
WORKER = ROOT / "worker" / "index.js"


class Phase12OperationalGovernanceTests(unittest.TestCase):
    def database(self):
        db = sqlite3.connect(":memory:")
        db.executescript("""
        PRAGMA foreign_keys=ON;
        CREATE TABLE tasks(
          id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pending'
            CHECK(status IN ('pending','in_progress','completed','failed','cancelled')),
          verification_status TEXT NOT NULL DEFAULT 'needs_human_review'
            CHECK(verification_status IN ('pending','passed','failed','needs_human_review')),
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        );
        CREATE TABLE role_permissions(
          role TEXT NOT NULL, permission_key TEXT NOT NULL, enabled INTEGER NOT NULL,
          PRIMARY KEY(role,permission_key)
        );
        CREATE TABLE d1_migrations(
          migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT NOT NULL
        );
        INSERT INTO tasks(id,title,status,verification_status)
        VALUES('legacy-review','Legacy review','completed','needs_human_review');
        """)
        return db

    def test_0017_is_additive_and_preserves_legacy_review_state(self):
        db = self.database()
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        row = db.execute(
            "SELECT status,verification_status,archived_at,archived_by,archive_reason FROM tasks WHERE id='legacy-review'"
        ).fetchone()
        self.assertEqual(row, ("completed", "needs_human_review", None, None, None))
        self.assertEqual(
            db.execute("SELECT enabled FROM role_permissions WHERE role='founder' AND permission_key='tasks.archive'").fetchone(),
            (1,),
        )
        self.assertEqual(
            db.execute("SELECT COUNT(*) FROM d1_migrations WHERE migration_id='0017_operational_archive_and_editorial_packages'").fetchone()[0],
            1,
        )

    def test_editorial_package_rejects_invalid_json_and_unknown_status(self):
        db = self.database()
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute(
                "INSERT INTO editorial_packages(id,title,channels_json,content_json,source_references_json,created_by) VALUES('bad','Bad','not-json','{}','[]','founder')"
            )
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute(
                "INSERT INTO editorial_packages(id,title,channels_json,content_json,source_references_json,status,created_by) VALUES('bad-status','Bad','[]','{}','[]','published','founder')"
            )

    def test_worker_archive_is_founder_only_and_preserves_review_state(self):
        source = WORKER.read_text(encoding="utf-8")
        self.assertIn('return "tasks.archive"', source)
        self.assertIn('if(session.role!=="founder")return json({error:"Only Founder may archive tasks."},403)', source)
        self.assertIn('task.status==="in_progress"||task.verification_status!=="needs_human_review"', source)
        self.assertIn('verification_status:"needs_human_review"', source)
        self.assertIn('archived_by=?,archive_reason=?', source)
        self.assertIn("status<>'in_progress' AND verification_status='needs_human_review'", source)
        self.assertIn("status<>'in_progress'", source)

    def test_dependency_failure_does_not_consume_attempts(self):
        source = WORKER.read_text(encoding="utf-8")
        self.assertIn("DEPENDENCY_FAILED: a prerequisite task failed or was cancelled", source)
        self.assertNotIn("attempt_count=max_attempts,last_error='A prerequisite task failed or was cancelled'", source)
        self.assertIn("AS dependency_state", source)
        self.assertIn("THEN 'blocked' WHEN EXISTS", source)
        self.assertIn("AND t.archived_at IS NULL AND t.attempt_count", source)
        self.assertIn('if(task.archived_at)return json({error:"TASK_ARCHIVED"},409)', source)
        self.assertIn("allowFallback:true,channel:orchestrationChannel", source)
        self.assertIn("can_verify:session.role===\"founder\"", source)
        self.assertIn("can_archive:session.role===\"founder\"", source)

    def test_provider_configuration_errors_are_not_retried(self):
        source = WORKER.read_text(encoding="utf-8")
        self.assertIn("AI_NO_FREE_QUOTA_CONFIRMED_PROVIDER", source)
        self.assertIn("MODEL_FREE_QUOTA_NOT_CONFIRMED", source)

    def test_verifier_quota_uses_luanda_calendar_day(self):
        source = WORKER.read_text(encoding="utf-8")
        self.assertIn("julianday(created_at)>=julianday(datetime('now','+1 hour','start of day','-1 hour'))", source)


if __name__ == "__main__":
    unittest.main()
