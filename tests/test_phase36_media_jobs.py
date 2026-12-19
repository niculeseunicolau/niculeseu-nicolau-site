import re
import sqlite3
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class MediaJobsAndTavilyMigrationTests(unittest.TestCase):
    def test_tavily_keyless_migration_adds_extract_tool_and_research_grants(self):
        db = sqlite3.connect(":memory:")
        db.executescript("""
            CREATE TABLE agent_tool_catalog (
                tool_key TEXT PRIMARY KEY, category TEXT, description TEXT,
                input_schema_json TEXT, risk_level TEXT,
                requires_human_approval INTEGER, enabled INTEGER,
                updated_at TEXT
            );
            CREATE TABLE agents (id TEXT PRIMARY KEY, code TEXT, status TEXT);
            CREATE TABLE agent_tool_permissions (
                agent_id TEXT, tool_key TEXT, permission TEXT, enabled INTEGER,
                scope_json TEXT, granted_by TEXT,
                PRIMARY KEY(agent_id, tool_key)
            );
            CREATE TABLE d1_migrations (
                migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT
            );
            INSERT INTO agent_tool_catalog(tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled)
            VALUES('web.search','research','old','{}','low',0,1);
            INSERT INTO agents(id,code,status) VALUES
                ('advisor','FOUNDER_ADVISOR','active'),('scout','SCOUT','active'),('research','RESEARCH','active'),('operations','OPERATIONS','active'),('sales','SALES','active');
        """)
        migration = (ROOT / "migrations" / "0035_tavily_keyless_extract.sql").read_text()
        db.executescript(migration)
        extract = db.execute("SELECT enabled,input_schema_json FROM agent_tool_catalog WHERE tool_key='web.extract'").fetchone()
        grants = db.execute("SELECT agent_id FROM agent_tool_permissions WHERE tool_key='web.extract' ORDER BY agent_id").fetchall()
        self.assertEqual(extract[0], 1)
        self.assertIn('"maxItems":5', extract[1])
        self.assertEqual([row[0] for row in grants], ["advisor", "operations", "research", "scout"])
        docs_tool = db.execute("SELECT enabled,description FROM agent_tool_catalog WHERE tool_key='tavily.docs.search'").fetchone()
        docs_grants = db.execute("SELECT COUNT(*) FROM agent_tool_permissions WHERE tool_key='tavily.docs.search'").fetchone()[0]
        self.assertEqual(docs_tool[0], 1)
        self.assertIn("docs.tavily.com", docs_tool[1])
        self.assertEqual(docs_grants, 2)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM d1_migrations WHERE migration_id='0035_tavily_keyless_extract'").fetchone()[0], 1)

    def test_media_jobs_migration_creates_durable_state_and_30_day_ledger(self):
        db = sqlite3.connect(":memory:")
        db.execute("PRAGMA foreign_keys=ON")
        db.executescript("""
            CREATE TABLE tasks(id TEXT PRIMARY KEY);
            CREATE TABLE media_library_assets(id TEXT PRIMARY KEY);
            CREATE TABLE retention_runs(run_date TEXT PRIMARY KEY);
            CREATE TABLE d1_migrations (
                migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT
            );
        """)
        migration = (ROOT / "migrations" / "0036_async_media_generation_jobs.sql").read_text()
        db.executescript(migration)
        columns = {row[1] for row in db.execute("PRAGMA table_info(media_generation_jobs)")}
        self.assertTrue({
            "provider_operation_id", "estimated_cost_micros", "actual_cost_micros",
            "object_key", "approval_required", "retention_expires_at", "version"
        }.issubset(columns))
        self.assertIn("media_jobs_redacted", {row[1] for row in db.execute("PRAGMA table_info(retention_runs)")})
        db.execute("""
            INSERT INTO media_generation_jobs
                (id,agent_code,operation,step_key,provider,model_id,status,idempotency_key,request_hash,requested_by)
            VALUES ('job-1','PRODUCER','image_generation','reference','gemini','candidate','blocked','idem-000001','hash','founder')
        """)
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute("""
                INSERT INTO media_generation_jobs
                    (id,agent_code,operation,step_key,provider,model_id,status,idempotency_key,request_hash,requested_by)
                VALUES ('job-2','PRODUCER','image_generation','reference','gemini','candidate','imaginary','idem-000002','hash','founder')
            """)

    def test_admin_inline_javascript_is_syntactically_valid(self):
        admin = (ROOT / "admin.html").read_text(encoding="utf-8")
        scripts = re.findall(r"<script([^>]*)>([\\s\\S]*?)</script>", admin, re.IGNORECASE)
        self.assertTrue(scripts)
        for attributes, source in scripts:
            if "application/ld+json" in attributes or "application/json" in attributes or not source.strip():
                continue
            command = ["node", "--check", "-"]
            if "type=\"module\"" in attributes:
                command = ["node", "--check", "--input-type=module", "-"]
            result = subprocess.run(command, input=source, text=True, capture_output=True, check=False)
            self.assertEqual(result.returncode, 0, result.stderr)

    def test_media_job_console_is_embedded_in_existing_media_studio(self):
        admin = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('id="mediaJobRows"', admin)
        self.assertIn('id="refreshMediaJobs"', admin)
        self.assertIn('async function loadMediaJobs()', admin)
        self.assertIn('req("/api/admin/media-jobs?limit=50")', admin)
        self.assertIn('data-media-job-cancel', admin)
        self.assertIn('if(page==="media"){loadMediaAssets();loadMediaJobs();}', admin)

    def test_media_provider_gate_is_explicitly_fail_closed(self):
        source = (ROOT / "worker" / "media-jobs.js").read_text()
        self.assertIn("MEDIA_PROVIDER_ADAPTER_NOT_IMPLEMENTED", source)
        self.assertIn("provider_calls_enabled: false", source)
        self.assertIn("if (depth > 8) return true;", source)
        self.assertIn("retention_expires_at", source)
        self.assertIn("mediaJobsTable ? Number(results[11]?.meta?.changes || 0) : 0", (ROOT / "worker" / "retention.js").read_text())


if __name__ == "__main__":
    unittest.main()
