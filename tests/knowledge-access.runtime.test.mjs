import test from "node:test";
import assert from "node:assert/strict";
import { approvedKnowledgeScope } from "../worker/knowledge-access.js";

test("Founder personal adviser can only read restricted Fundador knowledge and memory", () => {
  const scope = approvedKnowledgeScope("FOUNDER_ADVISOR", "Fundador");
  assert.equal(scope.kind, "personal_restricted");
  assert.equal(scope.predicate, "access_level='restricted' AND department='Fundador'");
  assert.deepEqual(scope.bindings, []);
  assert.doesNotMatch(scope.predicate, /access_level='company'/);
});

test("company agents retain company and own-department knowledge scope", () => {
  const scope = approvedKnowledgeScope("MOTHER", "Direcção");
  assert.equal(scope.kind, "company");
  assert.match(scope.predicate, /access_level='company'/);
  assert.match(scope.predicate, /access_level='department'/);
  assert.deepEqual(scope.bindings, ["Direcção", "Direcção"]);
});

test("unknown agent identities do not receive the personal restricted scope", () => {
  const scope = approvedKnowledgeScope("UNKNOWN", "Operações");
  assert.equal(scope.kind, "company");
  assert.deepEqual(scope.bindings, ["Operações", "Operações"]);
});
