const ALLOWED_KINDS = new Set(["tool", "database", "data_service"]);

function parseTags(value) {
  try {
    const parsed = JSON.parse(String(value || "[]"));
    return Array.isArray(parsed) ? parsed.filter(item => typeof item === "string").slice(0, 30) : [];
  } catch {
    return [];
  }
}

/**
 * Read-only task-first directory. This table is intentionally separate from
 * agent_tool_catalog: listing a service never grants an agent permission.
 */
export async function listPlatformServiceCatalog(env = {}, searchParams = new URLSearchParams()) {
  if (!env.DB || typeof env.DB.prepare !== "function") {
    throw new Error("PLATFORM_CATALOG_DATABASE_UNAVAILABLE");
  }

  const kind = String(searchParams.get("kind") || "").trim().toLowerCase();
  if (kind && !ALLOWED_KINDS.has(kind)) {
    throw new Error("PLATFORM_CATALOG_KIND_INVALID");
  }

  const query = String(searchParams.get("q") || "").trim().slice(0, 100);
  const clauses = [];
  const bindings = [];

  if (kind) {
    clauses.push("kind = ?");
    bindings.push(kind);
  }
  if (query) {
    const pattern = "%" + query.toLowerCase() + "%";
    clauses.push("(LOWER(name) LIKE ? OR LOWER(category) LIKE ? OR LOWER(summary) LIKE ? OR LOWER(task_tags_json) LIKE ?)");
    bindings.push(pattern, pattern, pattern, pattern);
  }

  const where = clauses.length ? " WHERE " + clauses.join(" AND ") : "";
  const sql = [
    "SELECT id, kind, category, name, summary, task_tags_json, official_url, docs_url,",
    "pricing_model, pricing_notes, suitability, operational_state, recommendation,",
    "evidence_url, evidence_checked_at",
    "FROM platform_service_catalog" + where,
    "ORDER BY sort_order ASC, name COLLATE NOCASE ASC LIMIT 100"
  ].join(" ");

  const statement = env.DB.prepare(sql);
  const result = bindings.length ? await statement.bind(...bindings).all() : await statement.all();
  const items = (result?.results || []).map(row => ({
    ...row,
    task_tags: parseTags(row.task_tags_json)
  }));

  return {
    source: "d1_curated_catalog",
    total: items.length,
    items
  };
}
