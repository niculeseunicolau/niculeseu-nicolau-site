import pathlib
import sqlite3
import subprocess
import unittest


ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKER = ROOT / "worker" / "index.js"
MOTHERSHIP = ROOT / "worker" / "mothership.js"
MIGRATION = ROOT / "migrations" / "0017_mothership_dual_channels.sql"


class Phase11MothershipTests(unittest.TestCase):
    def test_javascript_syntax(self):
        for path in (WORKER, MOTHERSHIP):
            result = subprocess.run(
                ["node", "--check", str(path)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(result.returncode, 0, f"{path.name}: {result.stderr}")

    def test_channel_policy_and_allowlists(self):
        script = r"""
import {
  AGENT_CAPABILITY_MATRIX,
  CHANNEL_POLICIES,
  filterChannelTools,
  modelAllowedForChannel,
  providerBillingIsFree,
  modelFreeQuotaIsConfirmed,
  resolveExecutionChannel,
  validateChannelInput
} from "./worker/mothership.js";

const assert = (condition, message) => { if (!condition) throw new Error(message); };
assert(Object.keys(AGENT_CAPABILITY_MATRIX).length === 13, "must keep 12 company agents plus the dedicated Founder Advisor");
assert(resolveExecutionChannel({agentCode:"MOTHER", title:"Resumo de pesquisa semanal"}) === "standard", "simple research should use standard");
assert(resolveExecutionChannel({agentCode:"MOTHER", title:"Implementar arquitectura e integração do pipeline"}) === "advanced", "engineering work should use advanced");
assert(resolveExecutionChannel({agentCode:"SCOUT", requestedChannel:"advanced"}) === "advanced", "authorized explicit channel should be accepted");
assert(modelAllowedForChannel("advanced", "workers_ai", "@cf/zai-org/glm-4.7-flash"), "GLM advanced lane must be allowlisted");
assert(!modelAllowedForChannel("standard", "workers_ai", "@cf/zai-org/glm-5.2"), "unlisted model must fail closed");
assert(CHANNEL_POLICIES.standard.maxInputCharacters < CHANNEL_POLICIES.advanced.maxInputCharacters, "channels need distinct input limits");
assert(validateChannelInput("standard", "texto").input_characters === 5, "input validation must return measured size");

const noBilling = {AI:{}, WORKERS_AI_FREE_QUOTA_CONFIRMED:"true", WORKERS_AI_BILLING_MODE:"free", WORKERS_AI_PLAN_FREE_CONFIRMED:"false"};
assert(!providerBillingIsFree(noBilling, "workers_ai"), "Workers AI requires explicit Free plan confirmation");
const geminiFreeWithoutDataPolicy = {GEMINI_FREE_QUOTA_CONFIRMED:"true", GEMINI_BILLING_MODE:"free"};
assert(!providerBillingIsFree(geminiFreeWithoutDataPolicy, "gemini"), "Gemini Free Tier must require explicit data policy acceptance");
assert(providerBillingIsFree({...geminiFreeWithoutDataPolicy, GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED:"true"}, "gemini"), "Gemini may route only after data policy acceptance");
const freeWorkers = {...noBilling, WORKERS_AI_PLAN_FREE_CONFIRMED:"true", WORKERS_AI_PAID_OVERAGE_DISABLED:"true"};
assert(providerBillingIsFree(freeWorkers, "workers_ai"), "Workers AI can pass only after all free controls are confirmed");
assert(!modelFreeQuotaIsConfirmed(freeWorkers, "workers_ai", "advanced", "@cf/zai-org/glm-4.7-flash"), "model quota must remain blocked until exact channel quota confirmation");
const approvedWorkersModel = {...freeWorkers, WORKERS_AI_MODEL_GLM_47_FLASH_FREE_CONFIRMED:"true"};
assert(modelFreeQuotaIsConfirmed(approvedWorkersModel, "workers_ai", "advanced", "@cf/zai-org/glm-4.7-flash"), "exact model quota confirmation should unlock only its channel");

const tools = [
  {tool_key:"knowledge.search"},
  {tool_key:"web.search"},
  {tool_key:"crm.lead.create"},
  {tool_key:"image.generate"},
  {tool_key:"audio.transcribe"}
];
const scoutWithoutFreeControls = filterChannelTools(tools, "SCOUT", "standard", {TAVILY_API_KEY:"configured"});
assert(scoutWithoutFreeControls.map(x=>x.tool_key).join(",") === "knowledge.search", "Tavily must stay blocked until its free quota and paid-overage controls are confirmed");
const scoutStandard = filterChannelTools(tools, "SCOUT", "standard", {TAVILY_API_KEY:"configured",TAVILY_FREE_QUOTA_CONFIRMED:"true",TAVILY_PAID_OVERAGE_DISABLED:"true"});
assert(scoutStandard.map(x=>x.tool_key).join(",") === "knowledge.search,web.search", "SCOUT may use web search only under confirmed free-only policy");
const producerAdvanced = filterChannelTools(tools, "PRODUCER", "advanced", {
  MEDIA_BUCKET:{}, AI:{},
  WORKERS_AI_FREE_QUOTA_CONFIRMED:"true",
  WORKERS_AI_BILLING_MODE:"free",
  WORKERS_AI_PLAN_FREE_CONFIRMED:"true",
  WORKERS_AI_PAID_OVERAGE_DISABLED:"true",
  WORKERS_AI_MODEL_GLM_47_FLASH_FREE_CONFIRMED:"true"
});
assert(producerAdvanced.map(x=>x.tool_key).join(",") === "knowledge.search", "unimplemented image/audio tools must not be exposed");
const producerPreparation = filterChannelTools(tools.concat([{tool_key:"media.prepare_video"},{tool_key:"document.create"}]), "PRODUCER", "advanced", {});
assert(producerPreparation.map(x=>x.tool_key).join(",") === "knowledge.search,media.prepare_video,document.create", "video preparation should work without R2; binary image/audio must stay blocked");
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-"],
            input=script,
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_migration_is_additive_and_preserves_existing_rows(self):
        db = sqlite3.connect(":memory:")
        db.executescript("""
        CREATE TABLE tasks(
          id TEXT PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL,
          priority TEXT NOT NULL DEFAULT 'normal',
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        );
        CREATE TABLE agents(id TEXT PRIMARY KEY, code TEXT NOT NULL, status TEXT NOT NULL);
        CREATE TABLE agent_tool_catalog(
          tool_key TEXT PRIMARY KEY, category TEXT NOT NULL, description TEXT NOT NULL,
          input_schema_json TEXT NOT NULL DEFAULT '{}', risk_level TEXT NOT NULL,
          requires_human_approval INTEGER NOT NULL DEFAULT 1, enabled INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE agent_tool_permissions(
          agent_id TEXT NOT NULL, tool_key TEXT NOT NULL, permission TEXT NOT NULL DEFAULT 'deny',
          enabled INTEGER NOT NULL DEFAULT 0, scope_json TEXT NOT NULL DEFAULT '{}', granted_by TEXT,
          PRIMARY KEY(agent_id,tool_key)
        );
        CREATE TABLE task_runs(
          id TEXT PRIMARY KEY,
          task_id TEXT NOT NULL,
          started_at TEXT NOT NULL
        );
        CREATE TABLE d1_migrations(
          migration_id TEXT PRIMARY KEY,
          checksum TEXT,
          description TEXT NOT NULL
        );
        INSERT INTO tasks(id,title,status) VALUES('task-1','Existing task','pending');
        INSERT INTO task_runs(id,task_id,started_at) VALUES('run-1','task-1','2026-12-14T00:00:00Z');
        """)
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        task = db.execute("SELECT id,title,status,execution_channel FROM tasks WHERE id='task-1'").fetchone()
        run = db.execute("SELECT id,execution_channel FROM task_runs WHERE id='run-1'").fetchone()
        self.assertEqual(task, ("task-1", "Existing task", "pending", "auto"))
        self.assertEqual(run, ("run-1", "standard"))
        self.assertEqual(
            db.execute("SELECT COUNT(*) FROM d1_migrations WHERE migration_id='0017_mothership_dual_channels'").fetchone()[0],
            1,
        )
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute("UPDATE tasks SET execution_channel='paid' WHERE id='task-1'")

    def test_worker_routes_are_channel_aware_and_free_only_gated(self):
        worker = WORKER.read_text(encoding="utf-8")
        self.assertIn('loadAgentTools(env,agentId,channel="standard",agentCode="")', worker)
        self.assertIn("filterChannelTools(result.results||[],agentCode,channel,env)", worker)
        self.assertIn('const verifierProviders=configuredModelProviders(env,"advanced").filter(provider=>provider!==String(executorProvider||"").toLowerCase())', worker)
        self.assertIn("NO_SECOND_FREE_ONLY_PROVIDER_AVAILABLE", worker)
        self.assertIn('runModel(env,runtime.provider,runtime.model,prompt,{allowFallback:runtime.allowFallback,jsonMode:true,jsonSchema:AGENT_ACTION_PLAN_SCHEMA,channel:runtime.channel', worker)
        self.assertIn('path==="/api/admin/mothership"', worker)


    def test_document_artifact_store_migration_and_links(self):
        migration = ROOT / "migrations" / "0018_document_artifact_store.sql"
        db = sqlite3.connect(":memory:")
        db.execute("PRAGMA foreign_keys=ON")
        db.executescript("""
        CREATE TABLE tasks(id TEXT PRIMARY KEY);
        CREATE TABLE agents(id TEXT PRIMARY KEY);
        CREATE TABLE task_runs(id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id));
        CREATE TABLE task_tool_executions(
          id TEXT PRIMARY KEY,
          task_run_id TEXT NOT NULL REFERENCES task_runs(id),
          task_id TEXT NOT NULL REFERENCES tasks(id),
          agent_id TEXT NOT NULL REFERENCES agents(id)
        );
        CREATE TABLE d1_migrations(
          migration_id TEXT PRIMARY KEY,
          checksum TEXT,
          description TEXT NOT NULL
        );
        INSERT INTO tasks(id) VALUES('task-1');
        INSERT INTO agents(id) VALUES('agent-1');
        INSERT INTO task_runs(id,task_id) VALUES('run-1','task-1');
        INSERT INTO task_tool_executions(id,task_run_id,task_id,agent_id)
          VALUES('exec-1','run-1','task-1','agent-1');
        """)
        db.executescript(migration.read_text(encoding="utf-8"))
        content = "# Deliverable\\n\\n" + ("Validated content. " * 8)
        db.execute(
            "INSERT INTO documents(id,task_tool_execution_id,task_run_id,task_id,agent_id,title,format,content,content_hash,content_length) VALUES(?,?,?,?,?,?,?,?,?,?)",
            ("doc-1", "exec-1", "run-1", "task-1", "agent-1", "Test document", "markdown", content, "a" * 64, len(content)),
        )
        row = db.execute(
            "SELECT id,title,format,content,task_id,agent_id FROM documents WHERE id='doc-1'"
        ).fetchone()
        self.assertEqual(row, ("doc-1", "Test document", "markdown", content, "task-1", "agent-1"))
        self.assertEqual(
            db.execute("SELECT COUNT(*) FROM d1_migrations WHERE migration_id='0018_document_artifact_store'").fetchone()[0],
            1,
        )
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute(
                "INSERT INTO documents(id,task_tool_execution_id,task_run_id,task_id,agent_id,title,format,content,content_hash,content_length) VALUES(?,?,?,?,?,?,?,?,?,?)",
                ("doc-2", "exec-1", "run-1", "task-1", "agent-1", "Duplicate", "markdown", content, "b" * 64, len(content)),
            )

    def test_document_tool_persists_and_exposes_retrievable_artifacts(self):
        worker = WORKER.read_text(encoding="utf-8")
        self.assertIn('INSERT INTO documents(id,task_tool_execution_id,task_run_id,task_id,agent_id,title,format,content,content_hash,content_length)', worker)
        self.assertIn('url.pathname==="/api/admin/documents"&&request.method==="GET"', worker)
        self.assertIn("const documentMatch=url.pathname.match(", worker)
        self.assertIn('path==="/api/admin/documents")return "tasks.read"', worker)
        self.assertIn('download_state:"available_via_admin_documents_api"', worker)


if __name__ == "__main__":
    unittest.main()
