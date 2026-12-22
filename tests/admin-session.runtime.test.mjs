import test from "node:test";
import assert from "node:assert/strict";
import { hasVerifiedAdminSessionIdentity } from "../worker/admin-session.js";

const valid = {
  user_id: "founder-id",
  user_status: "active",
  user_mfa_enabled: 1,
  mfa_verified: 1,
  session_role: "founder",
  user_role: "founder"
};

test("admin session requires an active identity, enabled MFA and verified MFA", () => {
  assert.equal(hasVerifiedAdminSessionIdentity(valid), true);
  assert.equal(hasVerifiedAdminSessionIdentity({ ...valid, user_id: null }), false);
  assert.equal(hasVerifiedAdminSessionIdentity({ ...valid, user_status: "suspended" }), false);
  assert.equal(hasVerifiedAdminSessionIdentity({ ...valid, user_mfa_enabled: 0 }), false);
  assert.equal(hasVerifiedAdminSessionIdentity({ ...valid, mfa_verified: 0 }), false);
});

test("admin session cannot retain a stale or mismatched role", () => {
  assert.equal(hasVerifiedAdminSessionIdentity({ ...valid, session_role: "operator" }), false);
  assert.equal(hasVerifiedAdminSessionIdentity({ ...valid, user_role: "root" }), false);
  assert.equal(hasVerifiedAdminSessionIdentity(null), false);
});
