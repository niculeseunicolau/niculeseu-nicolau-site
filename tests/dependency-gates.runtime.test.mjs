import test from "node:test";
import assert from "node:assert/strict";
import {
  dependencyReadySql,
  dependencyBlockedSql,
  formatDependencyContext
} from "../worker/dependency-gates.js";

test("allows a completed parent only when final verification passed or the latest run passed deterministic checks", () => {
  const sql = dependencyReadySql("parent");
  assert.match(sql, /parent\.status='completed'/);
  assert.match(sql, /parent\.verification_status='passed'/);
  assert.match(sql, /verifier_type='deterministic'/);
  assert.match(sql, /status='passed'/);
  assert.match(sql, /verifier_type='independent_agent'/);
  assert.match(sql, /status='failed'/);
  assert.match(sql, /latest_run\.started_at DESC/);
});

test("does not allow an unsafe SQL alias", () => {
  assert.throws(() => dependencyReadySql("p; DROP TABLE tasks"), /DEPENDENCY_SQL_ALIAS_INVALID/);
  assert.throws(() => dependencyBlockedSql("p --"), /DEPENDENCY_SQL_ALIAS_INVALID/);
});

test("classifies failed parents and unverifiable completed parents as blocked", () => {
  const sql = dependencyBlockedSql("parent");
  assert.match(sql, /parent\.status IN \('failed','cancelled'\)/);
  assert.match(sql, /parent\.verification_status='failed'/);
  assert.match(sql, /NOT \(parent\.status='completed'/);
});

test("marks a parent awaiting independent review and limits downstream use to internal work", () => {
  const context = formatDependencyContext([{
    title: "Pesquisa de mercado",
    status: "completed",
    verification_status: "needs_human_review",
    result: "Evidência e fontes recolhidas."
  }]);
  assert.match(context, /REVISÃO INDEPENDENTE\/HUMANA PENDENTE/);
  assert.match(context, /apenas como base de trabalho interno/);
  assert.match(context, /O Fundador mantém a aprovação final/);
  assert.match(context, /Evidência e fontes recolhidas/);
});

test("marks a fully verified parent without implying extra restrictions", () => {
  const context = formatDependencyContext([{
    title: "Revisão",
    verification_status: "passed",
    result: "Entrega verificada."
  }]);
  assert.match(context, /VERIFICAÇÃO CONCLUÍDA/);
  assert.match(context, /Entrega verificada/);
  assert.doesNotMatch(context, /REVISÃO INDEPENDENTE\/HUMANA PENDENTE/);
});
