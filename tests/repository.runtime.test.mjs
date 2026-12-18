import test from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { readPublicRepositoryFile } from "../worker/repository.js";

const encoded = value => Buffer.from(value, "utf8").toString("base64");
const responseFor = value => new Response(JSON.stringify({
  type: "file",
  encoding: "base64",
  size: Buffer.byteLength(value),
  sha: "abc123",
  content: encoded(value)
}), { status: 200, headers: { "Content-Type": "application/json" } });

test("repository reader keeps Pechoty source access read-only and path-limited", async () => {
  let requested = "";
  const result = await readPublicRepositoryFile({
    path: "worker/index.js",
    fetchImpl: async url => { requested = String(url); return responseFor("export default {};"); }
  });
  assert.ok(requested.includes("repos/niculeseunicolau/niculeseu-nicolau-site/contents/worker/index.js"));
  assert.equal(result.repository, "niculeseunicolau/niculeseu-nicolau-site");
  assert.equal(result.read_only, true);
});

test("repository reader can consult the official B2 MCP Cloudflare adapter guide", async () => {
  let requested = "";
  const result = await readPublicRepositoryFile({
    path: "backblaze-labs/b2-mcp/deploy/cloudflare-worker/README.md",
    fetchImpl: async url => { requested = String(url); return responseFor("# B2 MCP Cloudflare adapter"); }
  });
  assert.ok(requested.includes("repos/backblaze-labs/b2-mcp/contents/deploy/cloudflare-worker/README.md"));
  assert.equal(result.repository, "backblaze-labs/b2-mcp");
  assert.equal(result.requested_path, "backblaze-labs/b2-mcp/deploy/cloudflare-worker/README.md");
  assert.equal(result.read_only, true);
});

test("repository reader can consult Genblaze provenance and pipeline documentation", async () => {
  for (const path of ["docs/features/manifest-provenance.md", "docs/features/pipeline.md", "docs/features/trust-modes.md"]) {
    const result = await readPublicRepositoryFile({
      path: "backblaze-labs/genblaze/" + path,
      fetchImpl: async url => {
        assert.ok(String(url).includes("repos/backblaze-labs/genblaze/contents/"));
        return responseFor("# Genblaze reference");
      }
    });
    assert.equal(result.repository, "backblaze-labs/genblaze");
    assert.equal(result.read_only, true);
  }
});

test("repository reader rejects unlisted external paths before network access", async () => {
  let requests = 0;
  const fetchImpl = async () => { requests += 1; return responseFor("no"); };
  await assert.rejects(
    () => readPublicRepositoryFile({ path: "backblaze-labs/b2-mcp/package.json", fetchImpl }),
    /REPOSITORY_PATH_NOT_ALLOWLISTED/
  );
  await assert.rejects(
    () => readPublicRepositoryFile({ path: "backblaze-labs/b2-mcp/deploy/cloudflare-worker/.env", fetchImpl }),
    /REPOSITORY_PATH_NOT_ALLOWLISTED|REPOSITORY_PATH_BLOCKED/
  );
  assert.equal(requests, 0);
});
