import test from "node:test";
import assert from "node:assert/strict";
import { modelAllowedForChannel, filterChannelTools, providerBillingIsFree, providerCredentialIsPresent, modelFreeQuotaIsConfirmed } from "../worker/mothership.js";

test("Groq and Workers AI are no longer eligible for runtime routing",()=>{
 const env={GROQ_API_KEY:"configured",WORKERS_AI_FREE_QUOTA_CONFIRMED:"true",WORKERS_AI_BILLING_MODE:"free",WORKERS_AI_PLAN_FREE_CONFIRMED:"true",WORKERS_AI_PAID_OVERAGE_DISABLED:"true"};
 for(const provider of ["groq","workers_ai"]){
  assert.equal(providerCredentialIsPresent(env,provider),false);
  assert.equal(providerBillingIsFree(env,provider),false);
  assert.equal(modelAllowedForChannel("standard",provider,provider==="groq"?"openai/gpt-oss-20b":"@cf/zai-org/glm-4.7-flash"),false);
  assert.equal(modelFreeQuotaIsConfirmed(env,provider,"standard",provider==="groq"?"openai/gpt-oss-20b":"@cf/zai-org/glm-4.7-flash"),false);
 }
});

test("Z.AI text channels allow only the two free text models",()=>{
 assert.equal(modelAllowedForChannel("standard","zai","glm-4.7-flash"),true);
 assert.equal(modelAllowedForChannel("advanced","zai","glm-4.5-flash"),true);
 assert.equal(modelAllowedForChannel("standard","zai","glm-4.6v-flash"),false);
 assert.equal(modelAllowedForChannel("advanced","zai","glm-4.6v-flash"),false);
 assert.equal(modelAllowedForChannel("standard","zai","glm-5.3-flash"),false);
});

test("OpenRouter uses only the specifically verified free model for each channel",()=>{
 assert.equal(modelAllowedForChannel("standard","openrouter","z-ai/glm-5.3:free"),true);
 assert.equal(modelAllowedForChannel("advanced","openrouter","nvidia/nemotron-3-ultra-550b-a55b:free"),true);
 assert.equal(modelAllowedForChannel("standard","openrouter","nvidia/nemotron-3-ultra-550b-a55b:free"),false);
 assert.equal(modelAllowedForChannel("advanced","openrouter","z-ai/glm-5.3:free"),false);
 assert.equal(modelAllowedForChannel("advanced","openrouter","openrouter/free"),false);
 assert.equal(modelAllowedForChannel("advanced","openrouter","openrouter/paid-model"),false);
});

test("Gemini 4 Argon is allowed only for advanced execution",()=>{
 assert.equal(modelAllowedForChannel("advanced","gemini","gemini-4-argon"),true);
 assert.equal(modelAllowedForChannel("standard","gemini","gemini-4-argon"),false);
});

test("Gemini 3.8 Flash can be explicitly selected only on STANDARD",()=>{
 assert.equal(modelAllowedForChannel("standard","gemini","gemini-3.8-flash"),true);
 assert.equal(modelAllowedForChannel("advanced","gemini","gemini-3.8-flash"),false);
});

 
test("legal operations can search only while Tavily free policy is confirmed",()=>{
 const tools=[{tool_key:"web.search"}];
 assert.deepEqual(filterChannelTools(tools,"OPERATIONS","standard",{TAVILY_API_KEY:"set"}),[]);
 assert.deepEqual(filterChannelTools(tools,"OPERATIONS","standard",{TAVILY_API_KEY:"set",TAVILY_FREE_QUOTA_CONFIRMED:"true",TAVILY_PAID_OVERAGE_DISABLED:"true"}),tools);
});

test("negotiation and community agents may read consented customer conversations",()=>{
 const tools=[{tool_key:"customer.conversation.read"}];
 assert.deepEqual(filterChannelTools(tools,"SALES","standard",{}),tools);
 assert.deepEqual(filterChannelTools(tools,"COMMUNITY","advanced",{}),tools);
});

test("unimplemented external messaging remains unavailable to all agents",()=>{
 const tools=[{tool_key:"messaging.send"}];
 assert.deepEqual(filterChannelTools(tools,"SALES","standard",{}),[]);
});

test("Groq GPT-OSS requires a key, confirmed free plan, no overage and model quota", () => {
 const base = {
  GROQ_API_KEY: "configured",
  GROQ_FREE_QUOTA_CONFIRMED: "true",
  GROQ_BILLING_MODE: "free",
  GROQ_PAID_OVERAGE_DISABLED: "true",
  GROQ_MODEL_GPT_OSS_20B_FREE_CONFIRMED: "true",
  GROQ_MODEL_GPT_OSS_120B_FREE_CONFIRMED: "true"
 };
 assert.equal(providerCredentialIsPresent(base, "groq"), true);
 assert.equal(providerBillingIsFree(base, "groq"), true);
 assert.equal(modelAllowedForChannel("standard", "groq", "openai/gpt-oss-20b"), true);
 assert.equal(modelAllowedForChannel("advanced", "groq", "openai/gpt-oss-120b"), true);
 assert.equal(modelAllowedForChannel("standard", "groq", "openai/gpt-oss-120b"), false);
 assert.equal(modelFreeQuotaIsConfirmed(base, "groq", "standard", "openai/gpt-oss-20b"), true);
 assert.equal(modelFreeQuotaIsConfirmed({...base, GROQ_MODEL_GPT_OSS_120B_FREE_CONFIRMED: "false"}, "groq", "advanced", "openai/gpt-oss-120b"), false);
});
test("Groq remains blocked when plan or paid overage policy is unconfirmed", () => {
 const base = {GROQ_API_KEY:"configured",GROQ_FREE_QUOTA_CONFIRMED:"true",GROQ_BILLING_MODE:"free",GROQ_PAID_OVERAGE_DISABLED:"true"};
 assert.equal(providerBillingIsFree({...base,GROQ_BILLING_MODE:"unknown"},"groq"),false);
 assert.equal(providerBillingIsFree({...base,GROQ_PAID_OVERAGE_DISABLED:"false"},"groq"),false);
 assert.equal(modelFreeQuotaIsConfirmed(base,"groq","standard","openai/gpt-oss-20b"),false);
});
