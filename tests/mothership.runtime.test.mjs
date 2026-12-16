import test from "node:test";
import assert from "node:assert/strict";
import { modelAllowedForChannel } from "../worker/mothership.js";

test("Z.AI text channels allow only the two free text models",()=>{
 assert.equal(modelAllowedForChannel("standard","zai","glm-4.7-flash"),true);
 assert.equal(modelAllowedForChannel("advanced","zai","glm-4.5-flash"),true);
 assert.equal(modelAllowedForChannel("standard","zai","glm-4.6v-flash"),false);
 assert.equal(modelAllowedForChannel("advanced","zai","glm-4.6v-flash"),false);
 assert.equal(modelAllowedForChannel("standard","zai","glm-5.3-flash"),false);
});
