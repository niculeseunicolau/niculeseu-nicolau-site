import test from "node:test";
import assert from "node:assert/strict";
import { summarizeOperationalError } from "../worker/operational-errors.js";

test("retains only an allowlisted operational error code", () => {
 assert.equal(summarizeOperationalError(new Error("CRM_LEAD_DATA_NOT_PRESENT_IN_TASK: user@example.com +244923000000")), "CRM_LEAD_DATA_NOT_PRESENT_IN_TASK");
});

test("does not retain unknown codes or personal data", () => {
 const value = summarizeOperationalError(new Error("LEAD_VALIDATION_FAILED: email user@example.com phone +244923000000"));
 assert.equal(value, "OPERATION_FAILED");
 assert.doesNotMatch(value, /@|\+244|user/);
});

test("classifies provider status without retaining response body", () => {
 assert.equal(summarizeOperationalError(Object.assign(new Error("private response body"), { status: 429, provider: "gemini" })), "GEMINI_HTTP_429");
});

test("classifies timeout", () => {
 assert.equal(summarizeOperationalError(new Error("request timed out for user@example.com")), "PROVIDER_TIMEOUT");
});

test("classifies runtime reference errors", () => {
 assert.equal(summarizeOperationalError(new ReferenceError("body is not defined")), "RUNTIME_REFERENCE_ERROR");
});

test("falls back to a generic safe label", () => {
 assert.equal(summarizeOperationalError(new Error("token=secret-value")), "OPERATION_FAILED");
});

test("keeps Notion HTTP status without retaining provider payload", () => {
 assert.equal(summarizeOperationalError(new Error("NOTION_404_object_not_found: private payload")), "NOTION_HTTP_404");
});

test("does not expose secret-bearing upstream messages or response bodies", () => {
 const value = summarizeOperationalError(Object.assign(new Error("Authorization: Bearer secret-token response={email:user@example.com}"), { status: 503, provider: "zai" }));
 assert.equal(value, "ZAI_HTTP_503");
 assert.doesNotMatch(value, /secret|Bearer|@/i);
});

test("does not trust malformed provider identifiers", () => {
 const value = summarizeOperationalError(Object.assign(new Error("private"), { status: 502, provider: "zai\nsecret" }));
 assert.equal(value, "UPSTREAM_HTTP_502");
});


test("preserves the safe document.create argument validation code", () => {
 assert.equal(summarizeOperationalError(new Error("DOCUMENT_CREATE_ARGUMENTS_INVALID: missing required content")), "DOCUMENT_CREATE_ARGUMENTS_INVALID");
});

test("preserves the safe media policy block without retaining its detail", () => {
 const value = summarizeOperationalError(new Error("MEDIA_CAPABILITY_BLOCKED:vision:data_policy_accepted"));
 assert.equal(value, "MEDIA_CAPABILITY_BLOCKED");
 assert.doesNotMatch(value, /vision|data_policy/);
});
