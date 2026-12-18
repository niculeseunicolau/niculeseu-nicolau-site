import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0019_operational_archive_editorial_and_retry_recovery.sql"
WORKER = ROOT / "worker" / "index.js"
ADMIN = ROOT / "admin.html"


class Phase14OperationalRecoveryTests(unittest.TestCase):
    def database(self):
        db = sqlite3.connect(":memory:")
        db.executescript("""
        PRAGMA foreign_keys=ON;
        CREATE TABLE tasks(
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pending',
          verification_status TEXT NOT NULL DEFAULT 'needs_human_review',
          attempt_count INTEGER NOT NULL DEFAULT 0,
          max_attempts INTEGER NOT NULL DEFAULT 3,
          last_error TEXT,
          available_at TEXT,
          claimed_by TEXT,
          claimed_at TEXT,
          lease_expires_at TEXT,
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        );
        CREATE TABLE task_runs(
          id TEXT PRIMARY KEY,
          task_id TEXT NOT NULL REFERENCES tasks(id),
          status TEXT NOT NULL
        );
        CREATE TABLE role_permissions(
          role TEXT NOT NULL,
          permission_key TEXT NOT NULL,
          enabled INTEGER NOT NULL,
          PRIMARY KEY(role,permission_key)
        );
        CREATE TABLE d1_migrations(
          migration_id TEXT PRIMARY KEY,
          checksum TEXT,
          description TEXT NOT NULL
        );
        INSERT INTO tasks(id,title,status,attempt_count,last_error)
        VALUES
          ('dependency-only','Blocked downstream','failed',3,'A prerequisite task failed or was cancelled'),
          ('provider-failure','No free model quota','failed',3,'AI_NO_FREE_QUOTA_CONFIRMED_PROVIDER'),
          ('transient-failure','Temporary provider error','failed',2,'HTTP 503: temporary'),
          ('legacy-review','Historical review','completed',0,NULL);
        INSERT INTO task_runs(id,task_id,status)
        VALUES
          ('provider-run-1','provider-failure','failed'),
          ('provider-run-2','provider-failure','failed'),
          ('provider-run-3','provider-failure','failed');
        """)
        return db

    def test_migration_repairs_only_dependency_only_attempt_counters(self):
        db = self.database()
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        dependency = db.execute(
            "SELECT status,attempt_count,last_error FROM tasks WHERE id='dependency-only'"
        ).fetchone()
        self.assertEqual(
            dependency,
            ("pending", 0, "DEPENDENCY_FAILED: prerequisite failed or was cancelled; waiting for recovery"),
        )
        provider = db.execute(
            "SELECT status,attempt_count,last_error,available_at FROM tasks WHERE id='provider-failure'"
        ).fetchone()
        self.assertEqual(provider, ("failed", 3, "PERMANENT: AI_NO_FREE_QUOTA_CONFIRMED_PROVIDER", None))
        self.assertEqual(
            db.execute("SELECT COUNT(*) FROM task_runs WHERE task_id='provider-failure'").fetchone()[0],
            3,
        )
        transient = db.execute(
            "SELECT attempt_count,last_error FROM tasks WHERE id='transient-failure'"
        ).fetchone()
        self.assertEqual(transient, (2, "HTTP 503: temporary"))
        legacy = db.execute(
            "SELECT status,verification_status FROM tasks WHERE id='legacy-review'"
        ).fetchone()
        self.assertEqual(legacy, ("completed", "needs_human_review"))

    def test_migration_adds_editorial_schema_and_founder_retry_permission(self):
        db = self.database()
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        columns = {row[1] for row in db.execute("PRAGMA table_info(tasks)")}
        self.assertTrue({"archived_at", "archived_by", "archive_reason"}.issubset(columns))
        self.assertEqual(
            db.execute(
                "SELECT enabled FROM role_permissions WHERE role='founder' AND permission_key='tasks.retry'"
            ).fetchone(),
            (1,),
        )
        self.assertEqual(
            db.execute(
                "SELECT COUNT(*) FROM d1_migrations WHERE migration_id='0019_operational_archive_editorial_and_retry_recovery'"
            ).fetchone()[0],
            1,
        )
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute(
                "INSERT INTO editorial_packages(id,title,channels_json,content_json,source_references_json,status,created_by) VALUES('bad','Bad','[]','{}','[]','published','founder')"
            )

    def test_worker_quarantines_permanent_failures_without_faking_attempts(self):
        source = WORKER.read_text(encoding="utf-8")
        self.assertIn("last_error=CASE WHEN ?=1 THEN 'PERMANENT: '||? ELSE ? END", source)
        self.assertNotIn("attempt_count=CASE WHEN ?=1 THEN max_attempts", source)
        self.assertIn("t.last_error NOT LIKE 'PERMANENT:%'", source)
        self.assertIn("const phase14Required=[\"0019_operational_archive_editorial_and_retry_recovery\"]", source)
        self.assertIn("phase14_operational_recovery", source)

    def test_permanent_retry_is_founder_only_audited_and_dependency_gated(self):
        source = WORKER.read_text(encoding="utf-8")
        self.assertIn('return "tasks.retry"', source)
        self.assertIn('if(session.role!=="founder")return json({error:"Only the Founder may reopen a failed task."},403)', source)
        self.assertIn('if(task.status!=="failed"||(!exhausted&&!permanent))return json({error:"Only failed tasks with exhausted attempts or a permanent block can be reopened."},409)', source)
        self.assertIn("dependencyReadySql(\"p\")", source)
        self.assertIn("dependencyBlockedSql(\"p\")", source)
        self.assertIn('if(Number(deps?.pending||0)>0)return json({error:Number(deps.failed||0)>0?"TASK_DEPENDENCY_FAILED":"TASK_DEPENDENCIES_PENDING"},409)', source)
        self.assertIn("attempt_count=0,last_error=NULL,available_at=NULL", source)
        self.assertIn("attempt_history_preserved:true", source)
        self.assertIn("attempt_counter_reset:true", source)

    def test_founder_office_exposes_retry_only_for_permanent_blocks(self):
        html = ADMIN.read_text(encoding="utf-8")
        self.assertIn('d.can_retry&&t.status==="failed"&&!t.archived_at&&(String(t.last_error||"").startsWith("PERMANENT: ")||Number(t.attempt_count||0)>=Number(t.max_attempts||3))', html)
        self.assertIn('data-retry=', html)
        self.assertIn('/api/admin/tasks/"+retry.dataset.retry+"/retry', html)


if __name__ == "__main__":
    unittest.main()
