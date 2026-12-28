import test from "node:test";
import assert from "node:assert/strict";
import { modelAllowedForChannel, buildGeminiModelTestOptions, filterChannelTools, providerBillingIsFree, providerCredentialIsPresent, modelFreeQuotaIsConfirmed, modelDataPolicyIsAllowed, eligibleProviders, describeMothershipStatus, openRouterPolicyValue, providerFallbackOrder, AGENT_CAPABILITY_MATRIX, resolveExecutionChannel, CHANNEL_POLICIES } from "../worker/mothership.js";

test("Groq and Workers AI are no longer eligible for runtime routing",()=>{
 const env={GROQ_API_KEY:"configured",WORKERS_AI_FREE_QUOTA_CONFIRMED:"true",WORKERS_AI_BILLING_MODE:"free",WORKERS_AI_PLAN_FREE_CONFIRMED:"true",WORKERS_AI_PAID_OVERAGE_DISABLED:"true"};
 for(const provider of ["groq","workers_ai"]){
  assert.equal(providerCredentialIsPresent(env,provider),false);
  assert.equal(providerBillingIsFree(env,provider),false);
  assert.equal(modelAllowedForChannel("standard",provider,provider==="groq"?"openai/gpt-oss-20b":"@cf/zai-org/glm-4.7-flash"),false);
  assert.equal(modelFreeQuotaIsConfirmed(env,provider,"standard",provider==="groq"?"openai/gpt-oss-20b":"@cf/zai-org/glm-4.7-flash"),false);
 }
});


test("production-like provider keys cannot bypass free quota and no-overage gates",()=>{
 const env={
  GEMINI_API_KEY:"configured",GEMINI_FREE_QUOTA_CONFIRMED:"false",GEMINI_BILLING_MODE:"unknown",GEMINI_PAID_OVERAGE_DISABLED:"false",GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED:"true",GEMINI_MODEL_GEMINI_35_FLASH_LITE_FREE_CONFIRMED:"false",GEMINI_MODEL_GEMINI_38_FLASH_FREE_CONFIRMED:"false",
  ZAI_API_KEY:"configured",ZAI_FREE_QUOTA_CONFIRMED:"false",ZAI_BILLING_MODE:"unknown",ZAI_PAID_OVERAGE_DISABLED:"false",ZAI_MODEL_GLM_47_FLASH_FREE_CONFIRMED:"false",ZAI_MODEL_GLM_45_FLASH_FREE_CONFIRMED:"false",
  OPENROUTER_API_KEY:"configured",OPENROUTER_FREE_QUOTA_CONFIRMED:"false",OPENROUTER_BILLING_MODE:"unknown",OPENROUTER_PAID_OVERAGE_DISABLED:"false"
 };
 assert.deepEqual(eligibleProviders(env,"standard",CHANNEL_POLICIES.standard.models),[]);
 assert.deepEqual(eligibleProviders(env,"advanced",CHANNEL_POLICIES.advanced.models),[]);
});

test("Gemini can fall back to Z.AI only while both routes satisfy free quota and no-overage policy", () => {
 const env={
  GEMINI_API_KEY:"configured",GEMINI_FREE_QUOTA_CONFIRMED:"true",GEMINI_BILLING_MODE:"free",GEMINI_PAID_OVERAGE_DISABLED:"true",GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED:"true",GEMINI_MODEL_GEMINI_35_FLASH_LITE_FREE_CONFIRMED:"true",
  ZAI_API_KEY:"configured",ZAI_FREE_QUOTA_CONFIRMED:"true",ZAI_BILLING_MODE:"free",ZAI_PAID_OVERAGE_DISABLED:"true",ZAI_FREE_TIER_DATA_POLICY_ACCEPTED:"true",ZAI_MODEL_GLM_47_FLASH_FREE_CONFIRMED:"true"
 };
 const registry={gemini:{},zai:{}};
 const modelFor=provider=>provider==="gemini"?"gemini-3.5-flash-lite":"glm-4.7-flash";
 assert.deepEqual(eligibleProviders(env,"standard",registry,modelFor),["gemini","zai"]);
 assert.deepEqual(providerFallbackOrder("gemini"),["zai","openrouter"]);
 const paidOverageNotDisabled={...env,ZAI_PAID_OVERAGE_DISABLED:"false"};
 assert.deepEqual(eligibleProviders(paidOverageNotDisabled,"standard",registry,modelFor),["gemini"]);
});

test("Z.AI private-data routing fails closed until its data-processing policy is explicitly accepted",()=>{
 const env={ZAI_API_KEY:"configured",ZAI_FREE_QUOTA_CONFIRMED:"true",ZAI_BILLING_MODE:"free",ZAI_PAID_OVERAGE_DISABLED:"true",ZAI_MODEL_GLM_47_FLASH_FREE_CONFIRMED:"true"};
 assert.equal(modelDataPolicyIsAllowed(env,"zai","standard","glm-4.7-flash"),false);
 assert.equal(modelDataPolicyIsAllowed(env,"zai","standard","glm-4.7-flash","public_only"),false);
 assert.equal(modelDataPolicyIsAllowed({...env,ZAI_FREE_TIER_DATA_POLICY_ACCEPTED:"true"},"zai","standard","glm-4.7-flash"),true);
 assert.deepEqual(eligibleProviders(env,"standard",{zai:{}},()=>"glm-4.7-flash"),[]);
});

test("Z.AI text channels allow only the two free text models",()=>{
 assert.equal(modelAllowedForChannel("standard","zai","glm-4.7-flash"),true);
 assert.equal(modelAllowedForChannel("advanced","zai","glm-4.5-flash"),true);
 assert.equal(modelAllowedForChannel("standard","zai","glm-4.5-flash"),false);
 assert.equal(modelAllowedForChannel("advanced","zai","glm-4.7-flash"),false);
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

test("Gemini 4 Hydrogen stays blocked because no free quota is enabled",()=>{
 assert.equal(modelAllowedForChannel("advanced","gemini","gemini-4-hydrogen"),false);
 assert.equal(modelAllowedForChannel("standard","gemini","gemini-4-hydrogen"),false);
});

test("Gemini 3.5 Flash-Lite is the standard model only",()=>{
 assert.equal(modelAllowedForChannel("standard","gemini","gemini-3.5-flash-lite"),true);
 assert.equal(modelAllowedForChannel("advanced","gemini","gemini-3.5-flash-lite"),false);
});

test("Gemini 3.8 Flash is the advanced model only",()=>{
 assert.equal(modelAllowedForChannel("advanced","gemini","gemini-3.8-flash"),true);
 assert.equal(modelAllowedForChannel("standard","gemini","gemini-3.8-flash"),false);
});

test("Gemini integration test options match the actual Standard and Advanced channel models",()=>{
 const env={
  GEMINI_API_KEY:"configured",GEMINI_FREE_QUOTA_CONFIRMED:"true",GEMINI_BILLING_MODE:"free",
  GEMINI_PAID_OVERAGE_DISABLED:"true",GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED:"true",
  GEMINI_MODEL_GEMINI_35_FLASH_LITE_FREE_CONFIRMED:"true",
  GEMINI_MODEL_GEMINI_38_FLASH_FREE_CONFIRMED:"true",
  GEMINI_MODEL_GEMINI_4_HYDROGEN_FREE_CONFIRMED:"true"
 };
 const options=buildGeminiModelTestOptions(env);
 assert.deepEqual(options.map(({model,channel})=>({model,channel})),[
  {model:"gemini-3.5-flash-lite",channel:"standard"},
  {model:"gemini-3.8-flash",channel:"advanced"}
 ]);
 assert.deepEqual(options.map(option=>option.eligible),[true,true]);
 assert.equal(options.some(option=>option.model==="gemini-4-hydrogen"),false);
 const blocked=buildGeminiModelTestOptions({...env,GEMINI_PAID_OVERAGE_DISABLED:"false"});
 assert.deepEqual(blocked.map(option=>option.blocked_reason),["GEMINI_FREE_ONLY_POLICY_NOT_CONFIRMED","GEMINI_FREE_ONLY_POLICY_NOT_CONFIRMED"]);
});

 
test("Tavily Search and Extract are available keyless without enabling account-key overage",()=>{
 const tools=[{tool_key:"web.search"},{tool_key:"web.extract"}];
 assert.deepEqual(filterChannelTools(tools,"OPERATIONS","standard",{}),tools);
 assert.deepEqual(filterChannelTools(tools,"OPERATIONS","standard",{TAVILY_API_KEY:"set",TAVILY_FREE_QUOTA_CONFIRMED:"false",TAVILY_PAID_OVERAGE_DISABLED:"false"}),tools);
});

test("Tavily documentation search is available only to research agents",()=>{
 const tools=[{tool_key:"tavily.docs.search"}];
 assert.deepEqual(filterChannelTools(tools,"SCOUT","standard",{}),tools);
 assert.deepEqual(filterChannelTools(tools,"RESEARCH","advanced",{}),tools);
 assert.deepEqual(filterChannelTools(tools,"PRODUCER","advanced",{}),[]);
});

test("negotiation and community agents may read consented customer conversations",()=>{
 const tools=[{tool_key:"customer.conversation.read"}];
 assert.deepEqual(filterChannelTools(tools,"SALES","standard",{}),tools);
 assert.deepEqual(filterChannelTools(tools,"COMMUNITY","advanced",{}),tools);
});

test("private media inspection is not exposed until Z.AI data-processing policy is accepted",()=>{
 const tool=[{tool_key:"media.inspect"}];
 const base={
  ZAI_API_KEY:"configured",ZAI_FREE_QUOTA_CONFIRMED:"true",ZAI_BILLING_MODE:"free",
  ZAI_PAID_OVERAGE_DISABLED:"true",ZAI_MODEL_GLM_46V_FLASH_FREE_CONFIRMED:"true",
  B2_S3_ENDPOINT:"https://s3.eu-central-003.backblazeb2.com",B2_REGION:"eu-central-003",
  B2_BUCKET_NAME:"pechoty2",B2_KEY_ID:"test-id",B2_APPLICATION_KEY:"test-secret"
 };
 assert.deepEqual(filterChannelTools(tool,"PRODUCER","advanced",base),[]);
 assert.deepEqual(filterChannelTools(tool,"FOUNDER_ADVISOR","advanced",base),[]);
 const accepted={...base,ZAI_FREE_TIER_DATA_POLICY_ACCEPTED:"true"};
 assert.deepEqual(filterChannelTools(tool,"PRODUCER","advanced",accepted),tool);
 assert.deepEqual(filterChannelTools(tool,"FOUNDER_ADVISOR","advanced",accepted),tool);
 const status=describeMothershipStatus(base,{},()=>null);
 assert.equal(status.media_capabilities.vision_analysis.enabled,false);
 assert.equal(status.media_capabilities.vision_analysis.state,"blocked_data_policy");
});

test("Gemini TTS is exposed only to PRODUCER with Standard Free Tier and private B2 storage",()=>{
 const tool=[{tool_key:"audio.synthesize"}];
 const env={
  GEMINI_API_KEY:"configured",GEMINI_FREE_QUOTA_CONFIRMED:"true",GEMINI_BILLING_MODE:"free",
  GEMINI_PAID_OVERAGE_DISABLED:"true",GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED:"true",
  GEMINI_TTS_FREE_QUOTA_CONFIRMED:"true",GEMINI_TTS_BILLING_MODE:"free",
  GEMINI_TTS_PAID_OVERAGE_DISABLED:"true",GEMINI_MODEL_GEMINI_38_FLASH_LITE_TTS_FREE_CONFIRMED:"true",
  B2_S3_ENDPOINT:"https://s3.eu-central-003.backblazeb2.com",B2_REGION:"eu-central-003",
  B2_BUCKET_NAME:"pechoty2",B2_KEY_ID:"test-id",B2_APPLICATION_KEY:"test-secret",
  B2_STORAGE_USAGE_VERIFIED:"true",B2_OTHER_BUCKETS_BYTES:"0"
 };
 assert.deepEqual(filterChannelTools(tool,"PRODUCER","advanced",env),tool);
 assert.deepEqual(filterChannelTools(tool,"CREATOR","advanced",env),[]);
 assert.deepEqual(filterChannelTools(tool,"PRODUCER","standard",env),[]);
 assert.deepEqual(filterChannelTools(tool,"PRODUCER","advanced",{...env,GEMINI_TTS_PAID_OVERAGE_DISABLED:"false"}),[]);
 assert.deepEqual(filterChannelTools(tool,"PRODUCER","advanced",{...env,GEMINI_TTS_FREE_QUOTA_CONFIRMED:"false"}),[]);
 assert.deepEqual(filterChannelTools(tool,"PRODUCER","advanced",{...env,B2_APPLICATION_KEY:""}),[]);
 assert.deepEqual(filterChannelTools(tool,"PRODUCER","advanced",{...env,B2_STORAGE_USAGE_VERIFIED:"false"}),[]);
 assert.deepEqual(filterChannelTools(tool,"PRODUCER","advanced",{...env,B2_OTHER_BUCKETS_BYTES:""}),[]);
});

test("audio transcription is exposed only with free Gemini gates and private B2 or R2 storage",()=>{
 const tool=[{tool_key:"audio.transcribe"}];
 const env={
  GEMINI_API_KEY:"configured",GEMINI_FREE_QUOTA_CONFIRMED:"true",GEMINI_BILLING_MODE:"free",
  GEMINI_PAID_OVERAGE_DISABLED:"true",GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED:"true",
  GEMINI_MODEL_GEMINI_35_FLASH_LITE_FREE_CONFIRMED:"true",GEMINI_TRANSCRIPTION_FREE_QUOTA_CONFIRMED:"true",
  B2_S3_ENDPOINT:"https://s3.eu-central-003.backblazeb2.com",B2_REGION:"eu-central-003",
  B2_BUCKET_NAME:"pechoty2",B2_KEY_ID:"test-id",B2_APPLICATION_KEY:"test-secret"
 };
 assert.deepEqual(filterChannelTools(tool,"SCOUT","advanced",env),tool);
 assert.deepEqual(filterChannelTools(tool,"RESEARCH","advanced",env),tool);
 assert.deepEqual(filterChannelTools(tool,"ANALYST","advanced",env),tool);
 assert.deepEqual(filterChannelTools(tool,"PRODUCER","advanced",env),tool);
 assert.deepEqual(filterChannelTools(tool,"COMMUNITY","advanced",env),[]);
 assert.deepEqual(filterChannelTools(tool,"PRODUCER","advanced",{...env,GEMINI_PAID_OVERAGE_DISABLED:"false"}),[]);
 assert.deepEqual(filterChannelTools(tool,"PRODUCER","advanced",{...env,B2_APPLICATION_KEY:""}),[]);
});

test("unimplemented external messaging remains unavailable to all agents",()=>{
 const tools=[{tool_key:"messaging.send"}];
 assert.deepEqual(filterChannelTools(tools,"SALES","standard",{}),[]);
});

test("Groq is permanently excluded from runtime eligibility",()=>{
 const env={GROQ_API_KEY:"configured",GROQ_FREE_QUOTA_CONFIRMED:"true",GROQ_BILLING_MODE:"free",GROQ_PAID_OVERAGE_DISABLED:"true"};
 assert.equal(providerCredentialIsPresent(env,"groq"),false);
 assert.equal(providerBillingIsFree(env,"groq"),false);
 assert.equal(modelAllowedForChannel("standard","groq","openai/gpt-oss-20b"),false);
 assert.equal(modelFreeQuotaIsConfirmed(env,"groq","standard","openai/gpt-oss-20b"),false);
});

test("provider routing fails closed unless paid overage is explicitly disabled",()=>{
 const common={GEMINI_FREE_QUOTA_CONFIRMED:"true",GEMINI_BILLING_MODE:"free",GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED:"true",
  ZAI_FREE_QUOTA_CONFIRMED:"true",ZAI_BILLING_MODE:"free",
  OPENROUTER_FREE_QUOTA_CONFIRMED:"true",OPENROUTER_BILLING_MODE:"free",OPENROUTER_PAID_OVERAGE_DISABLED:"true"};
 assert.equal(providerBillingIsFree(common,"gemini"),false);
 assert.equal(providerBillingIsFree(common,"zai"),false);
 assert.equal(providerBillingIsFree(common,"openrouter"),true);
 assert.equal(providerBillingIsFree({...common,GEMINI_PAID_OVERAGE_DISABLED:"true"},"gemini"),true);
 assert.equal(providerBillingIsFree({...common,ZAI_PAID_OVERAGE_DISABLED:"true"},"zai"),true);
 assert.equal(providerBillingIsFree({...common,OPENROUTER_PAID_OVERAGE_DISABLED:"false"},"openrouter"),false);
});


test("OpenRouter Standard free route requires ZDR data-policy confirmation",()=>{
 const env={
  OPENROUTER_API_KEY:"configured",
  OPENROUTER_FREE_QUOTA_CONFIRMED:"true",
  OPENROUTER_BILLING_MODE:"free",
  OPENROUTER_PAID_OVERAGE_DISABLED:"true",
  OPENROUTER_MODEL_GLM_53_FREE_CONFIRMED:"true",
  OPENROUTER_STANDARD_ZDR_CONFIRMED:"true",
  OPENROUTER_MODEL_NEMOTRON_3_ULTRA_FREE_CONFIRMED:"true",
  OPENROUTER_NEMOTRON_DATA_POLICY_ACCEPTED:"false"
 };
 assert.equal(providerBillingIsFree(env,"openrouter"),true);
 assert.equal(modelFreeQuotaIsConfirmed(env,"openrouter","standard","z-ai/glm-5.3:free"),true);
 assert.equal(modelDataPolicyIsAllowed(env,"openrouter","standard","z-ai/glm-5.3:free"),true);
 assert.deepEqual(eligibleProviders(env,"standard",{openrouter:{}},()=> "z-ai/glm-5.3:free"),["openrouter"]);
});

test("OpenRouter NVIDIA Advanced free price is distinct from permission to process private data",()=>{
 const env={
  OPENROUTER_API_KEY:"configured",
  OPENROUTER_FREE_QUOTA_CONFIRMED:"true",
  OPENROUTER_BILLING_MODE:"free",
  OPENROUTER_PAID_OVERAGE_DISABLED:"true",
  OPENROUTER_MODEL_NEMOTRON_3_ULTRA_FREE_CONFIRMED:"true",
  OPENROUTER_NEMOTRON_DATA_POLICY_ACCEPTED:"false"
 };
 assert.equal(modelAllowedForChannel("advanced","openrouter","nvidia/nemotron-3-ultra-550b-a55b:free"),true);
 assert.equal(modelFreeQuotaIsConfirmed(env,"openrouter","advanced","nvidia/nemotron-3-ultra-550b-a55b:free"),true);
 assert.equal(modelDataPolicyIsAllowed(env,"openrouter","advanced","nvidia/nemotron-3-ultra-550b-a55b:free"),false);
 assert.equal(modelDataPolicyIsAllowed(env,"openrouter","advanced","nvidia/nemotron-3-ultra-550b-a55b:free","public_only"),true);
 assert.equal(modelDataPolicyIsAllowed({...env,OPENROUTER_NEMOTRON_DATA_POLICY_ACCEPTED:"true"},"openrouter","advanced","nvidia/nemotron-3-ultra-550b-a55b:free"),true);
 assert.deepEqual(eligibleProviders(env,"advanced",{openrouter:{}},()=> "nvidia/nemotron-3-ultra-550b-a55b:free"),[]);
});


test("Mothership status uses live OpenRouter account quota, not only static policy",()=>{
 const env={
  OPENROUTER_API_KEY:"configured",
  OPENROUTER_FREE_QUOTA_CONFIRMED:"true",
  OPENROUTER_BILLING_MODE:"free",
  OPENROUTER_PAID_OVERAGE_DISABLED:"true",
  OPENROUTER_MODEL_GLM_53_FREE_CONFIRMED:"true",
  OPENROUTER_MODEL_NEMOTRON_3_ULTRA_FREE_CONFIRMED:"true",
  OPENROUTER_STANDARD_ZDR_CONFIRMED:"true",
  OPENROUTER_NEMOTRON_DATA_POLICY_ACCEPTED:"false"
 };
 const registry={openrouter:{}};
 const resolver=(_provider,lane)=>lane==="advanced"?"nvidia/nemotron-3-ultra-550b-a55b:free":"z-ai/glm-5.3:free";
 const available=describeMothershipStatus(env,registry,resolver,{status:"available",used:12,limit:50,remaining:38});
 const channels=Object.fromEntries(available.channels.map(channel=>[channel.id,channel]));
 const standard=channels.standard.models[0];
 const advanced=channels.advanced.models[0];
 assert.equal(standard.eligible,true);
 assert.equal(standard.account_requests_remaining,38);
 assert.equal(standard.free_price_confirmed,true);
 assert.equal(standard.data_policy_allowed,true);
 assert.equal(advanced.free_price_confirmed,true);
 assert.equal(advanced.data_policy_allowed,false);
 assert.equal(advanced.eligible,false);
 assert.equal(advanced.blocked_reason,"MODEL_DATA_POLICY_NOT_ACCEPTED");

 const unconfirmed=describeMothershipStatus(env,registry,resolver,{status:"unavailable",reason:"quota api unavailable"});
 const blocked=unconfirmed.channels.find(channel=>channel.id==="standard").models[0];
 assert.equal(blocked.eligible,false);
 assert.equal(blocked.blocked_reason,"OPENROUTER_ACCOUNT_QUOTA_NOT_CONFIRMED");
});


test("Grouped OpenRouter Worker policy JSON preserves all free and privacy guards",()=>{
 const env={
  OPENROUTER_POLICY_JSON:JSON.stringify({
   billing_mode:"free",
   free_quota_confirmed:true,
   paid_overage_disabled:true,
   standard_model_free_confirmed:true,
   advanced_model_free_confirmed:true,
   standard_zdr_confirmed:true,
   nemotron_data_policy_accepted:false,
   daily_limit:40,
   rpm_limit:15
  })
 };
 assert.equal(openRouterPolicyValue(env,"OPENROUTER_BILLING_MODE"),"free");
 assert.equal(openRouterPolicyValue(env,"OPENROUTER_FREE_QUOTA_CONFIRMED"),"true");
 assert.equal(openRouterPolicyValue(env,"OPENROUTER_PAID_OVERAGE_DISABLED"),"true");
 assert.equal(openRouterPolicyValue(env,"OPENROUTER_MODEL_GLM_53_FREE_CONFIRMED"),"true");
 assert.equal(openRouterPolicyValue(env,"OPENROUTER_MODEL_NEMOTRON_3_ULTRA_FREE_CONFIRMED"),"true");
 assert.equal(openRouterPolicyValue(env,"OPENROUTER_STANDARD_ZDR_CONFIRMED"),"true");
 assert.equal(openRouterPolicyValue(env,"OPENROUTER_NEMOTRON_DATA_POLICY_ACCEPTED"),"false");
 assert.equal(openRouterPolicyValue(env,"OPENROUTER_DAILY_LIMIT"),"40");
 assert.equal(openRouterPolicyValue(env,"OPENROUTER_RPM_LIMIT"),"15");
 assert.equal(providerBillingIsFree(env,"openrouter"),true);
 assert.equal(modelFreeQuotaIsConfirmed(env,"openrouter","standard","z-ai/glm-5.3:free"),true);
 assert.equal(modelDataPolicyIsAllowed(env,"openrouter","standard","z-ai/glm-5.3:free"),true);
 assert.equal(modelFreeQuotaIsConfirmed(env,"openrouter","advanced","nvidia/nemotron-3-ultra-550b-a55b:free"),true);
 assert.equal(modelDataPolicyIsAllowed(env,"openrouter","advanced","nvidia/nemotron-3-ultra-550b-a55b:free"),false);
 assert.equal(modelDataPolicyIsAllowed(env,"openrouter","advanced","nvidia/nemotron-3-ultra-550b-a55b:free","public_only"),true);
});

test("Malformed grouped OpenRouter policy fails closed",()=>{
 const env={OPENROUTER_POLICY_JSON:"not-json"};
 assert.equal(providerBillingIsFree(env,"openrouter"),false);
 assert.equal(modelFreeQuotaIsConfirmed(env,"openrouter","standard","z-ai/glm-5.3:free"),false);
 assert.equal(modelDataPolicyIsAllowed(env,"openrouter","standard","z-ai/glm-5.3:free"),false);
 assert.equal(openRouterPolicyValue(env,"OPENROUTER_DAILY_LIMIT"),undefined);
});

test("agent routing rejects unregistered identities and retains exactly 12 company agents plus the personal adviser",()=>{
 const expected=["ADMIN","ANALYST","COMMUNITY","CREATOR","FOUNDER_ADVISOR","MARKETING","MOTHER","OPERATIONS","PRODUCER","RESEARCH","SALES","SCOUT","SUPPORT"];
 assert.deepEqual(Object.keys(AGENT_CAPABILITY_MATRIX).sort(),expected);
 assert.throws(()=>resolveExecutionChannel({agentCode:"UNKNOWN",title:"Tarefa corrente"}),/AGENT_PROFILE_NOT_REGISTERED/);
 assert.equal(resolveExecutionChannel({agentCode:"MOTHER",requestedChannel:"advanced"}),"advanced");
});
