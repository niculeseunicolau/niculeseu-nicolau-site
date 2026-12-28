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
        self.assertIn('function configuredModelProviders(env,channel="standard")', worker)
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
        self.assertIn("profile_revision:3", worker)
        self.assertIn("TAVILY_API_KEY", worker)
        self.assertIn("web.search", worker)
        self.assertIn("RESEARCH_PROVIDER_NOT_CONFIGURED", worker)
        self.assertNotIn("groundingMetadata", worker)
        self.assertIn('function configuredModelProviders(env,channel="standard")', worker)
        self.assertIn('if(provider==="workers_ai"){', worker)
        self.assertIn("WORKERS_AI_FREE_QUOTA_CONFIRMED", worker)
        self.assertIn("WORKERS_AI_PAID_OVERAGE_DISABLED", worker)
        self.assertIn("fallback:false", worker)
        self.assertNotIn('workers_ai:Object.freeze(', worker)
        self.assertNotIn('if(provider==="groq"){', worker)
        self.assertNotIn('if(provider==="groq"){', worker)
        self.assertNotIn("JSON.parse(raw.slice(start,end+1))", worker)
        self.assertIn('{allowFallback:false,channel,dataScope}', worker)
        self.assertNotIn("openai/gpt-oss-20b", worker)
        self.assertNotIn("GROQ_", worker)
        self.assertNotIn("api.groq.com", worker)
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
        self.assertIn("`0011_central_knowledge_operational_memory.sql` | Governed knowledge, immutable versions and approved operational memory | Applied and verified", readme)
        self.assertIn("`0017_mothership_dual_channels.sql`", readme)
        self.assertIn("`0018_document_artifact_store.sql`", readme)
        self.assertIn("`0019_operational_archive_editorial_and_retry_recovery.sql`", readme)
        self.assertIn("`0020_social_hub_dispatch.sql`", readme)
        self.assertIn("Pechoty company profile seeded as a draft for Founder review", readme)
        self.assertIn("company profile seeded as a draft", readme)
        self.assertIn("five-minute Cron Trigger", readme)

    def test_training_assessment_json_parser_and_schema(self) -> None:
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        start = worker.index("function extractJsonObject(text){")
        end = worker.index("async function runModel", start)
        helpers = worker[start:end]
        script = 'const { resolveExecutionChannel, channelModel, normalizeExecutionChannel, modelAllowedForChannel } = await import("./worker/mothership.js"); const { buildCommercialExecutionContract, getCommercialGrowthCurriculum, getCommercialGrowthPracticeCase } = await import("./worker/commercial-training.js"); ' + helpers + r"""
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
if (parsed.score !== 86 || parsed.criteria.length !== 2) throw new Error("RUNTIME_ASSERTION_1");
const direct = parseTrainingAssessment(valid, rubric);
if (direct.score !== 86) throw new Error("RUNTIME_ASSERTION_2");
let malformedRejected = false;
try { extractJsonObject('prefix {"score":91,}'); } catch { malformedRejected = true; }
if (!malformedRejected) throw new Error("RUNTIME_ASSERTION_3");
let invalidSchemaRejected = false;
try { validateTrainingAssessment({score: 101, passed: true, critical_failure: false, criteria: [], feedback: "x", corrections: []}, rubric); } catch { invalidSchemaRejected = true; }
if (!invalidSchemaRejected) throw new Error("RUNTIME_ASSERTION_4");
let missingCriterionRejected = false;
try { validateTrainingAssessment({...valid, criteria: valid.criteria.slice(0, 1)}, rubric); } catch { missingCriterionRejected = true; }
if (!missingCriterionRejected) throw new Error("RUNTIME_ASSERTION_5");
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-"],
            input=script,
            cwd=ROOT,
            text=True,
            capture_output=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_agent_profiles_model_routing_and_training_data(self) -> None:
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        start = worker.index("const AGENT_OPERATING_PROFILES = {")
        end = worker.index("async function runModel(env,provider,model,prompt,options={})", start)
        helpers = worker[start:end]
        agent_output = (ROOT / "worker" / "agent-output.js").read_text(encoding="utf-8").replace("export function parseAgentActionPlan", "function parseAgentActionPlan")
        script = 'const { resolveExecutionChannel, channelModel, normalizeExecutionChannel, modelAllowedForChannel } = await import("./worker/mothership.js"); const { buildCommercialExecutionContract, getCommercialGrowthCurriculum, getCommercialGrowthPracticeCase } = await import("./worker/commercial-training.js"); const { loadAgentSkills } = await import("./worker/agent-skills.js"); ' + helpers + "\n" + agent_output + r"""
const codes = ["ADMIN","ANALYST","COMMUNITY","CREATOR","MARKETING","MOTHER","OPERATIONS","PRODUCER","RESEARCH","SALES","SCOUT","SUPPORT"];
if (Object.keys(AGENT_OPERATING_PROFILES).length !== 13) throw new Error("RUNTIME_ASSERTION_1");
for (const code of codes) {
  const profile = getAgentOperatingProfile(code);
  if (!profile.mission || !profile.method.length || !profile.deliverable.length || !profile.gate.length) throw new Error("RUNTIME_ASSERTION_2");
  const rubric = getAgentTrainingRubric(code, "[]");
  const cases = getAgentTrainingCases(code, "[]");
  if (rubric.length !== 5 || rubric.reduce((sum,item) => sum + item.weight, 0) !== 100 || cases.length !== 4) throw new Error("RUNTIME_ASSERTION_9");
  if (!getAgentTrainingCurriculum(code).methodology.length) throw new Error("RUNTIME_ASSERTION_10");
}
const analystPrompt = buildAgentExecutionPrompt({code:"ANALYST",name:"Analyst",department:"BI",purpose:"Metrics",skills_json:"[]",instructions:""}, "Analyse", "Approved context", "training");
const scoutPrompt = buildAgentExecutionPrompt({code:"SCOUT",name:"Scout",department:"Research",purpose:"Research",skills_json:"[]",instructions:""}, "Market scan", "Approved context", "training");
if (analystPrompt === scoutPrompt || !analystPrompt.includes("fórmula") || !scoutPrompt.includes("web.search")) throw new Error("RUNTIME_ASSERTION_3");
const analystRuntime = getAgentRuntimeConfig({}, {code:"ANALYST",model_provider:"gemini",model_id:"gemini-3.8-flash"});
if (analystRuntime.model !== "gemini-3.8-flash" || analystRuntime.allowFallback !== true) throw new Error("ANALYST_RUNTIME:"+JSON.stringify(analystRuntime));
const scoutRuntime = getAgentRuntimeConfig({}, {code:"SCOUT",model_provider:"groq",model_id:"llama-3.3-70b-versatile"});
if (scoutRuntime.provider !== "gemini" || scoutRuntime.model !== "gemini-3.5-flash-lite" || scoutRuntime.allowFallback !== true) throw new Error("SCOUT_RUNTIME:"+JSON.stringify(scoutRuntime));
const keylessSearchRuntime = getAgentRuntimeConfig({}, {code:"SCOUT",model_provider:"gemini",model_id:"gemini-3.8-flash"});
if (keylessSearchRuntime.researchBlocked || keylessSearchRuntime.researchAccessMode !== "tavily_keyless") throw new Error("RUNTIME_ASSERTION_15");
const keylessWithAccountKey = getAgentRuntimeConfig({TAVILY_API_KEY:"configured",TAVILY_FREE_QUOTA_CONFIRMED:"false",TAVILY_PAID_OVERAGE_DISABLED:"false"}, {code:"SCOUT",model_provider:"gemini",model_id:"gemini-3.8-flash"});
if (keylessWithAccountKey.researchBlocked || keylessWithAccountKey.provider !== "gemini" || keylessWithAccountKey.model !== "gemini-3.5-flash-lite" || keylessWithAccountKey.allowFallback !== true) throw new Error("RUNTIME_ASSERTION_11");
const noSearchKey = getAgentRuntimeConfig({GEMINI_API_KEY:"configured"}, {code:"SCOUT",model_provider:"workers_ai",model_id:"model"});
if (noSearchKey.provider !== "gemini" || noSearchKey.model !== "gemini-3.5-flash-lite") throw new Error("RUNTIME_ASSERTION_12:"+JSON.stringify(noSearchKey));
const actionPlan = parseAgentActionPlan({deliverable_type:"crm_operation",deliverable:"A concrete deliverable with enough detail to pass the minimum execution contract and be stored for review.",tool_calls:[{tool:"knowledge.search",arguments:{query:"approved company services"}}],notes:[]},[{tool_key:"knowledge.search"}]);
if (actionPlan.tool_calls.length !== 1 || actionPlan.tool_calls[0].tool !== "knowledge.search") throw new Error("RUNTIME_ASSERTION_13");
let unauthorizedToolRejected=false;try{parseAgentActionPlan({deliverable_type:"document",deliverable:"A concrete deliverable with enough detail to pass the minimum execution contract and be stored for review.",tool_calls:[{tool:"payment.execute",arguments:{amount:1}}],notes:[]},[{tool_key:"knowledge.search"}]);}catch{unauthorizedToolRejected=true;}
if (!unauthorizedToolRejected) throw new Error("RUNTIME_ASSERTION_14");
const analystCase = getTrainingScenario("ANALYST", getAgentTrainingCases("ANALYST", "[]")[0]);
if (!analystCase.includes("DADOS SINTÉTICOS") || !analystCase.includes("180000 AOA") || !analystCase.includes("300000 AOA")) throw new Error("RUNTIME_ASSERTION_6");
const scoutCase = getTrainingScenario("SCOUT", getAgentTrainingCases("SCOUT", "[]")[0]);
if (!scoutCase.includes("Angola") || !scoutCase.includes("web.search")) throw new Error("RUNTIME_ASSERTION_7");
const rows = [[180000,10],[0,25],[250000,20],[0,40],[120000,15],[0,35],[300000,30],[0,50],[0,20],[150000,15]];
const wins = rows.filter(row => row[0] > 0);
const revenue = wins.reduce((sum,row) => sum + row[0],0);
const avgSale = revenue / wins.length;
const conversion = wins.length / rows.length * 100;
const avgResponse = rows.reduce((sum,row) => sum + row[1],0) / rows.length;
if (revenue !== 1000000 || avgSale !== 200000 || conversion !== 50 || avgResponse !== 26) throw new Error("RUNTIME_ASSERTION_8");
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-"],
            input=script,
            cwd=ROOT,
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



    def test_agent_execution_contract_and_tool_migration(self) -> None:
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        syntax = subprocess.run(
            ["node", "--check", str(ROOT / "worker" / "index.js")],
            text=True,
            capture_output=True,
            check=False,
        )
        self.assertEqual(syntax.returncode, 0, syntax.stderr)
        self.assertIn("task_tool_executions", worker)
        self.assertIn("AGENT_ACTION_PLAN_SCHEMA", worker)
        self.assertIn("CRM_LEAD_DATA_NOT_PRESENT_IN_TASK", worker)
        self.assertIn("TAVILY_API_KEY", worker)
        self.assertNotIn("googleSearch", worker)
        self.assertNotIn("geminiReply", worker)

        migration = (ROOT / "migrations" / "0012_agent_execution_tools.sql").read_text(encoding="utf-8")
        db = sqlite3.connect(":memory:")
        db.executescript("""
            CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT);
            CREATE TABLE agents(id TEXT PRIMARY KEY, code TEXT NOT NULL, status TEXT NOT NULL);
            CREATE TABLE tasks(id TEXT PRIMARY KEY);
            CREATE TABLE task_runs(id TEXT PRIMARY KEY);
            CREATE TABLE agent_tool_catalog(
                tool_key TEXT PRIMARY KEY, category TEXT NOT NULL, description TEXT NOT NULL,
                input_schema_json TEXT NOT NULL DEFAULT '{}',
                risk_level TEXT NOT NULL, requires_human_approval INTEGER NOT NULL DEFAULT 1,
                enabled INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE agent_tool_permissions(
                agent_id TEXT NOT NULL, tool_key TEXT NOT NULL, permission TEXT NOT NULL DEFAULT 'deny',
                enabled INTEGER NOT NULL DEFAULT 0, scope_json TEXT NOT NULL DEFAULT '{}',
                granted_by TEXT, PRIMARY KEY(agent_id,tool_key)
            );
            INSERT INTO agent_tool_catalog(tool_key,category,description,input_schema_json,risk_level,requires_human_approval,enabled) VALUES
              ('booking.confirm','booking','Confirm booking','{}','high',1,0),
              ('crm.lead.create','crm','Create CRM lead','{}','medium',1,0),
              ('knowledge.search','knowledge','Search approved knowledge','{}','low',1,0),
              ('messaging.send','messaging','Send message','{}','high',1,0),
              ('payment.execute','finance','Execute payment','{}','critical',1,0);
        """)
        codes = ["ADMIN","ANALYST","COMMUNITY","CREATOR","MARKETING","MOTHER","OPERATIONS","PRODUCER","RESEARCH","SALES","SCOUT","SUPPORT"]
        for code in codes:
            db.execute("INSERT INTO agents(id,code,status) VALUES(?,?, 'active')", (code.lower(), code))
        db.executescript(migration)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM task_tool_executions").fetchone()[0], 0)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM agent_tool_permissions WHERE tool_key='knowledge.search' AND permission='allow' AND enabled=1").fetchone()[0], 12)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM agent_tool_permissions WHERE tool_key='crm.lead.create' AND permission='allow' AND enabled=1").fetchone()[0], 2)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM agent_tool_permissions WHERE tool_key='web.search' AND permission='allow' AND enabled=1").fetchone()[0], 2)
        self.assertEqual(db.execute("SELECT enabled FROM agent_tool_catalog WHERE tool_key='payment.execute'").fetchone()[0], 0)
        self.assertEqual(db.execute("SELECT enabled FROM agent_tool_catalog WHERE tool_key='messaging.send'").fetchone()[0], 0)
        self.assertEqual(db.execute("SELECT enabled FROM agent_tool_catalog WHERE tool_key='booking.confirm'").fetchone()[0], 0)
        self.assertIsNotNone(db.execute("SELECT migration_id FROM d1_migrations WHERE migration_id='0012_agent_execution_tools'").fetchone())
        db.close()
    def test_migration_prefixes_are_unique_except_documented_legacy_pairs(self) -> None:
        migrations = sorted((ROOT / "migrations").glob("*.sql"))
        prefixes: dict[str, list[str]] = {}
        for migration in migrations:
            prefix = migration.name.split("_", 1)[0]
            prefixes.setdefault(prefix, []).append(migration.name)
        duplicates = {key for key, values in prefixes.items() if len(values) > 1}
        self.assertEqual(duplicates, {"0003", "0017"})
        self.assertTrue((ROOT / "migrations" / "0019_operational_archive_editorial_and_retry_recovery.sql").exists())
        self.assertTrue((ROOT / "migrations" / "0020_social_hub_dispatch.sql").exists())
        self.assertTrue((ROOT / "migrations" / "0021_event_driven_read_tools.sql").exists())
        migration_0021 = (ROOT / "migrations" / "0021_event_driven_read_tools.sql").read_text(encoding="utf-8")
        self.assertIn("'crm.lead.read'", migration_0021)
        self.assertIn("'customer.conversation.read'", migration_0021)
        self.assertIn("'medium'", migration_0021)


    def test_observability_sampling_is_bounded_for_cost_control(self) -> None:
        config = (ROOT / "wrangler.toml").read_text(encoding="utf-8")
        self.assertIn("[observability]\nenabled = true\nhead_sampling_rate = 0.1", config)
        self.assertIn("[observability.logs]\nenabled = true\nhead_sampling_rate = 0.1", config)
        self.assertIn("[observability.traces]\nenabled = true\nhead_sampling_rate = 0.01", config)


if __name__ == "__main__":
    unittest.main()
