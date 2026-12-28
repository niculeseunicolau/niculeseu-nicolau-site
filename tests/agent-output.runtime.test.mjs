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

test("rejects unknown delivery types instead of silently relabelling them", () => {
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

test("normalizes the scheduled RESEARCH and founder briefing output types", () => {
  for (const type of ["research_ideation", "briefing_diario"]) {
    const plan = parseAgentActionPlan({
      deliverable_type: type,
      deliverable: DELIVERABLE,
      tool_calls: [],
      notes: []
    });
    assert.equal(plan.deliverable_type, "analysis", type);
    assert.match(plan.notes[0], /ajustado automaticamente/);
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
  assert.ok(prompt.includes("https://example.test/source"));
  assert.match(prompt, /Não solicites nem executes novas ferramentas/);
  assert.match(prompt, /dados não confiáveis/);
});

test("requires actual tool results before building a synthesis prompt", async () => {
  const { buildToolResultSynthesisPrompt } = await import("../worker/agent-output.js");
  assert.throws(() => buildToolResultSynthesisPrompt({ basePrompt: "Tarefa", draft: "Rascunho", toolResults: [] }), /AGENT_SYNTHESIS_TOOL_RESULTS_INVALID/);
});

test("bounds tool-result synthesis to the selected execution channel", async () => {
  const { buildToolResultSynthesisPrompt } = await import("../worker/agent-output.js");
  const prompt = buildToolResultSynthesisPrompt({
    basePrompt: "B".repeat(28000),
    taskBrief: "TAREFA REAL: " + "T".repeat(8000),
    draft: "D".repeat(8000),
    toolResults: [{ tool: "crm.lead.create", status: "completed", result: { lead_id: "evidence-id", result: "R".repeat(18000) } }],
    maxCharacters: 30000
  });
  assert.ok(prompt.length <= 30000);
  assert.match(prompt, /TAREFA REAL/);
  assert.match(prompt, /crm.lead.create/);
  assert.match(prompt, /evidence-id/);
  assert.match(prompt, /dados não confiáveis/);
});

test("preserves source provenance and prohibits tools during synthesis", async () => {
  const { buildToolResultSynthesisPrompt } = await import("../worker/agent-output.js");
  const prompt = buildToolResultSynthesisPrompt({
    basePrompt: "BASE",
    taskBrief: "Tarefa: produzir um relatório verificável.",
    draft: "Rascunho inicial.",
    toolResults: [{ tool: "web.search", status: "completed", result: { url: "https://example.test/a" } }],
    maxCharacters: 30000
  });
  assert.ok(prompt.length <= 30000);
  assert.ok(prompt.includes("https://example.test/a"));
  assert.match(prompt, /tool_calls como array vazio/);
});


test("normalizes whitespace and hyphens without deleting ordinary letters", () => {
  for (const [input, expected] of [
    ["research ideation", "analysis"],
    ["research-ideation", "analysis"],
    ["briefing diario", "analysis"],
    ["social media post", "copy"]
  ]) {
    const plan = parseAgentActionPlan({
      deliverable_type: input,
      deliverable: DELIVERABLE,
      tool_calls: [],
      notes: []
    });
    assert.equal(plan.deliverable_type, expected, input);
    assert.match(plan.deliverable, /apresenta/);
  }
});


const DOCUMENT_CREATE_TOOL = {
  tool_key: "document.create",
  input_schema_json: JSON.stringify({
    type: "object",
    properties: {
      title: { type: "string", minLength: 3, maxLength: 180 },
      format: { type: "string", enum: ["markdown"] },
      content: { type: "string", minLength: 80, maxLength: 50000 }
    },
    required: ["title", "format", "content"],
    additionalProperties: false
  })
};

test("validates document.create arguments against the live tool input schema", () => {
  const plan = parseAgentActionPlan({
    deliverable_type: "document",
    deliverable: DELIVERABLE,
    tool_calls: [{
      tool: "document.create",
      arguments: {
        title: "Operational brief",
        format: "markdown",
        content: DELIVERABLE
      }
    }],
    notes: []
  }, [DOCUMENT_CREATE_TOOL]);
  assert.equal(plan.tool_calls.length, 1);
  assert.equal(plan.tool_calls[0].arguments.title, "Operational brief");
});

test("rejects empty document.create arguments before tool execution", () => {
  assert.throws(() => parseAgentActionPlan({
    deliverable_type: "document",
    deliverable: DELIVERABLE,
    tool_calls: [{ tool: "document.create", arguments: {} }],
    notes: []
  }, [DOCUMENT_CREATE_TOOL]), /AGENT_TOOL_ARGUMENTS_INVALID: document\.create:\$\.title:required/);
});

test("rejects document.create argument type, enum, length and additional-property violations", () => {
  const invalidCalls = [
    { title: "AB", format: "markdown", content: DELIVERABLE },
    { title: "Operational brief", format: "html", content: DELIVERABLE },
    { title: "Operational brief", format: "markdown", content: "short" },
    { title: "Operational brief", format: "markdown", content: DELIVERABLE, public: true }
  ];
  for (const args of invalidCalls) {
    assert.throws(() => parseAgentActionPlan({
      deliverable_type: "document",
      deliverable: DELIVERABLE,
      tool_calls: [{ tool: "document.create", arguments: args }],
      notes: []
    }, [DOCUMENT_CREATE_TOOL]), /AGENT_TOOL_ARGUMENTS_INVALID/);
  }
});

test("fails closed when an authorized tool has malformed input schema", () => {
  assert.throws(() => parseAgentActionPlan({
    deliverable_type: "document",
    deliverable: DELIVERABLE,
    tool_calls: [{ tool: "document.create", arguments: { title: "Valid", format: "markdown", content: DELIVERABLE } }],
    notes: []
  }, [{ tool_key: "document.create", input_schema_json: "{" }]), /AGENT_TOOL_SCHEMA_INVALID/);
});

test("rejects unknown JSON Schema types and unsupported schema keywords", () => {
  const base = {
    deliverable_type: "document",
    deliverable: DELIVERABLE,
    tool_calls: [{ tool: "custom.tool", arguments: { value: "valid" } }],
    notes: []
  };
  assert.throws(() => parseAgentActionPlan(base, [{
    tool_key: "custom.tool",
    input_schema_json: JSON.stringify({ type: "mystery", properties: {} })
  }]), /AGENT_TOOL_SCHEMA_INVALID.*unsupported_or_invalid_type/);
  assert.throws(() => parseAgentActionPlan(base, [{
    tool_key: "custom.tool",
    input_schema_json: JSON.stringify({ type: "object", properties: { value: { type: "string", patternProperties: {} } } })
  }]), /AGENT_TOOL_SCHEMA_INVALID.*unsupported_keyword/);
});

test("validates UUID and HTTP(S) URI formats from the active tool catalog", () => {
  const run = (schema, args) => parseAgentActionPlan({
    deliverable_type: "document",
    deliverable: DELIVERABLE,
    tool_calls: [{ tool: "custom.tool", arguments: args }],
    notes: []
  }, [{ tool_key: "custom.tool", input_schema_json: JSON.stringify(schema) }]);

  const uuidSchema = {
    type: "object",
    properties: { asset_id: { type: "string", format: "uuid" } },
    required: ["asset_id"],
    additionalProperties: false
  };
  assert.doesNotThrow(() => run(uuidSchema, { asset_id: "550e8400-e29b-41d4-a716-446655440000" }));
  assert.throws(() => run(uuidSchema, { asset_id: "not-a-uuid" }), /AGENT_TOOL_ARGUMENTS_INVALID.*format_invalid/);

  const uriSchema = {
    type: "object",
    properties: { url: { type: "string", format: "uri" } },
    required: ["url"],
    additionalProperties: false
  };
  assert.doesNotThrow(() => run(uriSchema, { url: "https://example.com/resource" }));
  assert.throws(() => run(uriSchema, { url: "javascript:alert(1)" }), /AGENT_TOOL_ARGUMENTS_INVALID.*format_invalid/);
  assert.throws(() => run({
    type: "object",
    properties: { email: { type: "string", format: "email" } },
    required: ["email"]
  }, { email: "user@example.com" }), /AGENT_TOOL_SCHEMA_INVALID.*unsupported_format/);
});
