function parseAssessment(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(String(value || "{}"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function trainingRunIsApprovalReady(module, run) {
  if (!module || !run || run.status !== "passed") return false;
  const minimum = Number(module.minimum_score);
  const score = Number(run.score);
  if (!Number.isFinite(minimum) || !Number.isFinite(score) || score < minimum) return false;
  const assessment = parseAssessment(run.assessment_json);
  if (!assessment || assessment.critical_failure !== false) return false;
  const evaluator = String(run.evaluator || "");
  const workProvider = String(run.provider || "").trim().toLowerCase();
  const evaluatorMatch = evaluator.match(/^independent_model:([^:]+):.+$/);
  if (!workProvider || !evaluatorMatch) return false;
  return evaluatorMatch[1].trim().toLowerCase() !== workProvider;
}

export function decideTrainingModuleStatus({ actorRole, decision, module, latestRun } = {}) {
  if (String(actorRole || "").toLowerCase() !== "founder") {
    return { allowed: false, status: 403, error: "TRAINING_FOUNDER_APPROVAL_REQUIRED" };
  }
  const action = String(decision || "").trim().toLowerCase();
  if (!["approve", "activate"].includes(action)) {
    return { allowed: false, status: 422, error: "TRAINING_DECISION_INVALID" };
  }
  if (!module) return { allowed: false, status: 404, error: "TRAINING_MODULE_NOT_FOUND" };
  if (!trainingRunIsApprovalReady(module, latestRun)) {
    return { allowed: false, status: 409, error: "TRAINING_INDEPENDENT_PASS_REQUIRED" };
  }
  if (action === "approve") {
    if (module.status !== "draft") {
      return { allowed: false, status: 409, error: "TRAINING_MODULE_NOT_DRAFT" };
    }
    return { allowed: true, nextStatus: "approved" };
  }
  if (module.status !== "approved") {
    return { allowed: false, status: 409, error: "TRAINING_MODULE_APPROVAL_REQUIRED" };
  }
  return { allowed: true, nextStatus: "active" };
}
