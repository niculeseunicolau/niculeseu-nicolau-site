import pathlib
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0022_public_repository_read_tool.sql"


class Phase11CPublicRepositoryReadTests(unittest.TestCase):
    def test_public_repository_reader_is_allowlisted_bounded_and_read_only(self):
        script = r"""
import { readPublicRepositoryFile } from "./worker/repository.js";
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const rejects = async (operation, pattern) => {
  let thrown = null;
  try { await operation(); } catch (error) { thrown = error; }
  if (!thrown) throw new Error("Expected operation to reject");
  if (pattern && !pattern.test(String(thrown.message || thrown))) throw new Error("Unexpected rejection: " + String(thrown.message || thrown));
};
const b64 = value => btoa(unescape(encodeURIComponent(value)));
let captured = null;
const fetchImpl = async (url, options) => {
  captured = {url, options};
  return new Response(JSON.stringify({
    type: "file", encoding: "base64", size: new TextEncoder().encode("Pechoty — código").length,
    sha: "abc123", content: b64("Pechoty — código")
  }), {status: 200, headers: {"Content-Type":"application/json"}});
};
const result = await readPublicRepositoryFile({path:"worker/index.js",fetchImpl});
assert(result.content === "Pechoty — código", "UTF-8 file content must be decoded");
assert(result.ref === "main" && result.read_only === true, "reader must pin to main and remain read-only");
assert(captured.url === "https://api.github.com/repos/niculeseunicolau/niculeseu-nicolau-site/contents/worker/index.js?ref=main", "reader must use only the allowlisted repository");
assert(!Object.keys(captured.options.headers).some(k => k.toLowerCase() === "authorization"), "reader must not use credentials");
for (const path of ["../README.md","worker/../../README.md","/README.md",".env","secrets/api-token.json","keys/private.pem","admin.html",".github/workflows/ci.yml","docs/private-notes.md"]) {
  let called = false;
  await rejects(() => readPublicRepositoryFile({path,fetchImpl:async()=>{called=true;return new Response("{}")}}));
  assert(!called, "blocked path must not call GitHub: " + path);
}
await rejects(() => readPublicRepositoryFile({path:"README.md",fetchImpl:async()=>new Response(JSON.stringify({type:"file",encoding:"base64",size:16001,content:""}),{status:200})}), /REPOSITORY_FILE_SIZE_LIMIT/);
await rejects(() => readPublicRepositoryFile({path:"worker/missing.md",fetchImpl:async()=>new Response("{}",{status:404})}), /REPOSITORY_FILE_NOT_FOUND/);
await rejects(() => readPublicRepositoryFile({path:"README.md",fetchImpl:async()=>new Response("{}",{status:403})}), /GITHUB_API_RATE_LIMIT_OR_FORBIDDEN/);
const leaked = "ghp_123456789012345678901234567890123456";
await rejects(() => readPublicRepositoryFile({path:"README.md",fetchImpl:async()=>new Response(JSON.stringify({type:"file",encoding:"base64",size:new TextEncoder().encode(leaked).length,content:b64(leaked)}),{status:200})}), /REPOSITORY_CONTENT_SECRET_PATTERN_BLOCKED/);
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

    def test_migration_adds_only_the_read_only_public_repository_tool_and_scoped_grants(self):
        import sqlite3
        db = sqlite3.connect(":memory:")
        db.executescript("""
        CREATE TABLE agents(id TEXT PRIMARY KEY, code TEXT NOT NULL, status TEXT NOT NULL);
        CREATE TABLE agent_tool_catalog(
          tool_key TEXT PRIMARY KEY, category TEXT NOT NULL, description TEXT NOT NULL,
          input_schema_json TEXT NOT NULL DEFAULT '{}', risk_level TEXT NOT NULL,
          requires_human_approval INTEGER NOT NULL DEFAULT 1, enabled INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT
        );
        CREATE TABLE agent_tool_permissions(
          agent_id TEXT NOT NULL, tool_key TEXT NOT NULL, permission TEXT NOT NULL DEFAULT 'deny',
          enabled INTEGER NOT NULL DEFAULT 0, scope_json TEXT NOT NULL DEFAULT '{}', granted_by TEXT,
          PRIMARY KEY(agent_id,tool_key)
        );
        CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT NOT NULL);
        INSERT INTO agents(id,code,status) VALUES
          ('m','MOTHER','active'),('s','SCOUT','active'),('r','RESEARCH','active'),
          ('a','ANALYST','active'),('o','OPERATIONS','active'),('x','ADMIN','active'),
          ('c','CREATOR','active'),('sales','SALES','active');
        """)
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        grants = db.execute(
            "SELECT a.code,p.permission,p.enabled,p.scope_json FROM agent_tool_permissions p JOIN agents a ON a.id=p.agent_id WHERE p.tool_key='repo.read_file' ORDER BY a.code"
        ).fetchall()
        self.assertEqual([row[0] for row in grants], ["ADMIN","ANALYST","MOTHER","OPERATIONS","RESEARCH","SCOUT"])
        self.assertTrue(all(row[1] == "allow" and row[2] == 1 for row in grants))
        tool = db.execute("SELECT enabled,requires_human_approval,risk_level FROM agent_tool_catalog WHERE tool_key='repo.read_file'").fetchone()
        self.assertEqual(tool, (1,0,"low"))
        self.assertEqual(db.execute("SELECT COUNT(*) FROM d1_migrations WHERE migration_id='0022_public_repository_read_tool'").fetchone()[0], 1)

    def test_agent_tool_matrix_and_runtime_allowlist_include_only_authorized_agents(self):
        script = r"""
import { AGENT_TOOL_CAPABILITY_MATRIX } from "./worker/mothership.js";
const assert = (condition, message) => { if (!condition) throw new Error(message); };
for (const code of ["MOTHER","SCOUT","RESEARCH","ANALYST","OPERATIONS","ADMIN"]) {
  assert(AGENT_TOOL_CAPABILITY_MATRIX[code].includes("repo.read_file"), code + " must be eligible");
}
for (const code of ["CREATOR","MARKETING","SALES","PRODUCER","SUPPORT","COMMUNITY"]) {
  assert(!AGENT_TOOL_CAPABILITY_MATRIX[code].includes("repo.read_file"), code + " must not be eligible");
}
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


    def test_tavily_keyless_status_requires_a_keyless_test_event(self):
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        self.assertIn('access_mode:String(payload.access_mode||"").toLowerCase()||null', worker)
        self.assertIn('last?.access_mode==="keyless"&&last?.status==="success"', worker)
        self.assertIn('KEYLESS · DISPONÍVEL · TESTE PENDENTE', worker)
        self.assertIn('CHAVE DE CONTA TESTADA · KEYLESS PENDENTE', worker)
        self.assertIn('access_mode:provider==="tavily"?(e?.access_mode||providerTestAccessMode):null', worker)
        self.assertIn('keyless_tested:tavilyStatus.keyless_tested', worker)
        self.assertNotIn('state:"KEYLESS · PESQUISA E EXTRACÇÃO DISPONÍVEIS"', worker)

    def test_keyless_tavily_removes_legacy_api_key_research_block(self):
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        self.assertIn('researchBlocked:false,researchAccessMode:"tavily_keyless"', worker)
        self.assertNotIn('researchBlocked:!env.TAVILY_API_KEY', worker)
        self.assertNotIn('RESEARCH_PROVIDER_NOT_CONFIGURED: configure TAVILY_API_KEY', worker)
        self.assertIn('keylessProvider||eligible.has(provider)', worker)
        self.assertIn('KEYLESS · DISPONÍVEL · TESTE PENDENTE', worker)

    def test_agent_search_and_manual_integration_test_use_keyless_with_guarded_account_fallback(self):
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        tavily = (ROOT / "worker" / "tavily.js").read_text(encoding="utf-8")
        self.assertIn('requestTavily(env,"/search"', worker)
        self.assertIn('requestTavily(env,"/extract"', worker)
        self.assertIn('const searchResponse=await requestTavily(env,"/search"', worker)
        self.assertIn('const extractResponse=await requestTavily(env,"/extract"', worker)
        self.assertIn('search_access_mode:searchResponse.access_mode', worker)
        self.assertIn('extract_access_mode:extractResponse.access_mode', worker)
        self.assertIn('accessModes.every(mode=>mode==="keyless")?"keyless"', worker)
        self.assertIn('format:"markdown",include_usage:true', worker)
        self.assertNotIn('format:"markdown",include_published_date:true', worker)
        self.assertIn('searchTavilyDocs(query)', worker)
        self.assertIn('https://docs.tavily.com/.well-known/search', (ROOT / "worker" / "tavily.js").read_text(encoding="utf-8"))
        self.assertIn('KEYLESS · DISPONÍVEL · TESTE PENDENTE', worker)
        self.assertNotIn('state:"KEYLESS · PESQUISA E EXTRACÇÃO DISPONÍVEIS"', worker)
        self.assertIn('"X-Tavily-Access-Mode": "keyless"', tavily)
        self.assertIn('env?.TAVILY_FREE_QUOTA_CONFIRMED === "true"', tavily)
        self.assertIn('env?.TAVILY_PAID_OVERAGE_DISABLED === "true"', tavily)
        self.assertIn('if (!error?.quotaExceeded || !canUseAccountKey)', tavily)
        self.assertIn('error.access_mode = "keyless"', tavily)
        self.assertIn('fallbackError.access_mode = "free_api_key"', tavily)
        self.assertIn('access_mode:provider==="tavily"?(e?.access_mode||providerTestAccessMode):null', worker)


if __name__ == "__main__":
    unittest.main()
