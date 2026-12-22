export function approvedKnowledgeScope(agentCode, department) {
  const code = String(agentCode || "").trim().toUpperCase();
  if (code === "FOUNDER_ADVISOR") {
    return {
      kind: "personal_restricted",
      predicate: "access_level='restricted' AND department='Fundador'",
      bindings: []
    };
  }
  const scope = String(department || "*");
  return {
    kind: "company",
    predicate: "(access_level='company' OR (access_level='department' AND (?='*' OR department=?)))",
    bindings: [scope, scope]
  };
}
