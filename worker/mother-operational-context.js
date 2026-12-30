const safe = value => String(value ?? "").replace(/[\r\n]+/g, " ").trim();

export function buildMotherOperationalContext({
  agents,
  pipelines,
  knowledgeCounts,
  mediaCapabilities,
  unavailable = false
} = {}) {
  const lines = [
    "SNAPSHOT OPERACIONAL VERIFICADO — DADOS DE CONFIGURAÇÃO, NÃO PROVA DE EXECUÇÃO:",
    "Este snapshot provém de consultas de leitura à D1 e dos gates de capacidade do Worker.",
    "Não confundas ausência de conhecimento empresarial aprovado com ausência de agentes, fluxos, ferramentas ou serviços documentados."
  ];

  if (unavailable || !Array.isArray(agents) || !Array.isArray(pipelines)) {
    lines.push("Estado do registo operacional: INDISPONÍVEL nesta consulta. Não afirmes que não existem agentes ou fluxos; declara que o estado não pôde ser verificado.");
  } else {
    const activeAgents = agents.filter(agent => agent.status === "active" && agent.code !== "FOUNDER_ADVISOR");
    const activePersonal = agents.filter(agent => agent.status === "active" && agent.code === "FOUNDER_ADVISOR");
    lines.push("Agentes empresariais activos na D1: " + activeAgents.length + ".");
    lines.push("Agentes empresariais: " + (activeAgents.length
      ? activeAgents.map(agent => safe(agent.code) + " — " + safe(agent.name) + " (" + safe(agent.department) + ")").join("; ")
      : "nenhum confirmado"));
    lines.push("Especialista pessoal do Fundador activo e separado: " + (activePersonal.length ? "sim" : "não confirmado") + ".");
    const activePipelines = pipelines.filter(item => Number(item.active) === 1);
    lines.push("Modelos de fluxo activos na D1: " + activePipelines.length + ".");
    lines.push("Fluxos disponíveis: " + (activePipelines.length
      ? activePipelines.map(item => safe(item.template_key) + " — " + safe(item.name)).join("; ")
      : "nenhum confirmado"));
  }

  if (knowledgeCounts && typeof knowledgeCounts === "object") {
    lines.push("Conhecimento empresarial: " + Number(knowledgeCounts.approved || 0) + " registo(s) aprovado(s), " +
      Number(knowledgeCounts.draft || 0) + " rascunho(s), " +
      Number(knowledgeCounts.archived || 0) + " arquivado(s).");
    if (Number(knowledgeCounts.approved || 0) === 0) {
      lines.push("Não há actualmente registos de conhecimento empresarial aprovados na D1. Isto limita afirmações comerciais oficiais, mas NÃO significa que não existam agentes ou fluxos configurados.");
      if (Number(knowledgeCounts.draft || 0) > 0) {
        lines.push("Existem registos em rascunho; não os apresentes como política, catálogo comercial ou serviço aprovado.");
      }
    }
  } else {
    lines.push("Estado do conhecimento empresarial: não verificado nesta consulta; não inventes contagens nem declares ausência.");
  }

  const media = mediaCapabilities && typeof mediaCapabilities === "object" ? mediaCapabilities : null;
  if (!media) {
    lines.push("Capacidades multimédia: estado não verificado; não declares geração, renderização ou integrações activas.");
  } else {
    for (const kind of ["image", "vision", "transcription", "synthesis"]) {
      const capability = media[kind];
      if (!capability) {
        lines.push("Multimédia " + kind + ": não verificado.");
        continue;
      }
      lines.push("Multimédia " + kind + ": " + (capability.enabled ? "DISPONÍVEL" : "BLOQUEADO") +
        " (" + safe(capability.state || "estado não especificado") + ").");
    }
    lines.push("Vídeo: media.prepare_video prepara estrutura, cenas e especificações; NÃO é prova de renderização/geração de ficheiro de vídeo.");
  }

  lines.push(
    "Regras de resposta: reconhece os agentes e fluxos acima quando perguntado; distingue configuração, disponibilidade técnica, execução e resultado verificado.",
    "Podes preparar uma proposta de trabalho multimédia com os agentes e fluxos existentes. Antes de prometer um entregável final, verifica os gates específicos de cada capacidade.",
    "Não inventes preços, prazos, clientes, fornecedores, quotas ou integrações. Publicação, despesa, contactos externos, contratos e compromissos continuam sujeitos a aprovação explícita do Fundador."
  );
  return lines.join("\n");
}
