from __future__ import annotations

import hashlib
import re
import sqlite3
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class Phase6Validation(unittest.TestCase):
    def test_worker_and_admin_javascript_syntax(self) -> None:
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        result = subprocess.run(
            ["node", "--input-type=module", "--check"],
            input=worker,
            text=True,
            capture_output=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)

        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        scripts = re.findall(r"<script(?:\s[^>]*)?>(.*?)</script>", html, re.I | re.S)
        inline_scripts = [script for script in scripts if script.strip()]
        self.assertTrue(inline_scripts, "No inline admin JavaScript found")
        for index, script in enumerate(inline_scripts):
            with tempfile.NamedTemporaryFile("w", suffix=".mjs", encoding="utf-8") as file:
                file.write(script)
                file.flush()
                result = subprocess.run(
                    ["node", "--check", file.name],
                    text=True,
                    capture_output=True,
                    check=False,
                )
            self.assertEqual(result.returncode, 0, f"admin inline script {index + 1}: {result.stderr}")

    def test_operational_provider_fallback_and_public_site_hygiene(self) -> None:
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        self.assertIn("function configuredModelProviders(env)", worker)
        self.assertIn("async function callModelProvider", worker)
        self.assertIn("allowFallback", worker)
        self.assertIn("INDEPENDENT_EVALUATOR_UNAVAILABLE", worker)
        self.assertIn("function extractJsonObject(text)", worker)
        self.assertIn("function validateTrainingAssessment(value,rubric=[])", worker)
        self.assertIn("responseMimeType", worker)
        self.assertIn("response_format", worker)
        self.assertIn("jsonMode:true", worker)
        self.assertIn("getAgentTrainingRubric(code,module.evaluation_rubric_json)", worker)
        self.assertIn("getAgentTrainingCases(code,module.practice_cases_json)", worker)
        self.assertIn("operating_profile:getAgentOperatingProfile(agent.code)", worker)
        self.assertIn("profile_revision:2", worker)
        self.assertIn("groundingMetadata", worker)
        self.assertIn("WEB_RESEARCH_EVIDENCE_MISSING", worker)
        self.assertIn('const configuredModel=model||env.GROQ_MODEL||"openai/gpt-oss-20b";', worker)
        self.assertIn('configuredModel==="llama-3.3-70b-versatile"?"openai/gpt-oss-20b":configuredModel', worker)
        workers_ai = worker[worker.index('if(provider==="workers_ai"){'):worker.index('throw new Error("Fornecedor de IA não suportado:')]
        self.assertIn('request.response_format={type:"json_schema",json_schema:TRAINING_ASSESSMENT_JSON_SCHEMA}', workers_ai)
        self.assertIn("request.max_tokens=2400", workers_ai)
        self.assertIn("request.temperature=0.1", workers_ai)
        self.assertNotIn("JSON.parse(raw.slice(start,end+1))", worker)
        self.assertIn('{allowFallback:false}', worker)
        self.assertNotIn("Boolean(env.GEMINI_API_KEY&&env.GROQ_API_KEY)", worker)
        self.assertIn("integration.test_%", worker)
        self.assertIn("architecture.initialized", worker)

        index = (ROOT / "index.html").read_text(encoding="utf-8")
        app = (ROOT / "app.js").read_text(encoding="utf-8")
        self.assertNotIn('id="projectos"', index)
        self.assertNotIn('data-i18n="navProjects"', index)
        self.assertNotIn("EXPLORAÇÕES", index + app)
        self.assertNotIn("CONCEITO", index + app)
        admin = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertNotIn("0002_ai_office.sql", admin)
        self.assertNotIn("3.º cérebro", admin)
        self.assertNotIn("4.º cérebro", admin)

        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        self.assertIn("Applied and verified in production on 13 Dec 2026", readme)
        self.assertNotIn("not applied to production", readme)

    def test_training_assessment_json_parser_and_schema(self) -> None:
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        start = worker.index("function extractJsonObject(text){")
        end = worker.index("async function runModel", start)
        helpers = worker[start:end]
        script = helpers + r"""
const rubric = [{criterion: "Rigor", weight: 60}, {criterion: "Completude", weight: 40}];
const valid = {
  score: 91,
  passed: true,
  critical_failure: false,
  criteria: [
    {criterion: "Rigor", score: 90, max: 100, evidence: "Evidence includes nested braces"},
    {criterion: "Completude", score: 80, max: 100, evidence: "All required sections are present"}
  ],
  feedback: "The review identifies strengths and weaknesses with concrete evidence.",
  corrections: []
};
const parsed = parseTrainingAssessment("prefix " + JSON.stringify(valid), rubric);
if (parsed.score !== 86 || parsed.criteria.length !== 2) process.exit(1);
const direct = parseTrainingAssessment(valid, rubric);
if (direct.score !== 86) process.exit(2);
let malformedRejected = false;
try { extractJsonObject('prefix {"score":91,}'); } catch { malformedRejected = true; }
if (!malformedRejected) process.exit(3);
let invalidSchemaRejected = false;
try { validateTrainingAssessment({score: 101, passed: true, critical_failure: false, criteria: [], feedback: "x", corrections: []}, rubric); } catch { invalidSchemaRejected = true; }
if (!invalidSchemaRejected) process.exit(4);
let missingCriterionRejected = false;
try { validateTrainingAssessment({...valid, criteria: valid.criteria.slice(0, 1)}, rubric); } catch { missingCriterionRejected = true; }
if (!missingCriterionRejected) process.exit(5);
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            text=True,
            capture_output=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_agent_profiles_model_routing_and_training_data(self) -> None:
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        start = worker.index("const AGENT_OPERATING_PROFILES = {")
        end = worker.index("function configuredModelProviders(env)", start)
        helpers = worker[start:end]
        script = helpers + r"""
const codes = ["ADMIN","ANALYST","COMMUNITY","CREATOR","MARKETING","MOTHER","OPERATIONS","PRODUCER","RESEARCH","SALES","SCOUT","SUPPORT"];
if (Object.keys(AGENT_OPERATING_PROFILES).length !== 12) process.exit(1);
for (const code of codes) {
  const profile = getAgentOperatingProfile(code);
  if (!profile.mission || !profile.method.length || !profile.deliverable.length || !profile.gate.length) process.exit(2);
  const rubric = getAgentTrainingRubric(code, "[]");
  const cases = getAgentTrainingCases(code, "[]");
  if (rubric.length !== 5 || rubric.reduce((sum,item) => sum + item.weight, 0) !== 100 || cases.length !== 3) process.exit(9);
  if (!getAgentTrainingCurriculum(code).methodology.length) process.exit(10);
}
const analystPrompt = buildAgentExecutionPrompt({code:"ANALYST",name:"Analyst",department:"BI",purpose:"Metrics",skills_json:"[]",instructions:""}, "Analyse", "Approved context", "training");
const scoutPrompt = buildAgentExecutionPrompt({code:"SCOUT",name:"Scout",department:"Research",purpose:"Research",skills_json:"[]",instructions:""}, "Market scan", "Approved context", "training");
if (analystPrompt === scoutPrompt || !analystPrompt.includes("fórmula") || !scoutPrompt.includes("Google Search")) process.exit(3);
const analystRuntime = getAgentRuntimeConfig({}, {code:"ANALYST",model_provider:"gemini",model_id:"gemini-3.8-flash"});
if (analystRuntime.model !== "gemini-4-hydrogen" || analystRuntime.googleSearch) process.exit(4);
const scoutRuntime = getAgentRuntimeConfig({}, {code:"SCOUT",model_provider:"groq",model_id:"llama-3.3-70b-versatile"});
if (scoutRuntime.provider !== "gemini" || scoutRuntime.model !== "gemini-3.8-flash" || scoutRuntime.googleSearch || !scoutRuntime.researchBlocked || scoutRuntime.allowFallback) process.exit(5);
const approvedSearchRuntime = getAgentRuntimeConfig({GEMINI_GROUNDING_ENABLED:"true",GEMINI_GROUNDING_BILLING_APPROVED:"true"}, {code:"SCOUT",model_provider:"gemini",model_id:"gemini-3.8-flash"});
if (!approvedSearchRuntime.googleSearch || approvedSearchRuntime.researchBlocked) process.exit(11);
const oneFlagOnly = getAgentRuntimeConfig({GEMINI_GROUNDING_ENABLED:"true"}, {code:"SCOUT",model_provider:"gemini",model_id:"gemini-3.8-flash"});
if (oneFlagOnly.googleSearch || !oneFlagOnly.researchBlocked) process.exit(12);
const analystCase = getTrainingScenario("ANALYST", getAgentTrainingCases("ANALYST", "[]")[0]);
if (!analystCase.includes("DADOS SINTÉTICOS") || !analystCase.includes("180000 AOA") || !analystCase.includes("300000 AOA")) process.exit(6);
const scoutCase = getTrainingScenario("SCOUT", getAgentTrainingCases("SCOUT", "[]")[0]);
if (!scoutCase.includes("Angola") || !scoutCase.includes("Use Google Search")) process.exit(7);
const rows = [[180000,10],[0,25],[250000,20],[0,40],[120000,15],[0,35],[300000,30],[0,50],[0,20],[150000,15]];
const wins = rows.filter(row => row[0] > 0);
const revenue = wins.reduce((sum,row) => sum + row[0],0);
const avgSale = revenue / wins.length;
const conversion = wins.length / rows.length * 100;
const avgResponse = rows.reduce((sum,row) => sum + row[1],0) / rows.length;
if (revenue !== 1000000 || avgSale !== 200000 || conversion !== 50 || avgResponse !== 26) process.exit(8);
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            text=True,
            capture_output=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_password_hashing_respects_cloudflare_workers_limit(self) -> None:
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        self.assertIn("async function passwordDigest(password,salt,iterations=100000)", worker)
        self.assertNotIn("310000", worker)
        self.assertIn("password_iterations=100000", worker)
        self.assertIn("Number(user.password_iterations||100000)", worker)
        self.assertIn("password_salt,password_iterations,created_by,status", worker)
        self.assertIn(".bind(id,email,name,role,placeholder,salt,100000,session.actor_id,role)", worker)

    def test_phase6_migration_and_governance_invariants(self) -> None:
        migration = (ROOT / "migrations" / "0011_central_knowledge_operational_memory.sql").read_text(encoding="utf-8")
        db = sqlite3.connect(":memory:")
        db.row_factory = sqlite3.Row
        db.executescript("""
            CREATE TABLE d1_migrations (
                migration_id TEXT PRIMARY KEY,
                checksum TEXT,
                description TEXT
            );
            CREATE TABLE knowledge_items (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                content TEXT NOT NULL,
                department TEXT NOT NULL DEFAULT 'Geral',
                source_type TEXT NOT NULL DEFAULT 'founder',
                source_id TEXT,
                access_level TEXT NOT NULL DEFAULT 'company',
                updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            );
            CREATE TABLE role_permissions (
                role TEXT NOT NULL,
                permission_key TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY(role, permission_key)
            );
            INSERT INTO knowledge_items(id,title,content,department,source_type,access_level)
            VALUES('legacy-1','Historical policy','Legacy content awaiting Founder review','Legal','founder','company');
        """)
        db.executescript(migration)

        historical = db.execute("SELECT status,version,content_hash FROM knowledge_items WHERE id='legacy-1'").fetchone()
        self.assertEqual((historical["status"], historical["version"], historical["content_hash"]), ("draft", 1, None))
        snapshot = db.execute(
            "SELECT version,title,content FROM knowledge_item_versions WHERE knowledge_item_id='legacy-1'"
        ).fetchone()
        self.assertEqual((snapshot["version"], snapshot["title"], snapshot["content"]), (1, "Historical policy", "Legacy content awaiting Founder review"))

        permissions = {
            row["role"]: row["enabled"]
            for row in db.execute("SELECT role,enabled FROM role_permissions WHERE permission_key='knowledge.approve'")
        }
        self.assertEqual(permissions, {"founder": 1, "operator": 0, "auditor": 0})

        title, content = "Validated test knowledge", "A temporary test record with no production policy value."
        digest = hashlib.sha256((title + "\n" + content).encode()).hexdigest()
        db.execute(
            """INSERT INTO knowledge_items
               (id,title,content,department,source_type,access_level,knowledge_type,status,version,tags_json,content_hash,created_by)
               VALUES('test-k1',?,?, 'Legal','founder','company','general','draft',1,'[]',?,'ci')""",
            (title, content, digest),
        )
        db.execute(
            """INSERT INTO knowledge_item_versions
               (id,knowledge_item_id,version,title,content,metadata_json,created_by,change_note)
               VALUES('test-k1-v1','test-k1',1,?,?, '{}','ci','initial')""",
            (title, content),
        )
        approved = db.execute(
            """UPDATE knowledge_items SET status='approved',reviewed_by='founder'
               WHERE id='test-k1' AND version=1 AND content_hash IS ? AND status='draft'""",
            (digest,),
        )
        self.assertEqual(approved.rowcount, 1)
        stale = db.execute(
            """UPDATE knowledge_items SET status='rejected'
               WHERE id='test-k1' AND version=1 AND content_hash IS ? AND status='draft'""",
            (digest,),
        )
        self.assertEqual(stale.rowcount, 0)

        revised_title, revised_content = "Validated test knowledge v2", "Edited test content requiring renewed approval."
        revised_hash = hashlib.sha256((revised_title + "\n" + revised_content).encode()).hexdigest()
        edited = db.execute(
            """UPDATE knowledge_items SET title=?,content=?,version=2,status='draft',content_hash=?
               WHERE id='test-k1' AND version=1""",
            (revised_title, revised_content, revised_hash),
        )
        self.assertEqual(edited.rowcount, 1)
        db.execute(
            """INSERT INTO knowledge_item_versions
               (id,knowledge_item_id,version,title,content,metadata_json,created_by,change_note)
               VALUES('test-k1-v2','test-k1',2,?,?, '{}','ci','revision')""",
            (revised_title, revised_content),
        )
        self.assertEqual(
            db.execute("SELECT COUNT(*) FROM knowledge_item_versions WHERE knowledge_item_id='test-k1'").fetchone()[0],
            2,
        )

        memory_title, memory_content = "Test memory", "Temporary operational memory fixture for CI."
        db.execute(
            """INSERT INTO operational_memory
               (id,memory_type,title,content,department,access_level,status,source_type,version,content_hash,created_by)
               VALUES('test-m1','lesson',?,?,'Legal','company','draft','founder',1,?,'ci')""",
            (memory_title, memory_content, hashlib.sha256((memory_title + "\n" + memory_content).encode()).hexdigest()),
        )
        db.execute(
            """INSERT INTO operational_memory_versions
               (id,memory_id,version,title,content,metadata_json,created_by,change_note)
               VALUES('test-m1-v1','test-m1',1,?,?,'{}','ci','initial')""",
            (memory_title, memory_content),
        )

        with self.assertRaises(sqlite3.IntegrityError):
            db.execute("UPDATE knowledge_item_versions SET content='tampered' WHERE id='test-k1-v1'")
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute("DELETE FROM operational_memory_versions WHERE id='test-m1-v1'")

        migration_row = db.execute(
            "SELECT migration_id FROM d1_migrations WHERE migration_id='0011_central_knowledge_operational_memory'"
        ).fetchone()
        self.assertIsNotNone(migration_row)
        db.close()


if __name__ == "__main__":
    unittest.main()
