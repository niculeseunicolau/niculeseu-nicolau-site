import test from "node:test";
import assert from "node:assert/strict";
import { providerCooldownSeconds, providerShouldOpenCircuitImmediately } from "../worker/provider-health.js";

test("opens a provider circuit immediately on explicit rate limits", () => {
  assert.equal(providerShouldOpenCircuitImmediately({ status: 429 }), true);
  assert.equal(providerCooldownSeconds({ status: 429 }, 90), 300);
});

test("opens a provider circuit immediately on explicit upstream overload", () => {
  assert.equal(providerShouldOpenCircuitImmediately({ status: 503 }), true);
  assert.equal(providerCooldownSeconds({ status: 503 }, 90), 120);
});

test("uses the configured cooldown for ordinary provider failures", () => {
  assert.equal(providerShouldOpenCircuitImmediately({ status: 500 }), false);
  assert.equal(providerCooldownSeconds({ status: 500 }, 150), 150);
});

test("gives timeouts a longer pause without treating them as explicit HTTP overload", () => {
  assert.equal(providerShouldOpenCircuitImmediately(new Error("network timeout")), false);
  assert.equal(providerCooldownSeconds(new Error("network timeout"), 90), 180);
});
