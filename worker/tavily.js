const API_BASE = "https://api.tavily.com";
const MAX_EXTRACT_URLS = 5;
const MAX_QUERY_LENGTH = 400;
const MAX_EXTRACT_QUERY_LENGTH = 500;
const MAX_CONTENT_LENGTH = 12000;

function isPrivateHostname(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (host.includes(":")) {
    // Reject IPv6 literals entirely; this avoids loopback, link-local and ULA targets.
    return true;
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    const octets = host.split(".").map(Number);
    if (octets.some(value => value > 255)) return true;
    return octets[0] === 0 || octets[0] === 10 || octets[0] === 127
      || (octets[0] === 169 && octets[1] === 254)
      || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
      || (octets[0] === 192 && octets[1] === 168)
      || octets[0] >= 224;
  }
  return false;
}

export function normalizeTavilyUrl(value) {
  let parsed;
  try { parsed = new URL(String(value || "").trim()); } catch { throw new Error("TAVILY_URL_INVALID"); }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password || isPrivateHostname(parsed.hostname)) {
    throw new Error("TAVILY_URL_NOT_ALLOWED");
  }
  parsed.hash = "";
  return parsed.href;
}

export function normalizeTavilyUrls(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_EXTRACT_URLS) {
    throw new Error("TAVILY_EXTRACT_URLS_INVALID");
  }
  return [...new Set(value.map(normalizeTavilyUrl))];
}

function responseError(status, payload) {
  const detail = payload?.detail;
  const message = typeof detail === "string" ? detail
    : detail?.error || payload?.error || payload?.message || "TAVILY_REQUEST_FAILED";
  const error = new Error("TAVILY_HTTP_" + status + ":" + String(message).slice(0, 240));
  error.status = status;
  error.quotaExceeded = status === 429 || status === 432 || status === 433;
  return error;
}

async function callApi(endpoint, body, headers, fetchImpl) {
  const response = await fetchImpl(API_BASE + endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw responseError(response.status, payload);
  return payload;
}

/**
 * Keyless Search/Extract is always attempted first. An account key is used only
 * when both account-level free-quota and paid-overage protections are explicitly
 * confirmed in Worker vars. A keyless rate-limit response never triggers paid use.
 */
export async function requestTavily(env, endpoint, body, fetchImpl = fetch) {
  if (!["/search", "/extract"].includes(endpoint)) throw new Error("TAVILY_ENDPOINT_NOT_ALLOWED");
  try {
    const data = await callApi(endpoint, body, { "X-Tavily-Access-Mode": "keyless" }, fetchImpl);
    return { data, access_mode: "keyless" };
  } catch (error) {
    const canUseAccountKey = Boolean(env?.TAVILY_API_KEY)
      && env?.TAVILY_FREE_QUOTA_CONFIRMED === "true"
      && env?.TAVILY_PAID_OVERAGE_DISABLED === "true";
    if (!error?.quotaExceeded || !canUseAccountKey) {
      if (error && typeof error === "object") error.access_mode = "keyless";
      throw error;
    }
    try {
      const data = await callApi(endpoint, body, { Authorization: "Bearer " + env.TAVILY_API_KEY }, fetchImpl);
      return { data, access_mode: "free_api_key" };
    } catch (fallbackError) {
      if (fallbackError && typeof fallbackError === "object") fallbackError.access_mode = "free_api_key";
      throw fallbackError;
    }
  }
}

export function buildTavilySearchResult(data, query, accessMode) {
  const results = (Array.isArray(data?.results) ? data.results : []).map(item => {
    let url = "";
    try { url = normalizeTavilyUrl(item.url); } catch {}
    return {
      title: String(item.title || "").slice(0, 300),
      url,
      content: String(item.content || "").slice(0, 1800),
      published_date: item.published_date || null,
      score: Number(item.score) || 0
    };
  }).filter(item => item.url && item.title && item.content);
  if (!results.length) throw new Error("TAVILY_NO_VERIFIABLE_RESULTS");
  return {
    query,
    provider: "tavily",
    access_mode: accessMode,
    results,
    request_id: data?.request_id || null,
    usage: data?.usage || null
  };
}

export function buildTavilyExtractResult(data, urls, query, accessMode) {
  const results = (Array.isArray(data?.results) ? data.results : []).map(item => {
    let url = "";
    try { url = normalizeTavilyUrl(item.url); } catch {}
    return {
      url,
      content: String(item.raw_content || "").slice(0, MAX_CONTENT_LENGTH),
      published_date: item.published_date || null
    };
  }).filter(item => item.url && item.content);
  const failedResults = (Array.isArray(data?.failed_results) ? data.failed_results : []).map(item => ({
    url: (() => { try { return normalizeTavilyUrl(item.url); } catch { return ""; } })(),
    error: String(item.error || "EXTRACTION_FAILED").slice(0, 240)
  })).filter(item => item.url);
  if (!results.length && !failedResults.length) throw new Error("TAVILY_EXTRACT_EMPTY_RESPONSE");
  return {
    provider: "tavily",
    access_mode: accessMode,
    query: query || null,
    requested_urls: urls,
    results,
    failed_results: failedResults,
    request_id: data?.request_id || null,
    usage: data?.usage || null
  };
}

export function validateTavilySearchQuery(value) {
  const query = String(value || "").trim();
  if (query.length < 4 || query.length > MAX_QUERY_LENGTH) throw new Error("WEB_SEARCH_QUERY_INVALID");
  return query;
}

export function validateTavilyExtractQuery(value) {
  const query = String(value || "").trim();
  if (query.length > MAX_EXTRACT_QUERY_LENGTH) throw new Error("WEB_EXTRACT_QUERY_INVALID");
  return query;
}

/**
 * Search Tavily's own documentation index. This is a documentation-site search
 * endpoint, not the Tavily production Search API.
 */
export async function searchTavilyDocs(value, fetchImpl = fetch) {
  const query = validateTavilySearchQuery(value);
  const indexUrl = "https://docs.tavily.com/llms.txt";
  const indexResponse = await fetchImpl(indexUrl, {
    method: "GET",
    headers: { Accept: "text/plain" },
    signal: AbortSignal.timeout(15000)
  });
  const documentationIndex = String(await indexResponse.text()).trim();
  if (!indexResponse.ok) throw new Error("TAVILY_DOCS_INDEX_HTTP_" + indexResponse.status);
  if (!documentationIndex) throw new Error("TAVILY_DOCS_INDEX_EMPTY");

  const url = new URL("https://docs.tavily.com/.well-known/search");
  url.searchParams.set("q", query);
  const response = await fetchImpl(url.toString(), {
    method: "GET",
    headers: { Accept: "text/markdown" },
    signal: AbortSignal.timeout(15000)
  });
  const content = String(await response.text()).trim();
  if (!response.ok) throw new Error("TAVILY_DOCS_SEARCH_HTTP_" + response.status);
  if (!content) throw new Error("TAVILY_DOCS_SEARCH_EMPTY");
  return {
    provider: "tavily_documentation",
    query,
    documentation_index_url: indexUrl,
    documentation_index: documentationIndex.slice(0, 6000),
    endpoint: url.toString(),
    format: "markdown",
    content: content.slice(0, 16000)
  };
}
