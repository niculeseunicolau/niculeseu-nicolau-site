import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const workerSource = await readFile(new URL("../worker/index.js", import.meta.url), "utf8");

test("agent training uses the same resolved execution channel and token policy as task execution", () => {
  const trainingRoute = workerSource.match(/const trainingChannelPolicy=channelPolicy\(runtime\.channel\);\s*const work=await runModel\(env,runtime\.provider,runtime\.model,prompt,\{([^}]+)\}\);/);
  assert.ok(trainingRoute, "training route must pass a channel-aware options object to runModel");
  assert.match(trainingRoute[1], /allowFallback:runtime\.allowFallback/);
  assert.match(trainingRoute[1], /channel:runtime\.channel/);
  assert.match(trainingRoute[1], /maxOutputTokens:trainingChannelPolicy\.maxOutputTokens/);
});
