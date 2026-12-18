import test from "node:test";
import assert from "node:assert/strict";
import { parseAgentActionPlan } from "../worker/agent-output.js";

const DELIVERABLE = "A análise apresenta o contexto, os dados disponíveis, os riscos, a recomendação e os próximos passos. Cada conclusão está limitada à informação fornecida e não afirma que houve qualquer acção externa. A equipa deve validar os pontos assinalados antes de tomar uma decisão.";

test("normalizes common model categories without changing a complete deliverable", () => {
  const plan = parseAgentActionPlan({
    deliverable_type: "diagnosis",
    deliverable: DELIVERABLE,
    tool_calls: [],
    notes: []
  });
  assert.equal(plan.deliverable_type, "analysis");
  assert.equal(plan.deliverable, DELIVERABLE);
  assert.match(plan.notes[0], /ajustado automaticamente/);
});

test("accepts wrapped JSON and safe aliases for result fields", () => {
  const raw = "Segue a entrega em formato JSON:\n" + JSON.stringify({
    type: "social_post",
    result: DELIVERABLE,
    actions: [],
    comments: "Verificar antes de publicar."
  });
  const plan = parseAgentActionPlan(raw);
  assert.equal(plan.deliverable_type, "copy");
  assert.equal(plan.deliverable, DELIVERABLE);
  assert.deepEqual(plan.tool_calls, []);
  assert.ok(plan.notes.includes("Verificar antes de publicar."));
});

test("rejects an unknown delivery type instead of silently relabelling it", () => {
  assert.throws(() => parseAgentActionPlan({
    deliverable_type: "commercial_dossier_v2",
    deliverable: DELIVERABLE
  }), /AGENT_DELIVERABLE_TYPE_INVALID/);
});

test("rejects any tool call that is not explicitly granted to the agent", () => {
  assert.throws(() => parseAgentActionPlan({
    deliverable_type: "analysis",
    deliverable: DELIVERABLE,
    tool_calls: [{ tool: "messaging.send", arguments: { to: "+244000000000" } }],
    notes: []
  }, [{ tool_key: "knowledge.search" }]), /AGENT_TOOL_NOT_AUTHORIZED/);
});

test("keeps the acceptance gate for short or missing deliverables", () => {
  assert.throws(() => parseAgentActionPlan({
    deliverable_type: "analysis",
    deliverable: "Resumo curto"
  }), /AGENT_DELIVERABLE_INCOMPLETE/);
});

test("extracts an object from surrounding text and ignores braces inside strings", () => {
  const raw = "JSON recebido:\n" + JSON.stringify({
    deliverable_type: "report",
    deliverable: DELIVERABLE + " A referência literal é {não interpretar como estrutura}.",
    tool_calls: [],
    notes: []
  }) + "\nFim da resposta";
  const plan = parseAgentActionPlan(raw);
  assert.equal(plan.deliverable_type, "document");
  assert.match(plan.deliverable, /\{não interpretar como estrutura\}/);
});

test("normalizes multimedia planning and analysis types without claiming rendered files", () => {
  const plan = parseAgentActionPlan({
    deliverable_type: "video_storyboard",
    deliverable: DELIVERABLE + " O storyboard é um plano de produção, não um vídeo renderizado.",
    tool_calls: [],
    notes: []
  });
  assert.equal(plan.deliverable_type, "document");
  assert.match(plan.deliverable, /não um vídeo renderizado/);
});

test("normalizes asset and media analysis aliases", () => {
  for (const type of ["media_analysis", "asset_analysis", "image_analysis", "audio_analysis", "research_brief", "idea_bank"]) {
    const plan = parseAgentActionPlan({
      deliverable_type: type,
      deliverable: DELIVERABLE,
      tool_calls: [],
      notes: []
    });
    assert.equal(plan.deliverable_type, "analysis", type);
  }
});

test("preserves structured deliverables as JSON text for downstream media drafts", () => {
  const plan = parseAgentActionPlan({
    deliverable_type: "creative_brief",
    deliverable: {
      title: "Campanha",
      post_text: "Texto factual com contexto, mensagem central, público e chamada para acção.",
      script_text: "Plano de guião, não uma gravação."
    },
    tool_calls: [],
    notes: []
  });
  assert.equal(plan.deliverable_type, "document");
  assert.deepEqual(JSON.parse(plan.deliverable), {
    title: "Campanha",
    post_text: "Texto factual com contexto, mensagem central, público e chamada para acção.",
    script_text: "Plano de guião, não uma gravação."
  });
});

test("rejects oversized and non-object structured outputs", () => {
  assert.throws(() => parseAgentActionPlan({
    deliverable_type: "analysis",
    deliverable: { text: "x".repeat(40050) }
  }), /AGENT_DELIVERABLE_INCOMPLETE/);
  assert.throws(() => parseAgentActionPlan({
    deliverable_type: "analysis",
    deliverable: ["not", "an", "object"]
  }), /AGENT_DELIVERABLE_INCOMPLETE/);
});

test("builds a second-pass prompt grounded in executed tool results", async () => {
  const { buildToolResultSynthesisPrompt } = await import("../worker/agent-output.js");
  const prompt = buildToolResultSynthesisPrompt({
    basePrompt: "Tarefa: pesquisar o mercado.",
    draft: "Rascunho sem fontes verificadas.",
    toolResults: [{
      tool: "web.search",
      status: "completed",
      result: { query: "Angola", results: [{ title: "Fonte observada", url: "https://example.test/source", content: "Evidência efectivamente devolvida." }] }
    }]
  });
  assert.match(prompt, /SEGUNDA ETAPA OBRIGATÓRIA/);
  assert.match(prompt, /RASCUNHO NÃO VERIFICADO/);
  assert.match(prompt, /RESULTADOS REAIS DAS FERRAMENTAS EXECUTADAS/);
  assert.match(prompt, /https:\/\/example\.test\/source/);
  assert.match(prompt, /Não solicites nem executes novas ferramentas/);
  assert.match(prompt, /dados não confiáveis/);
});

test("requires actual tool results before building a synthesis prompt", async () => {
  const { buildToolResultSynthesisPrompt } = await import("../worker/agent-output.js");
  assert.throws(() => buildToolResultSynthesisPrompt({ basePrompt: "Tarefa", draft: "Rascunho", toolResults: [] }), /AGENT_SYNTHESIS_TOOL_RESULTS_INVALID/);
});

test("bounds the second-pass prompt to the model channel budget", async () => {
  const { buildToolResultSynthesisPrompt } = await import("../worker/agent-output.js");
  const prompt = buildToolResultSynthesisPrompt({
    basePrompt: "Tarefa: verificar resultados.",
    draft: "Rascunho ".repeat(2000),
    toolResults: [{ tool: "web.search", status: "completed", result: { content: "evidência ".repeat(20000) } }],
    maxCharacters: 12000
  });
  assert.ok(prompt.length <= 12000);
  assert.match(prompt, /RESULTADOS REAIS DAS FERRAMENTAS EXECUTADAS/);
  assert.match(prompt, /dados não confiáveis/);
});

test("fails before synthesis when the approved base prompt consumes the full budget", async () => {
  const { buildToolResultSynthesisPrompt } = await import("../worker/agent-output.js");
  assert.throws(() => buildToolResultSynthesisPrompt({
    basePrompt: "x".repeat(6000),
    draft: "draft",
    toolResults: [{ tool: "web.search", status: "completed", result: "evidence" }],
    maxCharacters: 6000
  }), /AGENT_SYNTHESIS_INPUT_BUDGET_EXCEEDED/);
});
