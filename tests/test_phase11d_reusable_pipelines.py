import json
import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0024_reusable_production_pipelines.sql"
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
MODULE = (ROOT / "worker" / "pipelines.js").read_text(encoding="utf-8")
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")
DOCS = (ROOT / "docs" / "operating-model" / "phase-11-model-routing-tools-automation.md").read_text(encoding="utf-8")


class ReusablePipelineTests(unittest.TestCase):
    def database(self):
        db = sqlite3.connect(":memory:")
        db.execute("PRAGMA foreign_keys=ON")
        db.executescript("""
        CREATE TABLE tasks(id TEXT PRIMARY KEY, title TEXT NOT NULL);
        CREATE TABLE role_permissions(role TEXT NOT NULL, permission_key TEXT NOT NULL, enabled INTEGER NOT NULL, PRIMARY KEY(role,permission_key));
        CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT NOT NULL);
        """)
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        return db

    def test_migration_seeds_five_versioned_templates(self):
        db = self.database()
        rows = db.execute("SELECT template_key,version,name,definition_json FROM pipeline_templates ORDER BY template_key").fetchall()
        self.assertEqual(len(rows), 5)
        for key, version, name, raw in rows:
            definition = json.loads(raw)
            self.assertEqual(version, 1)
            self.assertTrue(name)
            self.assertGreaterEqual(len(definition["steps"]), 4)
            self.assertLessEqual(len(definition["steps"]), 8)
            self.assertEqual(len({step["key"] for step in definition["steps"]}), len(definition["steps"]))
            for step in definition["steps"]:
                self.assertIn(step["agent_code"], {
                    "MOTHER", "SCOUT", "RESEARCH", "ANALYST", "CREATOR", "MARKETING",
                    "PRODUCER", "SALES", "SUPPORT", "COMMUNITY", "OPERATIONS", "ADMIN"
                })
                self.assertIn(step["execution_channel"], {"standard", "advanced"})
                self.assertTrue(step["acceptance_criteria"])

    def test_pipeline_runs_and_steps_preserve_idempotency_and_task_links(self):
        db = self.database()
        db.execute("INSERT INTO tasks(id,title) VALUES('task-1','Research')")
        db.execute("INSERT INTO pipeline_runs(id,template_key,template_version,title,objective,correlation_id,idempotency_key,created_by) VALUES('run-1','website_delivery',1,'Website','Deliver a website','corr-1','idem-1','founder')")
        db.execute("INSERT INTO pipeline_run_steps(id,pipeline_run_id,step_key,step_order,task_id,agent_code,acceptance_criteria_json) VALUES('step-1','run-1','research',0,'task-1','SCOUT','[]')")
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute("INSERT INTO pipeline_runs(id,template_key,template_version,title,objective,correlation_id,idempotency_key,created_by) VALUES('run-2','website_delivery',1,'Website 2','Deliver a website','corr-2','idem-1','founder')")
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute("INSERT INTO pipeline_run_steps(id,pipeline_run_id,step_key,step_order,task_id,agent_code,acceptance_criteria_json) VALUES('step-2','run-1','research',1,'task-1','SCOUT','[]')")

    def test_permissions_are_founder_governed_and_operator_read_only(self):
        db = self.database()
        permissions = {(role, key): enabled for role, key, enabled in db.execute("SELECT role,permission_key,enabled FROM role_permissions")}
        self.assertEqual(permissions[("founder", "pipelines.read")], 1)
        self.assertEqual(permissions[("founder", "pipelines.create")], 1)
        self.assertEqual(permissions[("founder", "pipelines.review")], 1)
        self.assertEqual(permissions[("operator", "pipelines.read")], 1)
        self.assertNotIn(("operator", "pipelines.create"), permissions)
        self.assertNotIn(("operator", "pipelines.review"), permissions)

    def test_worker_routes_reuse_durable_tasks_and_require_verification_before_review(self):
        self.assertIn('return "pipelines.read"', WORKER)
        self.assertIn('return "pipelines.create"', WORKER)
        self.assertIn('return "pipelines.review"', WORKER)
        self.assertIn("handlePipelineRequest", WORKER)
        self.assertIn("task_dependencies", MODULE)
        self.assertIn("idempotency_key", MODULE)
        self.assertIn("PIPELINE_STEPS_NOT_INDEPENDENTLY_VERIFIED", MODULE)
        self.assertIn('session.role!=="founder"', MODULE)
        self.assertIn("external_effects:false", MODULE)

    def test_admin_exposes_pipeline_creation_and_review_without_external_actions(self):
        for marker in [
            'id="pipelineForm"',
            'id="pipelineTemplate"',
            'id="pipelineRuns"',
            'id="refreshPipelines"',
            "loadPipelines()",
            "A revisão final é interna",
            "Isto não autoriza publicação",
        ]:
            self.assertIn(marker, ADMIN)

    def test_concurrent_pipeline_creation_recovers_idempotently(self):
        self.assertIn("UNIQUE constraint failed", MODULE)
        self.assertIn("SELECT id,status FROM pipeline_runs WHERE idempotency_key=?", MODULE)
        self.assertIn("idempotent_reuse:true", MODULE)

    def test_operating_model_records_migration_and_production_boundary(self):
        self.assertIn("0024_reusable_production_pipelines", DOCS)
        self.assertIn("não foi aplicado", DOCS.lower())
        self.assertIn("não executa", DOCS.lower())


if __name__ == "__main__":
    unittest.main()
