const NOTION_API = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";
const NOTION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function safeNotionUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function richTextValue(value) {
  return (Array.isArray(value) ? value : []).map(part => String(part?.plain_text || part?.text?.content || "")).join("");
}

export function notionTitleFromPage(page) {
  const properties = page?.properties && typeof page.properties === "object" ? Object.values(page.properties) : [];
  const titleProperty = properties.find(value => value && value.type === "title");
  const parts = titleProperty?.title || page?.title || [];
  return richTextValue(parts).slice(0, 240) || "Página sem título";
}

export function notionBlockText(block) {
  const type = String(block?.type || "");
  const value = block?.[type];
  if (!value || typeof value !== "object") return "";
  if (Array.isArray(value.rich_text)) return richTextValue(value.rich_text).slice(0, 4000);
  if (Array.isArray(value.title)) return richTextValue(value.title).slice(0, 4000);
  if (type === "child_page" || type === "child_database") return String(value.title || "").slice(0, 4000);
  if (type === "table_row") return (Array.isArray(value.cells) ? value.cells : []).map(richTextValue).join(" | ").slice(0, 4000);
  if (type === "bookmark" || type === "embed" || type === "link_preview") return String(value.url || "").slice(0, 4000);
  if (type === "file" || type === "pdf" || type === "image" || type === "video" || type === "audio") return String(value.name || value.external?.url || value.file?.url || "Anexo").slice(0, 4000);
  return "";
}

export async function testNotionConnection(env) {
  const bot = await notionRequest(env, "/users/me");
  return {
    ok: true,
    provider: "notion",
    bot_id: String(bot.id || ""),
    bot_name: String(bot.name || bot.bot?.owner?.workspace || "Notion integration").slice(0, 120),
    capability: "identity_authentication_only",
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
    const title = richTextValue(titleParts);
    return {
      id: String(item.id || ""),
      object: String(item.object || ""),
      title: title.slice(0, 240),
      url: safeNotionUrl(item.url),
      last_edited_time: item.last_edited_time || null
    };
  }).filter(item => item.id && item.url && item.object === "page");
  return { ok: true, provider: "notion", results, has_more: Boolean(payload.has_more), next_cursor: payload.next_cursor || null, writes_enabled: false };
}

export async function readNotionPage(env, pageId, options = {}) {
  const id = String(pageId || "").trim();
  if (!NOTION_ID_RE.test(id)) throw new Error("NOTION_PAGE_ID_INVALID");
  const maxBlocks = Math.min(200, Math.max(1, Number(options.maxBlocks) || 200));
  const maxDepth = Math.min(2, Math.max(0, Number(options.maxDepth) || 2));
  const maxRequests = Math.min(12, Math.max(1, Number(options.maxRequests) || 12));
  const maxCharacters = Math.min(100000, Math.max(1000, Number(options.maxCharacters) || 100000));
  let requests = 0;
  let blocksRead = 0;
  let charactersRead = 0;
  let truncated = false;
  const page = await notionRequest(env, "/pages/" + encodeURIComponent(id));
  requests += 1;
  if (page.object !== "page" || String(page.id || "").toLowerCase() !== id.toLowerCase()) throw new Error("NOTION_PAGE_NOT_FOUND");

  async function readChildren(parentId, depth) {
    if (depth > maxDepth || blocksRead >= maxBlocks || requests >= maxRequests || charactersRead >= maxCharacters) {
      truncated = true;
      return [];
    }
    const output = [];
    let cursor = null;
    let hasMore = true;
    while (hasMore) {
      if (requests >= maxRequests || blocksRead >= maxBlocks || charactersRead >= maxCharacters) {
        truncated = true;
        break;
      }
      const params = new URLSearchParams({ page_size: String(Math.min(100, maxBlocks - blocksRead)) });
      if (cursor) params.set("start_cursor", cursor);
      const payload = await notionRequest(env, "/blocks/" + encodeURIComponent(parentId) + "/children?" + params.toString());
      requests += 1;
      const items = Array.isArray(payload.results) ? payload.results : [];
      for (const item of items) {
        if (blocksRead >= maxBlocks) { truncated = true; break; }
        blocksRead += 1;
        const rawText = notionBlockText(item);
        const remainingCharacters = Math.max(0, maxCharacters - charactersRead);
        const text = rawText.slice(0, remainingCharacters);
        charactersRead += text.length;
        if (text.length < rawText.length) truncated = true;
        const block = {
          id: String(item.id || ""),
          type: String(item.type || "unknown"),
          text,
          has_children: Boolean(item.has_children),
          children: []
        };
        if (block.has_children) {
          if (!NOTION_ID_RE.test(block.id)) {
            truncated = true;
          } else if (depth < maxDepth && requests < maxRequests && blocksRead < maxBlocks && charactersRead < maxCharacters) {
            block.children = await readChildren(block.id, depth + 1);
          } else {
            truncated = true;
          }
        }
        output.push(block);
      }
      hasMore = Boolean(payload.has_more);
      cursor = payload.next_cursor || null;
      if (hasMore && !cursor) {
        truncated = true;
        break;
      }
      if (hasMore && (requests >= maxRequests || blocksRead >= maxBlocks)) truncated = true;
    }
    return output;
  }

  const blocks = await readChildren(id, 0);
  return {
    ok: true,
    provider: "notion",
    page: {
      id: String(page.id),
      title: notionTitleFromPage(page),
      url: safeNotionUrl(page.url),
      last_edited_time: page.last_edited_time || null
    },
    blocks,
    truncated,
    limits: { max_blocks: maxBlocks, max_depth: maxDepth, max_requests: maxRequests, max_characters: maxCharacters, blocks_read: blocksRead, characters_read: charactersRead, requests_used: requests },
    writes_enabled: false
  };
}
