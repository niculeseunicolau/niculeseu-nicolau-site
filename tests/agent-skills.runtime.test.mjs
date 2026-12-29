import test from "node:test";
import assert from "node:assert/strict";
import {
  discoverAgentSkills,
  loadAgentSkills,
  getAgentSkillCatalogStatus
} from "../worker/agent-skills.js";
import { buildAgentExecutionPrompt } from "../worker/index.js";
import { filterChannelTools } from "../worker/mothership.js";
import { parseAgentActionPlan } from "../worker/agent-output.js";

test("discovers only approved skills mapped to the agent role", () => {
  assert.deepEqual(discoverAgentSkills("SCOUT").map(skill => skill.id), ["marketing-research"]);
  assert.deepEqual(discoverAgentSkills("CREATOR").map(skill => skill.id), [
    "viral-content-production",
    "visual-production"
  ]);
  assert.deepEqual(discoverAgentSkills("FOUNDER_ADVISOR"), []);
});

test("loads the full approved instructions and their source integrity metadata", () => {
  const [skill] = loadAgentSkills("SCOUT");
  assert.equal(skill.id, "marketing-research");
  assert.equal(skill.source_path, ".agents/skills/marketing-research/SKILL.md");
  assert.match(skill.sha256, /^[a-f0-9]{64}$/);
  assert.match(skill.content, /Compare at least three independent examples/);
});

test("competency labels cannot activate an unassigned skill document", () => {
  const prompt = buildAgentExecutionPrompt({
    code: "ADMIN",
    name: "Admin",
    department: "Administração",
    skills_json: '["marketing-research"]'
  }, "Tarefa administrativa", "Contexto aprovado");
  assert.match(prompt, /COMPETÊNCIAS REGISTADAS \(etiquetas, não Skills executáveis\)/);
  assert.match(prompt, /Nenhuma Skill documental aprovada está mapeada/);
  assert.doesNotMatch(prompt, /Compare at least three independent examples/);
});

test("injects assigned skill instructions into the actual agent execution prompt", () => {
  const prompt = buildAgentExecutionPrompt({
    code: "CREATOR",
    name: "Criador",
    department: "Conteúdo",
    skills_json: '["conteudo","criatividade"]'
  }, "Preparar um pacote editorial", "Serviço confirmado: consultoria de IA.");
  assert.match(prompt, /SKILLS OPERACIONAIS CARREGADAS/);
  assert.match(prompt, /viral-content-production/);
  assert.match(prompt, /visual-production/);
  assert.match(prompt, /no fabricated logos/i);
  assert.match(prompt, /unknown rights remain unverified/i);
  assert.match(prompt, /subordinadas às políticas de segurança/);
});

test("catalog reports real skill coverage without claiming every agent has a Skill", () => {
  const status = getAgentSkillCatalogStatus([
    "ADMIN", "ANALYST", "COMMUNITY", "CREATOR", "FOUNDER_ADVISOR",
    "MARKETING", "MOTHER", "OPERATIONS", "PRODUCER", "RESEARCH",
    "SALES", "SCOUT", "SUPPORT"
  ]);
  assert.equal(status.available_skill_count, 3);
  assert.equal(status.mapped_agent_count, 7);
  assert.deepEqual(status.unmapped_agent_codes, [
    "ADMIN", "FOUNDER_ADVISOR", "MOTHER", "OPERATIONS", "SALES", "SUPPORT"
  ]);
});

test("research Skill exposes only the authorized research tool and accepts its structured plan", () => {
  const candidates = [
    {
      tool_key: "web.search",
      input_schema_json: JSON.stringify({
        type: "object",
        properties: { query: { type: "string", minLength: 3, maxLength: 500 } },
        required: ["query"],
        additionalProperties: false
      })
    },
    { tool_key: "crm.lead.create" }
  ];
  const permitted = filterChannelTools(candidates, "SCOUT", "standard", {});
  assert.deepEqual(permitted.map(tool => tool.tool_key), ["web.search"]);

  const plan = parseAgentActionPlan({
    deliverable_type: "analysis",
    deliverable: "A pesquisa compara fontes independentes, apresenta datas, limitações e recomenda próximos passos sem afirmar que foi publicada qualquer campanha.",
    tool_calls: [{ tool: "web.search", arguments: { query: "mercado de serviços de IA em Angola" } }],
    notes: []
  }, permitted);
  assert.equal(plan.tool_calls[0].tool, "web.search");
  assert.equal(plan.tool_calls[0].arguments.query, "mercado de serviços de IA em Angola");

  const prompt = buildAgentExecutionPrompt({
    code: "SCOUT",
    name: "Scout",
    department: "Inteligência",
    skills_json: '["market_intelligence"]'
  }, "Pesquisar oportunidades", "Contexto aprovado");
  assert.match(prompt, /marketing-research/);
  assert.match(prompt, /web.search autorizada nesta execução/);
});
