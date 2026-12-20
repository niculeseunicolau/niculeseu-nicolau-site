import test from "node:test";
import assert from "node:assert/strict";
import { parseFounderPlanningCommand, buildFounderPlanningInstruction } from "../worker/planning-modes.js";

test("parses /grillme and preserves the complete request", () => {
  assert.deepEqual(parseFounderPlanningCommand("/grillme Rever a arquitectura e detectar riscos"), {
    mode: "grillme",
    command: "/grillme",
    content: "Rever a arquitectura e detectar riscos"
  });
});

test("parses /plan case-insensitively", () => {
  assert.deepEqual(parseFounderPlanningCommand("/PLAN Criar um módulo de relatórios"), {
    mode: "plan",
    command: "/plan",
    content: "Criar um módulo de relatórios"
  });
});

test("keeps ordinary requests in automatic mode", () => {
  assert.deepEqual(parseFounderPlanningCommand("Explica a diferença entre API e SDK"), {
    mode: "automatic",
    command: null,
    content: "Explica a diferença entre API e SDK"
  });
});

test("does not treat slash commands embedded in ordinary text as commands", () => {
  assert.equal(parseFounderPlanningCommand("Executa o comando /plan no terminal").mode, "automatic");
});

test("Grillme challenges assumptions and asks only material questions without planning or execution", () => {
  const prompt = buildFounderPlanningInstruction("grillme");
  assert.match(prompt, /pressupostos não demonstrados/);
  assert.match(prompt, /no máximo 5 perguntas/);
  assert.match(prompt, /Não elabores ainda um plano/);
  assert.match(prompt, /não executes operações/);
});

test("Plan requires dependencies, acceptance criteria, risk and explicit founder approval", () => {
  const prompt = buildFounderPlanningInstruction("plan");
  for (const marker of ["dependências", "critérios de aceitação", "riscos", "custos/quotas", "rollback", "aprovação explícita do Fundador"]) {
    assert.ok(prompt.includes(marker), marker);
  }
  assert.match(prompt, /não cries tarefas/);
});

test("automatic mode keeps simple questions direct and plans complex requests first", () => {
  const prompt = buildFounderPlanningInstruction("automatic");
  assert.match(prompt, /perguntas simples/);
  assert.match(prompt, /pedidos complexos/);
  assert.match(prompt, /espera aprovação explícita/);
});

test("empty planning command is rejected by the caller instead of inventing a task", () => {
  assert.equal(parseFounderPlanningCommand("/plan").content, "");
  assert.equal(parseFounderPlanningCommand("/grillme").content, "");
});
