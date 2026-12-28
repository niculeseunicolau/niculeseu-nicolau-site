import { summarizeOperationalError } from "./operational-errors.js";
/**
 * Pechoty Entertainment — Execution Guard & Operational Diagnostics
 * Pure + D1-read helpers for:
 *  - Per-agent and per-provider daily/monthly execution limits (0 USD safeguard)
 *  - Task dependency cycle prevention
 *  - Non-destructive diagnostic classification of failed/pending/blocked tasks
 *  - 7-state capability status matrix (configurado, ligado, autorizado, executado, verificado, bloqueado, pendente_de_aprovacao)
 */

export const OPERATIONAL_STATES = Object.freeze([
  "configurado",
  "ligado",
  "autorizado",
  "executado",
  "verificado",
  "bloqueado",
  "pendente_de_aprovacao"
]);

export const DEFAULT_EXECUTION_LIMITS = Object.freeze({
  max_concurrent_tasks: 2,
  max_runs_per_agent_daily: 12,
  max_runs_per_provider_daily: 40,
  max_runs_per_provider_monthly: 600
});

/**
 * Detect whether adding edge (taskId -> dependsOnTaskId) creates a cycle
 * inside existingEdges ([{ task_id, depends_on_task_id }]).
 */
export function wouldCreateDependencyCycle(existingEdges = [], taskId, dependsOnTaskId) {
  const from = String(taskId || "").trim();
  const to = String(dependsOnTaskId || "").trim();
  if (!from || !to) return false;
  if (from === to) return true;

  const adj = new Map();
  for (const edge of existingEdges) {
    const src = String(edge?.task_id || "");
    const dst = String(edge?.depends_on_task_id || "");
    if (!src || !dst) continue;
    if (!adj.has(src)) adj.set(src, []);
    adj.get(src).push(dst);
  }

  // If `from` is already reachable from `to`, adding `from -> to` closes a cycle.
  const stack = [to];
  const visited = new Set();
  while (stack.length > 0) {
    const node = stack.pop();
    if (node === from) return true;
    if (visited.has(node)) continue;
    visited.add(node);
    const nexts = adj.get(node) || [];
    for (const next of nexts) stack.push(next);
  }
  return false;
}

/**
 * Classify a task failure string into an explicit recovery category
 * without ever hiding permanent errors or auto-retrying unsafe failures.
 */
export function classifyTaskFailure(lastError = "", attemptCount = 0, maxAttempts = 3) {
  const msg = String(lastError || "");
  if (!msg) return { category: "none", retryable: false, recommended_action: "none" };
  if (/^DEPENDENCY_FAILED:|TASK_DEPENDENCY_FAILED/.test(msg)) {
    return { category: "dependency_blocked", retryable: false, recommended_action: "fix_or_reopen_parent_task" };
  }
  if (/AGENT_DELIVERABLE_TYPE_INVALID|AGENT_ACTION_PLAN_INVALID|AGENT_DELIVERABLE_INCOMPLETE|AGENT_NOTES_INVALID|AGENT_TOOL_CALLS_INVALID/.test(msg)) {
    return { category: "invalid_deliverable_format", retryable: false, recommended_action: "review_prompt_contract_and_reopen_manually" };
  }
  if (/AGENT_TOOL_SCHEMA_INVALID/.test(msg)) {
    return { category: "invalid_tool_schema", retryable: false, recommended_action: "correct_tool_catalog_schema_before_reopening_task" };
  }
  if (/AGENT_TOOL_ARGUMENTS_INVALID|DOCUMENT_CREATE_ARGUMENTS_INVALID/.test(msg)) {
    return { category: "invalid_tool_arguments", retryable: Number(attemptCount) < Number(maxAttempts), recommended_action: "repair_agent_arguments_before_safe_retry" };
  }
  if (/MEDIA_CAPABILITY_BLOCKED/.test(msg)) {
    return { category: "media_policy_blocked", retryable: false, recommended_action: "keep_media_tool_hidden_until_provider_quota_and_data_policy_are_accepted" };
  }
  if (/AI_NO_FREE_QUOTA_CONFIRMED_PROVIDER|MODEL_FREE_QUOTA_NOT_CONFIRMED|MODEL_NOT_ALLOWED_FOR_CHANNEL|MODEL_DATA_POLICY_NOT_ACCEPTED/.test(msg)) {
    return { category: "provider_policy_blocked", retryable: false, recommended_action: "verify_free_tier_policy_and_keep_blocked_if_unconfirmed" };
  }
  if (/\b429\b|\b503\b|rate.?limit|quota|overload/i.test(msg)) {
    return { category: "provider_quota_or_availability", retryable: Number(attemptCount) < Number(maxAttempts), recommended_action: "wait_for_free_quota_reset_do_not_switch_to_paid" };
  }
  if (/timed?\s*out|timeout|aborted|lease expired/i.test(msg)) {
    return { category: "timeout_or_lease_expired", retryable: Number(attemptCount) < Number(maxAttempts), recommended_action: "verify_idempotency_before_safe_retry" };
  }
  if (/TAVILY_NOT_CONFIGURED|RESEARCH_PROVIDER_NOT_CONFIGURED|WEB_SEARCH_TOOL_NOT_GRANTED|WEB_RESEARCH_ACTION_REQUIRED/.test(msg)) {
    return { category: "research_unavailable", retryable: false, recommended_action: "verify_tavily_keyless_or_tool_grant" };
  }
  if (/TOOL_IDEMPOTENCY_ARGUMENT_MISMATCH/.test(msg)) {
    return { category: "idempotency_conflict", retryable: false, recommended_action: "manual_inspection_do_not_force_duplicate" };
  }
  if (/AGENT_TOOL_IMPLEMENTATION_MISSING/.test(msg)) {
    return { category: "tool_unimplemented", retryable: false, recommended_action: "keep_tool_disabled_until_adapter_implemented" };
  }
  if (/PERMANENT:/.test(msg)) {
    return { category: "permanent_policy_or_config", retryable: false, recommended_action: "manual_root_cause_fix_required" };
  }
  if (Number(attemptCount) >= Number(maxAttempts)) {
    return { category: "retries_exhausted", retryable: false, recommended_action: "archive_or_reopen_after_root_cause_fix" };
  }
  return { category: "transient_or_unknown", retryable: true, recommended_action: "inspect_task_run_error_before_retry" };
}

/**
 * Evaluate daily and monthly execution budget gates (read-only check; fail-closed on errors).
 */
export async function checkExecutionBudget(env, { agentId = null, provider = null, limits = DEFAULT_EXECUTION_LIMITS } = {}) {
  const effective = { ...DEFAULT_EXECUTION_LIMITS, ...(limits || {}) };
  try {
    const active = await env.DB.prepare("SELECT COUNT(*) AS total FROM tasks WHERE status='in_progress'").first();
    if (Number(active?.total || 0) >= effective.max_concurrent_tasks) {
      return { allowed: false, reason: "CONCURRENCY_LIMIT_REACHED", current: Number(active?.total || 0), limit: effective.max_concurrent_tasks };
    }

    if (agentId) {
      const agentRuns = await env.DB.prepare(
        "SELECT COUNT(*) AS total FROM task_runs WHERE agent_id=? AND started_at >= strftime('%Y-%m-%dT00:00:00.000Z','now')"
      ).bind(agentId).first();
      if (Number(agentRuns?.total || 0) >= effective.max_runs_per_agent_daily) {
        return { allowed: false, reason: "AGENT_DAILY_LIMIT_REACHED", current: Number(agentRuns?.total || 0), limit: effective.max_runs_per_agent_daily };
      }
    }

    if (provider) {
      const [dailyProv, monthlyProv] = await Promise.all([
        env.DB.prepare("SELECT COALESCE(SUM(requests_total),0) + (SELECT COUNT(*) FROM task_runs WHERE provider=? AND status='running' AND started_at>=strftime('%Y-%m-%dT00:00:00.000Z','now')) AS total FROM provider_usage_daily WHERE provider=? AND usage_date=date('now')").bind(provider, provider).first(),
        env.DB.prepare("SELECT COALESCE(SUM(requests_total),0) + (SELECT COUNT(*) FROM task_runs WHERE provider=? AND status='running' AND started_at>=strftime('%Y-%m-01T00:00:00.000Z','now')) AS total FROM provider_usage_daily WHERE provider=? AND substr(usage_date,1,7)=strftime('%Y-%m','now')").bind(provider, provider).first()
      ]);
      if (!dailyProv || !monthlyProv || !Number.isFinite(Number(dailyProv.total)) || !Number.isFinite(Number(monthlyProv.total))) {
        throw new Error("PROVIDER_USAGE_TELEMETRY_INVALID");
      }
      if (Number(dailyProv?.total || 0) >= effective.max_runs_per_provider_daily) {
        return { allowed: false, reason: "PROVIDER_DAILY_LIMIT_REACHED", current: Number(dailyProv?.total || 0), limit: effective.max_runs_per_provider_daily };
      }
      if (Number(monthlyProv?.total || 0) >= effective.max_runs_per_provider_monthly) {
        return { allowed: false, reason: "PROVIDER_MONTHLY_LIMIT_REACHED", current: Number(monthlyProv?.total || 0), limit: effective.max_runs_per_provider_monthly };
      }
    }

    return { allowed: true, reason: null, limits: effective };
  } catch (error) {
    return { allowed: false, reason: "BUDGET_CHECK_UNAVAILABLE", detail: summarizeOperationalError(error) };
  }
}

/**
 * Atomically move a running task's provider reservation before a fallback request.
 * The current run is excluded from the provider count; other running reservations
 * and recorded usage still consume the daily/monthly limits.
 */
export async function reserveTaskRunProvider(env, { runId = null, provider = null, model = null, limits = DEFAULT_EXECUTION_LIMITS } = {}) {
  const id = String(runId || "").trim();
  const selectedProvider = String(provider || "").trim().toLowerCase();
  const selectedModel = String(model || "").trim() || "provider-default";
  const effective = { ...DEFAULT_EXECUTION_LIMITS, ...(limits || {}) };
  if (!id || !selectedProvider) {
    return { allowed: false, reason: "PROVIDER_BUDGET_RESERVATION_INPUT_INVALID" };
  }
  try {
    const result = await env.DB.prepare(
      "UPDATE task_runs SET provider=?,model_id=? WHERE id=? AND status='running' " +
      "AND (COALESCE((SELECT SUM(requests_total) FROM provider_usage_daily WHERE provider=? AND usage_date=date('now')),0) " +
      "+ (SELECT COUNT(*) FROM task_runs WHERE provider=? AND status='running' AND started_at>=strftime('%Y-%m-%dT00:00:00.000Z','now') AND id<>?)) < ? " +
      "AND (COALESCE((SELECT SUM(requests_total) FROM provider_usage_daily WHERE provider=? AND substr(usage_date,1,7)=strftime('%Y-%m','now')),0) " +
      "+ (SELECT COUNT(*) FROM task_runs WHERE provider=? AND status='running' AND started_at>=strftime('%Y-%m-01T00:00:00.000Z','now') AND id<>?)) < ?"
    ).bind(
      selectedProvider, selectedModel, id,
      selectedProvider, selectedProvider, id, effective.max_runs_per_provider_daily,
      selectedProvider, selectedProvider, id, effective.max_runs_per_provider_monthly
    ).run();
    if (Number(result?.meta?.changes || 0) !== 1) {
      return { allowed: false, reason: "PROVIDER_BUDGET_RESERVATION_BLOCKED", provider: selectedProvider, limits: effective };
    }
    return { allowed: true, provider: selectedProvider, model: selectedModel, limits: effective };
  } catch (error) {
    return { allowed: false, reason: "PROVIDER_BUDGET_RESERVATION_UNAVAILABLE", detail: summarizeOperationalError(error) };
  }
}

/**
 * Classify the HTTP/JSON result returned by executeTask; task starts are not successes.
 */
export function classifyTaskExecutionResponse(httpStatus, payload) {
  const status = Number(httpStatus || 0);
  const body = payload && typeof payload === "object" ? payload : {};
  const verification = String(body?.verification?.status || "");
  if (status >= 200 && status < 300 && body.ok === true) {
    if (verification === "passed") return { status: "completed", reason: null };
    if (verification === "needs_human_review") return { status: "pending_review", reason: body?.verification?.reason || "HUMAN_REVIEW_REQUIRED" };
    if (verification === "failed") return { status: "failed", reason: body?.verification?.reason || "DETERMINISTIC_VERIFICATION_FAILED" };
    return { status: "failed", reason: "VERIFICATION_RESULT_MISSING_OR_UNKNOWN" };
  }
  if ([401, 403, 409, 422, 429].includes(status)) {
    return { status: "blocked", reason: String(body.error || "EXECUTION_BLOCKED").slice(0, 160) };
  }
  return { status: "failed", reason: String(body.error || body.detail || `EXECUTION_HTTP_${status || "UNKNOWN"}`).slice(0, 160) };
}

/**
 * Non-destructive task & tool execution diagnostics snapshot.
 * Directly surfaces stuck/failed/duplicate tasks and 0-tool-execution reality without deleting history.
 */
export async function buildExecutionDiagnostics(env, { includeFounderAdvisor = false } = {}) {
  const filter = includeFounderAdvisor ? "1=1" : "NOT EXISTS (SELECT 1 FROM agents pa WHERE pa.id=t.agent_id AND pa.code='FOUNDER_ADVISOR')";
  const [tasks, runs, toolExecs, duplicates, catalogRows, permMismatches] = await Promise.all([
    env.DB.prepare(`SELECT t.id, t.title, t.status, t.verification_status, t.attempt_count, t.max_attempts, t.last_error, t.created_by, a.code AS agent_code FROM tasks t LEFT JOIN agents a ON a.id=t.agent_id WHERE t.archived_at IS NULL AND (${filter}) ORDER BY t.updated_at DESC LIMIT 500`).all(),
    env.DB.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed, SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed FROM task_runs").first().catch(() => ({ total: 0, completed: 0, failed: 0 })),
    env.DB.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed, SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed FROM task_tool_executions").first().catch(() => ({ total: 0, completed: 0, failed: 0 })),
    env.DB.prepare(`SELECT lower(trim(t.title)) AS norm_title, t.agent_id, COUNT(*) AS total FROM tasks t WHERE t.archived_at IS NULL AND t.status IN ('pending','failed') AND (${filter}) GROUP BY lower(trim(t.title)), t.agent_id HAVING COUNT(*) > 1 LIMIT 30`).all().catch(() => ({ results: [] })),
    env.DB.prepare("SELECT tool_key, enabled, requires_human_approval, risk_level FROM agent_tool_catalog ORDER BY tool_key").all().catch(() => ({ results: [] })),
    env.DB.prepare("SELECT p.tool_key, a.code AS agent_code, p.permission, p.enabled AS grant_enabled, c.enabled AS catalog_enabled FROM agent_tool_permissions p JOIN agents a ON a.id=p.agent_id JOIN agent_tool_catalog c ON c.tool_key=p.tool_key WHERE p.enabled=1 AND c.enabled=0 ORDER BY p.tool_key, a.code").all().catch(() => ({ results: [] }))
  ]);

  const byStatus = {};
  const failureCategories = {};
  const blockedTasks = [];
  for (const row of tasks?.results || []) {
    byStatus[row.status] = (byStatus[row.status] || 0) + 1;
    if (row.status === "failed" || (row.status === "pending" && String(row.last_error || "").startsWith("DEPENDENCY_FAILED:"))) {
      const diag = classifyTaskFailure(row.last_error, row.attempt_count, row.max_attempts);
      failureCategories[diag.category] = (failureCategories[diag.category] || 0) + 1;
      if (blockedTasks.length < 30) {
        blockedTasks.push({
          id: row.id,
          title: row.title,
          agent_code: row.agent_code || null,
          status: row.status,
          category: diag.category,
          retryable: diag.retryable,
          recommended_action: diag.recommended_action,
          error_excerpt: String(row.last_error || "").slice(0, 180)
        });
      }
    }
  }

  const toolsExecutedCount = Number(toolExecs?.total || 0);
  const toolStates = (catalogRows?.results || []).map(tool => ({
    tool_key: tool.tool_key,
    risk_level: tool.risk_level,
    operational_state: Number(tool.enabled) !== 1
      ? (Number(tool.requires_human_approval) === 1 ? "pendente_de_aprovacao" : "bloqueado")
      : (toolsExecutedCount > 0 ? "configurado" : "autorizado"),
    catalog_enabled: Number(tool.enabled) === 1,
    requires_human_approval: Number(tool.requires_human_approval) === 1
  }));

  return {
    generated_at: new Date().toISOString(),
    non_destructive: true,
    history_preserved: true,
    limits: DEFAULT_EXECUTION_LIMITS,
    tasks_by_status: byStatus,
    task_runs: {
      total: Number(runs?.total || 0),
      completed: Number(runs?.completed || 0),
      failed: Number(runs?.failed || 0)
    },
    task_tool_executions: {
      total: toolsExecutedCount,
      completed: Number(toolExecs?.completed || 0),
      failed: Number(toolExecs?.failed || 0)
    },
    zero_tool_executions_alert: toolsExecutedCount === 0 && Number(runs?.total || 0) > 0,
    failure_categories: failureCategories,
    duplicate_pending_or_failed_groups: duplicates?.results || [],
    catalog_permission_mismatches: permMismatches?.results || [],
    blocked_or_failed_sample: blockedTasks,
    tool_states: toolStates,
    recovery_strategy: [
      "1. Preservar todo o histórico de tarefas e execuções; não apagar registos falhados.",
      "2. Reconciliar grants D1 activos de ferramentas desactivadas (migration 0047).",
      "3. Confirmar elegibilidade gratuita real dos fornecedores de texto antes de reactivar AGENT_SCHEDULER_EXECUTION_ENABLED.",
      "4. Resolver tarefas-mãe com erro de formato/quota antes de reabrir tarefas dependentes.",
      "5. Executar 1 tarefa sintética de baixo risco por ferramenta autorizada e confirmar registo em task_tool_executions."
    ]
  };
}
