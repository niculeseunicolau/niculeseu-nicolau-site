const SQL_ALIAS = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * A dependency may continue through an internal workflow when:
 * 1) the parent task completed;
 * 2) either its final verification passed, or its latest execution passed
 *    deterministic checks and is only waiting for independent/human review;
 * 3) the independent reviewer did not record a failure for that same run.
 *
 * This never approves a task for publication or closes a pipeline review gate.
 */
export function dependencyReadySql(parentAlias = "p") {
  const alias = String(parentAlias || "");
  if (!SQL_ALIAS.test(alias)) throw new Error("DEPENDENCY_SQL_ALIAS_INVALID");
  const latestRun = "(SELECT latest_run.id FROM task_runs latest_run WHERE latest_run.task_id=" + alias + ".id ORDER BY latest_run.started_at DESC,latest_run.id DESC LIMIT 1)";
  return "(" + alias + ".status='completed' AND (" +
    alias + ".verification_status='passed' OR (" +
    alias + ".verification_status='needs_human_review' AND " +
    "EXISTS (SELECT 1 FROM task_verifications deterministic_check WHERE deterministic_check.task_id=" + alias + ".id AND deterministic_check.run_id=" + latestRun + " AND deterministic_check.verifier_type='deterministic' AND deterministic_check.status='passed') AND " +
    "NOT EXISTS (SELECT 1 FROM task_verifications independent_check WHERE independent_check.task_id=" + alias + ".id AND independent_check.run_id=" + latestRun + " AND independent_check.verifier_type='independent_agent' AND independent_check.status='failed')" +
    ")))";
}

export function dependencyBlockedSql(parentAlias = "p") {
  const alias = String(parentAlias || "");
  if (!SQL_ALIAS.test(alias)) throw new Error("DEPENDENCY_SQL_ALIAS_INVALID");
  return "(" + alias + ".status IN ('failed','cancelled') OR (" +
    alias + ".status='completed' AND (" +
    alias + ".verification_status='failed' OR (" +
    alias + ".verification_status='needs_human_review' AND NOT " + dependencyReadySql(alias) +
    "))))";
}

export function formatDependencyContext(items = []) {
  if (!Array.isArray(items) || !items.length) return "";
  return items.map((item, index) => {
    const needsReview = item.verification_status === "needs_human_review";
    const state = needsReview
      ? "VALIDAÇÃO TÉCNICA AUTOMÁTICA CONCLUÍDA; REVISÃO INDEPENDENTE/HUMANA PENDENTE"
      : "VERIFICAÇÃO CONCLUÍDA";
    const guard = needsReview
      ? "Uso permitido apenas como base de trabalho interno. Não tratar afirmações como aprovadas para publicação, envio, contratação, pagamento ou compromisso externo. O Fundador mantém a aprovação final."
      : "A etapa anterior passou na verificação registada. Mantém as fontes e limitações indicadas na entrega.";
    return "\n\nENTREGA DA ETAPA ANTERIOR " + (index + 1) + " — " + String(item.title || "Etapa anterior") +
      "\nESTADO: " + state + "\n" + guard + "\n" + String(item.result || "").slice(0, 10000);
  }).join("").slice(0, 40000);
}
