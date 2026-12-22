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
        self.assertIn('allowFallback:requestedProvider==="gemini",channel:orchestrationChannel', source)
        self.assertIn("can_verify:session.role===\"founder\"", source)
        self.assertIn("can_archive:session.role===\"founder\"", source)

    def test_provider_configuration_errors_are_not_retried(self):
        source = WORKER.read_text(encoding="utf-8")
        self.assertIn("AI_NO_FREE_QUOTA_CONFIRMED_PROVIDER", source)
        self.assertIn("MODEL_FREE_QUOTA_NOT_CONFIRMED", source)

    def test_verifier_quota_uses_luanda_calendar_day(self):
        source = WORKER.read_text(encoding="utf-8")
        self.assertIn("julianday(created_at)>=julianday(datetime('now','+1 hour','start of day','-1 hour'))", source)



    def test_autonomy_metric_requires_latest_scheduled_run_independent_pass_and_no_human_review(self):
        source = WORKER.read_text(encoding="utf-8")
        import re
        marker = 'const summary=await env.DB.prepare("WITH active_tasks'
        self.assertIn(marker, source, "overview metrics SQL must remain directly testable")
        sql_start = source.index(marker) + len('const summary=await env.DB.prepare("')
        sql_end = source.index('").bind(session.role==="founder"?1:0).first()', sql_start)
        sql = source[sql_start:sql_end]
        db = sqlite3.connect(":memory:")
        db.executescript("""
        CREATE TABLE tasks(id TEXT PRIMARY KEY,status TEXT,verification_status TEXT,attempt_count INTEGER,created_at TEXT,completed_at TEXT,archived_at TEXT,agent_id TEXT);
        CREATE TABLE agents(id TEXT PRIMARY KEY,code TEXT);
        CREATE TABLE task_runs(id TEXT PRIMARY KEY,task_id TEXT,started_at TEXT,finished_at TEXT,trigger_type TEXT);
        CREATE TABLE task_verifications(id INTEGER PRIMARY KEY,task_id TEXT,run_id TEXT,status TEXT,verifier_type TEXT,created_at TEXT);
        """)
        from datetime import datetime, timezone
        now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        tasks = [
            ("auto","completed","passed",1,now,now,None),
            ("manual","completed","passed",1,now,now,None),
            ("human","completed","passed",1,now,now,None),
            ("review","completed","needs_human_review",1,now,now,None),
            ("failed","failed","failed",1,now,None,None),
            ("archived","completed","passed",1,now,now,now),
            ("old-created","completed","passed",1,"2000-01-01T00:00:00.000Z",now,None),
            ("legacy-manual","completed","needs_human_review",1,now,None,None),
        ]
        db.executemany("INSERT INTO tasks(id,status,verification_status,attempt_count,created_at,completed_at,archived_at) VALUES(?,?,?,?,?,?,?)", tasks)
        runs = [
            ("run-auto","auto",now,now,"scheduler"),
            ("run-manual","manual",now,now,"manual"),
            ("run-human","human",now,now,"scheduler"),
            ("run-review","review",now,now,"scheduler"),
            ("run-legacy-manual","legacy-manual",now,now,"manual"),
        ]
        db.executemany("INSERT INTO task_runs VALUES(?,?,?,?,?)", runs)
        verifications = [
            ("auto","run-auto","passed","independent_agent",now),
            ("manual","run-manual","passed","independent_agent",now),
            ("human","run-human","passed","independent_agent",now),
            ("human","run-human","passed","human",now),
            ("review","run-review","needs_human_review","independent_agent",now),
        ]
        db.executemany("INSERT INTO task_verifications(task_id,run_id,status,verifier_type,created_at) VALUES(?,?,?,?,?)", verifications)
        row = db.execute(sql, (0,)).fetchone()
        self.assertEqual(row[0], 6, "archived tasks must not inflate the active 30-day creation cohort")
        self.assertEqual(row[1], 6, "completion window must use completed_at or the latest run finish timestamp")
        self.assertEqual(row[6], 3, "independent verification must be tied to the latest completed run")
        self.assertEqual(row[7], 1, "only scheduler + independent pass + no human review counts as autonomous")
        self.assertIn("autonomy_definition", source)
        self.assertIn("COALESCE(t.completed_at", source)
        self.assertIn("trigger_type='scheduler'", source)


    def test_overview_task_summary_excludes_archived_and_separates_blocked_waiting_from_ready(self):
        source = WORKER.read_text(encoding="utf-8")
        import re
        marker = 'const taskSummaryQuery="'
        self.assertIn(marker, source, "overview task summary SQL must remain directly testable")
        sql_start = source.index(marker) + len(marker)
        sql_end = source.index('";', sql_start)
        sql = source[sql_start:sql_end]
        dependency_ready = (
            "(p.status='completed' AND (p.verification_status='passed' OR "
            "(p.verification_status='needs_human_review' AND "
            "EXISTS (SELECT 1 FROM task_verifications deterministic_check "
            "WHERE deterministic_check.task_id=p.id AND deterministic_check.run_id="
            "(SELECT latest_run.id FROM task_runs latest_run WHERE latest_run.task_id=p.id "
            "ORDER BY latest_run.started_at DESC,latest_run.id DESC LIMIT 1) "
            "AND deterministic_check.verifier_type='deterministic' AND deterministic_check.status='passed') AND "
            "NOT EXISTS (SELECT 1 FROM task_verifications independent_check "
            "WHERE independent_check.task_id=p.id AND independent_check.run_id="
            "(SELECT latest_run.id FROM task_runs latest_run WHERE latest_run.task_id=p.id "
            "ORDER BY latest_run.started_at DESC,latest_run.id DESC LIMIT 1) "
            "AND independent_check.verifier_type='independent_agent' AND independent_check.status='failed'))))"
        )
        dependency_blocked = (
            "(p.status IN ('failed','cancelled') OR (p.status='completed' AND "
            "(p.verification_status='failed' OR (p.verification_status='needs_human_review' AND NOT "
            + dependency_ready + "))))"
        )
        sql = sql.replace('"+dependencyBlockedSql("p")+")', dependency_blocked + ")")
        sql = sql.replace('"+dependencyReadySql("p")+")', dependency_ready + ")")
        db = sqlite3.connect(":memory:")
        db.executescript("""
        CREATE TABLE tasks(id TEXT PRIMARY KEY,status TEXT,verification_status TEXT,archived_at TEXT,agent_id TEXT);
        CREATE TABLE agents(id TEXT PRIMARY KEY,code TEXT);
        CREATE TABLE task_runs(id TEXT PRIMARY KEY,task_id TEXT,started_at TEXT);
        CREATE TABLE task_verifications(task_id TEXT,run_id TEXT,verifier_type TEXT,status TEXT);
        CREATE TABLE task_dependencies(id TEXT PRIMARY KEY,task_id TEXT,depends_on_task_id TEXT);
        INSERT INTO tasks(id,status,verification_status,archived_at) VALUES
          ('ready','pending','pending',NULL),
          ('blocked','pending','pending',NULL),
          ('waiting','pending','pending',NULL),
          ('running','in_progress','pending',NULL),
          ('dependency-running','in_progress','pending',NULL),
          ('done','completed','needs_human_review',NULL),
          ('dependency-failed','failed','failed',NULL),
          ('archived','pending','pending','2026-12-16T00:00:00.000Z');
        INSERT INTO task_dependencies VALUES
          ('dep-blocked','blocked','dependency-failed'),
          ('dep-waiting','waiting','dependency-running'),
          ('dep-ready','ready','done');
        INSERT INTO task_runs VALUES('review-run','done','2026-12-18T08:00:00.000Z');
        INSERT INTO task_verifications VALUES('done','review-run','deterministic','passed');
        """)
        row = db.execute(sql, (0,)).fetchone()
        self.assertEqual(row[0], 3, "only non-archived pending tasks belong in the active queue")
        self.assertEqual(row[1], 2)
        self.assertEqual(row[2], 1)
        self.assertEqual(row[3], 1)
        self.assertEqual(row[5], 1, "failed prerequisite must classify the task as blocked")
        self.assertEqual(row[6], 1, "unfinished prerequisite must classify the task as waiting")
        self.assertEqual(max(0, row[0] - row[5] - row[6]), 1, "only dependency-ready tasks count as ready")


    def test_approval_payload_is_founder_only_and_ui_requires_review_before_decision(self):
        worker = WORKER.read_text(encoding="utf-8")
        admin = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn("CASE WHEN ?='founder' THEN h.payload_json ELSE NULL END AS payload_json", worker)
        self.assertIn('.bind(session.role,session.role).all()', worker)
        self.assertIn('currentSessionRole==="founder"&&payloadValid', admin)
        self.assertIn('JSON.parse(a.payload_json||"{}")', admin)
        self.assertIn('Detalhes reservados ao Fundador.', admin)
        self.assertIn('if(currentSessionRole!=="founder")return', admin)
        self.assertIn('confirm((b.dataset.decision==="approved"?"Aprovar":"Rejeitar")', admin)
        self.assertIn('return "approvals.decide"', worker)


    def test_approval_payload_sql_exposes_payload_only_to_founder(self):
        source = WORKER.read_text(encoding="utf-8")
        marker = 'env.DB.prepare("SELECT h.id,h.action_type,h.title,CASE WHEN ?='
        self.assertIn(marker, source)
        sql_start = source.index(marker) + len('env.DB.prepare("')
        sql_end = source.index('").bind(session.role,session.role).all()', sql_start)
        sql = source[sql_start:sql_end]
        db = sqlite3.connect(":memory:")
        db.executescript("""
        CREATE TABLE human_approvals(
          id TEXT PRIMARY KEY,action_type TEXT,title TEXT,payload_json TEXT,status TEXT,
          requested_by TEXT,decided_by TEXT,decision_note TEXT,created_at TEXT,decided_at TEXT
        );
        CREATE TABLE approval_integrity(approval_id TEXT,payload_hash TEXT,expires_at TEXT);
        INSERT INTO human_approvals VALUES(
          'approval-1','payment','Payment review','{"amount":100,"currency":"AOA"}',
          'pending','founder',NULL,NULL,'2026-12-16T00:00:00.000Z',NULL
        );
        INSERT INTO approval_integrity VALUES(
          'approval-1','hash','2099-12-31T23:59:59.000Z'
        );
        """)
        founder = db.execute(sql, ("founder", "founder")).fetchone()
        auditor = db.execute(sql, ("auditor", "auditor")).fetchone()
        self.assertEqual(founder[3], '{"amount":100,"currency":"AOA"}')
        self.assertIsNone(auditor[3], "non-founder roles must not receive approval payloads")
        self.assertEqual(founder[-1], "bound")

if __name__ == "__main__":
    unittest.main()
