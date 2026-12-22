import test from "node:test";
import assert from "node:assert/strict";
import { buildCommercialExecutionContract, getCommercialGrowthCurriculum, getCommercialGrowthPracticeCase } from "../worker/commercial-training.js";

const ROLES = [
  "ADMIN", "ANALYST", "COMMUNITY", "CREATOR", "FOUNDER_ADVISOR", "MARKETING",
  "MOTHER", "OPERATIONS", "PRODUCER", "RESEARCH", "SALES", "SCOUT", "SUPPORT"
];

test("commercial growth curriculum covers the 12 company agents and separate personal adviser", () => {
  assert.equal(ROLES.length, 13);
  for (const role of ROLES) {
    const curriculum = getCommercialGrowthCurriculum(role);
    assert.ok(curriculum, role + " has a curriculum");
    assert.equal(curriculum.tracks.length, 4);
    assert.ok(curriculum.role_focus.mission.length > 20);
    assert.ok(getCommercialGrowthPracticeCase(role).length > 30);
    assert.equal(curriculum.kpi_definitions.length, 8);
    assert.ok(curriculum.critical_failures.length >= 5);
  }
});

test("Mother retains executive company orchestration but Founder approval remains final", () => {
  const c = getCommercialGrowthCurriculum("MOTHER");
  assert.match(c.authority, /não a autoridade final/i);
  assert.match(c.authority, /aprovação específica do Fundador/i);
  assert.match(getCommercialGrowthPracticeCase("MOTHER"), /agentes existentes/i);
});

test("personal Founder Adviser is separated from company command and accounts", () => {
  const c = getCommercialGrowthCurriculum("FOUNDER_ADVISOR");
  assert.match(c.authority, /não dirige os 12 agentes empresariais/i);
  assert.match(c.authority, /oportunidades da Pechoty à IA Mãe/i);
  assert.match(getCommercialGrowthPracticeCase("FOUNDER_ADVISOR"), /recursos pessoais e da Pechoty/i);
});

test("commercial KPI definitions distinguish revenue, margin, CAC and ROAS", () => {
  const c = getCommercialGrowthCurriculum("ANALYST");
  const byKey = Object.fromEntries(c.kpi_definitions.map(x => [x.key, x]));
  assert.match(byKey.gross_margin.formula, /custos directos/i);
  assert.match(byKey.customer_acquisition_cost.formula, /novos clientes pagantes/i);
  assert.match(byKey.return_on_ad_spend.caution, /não é lucro/i);
  assert.match(byKey.lead_to_customer_conversion.caution, /recebimento confirmado/i);
});

test("unknown role does not receive a fabricated commercial curriculum", () => {
  assert.equal(getCommercialGrowthCurriculum("UNKNOWN"), null);
  assert.equal(getCommercialGrowthPracticeCase("UNKNOWN"), null);
});

test("role-specific commercial execution contracts are available to all business agents and the personal advisor", () => {
  for (const role of ROLES) {
    const contract = buildCommercialExecutionContract(role);
    assert.ok(contract, role + " has an execution contract");
    assert.match(contract, /DIRECÇÃO COMERCIAL E MONETIZAÇÃO/);
    assert.match(contract, /OBJECTIVOS DE NEGÓCIO DA FUNÇÃO/);
    assert.match(contract, /target_value=null/);
    assert.match(contract, /Vendas e negociação/);
    assert.match(contract, /Monetização e desenvolvimento de negócio/);
    assert.match(contract, /DEFINIÇÕES DE INDICADORES/);
    assert.match(contract, /GATES DE APROVAÇÃO/);
    assert.match(contract, /FALHAS CRÍTICAS A EVITAR/);
  }
  assert.match(buildCommercialExecutionContract("FOUNDER_ADVISOR"), /âmbito pessoal/);
  assert.match(buildCommercialExecutionContract("MOTHER"), /autoridade de orquestração empresarial/);
  assert.ok(getCommercialGrowthCurriculum("MOTHER").business_objectives.length >= 3);
  assert.match(getCommercialGrowthCurriculum("MOTHER").target_policy, /baseline real/);
});
