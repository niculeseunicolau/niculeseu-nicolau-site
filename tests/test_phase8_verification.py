import unittest
from pathlib import Path
import sqlite3
import subprocess
import json

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0015_independent_task_verification.sql"
MIGRATION_0016 = ROOT / "migrations" / "0016_human_verification_idempotency.sql"
WORKER = ROOT / "worker" / "index.js"
VERIFIER = ROOT / "worker" / "verification.js"

class Phase8VerificationTests(unittest.TestCase):
    def test_migration_adds_review_state_and_audit(self):
        db=sqlite3.connect(":memory:")
        db.executescript("""
        PRAGMA foreign_keys=ON;
        CREATE TABLE agents(id TEXT PRIMARY KEY);
        CREATE TABLE tasks(id TEXT PRIMARY KEY,status TEXT NOT NULL DEFAULT 'pending',
          priority TEXT NOT NULL DEFAULT 'normal',available_at TEXT,created_at TEXT DEFAULT 'now');
        CREATE TABLE task_runs(id TEXT PRIMARY KEY);
        CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY,checksum TEXT,description TEXT);
        CREATE TABLE role_permissions(role TEXT,permission_key TEXT,enabled INTEGER,PRIMARY KEY(role,permission_key));
        INSERT INTO tasks(id,status) VALUES('old','completed');
        """)
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        db.executescript(MIGRATION_0016.read_text(encoding="utf-8"))
        self.assertEqual(db.execute("SELECT status,verification_status FROM tasks WHERE id='old'").fetchone(),("completed","needs_human_review"))
        self.assertIsNotNone(db.execute("SELECT name FROM sqlite_master WHERE name='task_verifications'").fetchone())
        self.assertEqual(db.execute("SELECT enabled FROM role_permissions WHERE role='founder' AND permission_key='tasks.verify'").fetchone(),(1,))

    def test_human_review_endpoint_is_founder_only_and_auditable(self):
        source=WORKER.read_text(encoding="utf-8")
        self.assertIn('return "tasks.verify"', source)
        self.assertIn('if(session.role!=="founder")', source)
        self.assertIn('reviewed_by:session.actor_id', source)
        self.assertIn('task.human_verification_', source)
        self.assertIn('WHERE changes()=1', source)
        self.assertIn('LEGACY_DELIVERY_REQUIRES_REVIEW', source)
        self.assertIn('Legacy task has no deliverable to review.', source)

    def test_independent_verifier_is_separate_and_fail_closed(self):
        source=WORKER.read_text(encoding="utf-8")
        self.assertIn("async function verifyIndependently", source)
        self.assertIn('const verifierProviders=configuredModelProviders(env,"advanced").filter(provider=>provider!==String(executorProvider||"").toLowerCase())', source)
        self.assertIn('callModelProvider(env,verifierProvider,model,prompt', source)
        self.assertIn("NO_SECOND_FREE_ONLY_PROVIDER_AVAILABLE", source)
        self.assertIn('INDEPENDENT_VERIFIER_ENABLED', source)
        self.assertIn('INDEPENDENT_VERIFIER_DAILY_LIMIT', source)
        self.assertIn('ACCEPTANCE_CRITERIA_NOT_REVIEWABLE', source)
        self.assertIn('INDEPENDENT_VERIFIER_DAILY_LIMIT_REACHED', source)
        self.assertIn('INDEPENDENT_VERIFIER_TIMEOUT', source)
        self.assertIn("INSERT INTO task_verifications", source)
        self.assertIn("WHERE (SELECT COUNT(*) FROM task_verifications", source)
        self.assertIn("INDEPENDENT_VERIFIER_ATTEMPT_RESERVED", source)
        self.assertIn('verifier_type=\'independent_agent\'', source)
        self.assertIn('score>=85', source)
        self.assertIn('critical_failure', source)

    def run_verifier(self, criteria, deliverable="A sufficiently long and factual deliverable.", tools=None):
        source=VERIFIER.read_text(encoding="utf-8")
        script=source+"\nconsole.log(JSON.stringify(verifyTaskResult("+json.dumps({"criteria":criteria,"outputText":deliverable,"deliverable":deliverable,"toolResults":tools or []})+")));"
        result=subprocess.run(["node","--input-type=module","-e",script],capture_output=True,text=True,check=True)
        return json.loads(result.stdout)

    def test_free_text_criteria_require_human_review(self):
        self.assertEqual(self.run_verifier(["Verify facts and sources"])["status"],"needs_human_review")

    def test_machine_checkable_criteria_pass(self):
        result=self.run_verifier({"contains":["factual"],"min_length":10})
        self.assertEqual(result["status"],"passed")

    def test_missing_required_text_fails(self):
        result=self.run_verifier({"contains":["must-be-present"]})
        self.assertEqual(result["status"],"failed")
        self.assertEqual(result["reason"],"REQUIRED_TEXT_MISSING")

    def test_empty_deliverable_fails(self):
        self.assertEqual(self.run_verifier({"min_length":1},"")["status"],"failed")

    def test_unknown_criteria_never_auto_pass(self):
        self.assertEqual(self.run_verifier({"semantic_truth":True})["status"],"needs_human_review")

if __name__ == "__main__":
    unittest.main()
