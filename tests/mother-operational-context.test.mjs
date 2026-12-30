import test from "node:test";
import assert from "node:assert/strict";
import { buildMotherOperationalContext } from "../worker/mother-operational-context.js";

const media = {
  image: { enabled: false, state: "blocked_no_free_generation_provider" },
  vision: { enabled: true, state: "ready" },
  transcription: { enabled: false, state: "blocked_free_tier_policy" },
  synthesis: { enabled: false, state: "blocked_storage_usage_unverified" }
};

test("reports active business agents and excludes the separate Founder Advisor", () => {
  const context = buildMotherOperationalContext({
    agents: [
      { code: "MOTHER", name: "IA Mãe", department: "Direcção", status: "active" },
      { code: "CREATOR", name: "Copywriter e Editor", department: "Conteúdo", status: "active" },
      { code: "FOUNDER_ADVISOR", name: "Especialista Pessoal", department: "Pessoal", status: "active" }
    ],
    pipelines: [{ template_key: "video_production", name: "Produção de vídeo", active: 1 }],
    knowledgeCounts: { approved: 0, draft: 1, archived: 1 },
    mediaCapabilities: media
  });
  assert.match(context, /Agentes empresariais activos na D1: 2/);
  assert.match(context, /MOTHER — IA Mãe/);
  assert.match(context, /CREATOR — Copywriter e Editor/);
  assert.match(context, /Especialista pessoal do Fundador activo e separado: sim/);
  assert.doesNotMatch(context, /FOUNDER_ADVISOR —/);
  assert.match(context, /Modelos de fluxo activos na D1: 1/);
  assert.match(context, /video_production — Produção de vídeo/);
});

test("distinguishes unapproved knowledge from agent and pipeline availability", () => {
  const context = buildMotherOperationalContext({
    agents: [{ code: "MOTHER", name: "IA Mãe", department: "Direcção", status: "active" }],
    pipelines: [{ template_key: "image_package", name: "Pacote de imagem", active: 1 }],
    knowledgeCounts: { approved: 0, draft: 1, archived: 0 },
    mediaCapabilities: media
  });
  assert.match(context, /0 registo\(s\) aprovado\(s\), 1 rascunho\(s\)/);
  assert.match(context, /NÃO significa que não existam agentes ou fluxos configurados/);
  assert.match(context, /não os apresentes como política, catálogo comercial ou serviço aprovado/);
});

test("does not claim video rendering or blocked image generation", () => {
  const context = buildMotherOperationalContext({
    agents: [],
    pipelines: [],
    knowledgeCounts: { approved: 0, draft: 0, archived: 0 },
    mediaCapabilities: media
  });
  assert.match(context, /Multimédia image: BLOQUEADO/);
  assert.match(context, /Multimédia vision: DISPONÍVEL/);
  assert.match(context, /Vídeo: media\.prepare_video prepara estrutura.*NÃO é prova de renderização/);
});

test("reports unavailable operational data without claiming zero agents or pipelines", () => {
  const context = buildMotherOperationalContext({
    agents: null,
    pipelines: null,
    knowledgeCounts: null,
    mediaCapabilities: null,
    unavailable: true
  });
  assert.match(context, /registo operacional: INDISPONÍVEL/);
  assert.match(context, /Não afirmes que não existem agentes ou fluxos/);
  assert.match(context, /estado não verificado/);
  assert.doesNotMatch(context, /Agentes empresariais activos na D1: 0/);
});
