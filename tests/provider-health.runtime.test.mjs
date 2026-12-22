import test from "node:test";
import assert from "node:assert/strict";
import { normalizeProviderHealthChannel, providerCircuitIsOpen, providerCooldownSeconds, providerShouldOpenCircuitImmediately, recordProviderHealth } from "../worker/provider-health.js";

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

test("fails closed when provider health storage is missing", async () => {
  assert.equal(await providerCircuitIsOpen({}, "gemini", "standard"), true);
});

test("fails closed when provider health storage cannot be read", async () => {
  const env = { DB: { prepare() { throw new Error("D1 unavailable"); } } };
  assert.equal(await providerCircuitIsOpen(env, "zai", "advanced"), true);
});

test("allows provider execution when health storage confirms no open circuit", async () => {
  const env = { DB: { prepare() { return { bind() { return this; }, async first() { return { circuit_open_until: null }; } }; } } };
  assert.equal(await providerCircuitIsOpen(env, "gemini", "standard"), false);
});

test("media-specific provider health channels map to supported durable lanes", () => {
  assert.equal(normalizeProviderHealthChannel("transcription"), "standard");
  assert.equal(normalizeProviderHealthChannel("tts"), "advanced");
  assert.equal(normalizeProviderHealthChannel("vision"), "vision");
  assert.equal(normalizeProviderHealthChannel("unknown"), null);
});

test("transcription circuit reads the Standard ledger lane", async () => {
  let bound = null;
  const env = { DB: { prepare() { return { bind(...args) { bound = args; return this; }, async first() { return { circuit_open_until: null }; } }; } } };
  assert.equal(await providerCircuitIsOpen(env, "gemini", "transcription"), false);
  assert.deepEqual(bound, ["gemini", "standard"]);
});

test("TTS circuit reads the Advanced ledger lane", async () => {
  let bound = null;
  const env = { DB: { prepare() { return { bind(...args) { bound = args; return this; }, async first() { return { circuit_open_until: new Date(Date.now() + 60000).toISOString() }; } }; } } };
  assert.equal(await providerCircuitIsOpen(env, "gemini", "tts"), true);
  assert.deepEqual(bound, ["gemini", "advanced"]);
});

test("TTS health writes use the Advanced ledger lane instead of an invalid channel", async () => {
  let bound = null;
  const env = { DB: { prepare() { return { bind(...args) { bound = args; return this; }, async run() { return { meta: { changes: 1 } }; } }; } } };
  assert.equal(await recordProviderHealth(env, "gemini", "tts", true, 42), true);
  assert.deepEqual(bound, ["gemini", "advanced", 42]);
});
