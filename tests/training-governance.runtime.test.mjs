import test from "node:test";
import assert from "node:assert/strict";
import { decideTrainingModuleStatus, trainingRunIsApprovalReady } from "../worker/training-governance.js";

const module = { id: "module-1", status: "draft", minimum_score: 85 };
const passingRun = {
  id: "run-1",
  status: "passed",
  score: 91,
  provider: "gemini",
  evaluator: "independent_model:zai:glm-4.7-flash",
  assessment_json: JSON.stringify({ critical_failure: false, passed: true })
};

test("only a passed score at threshold with a distinct independent evaluator is approval-ready", () => {
  assert.equal(trainingRunIsApprovalReady(module, passingRun), true);
  assert.equal(trainingRunIsApprovalReady(module, { ...passingRun, score: 84 }), false);
  assert.equal(trainingRunIsApprovalReady(module, { ...passingRun, status: "failed" }), false);
  assert.equal(trainingRunIsApprovalReady(module, { ...passingRun, evaluator: "independent_model:gemini:gemini-3.5-flash-lite" }), false);
  assert.equal(trainingRunIsApprovalReady(module, { ...passingRun, assessment_json: JSON.stringify({ critical_failure: true }) }), false);
  assert.equal(trainingRunIsApprovalReady(module, { ...passingRun, assessment_json: "{}" }), false);
});

test("only the Founder can approve and activate a curriculum after an independent pass", () => {
  assert.deepEqual(decideTrainingModuleStatus({ actorRole: "operator", decision: "approve", module, latestRun: passingRun }), {
    allowed: false, status: 403, error: "TRAINING_FOUNDER_APPROVAL_REQUIRED"
  });
  assert.deepEqual(decideTrainingModuleStatus({ actorRole: "founder", decision: "approve", module, latestRun: passingRun }), {
    allowed: true, nextStatus: "approved"
  });
  assert.deepEqual(decideTrainingModuleStatus({ actorRole: "founder", decision: "activate", module: { ...module, status: "approved" }, latestRun: passingRun }), {
    allowed: true, nextStatus: "active"
  });
  assert.equal(decideTrainingModuleStatus({ actorRole: "founder", decision: "activate", module, latestRun: passingRun }).error, "TRAINING_MODULE_APPROVAL_REQUIRED");
  assert.equal(decideTrainingModuleStatus({ actorRole: "founder", decision: "approve", module, latestRun: { ...passingRun, score: 70 } }).error, "TRAINING_INDEPENDENT_PASS_REQUIRED");
});
