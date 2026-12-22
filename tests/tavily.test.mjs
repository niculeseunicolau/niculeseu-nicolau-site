import test from "node:test";
import assert from "node:assert/strict";
import {
  requestTavily,
  normalizeTavilyUrl,
  normalizeTavilyUrls,
  buildTavilyExtractResult,
  validateTavilySearchQuery,
  searchTavilyDocs
} from "../worker/tavily.js";

test("Tavily Search uses keyless access before any account key", async () => {
  let calls = 0;
  const result = await requestTavily({ TAVILY_API_KEY: "secret", TAVILY_FREE_QUOTA_CONFIRMED: "false" }, "/search", { query: "Angola media market" }, async (_url, options) => {
    calls += 1;
    assert.equal(options.headers["X-Tavily-Access-Mode"], "keyless");
    assert.equal(options.headers.Authorization, undefined);
    return new Response(JSON.stringify({ results: [{ title: "Source", url: "https://example.org/a", content: "Evidence" }] }), { status: 200 });
  });
  assert.equal(calls, 1);
  assert.equal(result.access_mode, "keyless");
});

test("Tavily keyless mode remains usable without an account API key", async () => {
  let calls = 0;
  const result = await requestTavily({}, "/search", { query: "Angola media market" }, async (_url, options) => {
    calls += 1;
    assert.equal(options.headers["X-Tavily-Access-Mode"], "keyless");
    assert.equal(options.headers.Authorization, undefined);
    return new Response(JSON.stringify({ results: [{ title: "Source", url: "https://example.org/a", content: "Evidence" }] }), { status: 200 });
  });
  assert.equal(calls, 1);
  assert.equal(result.access_mode, "keyless");
});

test("Tavily account-key fallback requires free quota and paid-overage protections", async () => {
  let calls = 0;
  const env = { TAVILY_API_KEY: "secret", TAVILY_FREE_QUOTA_CONFIRMED: "true", TAVILY_PAID_OVERAGE_DISABLED: "true" };
  const result = await requestTavily(env, "/search", { query: "Angola" }, async (_url, options) => {
    calls += 1;
    if (calls === 1) return new Response(JSON.stringify({ detail: { error: "rate limited" } }), { status: 429 });
    assert.equal(options.headers.Authorization, "Bearer secret");
    assert.equal(options.headers["X-Tavily-Access-Mode"], undefined);
    return new Response(JSON.stringify({ results: [{ title: "Source", url: "https://example.org", content: "Evidence" }] }), { status: 200 });
  });
  assert.equal(calls, 2);
  assert.equal(result.access_mode, "free_api_key");
});

test("Tavily never falls back to an account key when overage protection is absent", async () => {
  let calls = 0;
  await assert.rejects(
    requestTavily({ TAVILY_API_KEY: "secret", TAVILY_FREE_QUOTA_CONFIRMED: "true" }, "/search", { query: "Angola" }, async () => {
      calls += 1;
      return new Response(JSON.stringify({ detail: { error: "rate limited" } }), { status: 429 });
    }),
    /TAVILY_HTTP_429/
  );
  assert.equal(calls, 1);
});

test("Tavily keyless requests do not fall back on ordinary provider errors", async () => {
  let calls = 0;
  let caught;
  try {
    await requestTavily({ TAVILY_API_KEY: "secret", TAVILY_FREE_QUOTA_CONFIRMED: "true", TAVILY_PAID_OVERAGE_DISABLED: "true" }, "/search", { query: "Angola" }, async () => {
      calls += 1;
      return new Response(JSON.stringify({ error: "forbidden" }), { status: 403 });
    });
  } catch (error) { caught = error; }
  assert.match(caught.message, /TAVILY_HTTP_403/);
  assert.equal(caught.access_mode, "keyless");
  assert.equal(calls, 1);
});

test("Tavily URL validation rejects local and private destinations", () => {
  assert.equal(normalizeTavilyUrl("https://example.org/article#section"), "https://example.org/article");
  assert.throws(() => normalizeTavilyUrl("http://localhost/admin"), /TAVILY_URL_NOT_ALLOWED/);
  assert.throws(() => normalizeTavilyUrl("http://192.168.1.20/private"), /TAVILY_URL_NOT_ALLOWED/);
  assert.deepEqual(normalizeTavilyUrls(["https://example.org/a#x", "https://example.org/a"]), ["https://example.org/a"]);
});

test("Tavily Extract preserves per-URL failures alongside successful results", () => {
  const result = buildTavilyExtractResult({
    results: [{ url: "https://example.org/a", raw_content: "Extracted page" }],
    failed_results: [{ url: "https://example.org/b", error: "Page unavailable" }]
  }, ["https://example.org/a", "https://example.org/b"], "", "keyless");
  assert.equal(result.results.length, 1);
  assert.equal(result.failed_results.length, 1);
  assert.equal(result.failed_results[0].error, "Page unavailable");
});

test("Tavily search query has bounded length", () => {
  assert.equal(validateTavilySearchQuery("  market Angola  "), "market Angola");
  assert.throws(() => validateTavilySearchQuery("x"), /WEB_SEARCH_QUERY_INVALID/);
});

test("Tavily documentation lookup reads llms.txt then uses .well-known Markdown search without credentials", async () => {
  const captured = [];
  const result = await searchTavilyDocs("Tavily Extract API", async (url, options) => {
    captured.push({ url, options });
    if (url === "https://docs.tavily.com/llms.txt") {
      return new Response("# Documentation index\\n/extract.md", { status: 200, headers: { "Content-Type": "text/plain" } });
    }
    return new Response("# Extract docs\\nOfficial reference", { status: 200, headers: { "Content-Type": "text/markdown" } });
  });
  assert.equal(captured.length, 2);
  assert.equal(captured[0].url, "https://docs.tavily.com/llms.txt");
  const parsed = new URL(captured[1].url);
  assert.equal(parsed.origin, "https://docs.tavily.com");
  assert.equal(parsed.pathname, "/.well-known/search");
  assert.equal(parsed.searchParams.get("q"), "Tavily Extract API");
  assert.equal(captured[1].options.method, "GET");
  assert.equal(captured[1].options.headers.Accept, "text/markdown");
  assert.equal(captured[1].options.headers.Authorization, undefined);
  assert.equal(result.format, "markdown");
  assert.match(result.documentation_index, /extract.md/);
  assert.match(result.content, /Official reference/);
});
