import test from "node:test";
import assert from "node:assert/strict";
import { modelAllowedForChannel, filterChannelTools } from "../worker/mothership.js";

test("Z.AI text channels allow only the two free text models",()=>{
 assert.equal(modelAllowedForChannel("standard","zai","glm-4.7-flash"),true);
 assert.equal(modelAllowedForChannel("advanced","zai","glm-4.5-flash"),true);
 assert.equal(modelAllowedForChannel("standard","zai","glm-4.6v-flash"),false);
 assert.equal(modelAllowedForChannel("advanced","zai","glm-4.6v-flash"),false);
 assert.equal(modelAllowedForChannel("standard","zai","glm-5.3-flash"),false);
});

test("OpenRouter is restricted to the free router on both execution channels",()=>{
 assert.equal(modelAllowedForChannel("standard","openrouter","openrouter/free"),true);
 assert.equal(modelAllowedForChannel("advanced","openrouter","openrouter/free"),true);
 assert.equal(modelAllowedForChannel("advanced","openrouter","openrouter/paid-model"),false);
});

test("Gemini Hydrogen is allowed only for advanced execution",()=>{
 assert.equal(modelAllowedForChannel("advanced","gemini","gemini-4-hydrogen"),true);
 assert.equal(modelAllowedForChannel("standard","gemini","gemini-4-hydrogen"),false);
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
