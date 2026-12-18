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


    def test_agent_search_and_manual_integration_test_share_the_tavily_guard(self):
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        self.assertIn('if(!tavilyFreeOnlyAllowed(env))throw new Error("TAVILY_FREE_ONLY_POLICY_NOT_CONFIRMED")', worker)
        self.assertIn('if(provider==="tavily"&&!tavilyFreeOnlyAllowed(env))return json({error:"TAVILY_FREE_ONLY_POLICY_NOT_CONFIRMED"},503)', worker)
        self.assertIn('CONFIGURADO · BLOQUEADO POR POLÍTICA GRATUITA', worker)

    def test_tavily_search_fails_closed_without_both_free_only_confirmations(self):
        script = r"""
import { tavilyFreeOnlyAllowed } from "./worker/mothership.js";
const assert = (condition, message) => { if (!condition) throw new Error(message); };
assert(tavilyFreeOnlyAllowed({}) === false, "missing flags must block Tavily");
assert(tavilyFreeOnlyAllowed({TAVILY_FREE_QUOTA_CONFIRMED:"true"}) === false, "free quota alone is insufficient");
assert(tavilyFreeOnlyAllowed({TAVILY_PAID_OVERAGE_DISABLED:"true"}) === false, "overage control alone is insufficient");
assert(tavilyFreeOnlyAllowed({TAVILY_FREE_QUOTA_CONFIRMED:"true",TAVILY_PAID_OVERAGE_DISABLED:"true"}) === true, "both explicit confirmations are required");
assert(tavilyFreeOnlyAllowed({TAVILY_FREE_QUOTA_CONFIRMED:"TRUE",TAVILY_PAID_OVERAGE_DISABLED:"TRUE"}) === true, "confirmation values are case-insensitive");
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


    def test_backblaze_b2_and_genblaze_documentation_sources_are_narrowly_allowlisted(self):
        script = r"""
import { readPublicRepositoryFile } from "./worker/repository.js";
const allowed = [
  ["backblaze-labs/b2-mcp/deploy/cloudflare-worker/README.md", "backblaze-labs/b2-mcp"],
  ["backblaze-labs/b2-mcp/deploy/cloudflare-worker/worker.ts", "backblaze-labs/b2-mcp"],
  ["backblaze-labs/b2-mcp/docs/deployment/cloudflare-workers.md", "backblaze-labs/b2-mcp"],
  ["backblaze-labs/genblaze/docs/features/manifest-provenance.md", "backblaze-labs/genblaze"],
  ["backblaze-labs/genblaze/docs/features/pipeline.md", "backblaze-labs/genblaze"],
  ["backblaze-labs/genblaze/docs/features/trust-modes.md", "backblaze-labs/genblaze"]
];
const b64 = value => btoa(unescape(encodeURIComponent(value)));
for (const [path, repository] of allowed) {
  let requested = "";
  const content = "# Public documentation";
  const result = await readPublicRepositoryFile({
    path,
    fetchImpl: async url => {
      requested = String(url);
      return new Response(JSON.stringify({
        type: "file", encoding: "base64",
        size: new TextEncoder().encode(content).length,
        sha: "bounded-doc",
        content: b64(content)
      }), { status: 200 });
    }
  });
  if (result.repository !== repository || result.content !== content || result.read_only !== true) {
    throw new Error("Incorrect Backblaze repository response: " + path);
  }
  if (!requested.includes("/repos/" + repository + "/contents/")) {
    throw new Error("Request escaped approved repository: " + requested);
  }
}
let calls = 0;
for (const path of [
  "backblaze-labs/b2-mcp/package.json",
  "backblaze-labs/b2-mcp/deploy/cloudflare-worker/.env",
  "backblaze-labs/genblaze/pyproject.toml",
  "backblaze-labs/genblaze/docs/features/model-registry.md"
]) {
  let rejected = false;
  try {
    await readPublicRepositoryFile({ path, fetchImpl: async () => { calls += 1; return new Response("{}"); } });
  } catch (error) {
    rejected = String(error.message || error).includes("REPOSITORY_PATH_NOT_ALLOWLISTED")
      || String(error.message || error).includes("REPOSITORY_PATH_BLOCKED");
  }
  if (!rejected) throw new Error("Unlisted upstream path was accepted: " + path);
}
if (calls !== 0) throw new Error("Unlisted upstream path reached GitHub");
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


if __name__ == "__main__":
    unittest.main()
