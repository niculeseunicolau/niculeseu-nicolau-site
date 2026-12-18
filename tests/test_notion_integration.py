import pathlib
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class NotionIntegrationTests(unittest.TestCase):
    def test_notion_adapter_is_read_only_and_does_not_leak_credentials(self):
        script = r"""
import assert from "node:assert/strict";
import { testNotionConnection, searchNotion } from "./worker/notion.js";
const calls = [];
globalThis.fetch = async (url, options) => {
  calls.push({url, options});
  if (String(url).endsWith("/users/me")) {
    return new Response(JSON.stringify({id:"bot-1",name:"Pechoty Bot"}), {status:200});
  }
  return new Response(JSON.stringify({results:[{id:"page-1",object:"page",url:"https://www.notion.so/page-1",last_edited_time:"2026-12-18T00:00:00Z",properties:{Name:{type:"title",title:[{plain_text:"Plano operacional"}]}}}],has_more:false}), {status:200});
};
const env = {NOTION_API_KEY:"secret-token"};
const identity = await testNotionConnection(env);
assert.equal(identity.ok,true);
assert.equal(identity.bot_name,"Pechoty Bot");
assert.equal(identity.writes_enabled,false);
const results = await searchNotion(env,"  plano  ");
assert.equal(results.results[0].title,"Plano operacional");
assert.equal(results.results.length,1);
assert.equal(calls[0].options.headers.Authorization,"Bearer secret-token");
assert.equal(calls[1].options.method,"POST");
assert.equal(JSON.parse(calls[1].options.body).query,"plano");
assert.equal(JSON.parse(calls[1].options.body).page_size,10);
assert.equal(results.writes_enabled,false);
assert.equal(JSON.stringify(results).includes("secret-token"),false);
let blocked=false;
try { await searchNotion({}, "x"); } catch (error) { blocked=error.message==="NOTION_NOT_CONFIGURED"; }
assert.equal(blocked,true);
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

    def test_worker_exposes_notion_only_behind_integration_permissions(self):
        worker = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
        self.assertIn('path==="/api/admin/integrations/notion/search")return "integrations.read"', worker)
        self.assertIn('path==="/api/admin/integrations/notion/test")return "integrations.test"', worker)
        self.assertIn('if(url.pathname==="/api/admin/integrations/notion/search"&&request.method==="GET")', worker)
        self.assertIn('if(url.pathname==="/api/admin/integrations/notion/test"&&request.method==="POST")', worker)
        self.assertIn('notion:(()=>{const last=latest.notion||null,configured=Boolean(env.NOTION_API_KEY)', worker)
        self.assertIn("writes_enabled:false", worker)


if __name__ == "__main__":
    unittest.main()
