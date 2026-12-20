const COMMANDS = new Set(["grillme", "plan"]);

export function parseFounderPlanningCommand(value) {
  const raw = String(value || "").trim();
  const match = raw.match(/^\/(grillme|plan)(?:\s+([\s\S]*))?$/i);
  if (!match) return { mode: "automatic", command: null, content: raw };
  return {
    mode: match[1].toLowerCase(),
    command: "/" + match[1].toLowerCase(),
    content: String(match[2] || "").trim()
  };
}

export function buildFounderPlanningInstruction(mode) {
  const normalized = COMMANDS.has(String(mode || "").toLowerCase())
    ? String(mode).toLowerCase()
    : "automatic";

  if (normalized === "grillme") {
    return [
      "MODO GRILLME — QUESTIONAMENTO CRÍTICO ANTES DO PLANO.",
      "Analisa o pedido como revisor sénior e não concordes automaticamente com as premissas.",
      "Identifica o objectivo que compreendeste, pressupostos não demonstrados, contradições, dependências, riscos e pontos que podem causar retrabalho.",
      "Se faltar informação material, faz no máximo 5 perguntas curtas, ordenadas por impacto; não perguntes o que já está claro no contexto.",
      "Se não houver lacunas bloqueantes, declara isso e indica que o pedido está pronto para passar a /plan.",
      "Não elabores ainda um plano de execução detalhado, não cries tarefas e não executes operações."
    ].join("\n");
  }

  if (normalized === "plan") {
    return [
      "MODO PLAN — PLANEAMENTO ANTES DA EXECUÇÃO.",
      "Produz um plano verificável, ordenado por fases e dependências, com objectivo, âmbito, pressupostos, entregáveis, responsável sugerido, critérios de aceitação, riscos, custos/quotas, segurança, testes, rollback e evidência necessária.",
      "Se persistirem dúvidas bloqueantes, assinala-as antes do plano e pede apenas os esclarecimentos indispensáveis.",
      "Distingue factos confirmados, hipóteses e recomendações. Não inventes estado do repositório, ferramentas, fornecedores ou resultados.",
      "O plano é uma proposta: não cries tarefas, não alteres sistemas, não publiques, não envies mensagens e não executes nada até aprovação explícita do Fundador."
    ].join("\n");
  }

  return [
    "MODO AUTOMÁTICO — PLANEAMENTO PROPORCIONAL AO RISCO.",
    "Responde directamente a perguntas simples e tarefas pequenas, sem cerimónia desnecessária.",
    "Para pedidos complexos, ambíguos, multi-etapa, técnicos, financeiros ou com efeitos externos, não saltes directamente para a execução: primeiro identifica lacunas materiais e faz perguntas de clarificação (estilo /grillme); quando o âmbito estiver claro, apresenta um plano com dependências, riscos, custos e critérios de aceitação (estilo /plan) e espera aprovação explícita antes de executar.",
    "Nunca confundas preparar um plano com autorização para executar. Mantém a aprovação humana exigida pelo regulamento Pechoty."
  ].join("\n");
}
