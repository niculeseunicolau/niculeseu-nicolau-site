import { summarizeOperationalError } from "./operational-errors.js";
/**
 * Pechoty Entertainment — Enterprise CRM Domain Module
 * Additive extension over leads, client_workspaces, customer_* and marketing_campaigns.
 * Zero invented prices, clients, revenues or margins. Deny-by-default permissions.
 * Founder approval required for service price approval, proposal approval/send/accept, and data export.
 */

const UUID_RE = /^[0-9a-f-]{36}$/i;
const CURRENCY_RE = /^[A-Z]{3}$/;
const EMAIL_RE = /^\S+@\S+\.\S+$/;

const BUSINESS_AGENT_CODES = new Set([
  "MOTHER", "SCOUT", "RESEARCH", "CREATOR", "PRODUCER", "MARKETING",
  "SALES", "SUPPORT", "COMMUNITY", "ANALYST", "OPERATIONS", "ADMIN"
]);

export const CRM_ACCOUNT_STATUSES = ["prospect", "qualified_account", "active_client", "paused", "inactive", "churned"];
export const CRM_COMPANY_SIZES = ["solo", "micro", "small", "medium", "large", "enterprise"];
export const CRM_CONSENT_BASES = ["unknown", "explicit_consent", "contract", "legitimate_interest", "withdrawn"];
export const CRM_CONSENT_STATUSES = ["unknown", "granted", "withdrawn"];
export const CRM_CHANNELS = ["email", "whatsapp", "phone", "webchat", "linkedin", "other"];
export const CRM_SERVICE_CATEGORIES = ["crm_leads", "research_editorial", "support_automation", "paid_traffic_brief", "other"];
export const CRM_OPPORTUNITY_STAGES = ["discovery", "qualification", "proposal_draft", "proposal_sent", "negotiation", "won", "lost", "paused"];
export const CRM_VALUE_STATUSES = ["unpriced", "estimated", "approved", "realized"];
export const CRM_ACTIVITY_TYPES = ["call", "meeting", "message", "note", "task", "status_change", "proposal_event", "post_sale"];
export const CRM_ACTIVITY_DIRECTIONS = ["inbound", "outbound", "internal"];
export const CRM_ACTIVITY_STATUSES = ["open", "completed", "cancelled"];
export const CRM_PROPOSAL_STATUSES = ["draft", "internal_review", "pending_founder_approval", "approved_for_send", "sent", "accepted", "rejected", "expired"];
export const CRM_POST_SALE_TYPES = ["onboarding", "check_in", "satisfaction", "complaint", "renewal", "expansion"];
export const CRM_POST_SALE_STATUSES = ["open", "in_progress", "resolved", "closed"];

export const CRM_REQUIRED_TABLES = [
  "crm_accounts",
  "crm_contacts",
  "crm_consent_events",
  "crm_services",
  "crm_opportunities",
  "crm_activities",
  "crm_proposals",
  "crm_post_sale_records"
];

function nowIso() {
  return new Date().toISOString();
}

function isIso8601WithTimezone(value) {
  const text = String(value || "").trim();
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|[+-](?:0\d|1\d|2[0-3]):[0-5]\d)$/i.exec(text);
  if (!match || !Number.isFinite(Date.parse(text))) return false;
  const [hour, minute, second] = match.slice(2, 5).map(Number);
  if (hour > 23 || minute > 59 || second > 59) return false;
  const calendarDate = new Date(`${match[1]}T00:00:00.000Z`);
  return Number.isFinite(calendarDate.getTime()) && calendarDate.toISOString().slice(0, 10) === match[1];
}

function isCompleteConsentEvent(event, subjectType, subjectId) {
  return Boolean(event)
    && event.subject_type === subjectType
    && event.subject_id === subjectId
    && ["granted", "withdrawn"].includes(String(event.status || ""))
    && CRM_CHANNELS.includes(String(event.channel || ""))
    && String(event.purpose || "").trim().length >= 3
    && String(event.notice_version || "").trim().length >= 1
    && isIso8601WithTimezone(event.occurred_at)
    && String(event.source || "").trim().length >= 2
    && String(event.evidence || "").trim().length >= 5
    && String(event.recorded_by || "").trim().length >= 1;
}

function normalizeText(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeEmail(value) {
  const email = String(value || "").trim().toLowerCase();
  return email || null;
}

function safeAgentCode(value) {
  if (value === null || value === undefined || value === "") return null;
  const code = String(value).trim().toUpperCase();
  // FOUNDER_ADVISOR is personal and must never own commercial CRM records.
  if (!BUSINESS_AGENT_CODES.has(code)) return undefined;
  return code;
}

function parseJsonArray(raw) {
  try {
    const parsed = JSON.parse(String(raw || "[]"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function parseWorkspaceScope(url, session) {
  const role = String(session?.role || "").toLowerCase();
  // This CRM endpoint is an internal-staff surface. There is no client identity
  // provider/tenant claim in the current admin session model, so external users
  // are denied rather than treated as tenant-scoped by a query-string filter.
  if (!["founder", "operator", "auditor"].includes(role)) return { error: "CRM_INTERNAL_STAFF_ONLY" };
  const requested = String(url.searchParams.get("workspace_id") || "").trim();
  if (requested && !UUID_RE.test(requested)) return { error: "WORKSPACE_ID_INVALID" };
  if (session?.workspace_id) {
    if (requested && requested !== session.workspace_id) return { error: "WORKSPACE_ACCESS_DENIED" };
    return { workspaceId: session.workspace_id, scopeKind: "session_claim", internalStaffFilterOnly: false };
  }
  // For internal Pechoty staff this is an operational filter, never an
  // authentication or multi-tenant security boundary.
  return { workspaceId: requested || null, scopeKind: "internal_staff_filter", internalStaffFilterOnly: true };
}

function retention30DaysIso() {
  return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Deterministic, evidence-based lead scoring (0-100).
 * Every point comes from an explicit observable field; zero black-box invention.
 */
export function computeLeadScore(lead = {}, context = {}) {
  const evidence = [];
  let score = 0;

  if (String(lead.company || "").trim().length >= 2) {
    score += 20;
    evidence.push({ criterion: "company_identified", points: 20, detail: "Empresa identificada no registo." });
  }
  if (String(lead.service || "").trim().length >= 3) {
    score += 15;
    evidence.push({ criterion: "service_specified", points: 15, detail: "Serviço pretendido especificado." });
  }
  const latestConsentEvent = context.latest_consent_event || null;
  const consentEventComplete = isCompleteConsentEvent(latestConsentEvent, "lead", String(lead.id || ""));
  if (lead.consent_status === "withdrawn" || (consentEventComplete && latestConsentEvent.status === "withdrawn")) {
    evidence.push({ criterion: "consent_withdrawn", points: 0, detail: "Consentimento retirado — contacto bloqueado." });
    return { score: 0, tier: "blocked", evidence };
  }
  if (lead.consent_status === "granted" && consentEventComplete && latestConsentEvent.status === "granted") {
    score += 20;
    evidence.push({ criterion: "explicit_consent_event_verified", points: 20, detail: "Existe evento de consentimento explícito completo, associado ao lead e com finalidade, canal, versão, timestamp, origem e evidência." });
  } else if (lead.consent_status === "granted" || (consentEventComplete && latestConsentEvent.status === "granted")) {
    evidence.push({ criterion: "consent_evidence_missing", points: 0, detail: "O estado do registo não tem um evento de consentimento completo e actual associado ao titular; a aceitação do aviso de privacidade não é prova de consentimento comercial." });
  }
  const msgLen = String(lead.message || "").trim().length;
  if (msgLen >= 80) {
    score += 20;
    evidence.push({ criterion: "detailed_need", points: 20, detail: "Mensagem detalhada (>= 80 caracteres)." });
  } else if (msgLen >= 25) {
    score += 10;
    evidence.push({ criterion: "basic_need", points: 10, detail: "Mensagem objectiva (25–79 caracteres)." });
  }
  if (lead.utm_source || lead.utm_campaign) {
    score += 10;
    evidence.push({ criterion: "attribution_verified", points: 10, detail: "Origem/campanha UTM registada." });
  }
  if (String(lead.email || "").includes("@")) {
    evidence.push({ criterion: "email_domain_provided", points: 0, detail: "Foi fornecido um endereço de email. O domínio, por si só, não comprova a existência de uma empresa nem a ligação do contacto a ela." });
  }
  if (Number(context.activity_count || 0) > 0) {
    score += 5;
    evidence.push({ criterion: "engagement_history", points: 5, detail: "Possui actividades registadas no CRM." });
  }

  const finalScore = Math.max(0, Math.min(100, score));
  const tier = finalScore >= 70 ? "high" : finalScore >= 40 ? "medium" : "low";
  return { score: finalScore, tier, evidence };
}

/**
 * Deterministic commercial owner suggestion across existing 12 business agents.
 * Never assigns FOUNDER_ADVISOR.
 */
export function suggestCommercialOwner(service = "", stage = "discovery") {
  const text = normalizeText(service);
  if (stage === "proposal_sent" || stage === "negotiation") return "SALES";
  if (/(suporte|atendimento|support|whatsapp|webchat|triagem|chatbot)/.test(text)) return "SUPPORT";
  if (/(p[oó]s.?venda|comunidade|reten[cç][aã]o|renova[cç][aã]o|satisfa)/.test(text)) return "COMMUNITY";
  if (/(pesquisa|mercado|benchmark|intelig[eê]ncia|research)/.test(text)) return "RESEARCH";
  if (/(v[ií]deo|[aá]udio|locu[cç][aã]o|audiovisual|storyboard|produ)/.test(text)) return "PRODUCER";
  if (/(copy|roteiro|gui[aã]o|conte[uú]do|editorial|legenda|social)/.test(text)) return "CREATOR";
  if (/(campanha|tr[aá]fego|ads|marketing|posicionamento|funil)/.test(text)) return "MARKETING";
  if (/(automa|processo|sop|opera[cç]|crm|pipeline|jur[ií]d|conform)/.test(text)) return "OPERATIONS";
  return "SALES";
}

/**
 * Formula-injection-safe CSV cell escaping (RFC 4180 + OWASP spreadsheet defense).
 */
export function csvEscape(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = "'" + text;
  }
  if (/[",\r\n]/.test(text)) {
    return '"' + text.replace(/"/g, '""') + '"';
  }
  return text;
}

export function rowsToCsv(rows, columns) {
  const header = columns.map(csvEscape).join(",");
  const body = (rows || []).map(row => columns.map(col => csvEscape(row[col])).join(","));
  return [header, ...body].join("\n");
}

export async function isEnterpriseCrmSchemaReady(env) {
  try {
    const placeholders = CRM_REQUIRED_TABLES.map(() => "?").join(",");
    const res = await env.DB.prepare(
      `SELECT name FROM sqlite_master WHERE type='table' AND name IN (${placeholders})`
    ).bind(...CRM_REQUIRED_TABLES).all();
    const present = new Set((res?.results || []).map(r => String(r.name)));
    const missing = CRM_REQUIRED_TABLES.filter(name => !present.has(name));
    return { ready: missing.length === 0, missing };
  } catch {
    return { ready: false, missing: [...CRM_REQUIRED_TABLES] };
  }
}

export async function readCrmSummarySnapshot(env, workspaceId = null) {
  const schema = await isEnterpriseCrmSchemaReady(env);
  if (!schema.ready) {
    return { schema_ready: false, missing_tables: schema.missing, migration_required: "0048_enterprise_crm" };
  }
  const wsClause = workspaceId ? " WHERE workspace_id=?" : "";
  const wsBind = workspaceId ? [workspaceId] : [];
  const [
    accounts,
    contacts,
    services,
    oppByStage,
    revenueByCurrency,
    pendingProposals,
    overdueActivities,
    openPostSale,
    leadCounts,
    activeClients
  ] = await Promise.all([
    env.DB.prepare(`SELECT status, COUNT(*) AS total FROM crm_accounts${wsClause} GROUP BY status`).bind(...wsBind).all(),
    env.DB.prepare(`SELECT consent_status, COUNT(*) AS total FROM crm_contacts${wsClause} GROUP BY consent_status`).bind(...wsBind).all(),
    env.DB.prepare(`SELECT price_status, COUNT(*) AS total FROM crm_services WHERE active=1${workspaceId ? " AND EXISTS (SELECT 1 FROM crm_opportunities so WHERE so.service_id=crm_services.id AND so.workspace_id=?)" : ""} GROUP BY price_status`).bind(...wsBind).all(),
    env.DB.prepare(`SELECT stage, COUNT(*) AS total FROM crm_opportunities${wsClause} GROUP BY stage`).bind(...wsBind).all(),
    env.DB.prepare(
      `SELECT currency,
              SUM(CASE WHEN stage='won' AND value_status='realized' THEN COALESCE(estimated_value_minor,0) ELSE 0 END) AS realized_minor,
              SUM(CASE WHEN stage NOT IN ('won','lost','paused') AND estimated_value_minor IS NOT NULL THEN estimated_value_minor ELSE 0 END) AS estimated_pipeline_minor,
              SUM(CASE WHEN stage NOT IN ('won','lost','paused') AND estimated_value_minor IS NULL THEN 1 ELSE 0 END) AS unpriced_open_count,
              COUNT(CASE WHEN stage='won' THEN 1 END) AS won_count,
              COUNT(CASE WHEN stage='lost' THEN 1 END) AS lost_count
       FROM crm_opportunities${wsClause}
       GROUP BY currency`
    ).bind(...wsBind).all(),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM crm_proposals WHERE status='pending_founder_approval'${workspaceId ? " AND account_id IN (SELECT id FROM crm_accounts WHERE workspace_id=?)" : ""}`).bind(...wsBind).first(),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM crm_activities WHERE status='open' AND due_at IS NOT NULL AND due_at < strftime('%Y-%m-%dT%H:%M:%fZ','now')${workspaceId ? " AND workspace_id=?" : ""}`).bind(...wsBind).first(),
    env.DB.prepare(`SELECT record_type, COUNT(*) AS total FROM crm_post_sale_records WHERE status IN ('open','in_progress')${workspaceId ? " AND workspace_id=?" : ""} GROUP BY record_type`).bind(...wsBind).all(),
    env.DB.prepare(`SELECT l.status, COUNT(*) AS total FROM leads l${workspaceId ? " WHERE EXISTS (SELECT 1 FROM crm_opportunities lo WHERE lo.lead_id=l.id AND lo.workspace_id=?)" : ""} GROUP BY l.status`).bind(...wsBind).all(),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM client_workspaces WHERE status='active'${workspaceId ? " AND id=?" : ""}`).bind(...wsBind).first()
  ]);

  const cycleRow = await env.DB.prepare(
    `SELECT AVG((julianday(closed_at) - julianday(created_at))) AS avg_days, COUNT(*) AS closed_total
     FROM crm_opportunities
     WHERE stage='won' AND closed_at IS NOT NULL${workspaceId ? " AND workspace_id=?" : ""}`
  ).bind(...wsBind).first();

  const stageCounts = Object.fromEntries((oppByStage?.results || []).map(r => [r.stage, Number(r.total || 0)]));
  const wonTotal = Number(stageCounts.won || 0);
  const lostTotal = Number(stageCounts.lost || 0);
  const closedTotal = wonTotal + lostTotal;

  const financialsByCurrency = (revenueByCurrency?.results || []).map(r => ({
    currency: String(r.currency || "AOA"),
    realized_revenue_minor: Number(r.realized_minor || 0),
    estimated_pipeline_minor: Number(r.estimated_pipeline_minor || 0),
    unpriced_open_opportunities: Number(r.unpriced_open_count || 0),
    won_count: Number(r.won_count || 0),
    lost_count: Number(r.lost_count || 0)
  }));

  return {
    schema_ready: true,
    scope: workspaceId ? { workspace_id: workspaceId, scope_kind: "internal_staff_filter_only" } : { workspace_id: null, scope: "all_authorized_internal_staff" },
    accounts_by_status: Object.fromEntries((accounts?.results || []).map(r => [r.status, Number(r.total || 0)])),
    contacts_by_consent: Object.fromEntries((contacts?.results || []).map(r => [r.consent_status, Number(r.total || 0)])),
    services_by_price_status: Object.fromEntries((services?.results || []).map(r => [r.price_status, Number(r.total || 0)])),
    leads_by_status: Object.fromEntries((leadCounts?.results || []).map(r => [r.status, Number(r.total || 0)])),
    funnel_by_stage: stageCounts,
    active_client_workspaces: Number(activeClients?.total || 0),
    pending_founder_proposal_approvals: Number(pendingProposals?.total || 0),
    overdue_activities: Number(overdueActivities?.total || 0),
    open_post_sale_by_type: Object.fromEntries((openPostSale?.results || []).map(r => [r.record_type, Number(r.total || 0)])),
    conversion_rate_pct: closedTotal > 0 ? Math.round((wonTotal / closedTotal) * 10000) / 100 : null,
    avg_sales_cycle_days: Number(cycleRow?.closed_total || 0) > 0 && cycleRow?.avg_days !== null
      ? Math.round(Number(cycleRow.avg_days) * 10) / 10
      : null,
    financials_by_currency: financialsByCurrency,
    financial_note: "Receita realizada e pipeline estimado são separados por moeda. Valores não aprovados permanecem assinalados como 'unpriced' ou 'estimated'."
  };
}

async function detectDuplicates(env, workspaceId = null) {
  const wsFilter = workspaceId ? " AND workspace_id=?" : "";
  const wsBind = workspaceId ? [workspaceId] : [];
  const [dupLeads, dupAccounts, dupContacts] = await Promise.all([
    env.DB.prepare(
      `SELECT lower(trim(l.email)) AS key_value, COUNT(*) AS total, GROUP_CONCAT(l.id, ',') AS ids
       FROM leads l
       WHERE l.email IS NOT NULL AND trim(l.email) <> ''${workspaceId ? " AND EXISTS (SELECT 1 FROM crm_opportunities lo WHERE lo.lead_id=l.id AND lo.workspace_id=?)" : ""}
       GROUP BY lower(trim(l.email))
       HAVING COUNT(*) > 1
       LIMIT 50`
    ).bind(...wsBind).all(),
    env.DB.prepare(
      `SELECT normalized_name AS key_value, COUNT(*) AS total, GROUP_CONCAT(id, ',') AS ids
       FROM crm_accounts
       WHERE normalized_name <> ''${wsFilter}
       GROUP BY normalized_name
       HAVING COUNT(*) > 1
       LIMIT 50`
    ).bind(...wsBind).all(),
    env.DB.prepare(
      `SELECT normalized_email AS key_value, COUNT(*) AS total, GROUP_CONCAT(id, ',') AS ids
       FROM crm_contacts
       WHERE normalized_email IS NOT NULL AND normalized_email <> ''${wsFilter}
       GROUP BY normalized_email
       HAVING COUNT(*) > 1
       LIMIT 50`
    ).bind(...wsBind).all()
  ]);

  const candidates = [];
  for (const row of dupLeads?.results || []) {
    candidates.push({ entity: "lead", match_field: "email", match_value: row.key_value, count: Number(row.total), ids: String(row.ids || "").split(",").filter(Boolean), auto_merge: false });
  }
  for (const row of dupAccounts?.results || []) {
    candidates.push({ entity: "account", match_field: "normalized_name", match_value: row.key_value, count: Number(row.total), ids: String(row.ids || "").split(",").filter(Boolean), auto_merge: false });
  }
  for (const row of dupContacts?.results || []) {
    candidates.push({ entity: "contact", match_field: "email", match_value: row.key_value, count: Number(row.total), ids: String(row.ids || "").split(",").filter(Boolean), auto_merge: false });
  }
  return candidates;
}

export async function handleEnterpriseCrmRequest({ env, request, url, session, json, logEvent, logSecurity, uuid = () => crypto.randomUUID() }) {
  const path = url.pathname;
  if (!path.startsWith("/api/admin/crm/")) return null;

  const schema = await isEnterpriseCrmSchemaReady(env);
  if (!schema.ready) {
    return json({
      error: "CRM_ENTERPRISE_SCHEMA_NOT_READY",
      message: "O módulo CRM empresarial requer a migração aditiva 0048_enterprise_crm.",
      missing_tables: schema.missing,
      required_migration: "0048_enterprise_crm"
    }, 503);
  }

  const wsScope = parseWorkspaceScope(url, session);
  if (wsScope.error) return json({ error: wsScope.error }, ["WORKSPACE_ACCESS_DENIED", "CRM_INTERNAL_STAFF_ONLY"].includes(wsScope.error) ? 403 : 422);
  const scopedWorkspaceId = wsScope.workspaceId;

  const method = request.method.toUpperCase();

  // 1. Summary & pipeline analytics
  if (path === "/api/admin/crm/summary" && method === "GET") {
    const summary = await readCrmSummarySnapshot(env, scopedWorkspaceId);
    const duplicates = await detectDuplicates(env, scopedWorkspaceId).catch(() => []);
    return json({ ...summary, duplicate_groups: duplicates.length, generated_at: nowIso() });
  }

  // 2. Global search across CRM entities
  if (path === "/api/admin/crm/search" && method === "GET") {
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 100);
    if (q.length < 2) return json({ error: "SEARCH_QUERY_TOO_SHORT", message: "Indique pelo menos 2 caracteres." }, 422);
    const pattern = "%" + q.toLowerCase() + "%";
    const wsFilter = scopedWorkspaceId ? " AND workspace_id=?" : "";
    const wsExtra = scopedWorkspaceId ? [scopedWorkspaceId] : [];
    const leadWorkspaceFilter = scopedWorkspaceId ? " AND EXISTS (SELECT 1 FROM crm_opportunities lws WHERE lws.lead_id=leads.id AND lws.workspace_id=?)" : "";
    const serviceWorkspaceFilter = scopedWorkspaceId ? " AND EXISTS (SELECT 1 FROM crm_opportunities sws WHERE sws.service_id=crm_services.id AND sws.workspace_id=?)" : "";
    const [accounts, contacts, leads, opportunities, proposals, activities, services] = await Promise.all([
      env.DB.prepare(`SELECT id, name, sector, location, status, owner_agent_code FROM crm_accounts WHERE (lower(name) LIKE ? OR lower(COALESCE(sector,'')) LIKE ? OR lower(COALESCE(location,'')) LIKE ?)${wsFilter} ORDER BY updated_at DESC LIMIT 15`).bind(pattern, pattern, pattern, ...wsExtra).all(),
      env.DB.prepare(`SELECT id, account_id, full_name, job_title, email, consent_status FROM crm_contacts WHERE (lower(full_name) LIKE ? OR lower(COALESCE(email,'')) LIKE ? OR lower(COALESCE(job_title,'')) LIKE ?)${wsFilter} ORDER BY updated_at DESC LIMIT 15`).bind(pattern, pattern, pattern, ...wsExtra).all(),
      env.DB.prepare(`SELECT id, name, email, company, service, status, source, consent_status FROM leads WHERE (lower(name) LIKE ? OR lower(email) LIKE ? OR lower(COALESCE(company,'')) LIKE ? OR lower(service) LIKE ?)${leadWorkspaceFilter} ORDER BY created_at DESC LIMIT 15`).bind(pattern, pattern, pattern, pattern, ...wsExtra).all(),
      env.DB.prepare(`SELECT id, account_id, title, stage, estimated_value_minor, currency, value_status, owner_agent_code FROM crm_opportunities WHERE lower(title) LIKE ?${wsFilter} ORDER BY updated_at DESC LIMIT 15`).bind(pattern, ...wsExtra).all(),
      env.DB.prepare(`SELECT id, opportunity_id, account_id, version, title, status, total_value_minor, currency FROM crm_proposals WHERE lower(title) LIKE ?${scopedWorkspaceId ? " AND account_id IN (SELECT id FROM crm_accounts WHERE workspace_id=?)" : ""} ORDER BY updated_at DESC LIMIT 15`).bind(pattern, ...wsExtra).all(),
      env.DB.prepare(`SELECT id, activity_type, subject, status, due_at, account_id, opportunity_id FROM crm_activities WHERE (lower(subject) LIKE ? OR lower(summary) LIKE ?)${wsFilter} ORDER BY created_at DESC LIMIT 15`).bind(pattern, pattern, ...wsExtra).all(),
      env.DB.prepare(`SELECT id, code, name, category, price_status, approved_price_minor, currency FROM crm_services WHERE (lower(name) LIKE ? OR lower(description) LIKE ?)${serviceWorkspaceFilter} ORDER BY name LIMIT 15`).bind(pattern, pattern, ...wsExtra).all()
    ]);
    return json({
      query: q,
      results: {
        accounts: accounts?.results || [],
        contacts: contacts?.results || [],
        leads: leads?.results || [],
        opportunities: opportunities?.results || [],
        proposals: proposals?.results || [],
        activities: activities?.results || [],
        services: services?.results || []
      }
    });
  }

  // 3. Duplicate candidates (read-only; never auto-merges)
  if (path === "/api/admin/crm/duplicates" && method === "GET") {
    const candidates = await detectDuplicates(env, scopedWorkspaceId);
    return json({ duplicates: candidates, total_groups: candidates.length, auto_merge_enabled: false });
  }

  // 4. Enriched leads with deterministic score, evidence, suggested owner and duplicate flag
  if (path === "/api/admin/crm/leads/enriched" && method === "GET") {
    const status = String(url.searchParams.get("status") || "").trim();
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 100);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 100), 1), 200);
    const clauses = [];
    const params = [];
    if (status) {
      if (!["new", "contacted", "qualified", "proposal_sent", "won", "lost"].includes(status)) return json({ error: "LEAD_STATUS_INVALID" }, 422);
      clauses.push("l.status=?");
      params.push(status);
    }
    if (q) {
      clauses.push("(lower(l.name) LIKE ? OR lower(l.email) LIKE ? OR lower(COALESCE(l.company,'')) LIKE ? OR lower(l.service) LIKE ?)");
      const p = "%" + q.toLowerCase() + "%";
      params.push(p, p, p, p);
    }
    if (scopedWorkspaceId) {
      clauses.push("EXISTS (SELECT 1 FROM crm_opportunities wlo WHERE wlo.lead_id=l.id AND wlo.workspace_id=?)");
      params.push(scopedWorkspaceId);
    }
    const where = clauses.length ? " WHERE " + clauses.join(" AND ") : "";
    const rows = await env.DB.prepare(
      `SELECT l.id, l.name, l.email, l.company, l.service, l.message, l.locale, l.status, l.source,
              l.utm_source, l.utm_medium, l.utm_campaign, l.utm_content, l.utm_term, l.landing_path,
              l.consent_status, l.privacy_notice_version, l.privacy_notice_accepted_at, l.retention_until, l.created_at, l.updated_at,
              ce.subject_type AS consent_event_subject_type, ce.subject_id AS consent_event_subject_id,
              ce.purpose AS consent_event_purpose, ce.channel AS consent_event_channel, ce.status AS consent_event_status,
              ce.notice_version AS consent_event_notice_version, ce.occurred_at AS consent_event_occurred_at,
              ce.source AS consent_event_source, ce.evidence AS consent_event_evidence, ce.recorded_by AS consent_event_recorded_by,
              (SELECT COUNT(*) FROM leads l2 WHERE lower(trim(l2.email))=lower(trim(l.email))${scopedWorkspaceId ? " AND EXISTS (SELECT 1 FROM crm_opportunities l2o WHERE l2o.lead_id=l2.id AND l2o.workspace_id=?)" : ""}) AS email_match_count,
              (SELECT o.id FROM crm_opportunities o WHERE o.lead_id=l.id${scopedWorkspaceId ? " AND o.workspace_id=?" : ""} LIMIT 1) AS opportunity_id,
              (SELECT COUNT(*) FROM crm_activities a WHERE a.lead_id=l.id${scopedWorkspaceId ? " AND a.workspace_id=?" : ""}) AS activity_count
       FROM leads l
       LEFT JOIN crm_consent_events ce ON ce.id=(SELECT ce2.id FROM crm_consent_events ce2 WHERE ce2.subject_type='lead' AND ce2.subject_id=l.id ORDER BY ce2.occurred_at DESC,ce2.created_at DESC LIMIT 1)
       ${where}
       ORDER BY l.created_at DESC LIMIT ?`
    ).bind(...(scopedWorkspaceId ? [scopedWorkspaceId, scopedWorkspaceId, scopedWorkspaceId] : []), ...params, limit).all();

    const leads = (rows?.results || []).map(row => {
      const latestConsentEvent = row.consent_event_subject_id ? {
        subject_type: row.consent_event_subject_type,
        subject_id: row.consent_event_subject_id,
        purpose: row.consent_event_purpose,
        channel: row.consent_event_channel,
        status: row.consent_event_status,
        notice_version: row.consent_event_notice_version,
        occurred_at: row.consent_event_occurred_at,
        source: row.consent_event_source,
        evidence: row.consent_event_evidence,
        recorded_by: row.consent_event_recorded_by
      } : null;
      const scoring = computeLeadScore(row, { activity_count: row.activity_count, latest_consent_event: latestConsentEvent });
      const {
        consent_event_subject_type, consent_event_subject_id, consent_event_purpose, consent_event_channel,
        consent_event_status, consent_event_notice_version, consent_event_occurred_at,
        consent_event_source, consent_event_evidence, consent_event_recorded_by,
        ...publicLead
      } = row;
      return {
        ...publicLead,
        score: scoring.score,
        score_tier: scoring.tier,
        score_evidence: scoring.evidence,
        suggested_owner_agent: suggestCommercialOwner(row.service),
        duplicate_detected: Number(row.email_match_count || 0) > 1
      };
    });
    return json({ leads, count: leads.length, scoring_mode: "deterministic_evidence_based" });
  }

  // 5. Explicit, idempotent Lead -> Account + Contact + Opportunity draft conversion
  const convertMatch = path.match(/^\/api\/admin\/crm\/leads\/([0-9a-f-]{36})\/convert$/i);
  if (convertMatch && method === "POST") {
    const leadId = convertMatch[1];
    if (scopedWorkspaceId) return json({ error: "LEGACY_LEAD_WORKSPACE_LINK_REQUIRED", message: "Leads legados não têm workspace próprio. Faça a conversão na área interna geral ou estabeleça primeiro uma associação explícita e validada." }, 409);
    let body = {};
    try { body = await request.json(); } catch {}
    const lead = await env.DB.prepare("SELECT * FROM leads WHERE id=?").bind(leadId).first();
    if (!lead) return json({ error: "LEAD_NOT_FOUND" }, 404);

    // Check idempotency: already converted?
    const existingOpp = await env.DB.prepare("SELECT id, account_id, contact_id, stage FROM crm_opportunities WHERE lead_id=? LIMIT 1").bind(leadId).first();
    if (existingOpp) {
      return json({ ok: true, already_converted: true, lead_id: leadId, account_id: existingOpp.account_id, contact_id: existingOpp.contact_id, opportunity_id: existingOpp.id, stage: existingOpp.stage });
    }

    const ownerAgent = safeAgentCode(body.owner_agent_code || suggestCommercialOwner(lead.service));
    if (ownerAgent === undefined) return json({ error: "CRM_OWNER_AGENT_INVALID" }, 422);

    const workspaceId = body.workspace_id ? String(body.workspace_id).trim() : scopedWorkspaceId;
    if (workspaceId && !UUID_RE.test(workspaceId)) return json({ error: "WORKSPACE_ID_INVALID" }, 422);

    const accountName = String(body.account_name || lead.company || lead.name).trim().slice(0, 180);
    const normalizedName = normalizeText(accountName);
    const normalizedEmail = normalizeEmail(lead.email);
    const latestConsentEvent = await env.DB.prepare(
      "SELECT subject_type,subject_id,purpose,channel,status,notice_version,occurred_at,source,evidence,recorded_by FROM crm_consent_events WHERE subject_type='lead' AND subject_id=? ORDER BY occurred_at DESC,created_at DESC,rowid DESC LIMIT 1"
    ).bind(leadId).first();
    const consentEventComplete = isCompleteConsentEvent(latestConsentEvent, "lead", leadId);
    const scoring = computeLeadScore(lead, { latest_consent_event: latestConsentEvent });

    const accountId = uuid();
    const contactId = uuid();
    const opportunityId = uuid();
    const activityId = uuid();
    const retention = lead.retention_until || retention30DaysIso();
    const leadNoticeVersion = lead.privacy_notice_version && isIso8601WithTimezone(lead.privacy_notice_accepted_at)
      ? String(lead.privacy_notice_version).slice(0, 80) : null;
    const consentStatus = lead.consent_status === "withdrawn" || (consentEventComplete && latestConsentEvent.status === "withdrawn")
      ? "withdrawn"
      : lead.consent_status === "granted" && consentEventComplete && latestConsentEvent.status === "granted"
        ? "granted" : "unknown";
    // Account legal basis is not inferred from a lead-level marketing consent.
    const consentBasis = "unknown";
    const oppTitle = String(body.opportunity_title || `${lead.service} — ${accountName}`).trim().slice(0, 180);

    try {
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO crm_accounts(id,workspace_id,name,normalized_name,status,owner_user_id,owner_agent_code,consent_basis,retention_until,notes,created_by)
           VALUES(?,?,?,?,'prospect',?,?,?,?,?,?)`
        ).bind(accountId, workspaceId || null, accountName, normalizedName, session.actor_id, ownerAgent, consentBasis, retention, `Criada explicitamente a partir do lead ${leadId}. Histórico original preservado.`, session.actor_id),
        env.DB.prepare(
          `INSERT INTO crm_contacts(id,account_id,workspace_id,full_name,email,normalized_email,preferred_channel,consent_status,privacy_notice_version,consent_updated_at,retention_until,created_by)
           VALUES(?,?,?,?,?,?,'email',?,?,?,?,?)`
        ).bind(contactId, accountId, workspaceId || null, String(lead.name).slice(0, 160), lead.email, normalizedEmail,
          consentStatus === "withdrawn" ? "withdrawn" : "unknown", leadNoticeVersion, null, retention, session.actor_id),
        env.DB.prepare(
          `INSERT INTO crm_opportunities(id,account_id,contact_id,lead_id,workspace_id,title,stage,estimated_value_minor,currency,value_status,probability_pct,owner_user_id,owner_agent_code,next_step,source,consent_status,score,score_evidence_json,retention_until,created_by)
           VALUES(?,?,?,?,?,?,'qualification',NULL,'AOA','unpriced',15,?,?,?,?,?,?,?,?,?)`
        ).bind(opportunityId, accountId, contactId, leadId, workspaceId || null, oppTitle, session.actor_id, ownerAgent, "Qualificar necessidade e validar orçamento junto do Fundador.", lead.source || "lead_conversion", consentStatus, scoring.score, JSON.stringify(scoring.evidence), retention, session.actor_id),
        env.DB.prepare(
          `INSERT INTO crm_activities(id,account_id,contact_id,lead_id,opportunity_id,workspace_id,activity_type,subject,summary,direction,status,owner_user_id,owner_agent_code,created_by)
           VALUES(?,?,?,?,?,?,'status_change',?,?,'internal','completed',?,?,?)`
        ).bind(activityId, accountId, contactId, leadId, opportunityId, workspaceId || null, "Lead convertido em oportunidade", `Lead ${leadId} (${lead.service}) ligado sem apagar histórico original.`, session.actor_id, ownerAgent, session.actor_id),
        env.DB.prepare(
          `UPDATE leads SET status=CASE WHEN status='new' THEN 'qualified' ELSE status END, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`
        ).bind(leadId)
      ]);
    } catch (error) {
      // Handle concurrent duplicate conversion gracefully
      const winner = await env.DB.prepare("SELECT id, account_id, contact_id, stage FROM crm_opportunities WHERE lead_id=? LIMIT 1").bind(leadId).first();
      if (winner) {
        return json({ ok: true, already_converted: true, lead_id: leadId, account_id: winner.account_id, contact_id: winner.contact_id, opportunity_id: winner.id, stage: winner.stage });
      }
      return json({ error: "CRM_LEAD_CONVERT_FAILED", detail: summarizeOperationalError(error) }, 503);
    }

    await logEvent?.(env, {
      department: "Vendas",
      type: "crm.lead_converted",
      actor_type: session.role === "founder" ? "founder" : "user",
      actor_id: session.actor_id,
      entity_type: "crm_opportunity",
      entity_id: opportunityId,
      message: `Lead convertido explicitamente em oportunidade: ${oppTitle}`,
      payload: { lead_id: leadId, account_id: accountId, contact_id: contactId, owner_agent_code: ownerAgent, score: scoring.score }
    }).catch(() => {});

    return json({ ok: true, already_converted: false, lead_id: leadId, account_id: accountId, contact_id: contactId, opportunity_id: opportunityId, score: scoring.score, owner_agent_code: ownerAgent }, 201);
  }

  // 6. Accounts CRUD + timeline
  if (path === "/api/admin/crm/accounts" && method === "GET") {
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 100);
    const status = String(url.searchParams.get("status") || "").trim();
    const owner = String(url.searchParams.get("owner") || "").trim().toUpperCase();
    const clauses = [];
    const params = [];
    if (scopedWorkspaceId) { clauses.push("a.workspace_id=?"); params.push(scopedWorkspaceId); }
    if (status) {
      if (!CRM_ACCOUNT_STATUSES.includes(status)) return json({ error: "ACCOUNT_STATUS_INVALID" }, 422);
      clauses.push("a.status=?"); params.push(status);
    }
    if (owner) { clauses.push("a.owner_agent_code=?"); params.push(owner); }
    if (q) {
      const p = "%" + q.toLowerCase() + "%";
      clauses.push("(lower(a.name) LIKE ? OR lower(COALESCE(a.sector,'')) LIKE ? OR lower(COALESCE(a.location,'')) LIKE ?)");
      params.push(p, p, p);
    }
    const where = clauses.length ? " WHERE " + clauses.join(" AND ") : "";
    const rows = await env.DB.prepare(
      `SELECT a.*,
              (SELECT COUNT(*) FROM crm_contacts c WHERE c.account_id=a.id) AS contacts_count,
              (SELECT COUNT(*) FROM crm_opportunities o WHERE o.account_id=a.id) AS opportunities_count
       FROM crm_accounts a${where}
       ORDER BY a.updated_at DESC LIMIT 200`
    ).bind(...params).all();
    return json({ accounts: rows?.results || [], count: (rows?.results || []).length });
  }
  if (path === "/api/admin/crm/accounts" && method === "POST") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const name = String(body.name || "").trim().slice(0, 180);
    if (name.length < 2) return json({ error: "ACCOUNT_NAME_REQUIRED" }, 422);
    const status = body.status ? String(body.status) : "prospect";
    if (!CRM_ACCOUNT_STATUSES.includes(status)) return json({ error: "ACCOUNT_STATUS_INVALID" }, 422);
    const companySize = body.company_size ? String(body.company_size) : null;
    if (companySize && !CRM_COMPANY_SIZES.includes(companySize)) return json({ error: "ACCOUNT_SIZE_INVALID" }, 422);
    const consentBasis = body.consent_basis ? String(body.consent_basis) : "unknown";
    if (!CRM_CONSENT_BASES.includes(consentBasis)) return json({ error: "CONSENT_BASIS_INVALID" }, 422);
    const ownerAgent = safeAgentCode(body.owner_agent_code || "SALES");
    if (ownerAgent === undefined) return json({ error: "CRM_OWNER_AGENT_INVALID" }, 422);
    const workspaceId = body.workspace_id ? String(body.workspace_id).trim() : scopedWorkspaceId;
    if (workspaceId && !UUID_RE.test(workspaceId)) return json({ error: "WORKSPACE_ID_INVALID" }, 422);
    const website = body.website ? String(body.website).trim().slice(0, 500) : null;
    if (website && !/^https?:\/\//i.test(website)) return json({ error: "ACCOUNT_WEBSITE_INVALID" }, 422);

    const id = uuid();
    const normName = normalizeText(name);
    const retention = consentBasis === "contract" ? null : retention30DaysIso();
    await env.DB.prepare(
      `INSERT INTO crm_accounts(id,workspace_id,name,normalized_name,sector,location,company_size,website,status,owner_user_id,owner_agent_code,consent_basis,retention_until,notes,created_by)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(
      id, workspaceId || null, name, normName,
      body.sector ? String(body.sector).trim().slice(0, 120) : null,
      body.location ? String(body.location).trim().slice(0, 120) : null,
      companySize, website, status, session.actor_id, ownerAgent, consentBasis,
      retention, body.notes ? String(body.notes).trim().slice(0, 2000) : null, session.actor_id
    ).run();

    const dup = await env.DB.prepare("SELECT COUNT(*) AS total FROM crm_accounts WHERE normalized_name=? AND id<>?").bind(normName, id).first();
    await logEvent?.(env, {
      department: "Vendas", type: "crm.account_created",
      actor_type: session.role === "founder" ? "founder" : "user", actor_id: session.actor_id,
      entity_type: "crm_account", entity_id: id,
      message: `Empresa/conta criada no CRM: ${name}`,
      payload: { status, duplicate_warning: Number(dup?.total || 0) > 0 }
    }).catch(() => {});
    return json({ ok: true, id, status, duplicate_warning: Number(dup?.total || 0) > 0 }, 201);
  }
  const accountMatch = path.match(/^\/api\/admin\/crm\/accounts\/([0-9a-f-]{36})$/i);
  if (accountMatch && method === "PATCH") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const existing = await env.DB.prepare("SELECT id, workspace_id FROM crm_accounts WHERE id=?").bind(accountMatch[1]).first();
    if (!existing) return json({ error: "ACCOUNT_NOT_FOUND" }, 404);
    if (scopedWorkspaceId && existing.workspace_id !== scopedWorkspaceId) return json({ error: "WORKSPACE_ACCESS_DENIED" }, 403);
    const updates = [], values = [];
    if (body.name !== undefined) {
      const name = String(body.name || "").trim().slice(0, 180);
      if (name.length < 2) return json({ error: "ACCOUNT_NAME_REQUIRED" }, 422);
      updates.push("name=?", "normalized_name=?"); values.push(name, normalizeText(name));
    }
    if (body.status !== undefined) {
      if (!CRM_ACCOUNT_STATUSES.includes(body.status)) return json({ error: "ACCOUNT_STATUS_INVALID" }, 422);
      updates.push("status=?"); values.push(body.status);
    }
    if (body.sector !== undefined) { updates.push("sector=?"); values.push(body.sector ? String(body.sector).trim().slice(0, 120) : null); }
    if (body.location !== undefined) { updates.push("location=?"); values.push(body.location ? String(body.location).trim().slice(0, 120) : null); }
    if (body.company_size !== undefined) {
      if (body.company_size && !CRM_COMPANY_SIZES.includes(body.company_size)) return json({ error: "ACCOUNT_SIZE_INVALID" }, 422);
      updates.push("company_size=?"); values.push(body.company_size || null);
    }
    if (body.consent_basis !== undefined) {
      if (!CRM_CONSENT_BASES.includes(body.consent_basis)) return json({ error: "CONSENT_BASIS_INVALID" }, 422);
      updates.push("consent_basis=?"); values.push(body.consent_basis);
    }
    if (body.owner_agent_code !== undefined) {
      const owner = safeAgentCode(body.owner_agent_code);
      if (owner === undefined) return json({ error: "CRM_OWNER_AGENT_INVALID" }, 422);
      updates.push("owner_agent_code=?"); values.push(owner);
    }
    if (body.notes !== undefined) { updates.push("notes=?"); values.push(body.notes ? String(body.notes).trim().slice(0, 2000) : null); }
    if (!updates.length) return json({ error: "NO_UPDATES_PROVIDED" }, 422);
    updates.push("updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')");
    await env.DB.prepare(`UPDATE crm_accounts SET ${updates.join(",")} WHERE id=?`).bind(...values, accountMatch[1]).run();
    return json({ ok: true, id: accountMatch[1] });
  }

  // Account chronological timeline
  const timelineMatch = path.match(/^\/api\/admin\/crm\/accounts\/([0-9a-f-]{36})\/timeline$/i);
  if (timelineMatch && method === "GET") {
    const accountId = timelineMatch[1];
    const account = await env.DB.prepare("SELECT id, name, status, workspace_id, consent_basis FROM crm_accounts WHERE id=?").bind(accountId).first();
    if (!account) return json({ error: "ACCOUNT_NOT_FOUND" }, 404);
    if (scopedWorkspaceId && account.workspace_id !== scopedWorkspaceId) return json({ error: "WORKSPACE_ACCESS_DENIED" }, 403);
    const childWorkspaceFilter = scopedWorkspaceId ? " AND workspace_id=?" : "";
    const childWorkspaceArgs = scopedWorkspaceId ? [scopedWorkspaceId] : [];
    const [activities, opportunities, proposals, postSale, conversations] = await Promise.all([
      env.DB.prepare(`SELECT id, activity_type, subject, summary, direction, status, due_at, owner_agent_code, created_at FROM crm_activities WHERE account_id=?${childWorkspaceFilter} ORDER BY created_at DESC LIMIT 100`).bind(accountId, ...childWorkspaceArgs).all(),
      env.DB.prepare(`SELECT id, title, stage, estimated_value_minor, currency, value_status, created_at FROM crm_opportunities WHERE account_id=?${childWorkspaceFilter} ORDER BY created_at DESC LIMIT 50`).bind(accountId, ...childWorkspaceArgs).all(),
      env.DB.prepare("SELECT id, version, title, status, total_value_minor, currency, created_at FROM crm_proposals WHERE account_id=? ORDER BY created_at DESC LIMIT 50").bind(accountId).all(),
      env.DB.prepare(`SELECT id, record_type, status, satisfaction_score, summary, created_at FROM crm_post_sale_records WHERE account_id=?${childWorkspaceFilter} ORDER BY created_at DESC LIMIT 50`).bind(accountId, ...childWorkspaceArgs).all(),
      account.workspace_id
        ? env.DB.prepare("SELECT id, channel, status, consent_status, last_message_at, created_at FROM customer_conversations WHERE workspace_id=? ORDER BY COALESCE(last_message_at,created_at) DESC LIMIT 30").bind(account.workspace_id).all()
        : Promise.resolve({ results: [] })
    ]);
    const events = [
      ...(activities?.results || []).map(x => ({ kind: "activity", at: x.created_at, title: x.subject, detail: x.summary, status: x.status, meta: x })),
      ...(opportunities?.results || []).map(x => ({ kind: "opportunity", at: x.created_at, title: x.title, detail: `Fase: ${x.stage}`, status: x.stage, meta: x })),
      ...(proposals?.results || []).map(x => ({ kind: "proposal", at: x.created_at, title: `v${x.version} — ${x.title}`, detail: `Estado: ${x.status}`, status: x.status, meta: x })),
      ...(postSale?.results || []).map(x => ({ kind: "post_sale", at: x.created_at, title: x.record_type, detail: x.summary, status: x.status, meta: x })),
      ...(conversations?.results || []).map(x => ({ kind: "conversation", at: x.last_message_at || x.created_at, title: `Conversa ${x.channel}`, detail: `Consentimento: ${x.consent_status}`, status: x.status, meta: x }))
    ].sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
    return json({ account, timeline: events, count: events.length });
  }

  // 7. Contacts CRUD
  if (path === "/api/admin/crm/contacts" && method === "GET") {
    const accountId = String(url.searchParams.get("account_id") || "").trim();
    const clauses = [], params = [];
    if (scopedWorkspaceId) { clauses.push("c.workspace_id=?"); params.push(scopedWorkspaceId); }
    if (accountId) {
      if (!UUID_RE.test(accountId)) return json({ error: "ACCOUNT_ID_INVALID" }, 422);
      clauses.push("c.account_id=?"); params.push(accountId);
    }
    const where = clauses.length ? " WHERE " + clauses.join(" AND ") : "";
    const rows = await env.DB.prepare(
      `SELECT c.*, a.name AS account_name FROM crm_contacts c JOIN crm_accounts a ON a.id=c.account_id${where} ORDER BY c.updated_at DESC LIMIT 200`
    ).bind(...params).all();
    return json({ contacts: rows?.results || [], count: (rows?.results || []).length });
  }
  if (path === "/api/admin/crm/contacts" && method === "POST") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const accountId = String(body.account_id || "").trim();
    const fullName = String(body.full_name || "").trim().slice(0, 160);
    if (!UUID_RE.test(accountId) || fullName.length < 2) return json({ error: "CONTACT_FIELDS_INVALID" }, 422);
    const account = await env.DB.prepare("SELECT id, workspace_id FROM crm_accounts WHERE id=?").bind(accountId).first();
    if (!account) return json({ error: "ACCOUNT_NOT_FOUND" }, 404);
    if (scopedWorkspaceId && account.workspace_id !== scopedWorkspaceId) return json({ error: "WORKSPACE_ACCESS_DENIED" }, 403);
    const email = body.email ? normalizeEmail(body.email) : null;
    if (email && !EMAIL_RE.test(email)) return json({ error: "CONTACT_EMAIL_INVALID" }, 422);
    const channel = body.preferred_channel ? String(body.preferred_channel) : null;
    if (channel && !CRM_CHANNELS.includes(channel)) return json({ error: "CONTACT_CHANNEL_INVALID" }, 422);
    const consentStatus = body.consent_status ? String(body.consent_status) : "unknown";
    if (!CRM_CONSENT_STATUSES.includes(consentStatus)) return json({ error: "CONSENT_STATUS_INVALID" }, 422);
    if (consentStatus !== "unknown") return json({ error: "CONSENT_EVENT_REQUIRED", message: "Registe a evidência através de POST /api/admin/crm/consent; o formulário de contacto não pode atribuir consentimento." }, 409);

    const id = uuid();
    try {
      await env.DB.prepare(
        `INSERT INTO crm_contacts(id,account_id,workspace_id,full_name,job_title,email,normalized_email,phone,preferred_channel,consent_status,privacy_notice_version,consent_updated_at,retention_until,notes,created_by)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,NULL,?,?,?)`
      ).bind(
        id, accountId, account.workspace_id || null, fullName,
        body.job_title ? String(body.job_title).trim().slice(0, 120) : null,
        email, email,
        body.phone ? String(body.phone).trim().slice(0, 40) : null,
        channel, consentStatus,
        null,
        retention30DaysIso(),
        body.notes ? String(body.notes).trim().slice(0, 1500) : null,
        session.actor_id
      ).run();
    } catch (error) {
      if (String(error?.message || "").includes("UNIQUE")) return json({ error: "CONTACT_EMAIL_ALREADY_EXISTS_IN_ACCOUNT" }, 409);
      return json({ error: "CONTACT_CREATE_FAILED" }, 503);
    }
    return json({ ok: true, id, consent_status: consentStatus }, 201);
  }
  const contactMatch = path.match(/^\/api\/admin\/crm\/contacts\/([0-9a-f-]{36})$/i);
  if (contactMatch && method === "PATCH") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const existing = await env.DB.prepare("SELECT id, workspace_id FROM crm_contacts WHERE id=?").bind(contactMatch[1]).first();
    if (!existing) return json({ error: "CONTACT_NOT_FOUND" }, 404);
    if (scopedWorkspaceId && existing.workspace_id !== scopedWorkspaceId) return json({ error: "WORKSPACE_ACCESS_DENIED" }, 403);
    const updates = [], values = [];
    if (body.consent_status !== undefined) {
      return json({ error: "CONSENT_EVENT_REQUIRED", message: "O estado de consentimento só pode ser alterado mediante registo de evidência em POST /api/admin/crm/consent." }, 409);
    }
    if (body.job_title !== undefined) { updates.push("job_title=?"); values.push(body.job_title ? String(body.job_title).trim().slice(0, 120) : null); }
    if (body.phone !== undefined) { updates.push("phone=?"); values.push(body.phone ? String(body.phone).trim().slice(0, 40) : null); }
    if (body.preferred_channel !== undefined) {
      if (body.preferred_channel && !CRM_CHANNELS.includes(body.preferred_channel)) return json({ error: "CONTACT_CHANNEL_INVALID" }, 422);
      updates.push("preferred_channel=?"); values.push(body.preferred_channel || null);
    }
    if (body.notes !== undefined) { updates.push("notes=?"); values.push(body.notes ? String(body.notes).trim().slice(0, 1500) : null); }
    if (!updates.length) return json({ error: "NO_UPDATES_PROVIDED" }, 422);
    updates.push("updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')");
    await env.DB.prepare(`UPDATE crm_contacts SET ${updates.join(",")} WHERE id=?`).bind(...values, contactMatch[1]).run();
    return json({ ok: true, id: contactMatch[1] });
  }

  // Append-only consent evidence and current-state projection.
  if (path === "/api/admin/crm/consent" && method === "GET") {
    const subjectType = String(url.searchParams.get("subject_type") || "");
    const subjectId = String(url.searchParams.get("subject_id") || "");
    if (!["contact", "lead"].includes(subjectType) || !UUID_RE.test(subjectId)) return json({ error: "CONSENT_SUBJECT_INVALID" }, 422);
    let workspaceId = null;
    if (subjectType === "contact") {
      const subject = await env.DB.prepare("SELECT id,workspace_id FROM crm_contacts WHERE id=?").bind(subjectId).first();
      if (!subject) return json({ error: "CONTACT_NOT_FOUND" }, 404);
      workspaceId = subject.workspace_id || null;
    } else {
      const subject = await env.DB.prepare("SELECT id FROM leads WHERE id=?").bind(subjectId).first();
      if (!subject) return json({ error: "LEAD_NOT_FOUND" }, 404);
      if (scopedWorkspaceId) {
        const linked = await env.DB.prepare("SELECT workspace_id FROM crm_opportunities WHERE lead_id=? AND workspace_id=? ORDER BY created_at DESC LIMIT 1").bind(subjectId, scopedWorkspaceId).first();
        if (!linked) return json({ error: "LEGACY_LEAD_WORKSPACE_LINK_REQUIRED" }, 403);
        workspaceId = linked.workspace_id;
      }
    }
    if (scopedWorkspaceId && workspaceId !== scopedWorkspaceId) return json({ error: "WORKSPACE_ACCESS_DENIED" }, 403);
    const events = await env.DB.prepare("SELECT id,workspace_id,subject_type,subject_id,purpose,channel,status,notice_version,occurred_at,source,evidence,recorded_by,created_at FROM crm_consent_events WHERE subject_type=? AND subject_id=? ORDER BY occurred_at DESC,created_at DESC,rowid DESC LIMIT 100").bind(subjectType, subjectId).all();
    return json({ subject_type: subjectType, subject_id: subjectId, events: events?.results || [], append_only: true });
  }
  if (path === "/api/admin/crm/consent" && method === "POST") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const subjectType = String(body.subject_type || "");
    const subjectId = String(body.subject_id || "").trim();
    const purpose = String(body.purpose || "").trim().slice(0, 160);
    const channel = String(body.channel || "");
    const status = String(body.status || "");
    const noticeVersion = String(body.notice_version || "").trim().slice(0, 80);
    const source = String(body.source || "").trim().slice(0, 120);
    const evidence = String(body.evidence || "").trim().slice(0, 2000);
    const occurredAtInput = String(body.occurred_at || "").trim();
    if (!["contact", "lead"].includes(subjectType) || !UUID_RE.test(subjectId) || purpose.length < 3 || !CRM_CHANNELS.includes(channel) || !["granted", "withdrawn"].includes(status) || !noticeVersion || source.length < 2 || evidence.length < 5 || !isIso8601WithTimezone(occurredAtInput) || Date.parse(occurredAtInput) > Date.now()) {
      return json({ error: "CONSENT_EVIDENCE_FIELDS_INVALID" }, 422);
    }
    const occurredAt = new Date(occurredAtInput).toISOString();
    let workspaceId = null;
    let subject;
    if (subjectType === "contact") {
      subject = await env.DB.prepare("SELECT id,workspace_id FROM crm_contacts WHERE id=?").bind(subjectId).first();
      if (!subject) return json({ error: "CONTACT_NOT_FOUND" }, 404);
      workspaceId = subject.workspace_id || null;
    } else {
      subject = await env.DB.prepare("SELECT id FROM leads WHERE id=?").bind(subjectId).first();
      if (!subject) return json({ error: "LEAD_NOT_FOUND" }, 404);
      const linked = await env.DB.prepare("SELECT workspace_id FROM crm_opportunities WHERE lead_id=? ORDER BY created_at DESC LIMIT 1").bind(subjectId).first();
      workspaceId = linked?.workspace_id || null;
      if (scopedWorkspaceId && workspaceId !== scopedWorkspaceId) return json({ error: "LEGACY_LEAD_WORKSPACE_LINK_REQUIRED" }, 403);
    }
    if (scopedWorkspaceId && workspaceId !== scopedWorkspaceId) return json({ error: "WORKSPACE_ACCESS_DENIED" }, 403);
    const id = uuid();
    const writes = [env.DB.prepare(
      `INSERT INTO crm_consent_events(id,workspace_id,subject_type,subject_id,purpose,channel,status,notice_version,occurred_at,source,evidence,recorded_by)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(id, workspaceId, subjectType, subjectId, purpose, channel, status, noticeVersion, occurredAt, source, evidence, session.actor_id)];
    if (subjectType === "contact") {
      writes.push(env.DB.prepare(
        `UPDATE crm_contacts SET consent_status=?,privacy_notice_version=?,consent_updated_at=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
         WHERE id=? AND (SELECT id FROM crm_consent_events WHERE subject_type='contact' AND subject_id=? ORDER BY occurred_at DESC,created_at DESC,rowid DESC LIMIT 1)=?`
      ).bind(status, noticeVersion, occurredAt, subjectId, subjectId, id));
    } else {
      writes.push(env.DB.prepare(
        `UPDATE leads SET consent_status=?,privacy_notice_version=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
         WHERE id=? AND (SELECT id FROM crm_consent_events WHERE subject_type='lead' AND subject_id=? ORDER BY occurred_at DESC,created_at DESC,rowid DESC LIMIT 1)=?`
      ).bind(status, noticeVersion, subjectId, subjectId, id));
    }
    const batchResults = await env.DB.batch(writes);
    const currentStateUpdated = Number(batchResults?.[1]?.meta?.changes || 0) === 1;
    await logSecurity?.(env, { type: "crm.consent_recorded", actor_type: session.role === "founder" ? "founder" : "user", actor_id: session.actor_id, role: session.role, resource_type: "crm_consent_event", resource_id: id, outcome: status, metadata: { subject_type: subjectType, purpose, channel, notice_version: noticeVersion, source, current_state_updated: currentStateUpdated } }).catch(() => {});
    return json({ ok: true, id, subject_type: subjectType, subject_id: subjectId, status, occurred_at: occurredAt, current_state_updated: currentStateUpdated, append_only: true }, 201);
  }

  // 8. Services catalog (price approval is strictly Founder-only)
  if (path === "/api/admin/crm/services" && method === "GET") {
    const rows = await env.DB.prepare(`SELECT * FROM crm_services WHERE 1=1${scopedWorkspaceId ? " AND EXISTS (SELECT 1 FROM crm_opportunities so WHERE so.service_id=crm_services.id AND so.workspace_id=?)" : ""} ORDER BY active DESC, name ASC LIMIT 100`).bind(...(scopedWorkspaceId ? [scopedWorkspaceId] : [])).all();
    return json({ services: (rows?.results || []).map(r => ({ ...r, deliverables: parseJsonArray(r.deliverables_json) })) });
  }
  if (path === "/api/admin/crm/services" && method === "POST") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const name = String(body.name || "").trim().slice(0, 160);
    const code = String(body.code || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 80);
    const category = String(body.category || "other");
    const description = String(body.description || "").trim().slice(0, 2000);
    const scope = String(body.scope_text || "").trim().slice(0, 3000);
    if (name.length < 3 || code.length < 3 || !CRM_SERVICE_CATEGORIES.includes(category) || description.length < 10 || scope.length < 10) {
      return json({ error: "SERVICE_FIELDS_INVALID" }, 422);
    }
    const currency = String(body.currency || "AOA").toUpperCase();
    if (!CURRENCY_RE.test(currency)) return json({ error: "CURRENCY_INVALID" }, 422);
    const priceMinor = body.approved_price_minor === null || body.approved_price_minor === undefined || body.approved_price_minor === ""
      ? null : Number(body.approved_price_minor);
    if (priceMinor !== null && (!Number.isSafeInteger(priceMinor) || priceMinor < 0)) return json({ error: "SERVICE_PRICE_INVALID" }, 422);
    const costMinor = body.estimated_cost_minor === null || body.estimated_cost_minor === undefined || body.estimated_cost_minor === ""
      ? null : Number(body.estimated_cost_minor);
    if (costMinor !== null && (!Number.isSafeInteger(costMinor) || costMinor < 0)) return json({ error: "SERVICE_COST_INVALID" }, 422);
    const marginBps = priceMinor !== null && priceMinor > 0 && costMinor !== null
      ? Math.max(-10000, Math.min(10000, Math.round(((priceMinor - costMinor) / priceMinor) * 10000)))
      : null;
    const deliverables = Array.isArray(body.deliverables) ? body.deliverables.map(x => String(x || "").trim().slice(0, 240)).filter(Boolean).slice(0, 20) : [];
    const priceStatus = priceMinor !== null && session.role === "founder" && body.approve_price === true ? "approved" : "pending_founder_approval";
    const id = uuid();
    try {
      await env.DB.prepare(
        `INSERT INTO crm_services(id,code,name,category,description,scope_text,deliverables_json,approved_price_minor,currency,estimated_cost_minor,estimated_margin_bps,estimated_delivery_days,price_status,conditions_text,active,created_by)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?)`
      ).bind(
        id, code, name, category, description, scope, JSON.stringify(deliverables),
        priceMinor, currency, costMinor, marginBps,
        body.estimated_delivery_days ? Math.max(1, Math.min(365, Math.round(Number(body.estimated_delivery_days)))) : null,
        priceStatus,
        body.conditions_text ? String(body.conditions_text).trim().slice(0, 2000) : "Por aprovar pelo Fundador.",
        session.actor_id
      ).run();
    } catch (error) {
      if (String(error?.message || "").includes("UNIQUE")) return json({ error: "SERVICE_CODE_ALREADY_EXISTS" }, 409);
      return json({ error: "SERVICE_CREATE_FAILED" }, 503);
    }
    return json({ ok: true, id, price_status: priceStatus }, 201);
  }
  const serviceMatch = path.match(/^\/api\/admin\/crm\/services\/([a-z0-9_-]{3,80})$/i);
  if (serviceMatch && method === "PATCH") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const existing = await env.DB.prepare("SELECT * FROM crm_services WHERE id=?").bind(serviceMatch[1]).first();
    if (!existing) return json({ error: "SERVICE_NOT_FOUND" }, 404);
    const name = body.name !== undefined ? String(body.name || "").trim().slice(0, 160) : existing.name;
    const category = body.category !== undefined ? String(body.category) : existing.category;
    const description = body.description !== undefined ? String(body.description || "").trim().slice(0, 2000) : existing.description;
    const scopeText = body.scope_text !== undefined ? String(body.scope_text || "").trim().slice(0, 3000) : existing.scope_text;
    if (name.length < 3 || !CRM_SERVICE_CATEGORIES.includes(category) || description.length < 10 || scopeText.length < 10) return json({ error: "SERVICE_FIELDS_INVALID" }, 422);
    const deliverablesJson = body.deliverables !== undefined
      ? JSON.stringify(Array.isArray(body.deliverables) ? body.deliverables.map(x => String(x || "").trim().slice(0, 240)).filter(Boolean).slice(0, 20) : [])
      : existing.deliverables_json;
    const active = body.active === undefined ? Number(existing.active) : (body.active === true || body.active === 1 ? 1 : body.active === false || body.active === 0 ? 0 : -1);
    if (![0, 1].includes(active)) return json({ error: "SERVICE_ACTIVE_INVALID" }, 422);
    const priceMinor = body.approved_price_minor !== undefined
      ? (body.approved_price_minor === null || body.approved_price_minor === "" ? null : Number(body.approved_price_minor))
      : existing.approved_price_minor;
    if (priceMinor !== null && (!Number.isSafeInteger(priceMinor) || priceMinor < 0)) return json({ error: "SERVICE_PRICE_INVALID" }, 422);
    const costMinor = body.estimated_cost_minor !== undefined
      ? (body.estimated_cost_minor === null || body.estimated_cost_minor === "" ? null : Number(body.estimated_cost_minor))
      : existing.estimated_cost_minor;
    if (costMinor !== null && (!Number.isSafeInteger(costMinor) || costMinor < 0)) return json({ error: "SERVICE_COST_INVALID" }, 422);
    const deliveryDays = body.estimated_delivery_days === undefined
      ? existing.estimated_delivery_days
      : body.estimated_delivery_days === null || body.estimated_delivery_days === ""
        ? null : Number(body.estimated_delivery_days);
    if (deliveryDays !== null && (!Number.isInteger(deliveryDays) || deliveryDays < 1 || deliveryDays > 365)) return json({ error: "SERVICE_DELIVERY_DAYS_INVALID" }, 422);
    const conditions = body.conditions_text !== undefined ? (body.conditions_text ? String(body.conditions_text).trim().slice(0, 2000) : null) : existing.conditions_text;
    const marginBps = priceMinor !== null && priceMinor > 0 && costMinor !== null
      ? Math.round(((priceMinor - costMinor) / priceMinor) * 10000)
      : null;
    if (marginBps !== null && (marginBps < -10000 || marginBps > 10000)) return json({ error: "SERVICE_MARGIN_OUT_OF_RANGE", message: "A margem calculada excede o intervalo permitido; reveja os valores explícitos de preço e custo." }, 422);
    const commercialFieldsChanged = name !== existing.name || category !== existing.category || description !== existing.description
      || scopeText !== existing.scope_text || deliverablesJson !== existing.deliverables_json
      || priceMinor !== (existing.approved_price_minor === null ? null : Number(existing.approved_price_minor))
      || costMinor !== (existing.estimated_cost_minor === null ? null : Number(existing.estimated_cost_minor))
      || deliveryDays !== (existing.estimated_delivery_days === null ? null : Number(existing.estimated_delivery_days))
      || conditions !== existing.conditions_text;
    if (body.price_status && body.price_status !== "pending_founder_approval" && session.role !== "founder") {
      return json({ error: "FOUNDER_APPROVAL_REQUIRED", message: "Apenas o Fundador pode aprovar ou arquivar condições comerciais." }, 403);
    }
    const priceStatus = body.price_status || (commercialFieldsChanged && existing.price_status !== "archived" ? "pending_founder_approval" : existing.price_status);
    if (!["pending_founder_approval", "approved", "archived"].includes(priceStatus)) return json({ error: "SERVICE_PRICE_STATUS_INVALID" }, 422);
    if (priceStatus === "approved" && (session.role !== "founder" || priceMinor === null)) {
      return json({ error: "FOUNDER_APPROVAL_REQUIRES_PRICE", message: "A aprovação do Fundador exige um preço explícito e válido." }, 409);
    }
    await env.DB.prepare(
      `UPDATE crm_services SET name=?,category=?,description=?,scope_text=?,deliverables_json=?,active=?,approved_price_minor=?,estimated_cost_minor=?,estimated_margin_bps=?,price_status=?,conditions_text=?,estimated_delivery_days=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`
    ).bind(
      name, category, description, scopeText, deliverablesJson, active,
      priceMinor, costMinor, marginBps, priceStatus, conditions, deliveryDays, serviceMatch[1]
    ).run();
    if (priceStatus === "approved") {
      await logSecurity?.(env, {
        type: "crm.service_price_approved", actor_type: "founder", actor_id: session.actor_id, role: session.role,
        resource_type: "crm_service", resource_id: serviceMatch[1], outcome: "approved",
        metadata: { approved_price_minor: priceMinor, currency: existing.currency, estimated_cost_minor: costMinor }
      }).catch(() => {});
    }
    else if (commercialFieldsChanged) {
      await logSecurity?.(env, {
        type: "crm.service_commercial_change_pending", actor_type: session.role === "founder" ? "founder" : "user", actor_id: session.actor_id, role: session.role,
        resource_type: "crm_service", resource_id: serviceMatch[1], outcome: priceStatus,
        metadata: { price_status: priceStatus, price_changed: priceMinor !== (existing.approved_price_minor === null ? null : Number(existing.approved_price_minor)), cost_changed: costMinor !== (existing.estimated_cost_minor === null ? null : Number(existing.estimated_cost_minor)), delivery_days: deliveryDays }
      }).catch(() => {});
    }
    return json({ ok: true, id: serviceMatch[1], price_status: priceStatus, estimated_margin_bps: marginBps });
  }

  // 9. Opportunities CRUD
  if (path === "/api/admin/crm/opportunities" && method === "GET") {
    const stage = String(url.searchParams.get("stage") || "").trim();
    const owner = String(url.searchParams.get("owner") || "").trim().toUpperCase();
    const clauses = [], params = [];
    if (scopedWorkspaceId) { clauses.push("o.workspace_id=?"); params.push(scopedWorkspaceId); }
    if (stage) {
      if (!CRM_OPPORTUNITY_STAGES.includes(stage)) return json({ error: "OPPORTUNITY_STAGE_INVALID" }, 422);
      clauses.push("o.stage=?"); params.push(stage);
    }
    if (owner) { clauses.push("o.owner_agent_code=?"); params.push(owner); }
    const where = clauses.length ? " WHERE " + clauses.join(" AND ") : "";
    const rows = await env.DB.prepare(
      `SELECT o.*, a.name AS account_name, s.name AS service_name
       FROM crm_opportunities o
       JOIN crm_accounts a ON a.id=o.account_id
       LEFT JOIN crm_services s ON s.id=o.service_id${where}
       ORDER BY o.updated_at DESC LIMIT 200`
    ).bind(...params).all();
    return json({ opportunities: (rows?.results || []).map(r => ({ ...r, score_evidence: parseJsonArray(r.score_evidence_json) })) });
  }
  if (path === "/api/admin/crm/opportunities" && method === "POST") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const accountId = String(body.account_id || "").trim();
    const title = String(body.title || "").trim().slice(0, 180);
    if (!UUID_RE.test(accountId) || title.length < 3) return json({ error: "OPPORTUNITY_FIELDS_INVALID" }, 422);
    const account = await env.DB.prepare("SELECT id, workspace_id, consent_basis FROM crm_accounts WHERE id=?").bind(accountId).first();
    if (!account) return json({ error: "ACCOUNT_NOT_FOUND" }, 404);
    if (scopedWorkspaceId && account.workspace_id !== scopedWorkspaceId) return json({ error: "WORKSPACE_ACCESS_DENIED" }, 403);
    const stage = body.stage ? String(body.stage) : "discovery";
    if (!CRM_OPPORTUNITY_STAGES.includes(stage)) return json({ error: "OPPORTUNITY_STAGE_INVALID" }, 422);
    if (stage === "won" && session.role !== "founder") return json({ error: "FOUNDER_APPROVAL_REQUIRED", message: "Apenas o Fundador pode confirmar negócios como ganhos." }, 403);
    const currency = String(body.currency || "AOA").toUpperCase();
    if (!CURRENCY_RE.test(currency)) return json({ error: "CURRENCY_INVALID" }, 422);
    const valueMinor = body.estimated_value_minor === null || body.estimated_value_minor === undefined || body.estimated_value_minor === ""
      ? null : Number(body.estimated_value_minor);
    if (valueMinor !== null && (!Number.isSafeInteger(valueMinor) || valueMinor < 0)) return json({ error: "OPPORTUNITY_VALUE_INVALID" }, 422);
    const valueStatus = valueMinor === null ? "unpriced" : (session.role === "founder" && CRM_VALUE_STATUSES.includes(body.value_status) ? body.value_status : "estimated");
    if (valueStatus === "realized" && stage !== "won") return json({ error: "REALIZED_REVENUE_REQUIRES_WON_STAGE" }, 422);
    if (valueStatus === "approved" && session.role !== "founder") return json({ error: "FOUNDER_APPROVAL_REQUIRED" }, 403);
    const probability = body.probability_pct !== undefined ? Number(body.probability_pct) : 10;
    if (!Number.isInteger(probability) || probability < 0 || probability > 100) return json({ error: "OPPORTUNITY_PROBABILITY_INVALID" }, 422);
    const ownerAgent = safeAgentCode(body.owner_agent_code || "SALES");
    if (ownerAgent === undefined) return json({ error: "CRM_OWNER_AGENT_INVALID" }, 422);
    const contactId = body.contact_id === undefined || body.contact_id === null || String(body.contact_id).trim() === "" ? null : String(body.contact_id).trim();
    if (contactId && !UUID_RE.test(contactId)) return json({ error: "CONTACT_ID_INVALID" }, 422);
    const contact = contactId ? await env.DB.prepare("SELECT id,account_id,workspace_id,consent_status FROM crm_contacts WHERE id=?").bind(contactId).first() : null;
    if (contactId && !contact) return json({ error: "CONTACT_NOT_FOUND" }, 404);
    if (contact && contact.account_id !== accountId) return json({ error: "CRM_RELATION_ACCOUNT_MISMATCH" }, 409);
    if (contact && (contact.workspace_id || null) !== (account.workspace_id || null)) return json({ error: "CRM_RELATION_WORKSPACE_MISMATCH" }, 409);
    const serviceId = body.service_id === undefined || body.service_id === null || String(body.service_id).trim() === "" ? null : String(body.service_id).trim();
    if (serviceId && serviceId.length > 80) return json({ error: "SERVICE_ID_INVALID" }, 422);
    const service = serviceId ? await env.DB.prepare("SELECT id FROM crm_services WHERE id=?").bind(serviceId).first() : null;
    if (serviceId && !service) return json({ error: "SERVICE_NOT_FOUND" }, 404);

    const id = uuid();
    await env.DB.prepare(
      `INSERT INTO crm_opportunities(id,account_id,contact_id,service_id,workspace_id,title,stage,estimated_value_minor,currency,value_status,probability_pct,expected_close_date,owner_user_id,owner_agent_code,next_step,next_step_due_at,source,consent_status,retention_until,closed_at,created_by)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CASE WHEN ? IN ('won','lost') THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE NULL END,?)`
    ).bind(
      id, accountId,
      contactId,
      serviceId,
      account.workspace_id || null, title, stage, valueMinor, currency, valueStatus, probability,
      body.expected_close_date ? String(body.expected_close_date).slice(0, 30) : null,
      session.actor_id, ownerAgent,
      body.next_step ? String(body.next_step).trim().slice(0, 400) : null,
      body.next_step_due_at ? String(body.next_step_due_at).slice(0, 30) : null,
      body.source ? String(body.source).trim().slice(0, 60) : "manual",
      contact?.consent_status === "withdrawn" || account.consent_basis === "withdrawn" ? "withdrawn" : contact?.consent_status === "granted" ? "granted" : "unknown",
      stage === "won" ? null : retention30DaysIso(),
      stage, session.actor_id
    ).run();
    return json({ ok: true, id, stage, value_status: valueStatus }, 201);
  }
  const oppMatch = path.match(/^\/api\/admin\/crm\/opportunities\/([0-9a-f-]{36})$/i);
  if (oppMatch && method === "PATCH") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const existing = await env.DB.prepare("SELECT * FROM crm_opportunities WHERE id=?").bind(oppMatch[1]).first();
    if (!existing) return json({ error: "OPPORTUNITY_NOT_FOUND" }, 404);
    if (scopedWorkspaceId && existing.workspace_id !== scopedWorkspaceId) return json({ error: "WORKSPACE_ACCESS_DENIED" }, 403);
    if (body.stage && !CRM_OPPORTUNITY_STAGES.includes(body.stage)) return json({ error: "OPPORTUNITY_STAGE_INVALID" }, 422);
    if ((body.stage === "won" || body.value_status === "realized" || body.value_status === "approved") && session.role !== "founder") {
      return json({ error: "FOUNDER_APPROVAL_REQUIRED", message: "Apenas o Fundador pode confirmar negócio ganho ou receita realizada." }, 403);
    }
    const updates = [], values = [];
    if (body.stage !== undefined) {
      updates.push("stage=?"); values.push(body.stage);
      if (["won", "lost"].includes(body.stage)) updates.push("closed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')");
    }
    if (body.estimated_value_minor !== undefined) {
      const val = body.estimated_value_minor === null || body.estimated_value_minor === "" ? null : Number(body.estimated_value_minor);
      if (val !== null && (!Number.isSafeInteger(val) || val < 0)) return json({ error: "OPPORTUNITY_VALUE_INVALID" }, 422);
      updates.push("estimated_value_minor=?"); values.push(val);
      if (val === null) updates.push("value_status='unpriced'");
    }
    if (body.value_status !== undefined) {
      if (!CRM_VALUE_STATUSES.includes(body.value_status)) return json({ error: "VALUE_STATUS_INVALID" }, 422);
      updates.push("value_status=?"); values.push(body.value_status);
    }
    if (body.probability_pct !== undefined) {
      updates.push("probability_pct=?"); values.push(Math.max(0, Math.min(100, Math.round(Number(body.probability_pct)))));
    }
    if (body.next_step !== undefined) { updates.push("next_step=?"); values.push(body.next_step ? String(body.next_step).trim().slice(0, 400) : null); }
    if (body.next_step_due_at !== undefined) { updates.push("next_step_due_at=?"); values.push(body.next_step_due_at ? String(body.next_step_due_at).slice(0, 30) : null); }
    if (body.loss_reason !== undefined) { updates.push("loss_reason=?"); values.push(body.loss_reason ? String(body.loss_reason).trim().slice(0, 500) : null); }
    if (body.owner_agent_code !== undefined) {
      const owner = safeAgentCode(body.owner_agent_code);
      if (owner === undefined) return json({ error: "CRM_OWNER_AGENT_INVALID" }, 422);
      updates.push("owner_agent_code=?"); values.push(owner);
    }
    if (!updates.length) return json({ error: "NO_UPDATES_PROVIDED" }, 422);
    updates.push("updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')");
    const writes = [
      env.DB.prepare(`UPDATE crm_opportunities SET ${updates.join(",")} WHERE id=?`).bind(...values, oppMatch[1])
    ];
    if (body.stage && body.stage !== existing.stage) {
      writes.push(env.DB.prepare(
        `INSERT INTO crm_activities(id,account_id,opportunity_id,workspace_id,activity_type,subject,summary,direction,status,owner_user_id,owner_agent_code,created_by)
         VALUES(?,?,?,?,'status_change',?,?,'internal','completed',?,?,?)`
      ).bind(uuid(), existing.account_id, existing.id, existing.workspace_id || null, `Fase alterada: ${existing.stage} → ${body.stage}`, body.loss_reason ? `Motivo: ${String(body.loss_reason).slice(0, 300)}` : "Actualização manual no CRM.", session.actor_id, existing.owner_agent_code || "SALES", session.actor_id));
    }
    await env.DB.batch(writes);
    return json({ ok: true, id: oppMatch[1] });
  }

  // 10. Activities CRUD
  if (path === "/api/admin/crm/activities" && method === "GET") {
    const status = String(url.searchParams.get("status") || "").trim();
    const clauses = [], params = [];
    if (scopedWorkspaceId) { clauses.push("ac.workspace_id=?"); params.push(scopedWorkspaceId); }
    if (status) {
      if (!CRM_ACTIVITY_STATUSES.includes(status)) return json({ error: "ACTIVITY_STATUS_INVALID" }, 422);
      clauses.push("ac.status=?"); params.push(status);
    }
    const where = clauses.length ? " WHERE " + clauses.join(" AND ") : "";
    const rows = await env.DB.prepare(
      `SELECT ac.*, a.name AS account_name FROM crm_activities ac LEFT JOIN crm_accounts a ON a.id=ac.account_id${where} ORDER BY CASE WHEN ac.status='open' AND ac.due_at IS NOT NULL THEN 0 ELSE 1 END, COALESCE(ac.due_at, ac.created_at) DESC LIMIT 200`
    ).bind(...params).all();
    return json({ activities: rows?.results || [] });
  }
  if (path === "/api/admin/crm/activities" && method === "POST") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const type = String(body.activity_type || "note");
    const subject = String(body.subject || "").trim().slice(0, 180);
    if (!CRM_ACTIVITY_TYPES.includes(type) || subject.length < 2) return json({ error: "ACTIVITY_FIELDS_INVALID" }, 422);
    const direction = body.direction === undefined ? "internal" : String(body.direction);
    if (!CRM_ACTIVITY_DIRECTIONS.includes(direction)) return json({ error: "ACTIVITY_DIRECTION_INVALID" }, 422);
    const status = body.status === undefined ? "open" : String(body.status);
    if (!CRM_ACTIVITY_STATUSES.includes(status)) return json({ error: "ACTIVITY_STATUS_INVALID" }, 422);
    const ownerAgent = safeAgentCode(body.owner_agent_code || "SALES");
    if (ownerAgent === undefined) return json({ error: "CRM_OWNER_AGENT_INVALID" }, 422);
    const parseOptionalId = (key) => {
      if (body[key] === undefined || body[key] === null || String(body[key]).trim() === "") return null;
      const value = String(body[key]).trim();
      return UUID_RE.test(value) ? value : undefined;
    };
    const accountId = parseOptionalId("account_id");
    const contactId = parseOptionalId("contact_id");
    const leadId = parseOptionalId("lead_id");
    const opportunityId = parseOptionalId("opportunity_id");
    if ([accountId, contactId, leadId, opportunityId].some(value => value === undefined)) return json({ error: "CRM_RELATION_ID_INVALID" }, 422);
    const requestedWorkspace = parseOptionalId("workspace_id");
    if (requestedWorkspace === undefined) return json({ error: "WORKSPACE_ID_INVALID" }, 422);

    const [account, contact, lead, opportunity] = await Promise.all([
      accountId ? env.DB.prepare("SELECT id,workspace_id FROM crm_accounts WHERE id=?").bind(accountId).first() : null,
      contactId ? env.DB.prepare("SELECT id,account_id,workspace_id,consent_status FROM crm_contacts WHERE id=?").bind(contactId).first() : null,
      leadId ? env.DB.prepare("SELECT id,consent_status FROM leads WHERE id=?").bind(leadId).first() : null,
      opportunityId ? env.DB.prepare("SELECT id,account_id,contact_id,lead_id,workspace_id FROM crm_opportunities WHERE id=?").bind(opportunityId).first() : null
    ]);
    if (accountId && !account) return json({ error: "ACCOUNT_NOT_FOUND" }, 404);
    if (contactId && !contact) return json({ error: "CONTACT_NOT_FOUND" }, 404);
    if (leadId && !lead) return json({ error: "LEAD_NOT_FOUND" }, 404);
    if (opportunityId && !opportunity) return json({ error: "OPPORTUNITY_NOT_FOUND" }, 404);

    const relationAccountIds = [account?.id, contact?.account_id, opportunity?.account_id].filter(Boolean);
    if (new Set(relationAccountIds).size > 1) return json({ error: "CRM_RELATION_ACCOUNT_MISMATCH" }, 409);
    const resolvedAccountId = accountId || contact?.account_id || opportunity?.account_id || null;
    if (opportunity?.contact_id && contactId && opportunity.contact_id !== contactId) return json({ error: "CRM_RELATION_CONTACT_MISMATCH" }, 409);
    if (opportunity?.lead_id && leadId && opportunity.lead_id !== leadId) return json({ error: "CRM_RELATION_LEAD_MISMATCH" }, 409);

    let linkedLeadOpportunity = null;
    if (leadId && (resolvedAccountId || scopedWorkspaceId)) {
      linkedLeadOpportunity = await env.DB.prepare(
        `SELECT id,account_id,workspace_id FROM crm_opportunities WHERE lead_id=?${scopedWorkspaceId ? " AND workspace_id=?" : ""} ORDER BY created_at DESC LIMIT 1`
      ).bind(leadId, ...(scopedWorkspaceId ? [scopedWorkspaceId] : [])).first();
      if (!linkedLeadOpportunity && scopedWorkspaceId) return json({ error: "LEGACY_LEAD_WORKSPACE_LINK_REQUIRED" }, 403);
      if (resolvedAccountId && linkedLeadOpportunity && linkedLeadOpportunity.account_id !== resolvedAccountId) return json({ error: "CRM_RELATION_LEAD_ACCOUNT_MISMATCH" }, 409);
      if (resolvedAccountId && !linkedLeadOpportunity) return json({ error: "CRM_LEAD_ACCOUNT_LINK_REQUIRED" }, 409);
    }
    const relatedWorkspaceIds = [account?.workspace_id, contact?.workspace_id, opportunity?.workspace_id, linkedLeadOpportunity?.workspace_id].filter(Boolean);
    if (new Set(relatedWorkspaceIds).size > 1) return json({ error: "CRM_RELATION_WORKSPACE_MISMATCH" }, 409);
    const relatedWorkspace = relatedWorkspaceIds[0] || null;
    if (requestedWorkspace && relatedWorkspace && requestedWorkspace !== relatedWorkspace) return json({ error: "CRM_RELATION_WORKSPACE_MISMATCH" }, 409);
    const workspaceId = relatedWorkspace || requestedWorkspace || scopedWorkspaceId || null;
    if (scopedWorkspaceId && workspaceId !== scopedWorkspaceId) return json({ error: "WORKSPACE_ACCESS_DENIED" }, 403);

    if (direction === "outbound") {
      if ((!contactId && !leadId) || !body.channel || !CRM_CHANNELS.includes(String(body.channel)) || String(body.purpose || "").trim().length < 3) {
        return json({ error: "OUTBOUND_ACTIVITY_REQUIRES_SUBJECT_CHANNEL_AND_PURPOSE" }, 422);
      }
      const consentState = contact ? contact.consent_status : lead?.consent_status;
      const latestConsent = await env.DB.prepare(
        "SELECT status,channel,purpose FROM crm_consent_events WHERE subject_type=? AND subject_id=? ORDER BY occurred_at DESC,created_at DESC,rowid DESC LIMIT 1"
      ).bind(contactId ? "contact" : "lead", contactId || leadId).first();
      if (consentState !== "granted" || latestConsent?.status !== "granted" || latestConsent.channel !== String(body.channel) || latestConsent.purpose !== String(body.purpose).trim()) {
        return json({ error: "CONSENT_REQUIRED_OR_WITHDRAWN", message: "A actividade externa não pode ser registada como autorizada sem consentimento actual, evidência auditável, canal e finalidade correspondentes." }, 409);
      }
    }

    const id = uuid();
    const metadata = { ...(body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {}) };
    if (body.channel) metadata.channel = String(body.channel);
    if (body.purpose) metadata.purpose = String(body.purpose).trim().slice(0, 160);
    await env.DB.prepare(
      `INSERT INTO crm_activities(id,account_id,contact_id,lead_id,opportunity_id,workspace_id,activity_type,subject,summary,direction,outcome,due_at,completed_at,status,owner_user_id,owner_agent_code,visibility,metadata_json,created_by)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,CASE WHEN ?='completed' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE NULL END,?,?,?,?,?,?)`
    ).bind(
      id, resolvedAccountId, contactId, leadId, opportunityId, workspaceId,
      type, subject, String(body.summary || "").trim().slice(0, 4000), direction,
      body.outcome ? String(body.outcome).trim().slice(0, 400) : null,
      body.due_at ? String(body.due_at).slice(0, 30) : null,
      status, status, session.actor_id, ownerAgent,
      body.visibility === "workspace" ? "workspace" : "internal",
      JSON.stringify(metadata), session.actor_id
    ).run();
    return json({ ok: true, id, status, workspace_id: workspaceId, external_message_sent: false }, 201);
  }
  const activityMatch = path.match(/^\/api\/admin\/crm\/activities\/([0-9a-f-]{36})$/i);
  if (activityMatch && method === "PATCH") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    if (body.status && !CRM_ACTIVITY_STATUSES.includes(body.status)) return json({ error: "ACTIVITY_STATUS_INVALID" }, 422);
    const res = await env.DB.prepare(
      `UPDATE crm_activities SET status=COALESCE(?,status), outcome=COALESCE(?,outcome), completed_at=CASE WHEN ?='completed' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE completed_at END, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?${scopedWorkspaceId ? " AND workspace_id=?" : ""}`
    ).bind(body.status || null, body.outcome !== undefined ? String(body.outcome || "").slice(0, 400) : null, body.status || "", activityMatch[1], ...(scopedWorkspaceId ? [scopedWorkspaceId] : [])).run();
    if (!Number(res?.meta?.changes || 0)) return json({ error: "ACTIVITY_NOT_FOUND" }, 404);
    return json({ ok: true, id: activityMatch[1] });
  }

  // 11. Proposals CRUD, versioning & Founder approval gate
  if (path === "/api/admin/crm/proposals" && method === "GET") {
    const wsFilter = scopedWorkspaceId ? " WHERE a.workspace_id=?" : "";
    const rows = await env.DB.prepare(
      `SELECT p.*, a.name AS account_name, o.title AS opportunity_title
       FROM crm_proposals p
       JOIN crm_accounts a ON a.id=p.account_id
       JOIN crm_opportunities o ON o.id=p.opportunity_id${wsFilter}
       ORDER BY p.updated_at DESC LIMIT 100`
    ).bind(...(scopedWorkspaceId ? [scopedWorkspaceId] : [])).all();
    return json({ proposals: (rows?.results || []).map(r => ({ ...r, deliverables: parseJsonArray(r.deliverables_json) })) });
  }
  if (path === "/api/admin/crm/proposals" && method === "POST") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const oppId = String(body.opportunity_id || "").trim();
    const title = String(body.title || "").trim().slice(0, 180);
    const scope = String(body.scope_text || "").trim().slice(0, 4000);
    if (!UUID_RE.test(oppId) || title.length < 3 || scope.length < 10) return json({ error: "PROPOSAL_FIELDS_INVALID" }, 422);
    const opp = await env.DB.prepare("SELECT id, account_id, workspace_id FROM crm_opportunities WHERE id=?").bind(oppId).first();
    if (!opp) return json({ error: "OPPORTUNITY_NOT_FOUND" }, 404);
    if (scopedWorkspaceId && opp.workspace_id !== scopedWorkspaceId) return json({ error: "WORKSPACE_ACCESS_DENIED" }, 403);
    const maxVer = await env.DB.prepare("SELECT COALESCE(MAX(version),0) AS max_v FROM crm_proposals WHERE opportunity_id=?").bind(oppId).first();
    const version = Number(maxVer?.max_v || 0) + 1;
    const currency = String(body.currency || "AOA").toUpperCase();
    if (!CURRENCY_RE.test(currency)) return json({ error: "CURRENCY_INVALID" }, 422);
    const totalMinor = body.total_value_minor === null || body.total_value_minor === undefined || body.total_value_minor === "" ? null : Number(body.total_value_minor);
    if (totalMinor !== null && (!Number.isSafeInteger(totalMinor) || totalMinor < 0)) return json({ error: "PROPOSAL_VALUE_INVALID" }, 422);
    const costMinor = body.estimated_cost_minor === null || body.estimated_cost_minor === undefined || body.estimated_cost_minor === "" ? null : Number(body.estimated_cost_minor);
    if (costMinor !== null && (!Number.isSafeInteger(costMinor) || costMinor < 0)) return json({ error: "PROPOSAL_COST_INVALID" }, 422);
    const marginBps = totalMinor !== null && totalMinor > 0 && costMinor !== null ? Math.max(-10000, Math.min(10000, Math.round(((totalMinor - costMinor) / totalMinor) * 10000))) : null;
    const deliverables = Array.isArray(body.deliverables) ? body.deliverables.map(x => String(x || "").trim().slice(0, 240)).filter(Boolean).slice(0, 20) : [];
    const id = uuid();
    await env.DB.prepare(
      `INSERT INTO crm_proposals(id,opportunity_id,account_id,version,title,scope_text,deliverables_json,total_value_minor,currency,estimated_cost_minor,margin_bps,valid_until,status,conditions_text,notes,created_by)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'draft',?,?,?)`
    ).bind(
      id, oppId, opp.account_id, version, title, scope, JSON.stringify(deliverables),
      totalMinor, currency, costMinor, marginBps,
      body.valid_until ? String(body.valid_until).slice(0, 30) : null,
      body.conditions_text ? String(body.conditions_text).trim().slice(0, 2000) : "Por aprovar pelo Fundador.",
      body.notes ? String(body.notes).trim().slice(0, 2000) : null,
      session.actor_id
    ).run();
    return json({ ok: true, id, version, status: "draft", external_sent: false }, 201);
  }
  const proposalMatch = path.match(/^\/api\/admin\/crm\/proposals\/([0-9a-f-]{36})$/i);
  if (proposalMatch && method === "PATCH") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const existing = await env.DB.prepare(
      "SELECT p.*, a.workspace_id FROM crm_proposals p JOIN crm_accounts a ON a.id=p.account_id WHERE p.id=?"
    ).bind(proposalMatch[1]).first();
    if (!existing) return json({ error: "PROPOSAL_NOT_FOUND" }, 404);
    if (scopedWorkspaceId && existing.workspace_id !== scopedWorkspaceId) return json({ error: "WORKSPACE_ACCESS_DENIED" }, 403);
    const nextStatus = body.status ? String(body.status) : existing.status;
    if (!CRM_PROPOSAL_STATUSES.includes(nextStatus)) return json({ error: "PROPOSAL_STATUS_INVALID" }, 422);
    if (["approved_for_send", "sent", "accepted"].includes(nextStatus) && session.role !== "founder") {
      return json({ error: "FOUNDER_APPROVAL_REQUIRED", message: "Aprovação, envio e aceitação de proposta exigem autorização explícita do Fundador." }, 403);
    }
    await env.DB.prepare(
      `UPDATE crm_proposals SET status=?, notes=COALESCE(?,notes), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`
    ).bind(nextStatus, body.notes !== undefined ? String(body.notes || "").trim().slice(0, 2000) : null, proposalMatch[1]).run();
    if (["approved_for_send", "sent", "accepted", "rejected"].includes(nextStatus)) {
      await logSecurity?.(env, {
        type: "crm.proposal_" + nextStatus, actor_type: "founder", actor_id: session.actor_id, role: session.role,
        resource_type: "crm_proposal", resource_id: proposalMatch[1], outcome: nextStatus,
        metadata: { version: existing.version, opportunity_id: existing.opportunity_id }
      }).catch(() => {});
    }
    return json({ ok: true, id: proposalMatch[1], status: nextStatus, automated_external_send: false });
  }

  // 12. Post-sale records CRUD
  if (path === "/api/admin/crm/post-sale" && method === "GET") {
    const wsFilter = scopedWorkspaceId ? " WHERE ps.workspace_id=?" : "";
    const rows = await env.DB.prepare(
      `SELECT ps.*, a.name AS account_name FROM crm_post_sale_records ps JOIN crm_accounts a ON a.id=ps.account_id${wsFilter} ORDER BY ps.updated_at DESC LIMIT 100`
    ).bind(...(scopedWorkspaceId ? [scopedWorkspaceId] : [])).all();
    return json({ records: rows?.results || [] });
  }
  if (path === "/api/admin/crm/post-sale" && method === "POST") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const accountId = String(body.account_id || "").trim();
    const recordType = String(body.record_type || "");
    const summary = String(body.summary || "").trim().slice(0, 2000);
    if (!UUID_RE.test(accountId) || !CRM_POST_SALE_TYPES.includes(recordType) || summary.length < 5) return json({ error: "POST_SALE_FIELDS_INVALID" }, 422);
    const account = await env.DB.prepare("SELECT id, workspace_id FROM crm_accounts WHERE id=?").bind(accountId).first();
    if (!account) return json({ error: "ACCOUNT_NOT_FOUND" }, 404);
    if (scopedWorkspaceId && account.workspace_id !== scopedWorkspaceId) return json({ error: "WORKSPACE_ACCESS_DENIED" }, 403);
    const sat = body.satisfaction_score === null || body.satisfaction_score === undefined || body.satisfaction_score === "" ? null : Number(body.satisfaction_score);
    if (sat !== null && (!Number.isInteger(sat) || sat < 1 || sat > 5)) return json({ error: "SATISFACTION_SCORE_INVALID" }, 422);
    const opportunityId = body.opportunity_id === undefined || body.opportunity_id === null || String(body.opportunity_id).trim() === "" ? null : String(body.opportunity_id).trim();
    if (opportunityId && !UUID_RE.test(opportunityId)) return json({ error: "OPPORTUNITY_ID_INVALID" }, 422);
    const linkedOpportunity = opportunityId ? await env.DB.prepare("SELECT id,account_id,workspace_id FROM crm_opportunities WHERE id=?").bind(opportunityId).first() : null;
    if (opportunityId && !linkedOpportunity) return json({ error: "OPPORTUNITY_NOT_FOUND" }, 404);
    if (linkedOpportunity && linkedOpportunity.account_id !== accountId) return json({ error: "CRM_RELATION_ACCOUNT_MISMATCH" }, 409);
    if (linkedOpportunity && (linkedOpportunity.workspace_id || null) !== (account.workspace_id || null)) return json({ error: "CRM_RELATION_WORKSPACE_MISMATCH" }, 409);
    const ownerAgent = safeAgentCode(body.owner_agent_code || "COMMUNITY");
    if (ownerAgent === undefined) return json({ error: "CRM_OWNER_AGENT_INVALID" }, 422);
    const id = uuid();
    await env.DB.prepare(
      `INSERT INTO crm_post_sale_records(id,account_id,workspace_id,opportunity_id,record_type,status,satisfaction_score,summary,next_action,next_action_due_at,owner_user_id,owner_agent_code,created_by)
       VALUES(?,?,?,?,?,'open',?,?,?,?,?,?,?)`
    ).bind(
      id, accountId, account.workspace_id || null,
      opportunityId,
      recordType, sat, summary,
      body.next_action ? String(body.next_action).trim().slice(0, 400) : null,
      body.next_action_due_at ? String(body.next_action_due_at).slice(0, 30) : null,
      session.actor_id, ownerAgent, session.actor_id
    ).run();
    return json({ ok: true, id, status: "open" }, 201);
  }
  const postSaleMatch = path.match(/^\/api\/admin\/crm\/post-sale\/([0-9a-f-]{36})$/i);
  if (postSaleMatch && method === "PATCH") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    if (body.status && !CRM_POST_SALE_STATUSES.includes(body.status)) return json({ error: "POST_SALE_STATUS_INVALID" }, 422);
    const res = await env.DB.prepare(
      `UPDATE crm_post_sale_records SET status=COALESCE(?,status), next_action=COALESCE(?,next_action), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?${scopedWorkspaceId ? " AND workspace_id=?" : ""}`
    ).bind(body.status || null, body.next_action !== undefined ? String(body.next_action || "").slice(0, 400) : null, postSaleMatch[1], ...(scopedWorkspaceId ? [scopedWorkspaceId] : [])).run();
    if (!Number(res?.meta?.changes || 0)) return json({ error: "POST_SALE_NOT_FOUND" }, 404);
    return json({ ok: true, id: postSaleMatch[1] });
  }

  // 13. Authorized export (Founder-only, audit-logged, formula-injection-safe CSV)
  if (path === "/api/admin/crm/export" && method === "GET") {
    if (session.role !== "founder") {
      return json({ error: "FOUNDER_ONLY_EXPORT", message: "A exportação de dados do CRM é exclusiva do Fundador." }, 403);
    }
    const entity = String(url.searchParams.get("entity") || "accounts").toLowerCase();
    const format = String(url.searchParams.get("format") || "json").toLowerCase();
    if (!["json", "csv"].includes(format)) return json({ error: "EXPORT_FORMAT_INVALID" }, 422);

    const specs = {
      accounts: { sql: "SELECT id,name,sector,location,company_size,status,owner_agent_code,consent_basis,created_at,updated_at FROM crm_accounts ORDER BY created_at DESC LIMIT 500", cols: ["id","name","sector","location","company_size","status","owner_agent_code","consent_basis","created_at","updated_at"] },
      contacts: { sql: "SELECT id,account_id,full_name,job_title,email,phone,preferred_channel,consent_status,created_at FROM crm_contacts ORDER BY created_at DESC LIMIT 500", cols: ["id","account_id","full_name","job_title","email","phone","preferred_channel","consent_status","created_at"] },
      leads: { sql: "SELECT id,name,email,company,service,status,source,utm_source,utm_campaign,consent_status,retention_until,created_at FROM leads ORDER BY created_at DESC LIMIT 500", cols: ["id","name","email","company","service","status","source","utm_source","utm_campaign","consent_status","retention_until","created_at"] },
      opportunities: { sql: "SELECT id,account_id,lead_id,title,stage,estimated_value_minor,currency,value_status,probability_pct,owner_agent_code,score,created_at,closed_at FROM crm_opportunities ORDER BY created_at DESC LIMIT 500", cols: ["id","account_id","lead_id","title","stage","estimated_value_minor","currency","value_status","probability_pct","owner_agent_code","score","created_at","closed_at"] },
      proposals: { sql: "SELECT id,opportunity_id,account_id,version,title,status,total_value_minor,currency,estimated_cost_minor,margin_bps,valid_until,created_at FROM crm_proposals ORDER BY created_at DESC LIMIT 500", cols: ["id","opportunity_id","account_id","version","title","status","total_value_minor","currency","estimated_cost_minor","margin_bps","valid_until","created_at"] },
      services: { sql: "SELECT id,code,name,category,approved_price_minor,currency,estimated_cost_minor,estimated_margin_bps,price_status,active FROM crm_services ORDER BY name LIMIT 200", cols: ["id","code","name","category","approved_price_minor","currency","estimated_cost_minor","estimated_margin_bps","price_status","active"] },
      activities: { sql: "SELECT id,account_id,opportunity_id,lead_id,activity_type,subject,direction,status,due_at,owner_agent_code,created_at FROM crm_activities ORDER BY created_at DESC LIMIT 500", cols: ["id","account_id","opportunity_id","lead_id","activity_type","subject","direction","status","due_at","owner_agent_code","created_at"] },
      post_sale: { sql: "SELECT id,account_id,record_type,status,satisfaction_score,summary,next_action,owner_agent_code,created_at FROM crm_post_sale_records ORDER BY created_at DESC LIMIT 500", cols: ["id","account_id","record_type","status","satisfaction_score","summary","next_action","owner_agent_code","created_at"] }
    };
    const spec = specs[entity];
    if (!spec) return json({ error: "EXPORT_ENTITY_INVALID" }, 422);
    const workspacePredicates = {
      accounts: "workspace_id=?",
      contacts: "workspace_id=?",
      leads: "EXISTS (SELECT 1 FROM crm_opportunities w WHERE w.lead_id=leads.id AND w.workspace_id=?)",
      opportunities: "workspace_id=?",
      proposals: "account_id IN (SELECT id FROM crm_accounts WHERE workspace_id=?)",
      services: "EXISTS (SELECT 1 FROM crm_opportunities w WHERE w.service_id=crm_services.id AND w.workspace_id=?)",
      activities: "workspace_id=?",
      post_sale: "workspace_id=?"
    };
    const exportSql = scopedWorkspaceId
      ? spec.sql.replace(" ORDER BY", ` WHERE ${workspacePredicates[entity]} ORDER BY`)
      : spec.sql;
    const res = await env.DB.prepare(exportSql).bind(...(scopedWorkspaceId ? [scopedWorkspaceId] : [])).all();
    const rows = res?.results || [];

    await logSecurity?.(env, {
      type: "crm.data_exported", actor_type: "founder", actor_id: session.actor_id, role: session.role,
      resource_type: "crm_" + entity, resource_id: entity, outcome: "success",
      metadata: { format, row_count: rows.length }
    }).catch(() => {});

    if (format === "csv") {
      return new Response(rowsToCsv(rows, spec.cols), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="pechoty-crm-${entity}.csv"`,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff"
        }
      });
    }
    return json({ entity, format: "json", exported_at: nowIso(), count: rows.length, rows });
  }

  return json({ error: "CRM_ENDPOINT_NOT_FOUND" }, 404);
}
