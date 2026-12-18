const NOTION_API = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";

function notionHeaders(env) {
  const token = String(env.NOTION_API_KEY || "").trim();
  if (!token) throw new Error("NOTION_NOT_CONFIGURED");
  return {
    Authorization: "Bearer " + token,
    "Notion-Version": NOTION_VERSION,
    "Content-Type": "application/json"
  };
}

async function notionRequest(env, path, body) {
  const response = await fetch(NOTION_API + path, {
    method: body === undefined ? "GET" : "POST",
    headers: notionHeaders(env),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(10000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = String(payload.code || "NOTION_API_ERROR").slice(0, 80);
    throw new Error("NOTION_" + response.status + "_" + code);
  }
  return payload;
}

export async function testNotionConnection(env) {
  const bot = await notionRequest(env, "/users/me");
  return {
    ok: true,
    provider: "notion",
    bot_id: String(bot.id || ""),
    bot_name: String(bot.name || bot.bot?.owner?.workspace || "Notion integration").slice(0, 120),
    capability: "read_only_search",
    writes_enabled: false
  };
}

export async function searchNotion(env, query = "") {
  const normalized = String(query || "").trim().slice(0, 100);
  const payload = await notionRequest(env, "/search", {
    ...(normalized ? { query: normalized } : {}),
    page_size: 10,
    sort: { direction: "descending", timestamp: "last_edited_time" }
  });
  const results = (Array.isArray(payload.results) ? payload.results : []).map(item => {
    const properties = item.properties || {};
    const titleProperty = Object.values(properties).find(value => value && value.type === "title");
    const titleParts = titleProperty?.title || item.title || [];
    const title = Array.isArray(titleParts) ? titleParts.map(part => String(part.plain_text || "")).join("") : "";
    return {
      id: String(item.id || ""),
      object: String(item.object || ""),
      title: title.slice(0, 240),
      url: String(item.url || ""),
      last_edited_time: item.last_edited_time || null
    };
  }).filter(item => item.id && item.url);
  return { ok: true, provider: "notion", results, has_more: Boolean(payload.has_more), next_cursor: payload.next_cursor || null, writes_enabled: false };
}
