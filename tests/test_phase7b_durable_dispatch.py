import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0014_durable_task_dispatch.sql"

class Phase7BDurableDispatchTests(unittest.TestCase):
    def database(self):
        db = sqlite3.connect(":memory:")
        db.executescript("""
        PRAGMA foreign_keys=ON;
        CREATE TABLE agents(id TEXT PRIMARY KEY);
        CREATE TABLE tasks(
          id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
          agent_id TEXT REFERENCES agents(id), priority TEXT NOT NULL DEFAULT 'normal'
            CHECK(priority IN ('low','normal','high','urgent')),
          status TEXT NOT NULL DEFAULT 'pending'
            CHECK(status IN ('pending','in_progress','completed','failed','cancelled')),
          result TEXT, created_by TEXT NOT NULL DEFAULT 'founder',
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        );
        CREATE TABLE task_runs(
          id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
          agent_id TEXT REFERENCES agents(id), provider TEXT NOT NULL, model_id TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('running','completed','failed')),
          input_text TEXT NOT NULL, output_text TEXT, error_text TEXT,
          started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          finished_at TEXT
        );
        CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY, checksum TEXT,
          applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), description TEXT NOT NULL);
        """)
        db.execute("INSERT INTO agents(id) VALUES('agent-a'),('agent-b')")
        db.execute("INSERT INTO tasks(id,title,agent_id) VALUES('t1','Task 1','agent-a'),('t2','Task 2','agent-b')")
        return db

    def test_migration_is_additive_and_preserves_existing_tasks(self):
        db = self.database()
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        rows = db.execute("SELECT id,status,attempt_count,max_attempts,acceptance_criteria_json FROM tasks ORDER BY id").fetchall()
        self.assertEqual(rows, [('t1','pending',0,3,'[]'),('t2','pending',0,3,'[]')])
        self.assertEqual(db.execute("SELECT COUNT(*) FROM task_dependencies").fetchone()[0],0)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM d1_migrations WHERE migration_id='0014_durable_task_dispatch'").fetchone()[0],1)

    def test_dependency_constraints(self):
        db = self.database()
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute("INSERT INTO task_dependencies(id,task_id,depends_on_task_id) VALUES('d1','t1','t1')")
        db.execute("INSERT INTO task_dependencies(id,task_id,depends_on_task_id) VALUES('d2','t2','t1')")
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute("INSERT INTO task_dependencies(id,task_id,depends_on_task_id) VALUES('d3','t2','t1')")
        self.assertEqual(db.execute("SELECT COUNT(*) FROM task_dependencies").fetchone()[0],1)

    def test_worker_scheduler_contract(self):
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        self.assertIn("processScheduledTasks", worker)
        self.assertIn("Africa/Luanda", worker)
        self.assertIn("task_dependencies", worker)
        self.assertIn("lease_expires_at=strftime('%Y-%m-%dT%H:%M:%fZ','now','+10 minutes')", worker)
        self.assertIn("available_at=strftime('%Y-%m-%dT%H:%M:%fZ','now','+2 minutes')", worker)
        self.assertIn("dependencyContext", worker)
        dependency_gates = (ROOT / "worker" / "dependency-gates.js").read_text(encoding="utf-8")
        self.assertIn("ENTREGA DA ETAPA ANTERIOR", dependency_gates)
        self.assertIn("parent_task_id", worker)
        self.assertIn('if(url.pathname==="/api/admin/orchestrate"&&request.method==="POST")', worker)
        self.assertIn('status:"pending_approval"', worker)
        self.assertIn("'founder_approved_plan'", worker)
        self.assertIn("INSERT OR IGNORE INTO task_dependencies", worker)
        self.assertNotIn("VALUES(?,?,?,?,?,'pending','ia_mother',?,?,?,?,?)", worker)
        self.assertIn("async scheduled", worker)
        wrangler = (ROOT / "wrangler.toml").read_text(encoding="utf-8")
        self.assertIn('crons = ["*/5 * * * *"]', wrangler)

if __name__ == "__main__":
    unittest.main()
