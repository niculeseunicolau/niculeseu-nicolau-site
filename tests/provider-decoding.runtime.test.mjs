import test from "node:test";
import assert from "node:assert/strict";
import {
  extractGeminiText,
  extractOpenAICompatibleText,
  extractWorkersAiText,
  normalizeProviderUsage
} from "../worker/usage.js";

test("Gemini decoding returns user-facing text and excludes thought parts",()=>{
 const payload={candidates:[{content:{parts:[
  {text:"internal reasoning must not escape",thought:true},
  {text:"Resposta final "},
  {text:"completa."}
 ]},finishReason:"STOP"}]};
 assert.equal(extractGeminiText(payload),"Resposta final \ncompleta.");
});

test("Gemini decoding supports the Interactions API model_output shape without thought steps",()=>{
 const payload={steps:[
  {type:"thought",content:[{type:"text",text:"private reasoning"}]},
  {type:"model_output",content:[{type:"text",text:"Resultado "},{type:"text",text:"final."}]}
 ]};
 assert.equal(extractGeminiText(payload),"Resultado \nfinal.");
});

test("Gemini decoding surfaces safety blocks instead of reporting a generic empty response",()=>{
 assert.throws(()=>extractGeminiText({promptFeedback:{blockReason:"SAFETY"},candidates:[]}),/GEMINI_RESPONSE_BLOCKED:SAFETY/);
});

test("Gemini decoding rejects unsupported successful payloads",()=>{
 assert.throws(()=>extractGeminiText({candidates:[{content:{parts:[{inlineData:{mimeType:"image/png",data:"AA=="}}]}}]}),/GEMINI_RESPONSE_EMPTY_OR_UNSUPPORTED/);
});

test("OpenAI-compatible decoding handles string and multipart text content",()=>{
 assert.equal(extractOpenAICompatibleText({choices:[{message:{content:"  texto  "}}]},"groq"),"texto");
 assert.equal(extractOpenAICompatibleText({choices:[{message:{content:[
  {type:"text",text:"parte um"},
  {type:"image_url",image_url:{url:"https://example.invalid/image.png"}},
  {type:"text",text:"parte dois"}
 ]}}]},"zai"),"parte um\nparte dois");
});

test("OpenAI-compatible decoding preserves provider error messages",()=>{
 assert.throws(()=>extractOpenAICompatibleText({error:{message:"model unavailable"}},"groq"),/GROQ_RESPONSE_ERROR: model unavailable/);
});

test("Workers AI decoding reads supported response envelopes without serializing metadata",()=>{
 assert.equal(extractWorkersAiText({response:"  texto Workers  ",usage:{total_tokens:5}}),"texto Workers");
 assert.equal(extractWorkersAiText({result:{response:"resultado"}}),"resultado");
 assert.equal(extractWorkersAiText({response:{label:"positive",score:0.98}}),JSON.stringify({label:"positive",score:0.98}));
});

test("provider usage normalizes Gemini generateContent and Interactions token fields",()=>{
 assert.deepEqual(normalizeProviderUsage("gemini",{usageMetadata:{promptTokenCount:12,candidatesTokenCount:8,totalTokenCount:20}}),{
  input_tokens:12,output_tokens:8,total_tokens:20,usage_reported:true
 });
 assert.deepEqual(normalizeProviderUsage("gemini",{usage:{total_input_tokens:9,total_output_tokens:6,total_tokens:15}}),{
  input_tokens:9,output_tokens:6,total_tokens:15,usage_reported:true
 });
});

test("Gemini decoding retains available user-facing text when output is token-limited",()=>{
 const payload={candidates:[{content:{parts:[{text:"resposta parcial"}]},finishReason:"MAX_TOKENS"}]};
 assert.equal(extractGeminiText(payload),"resposta parcial");
});

test("Gemini Interactions usage envelope is accepted when usageMetadata is absent",()=>{
 assert.deepEqual(normalizeProviderUsage("gemini",{usage:{input_tokens:3,output_tokens:4,total_tokens:7}}),{
  input_tokens:3,output_tokens:4,total_tokens:7,usage_reported:true
 });
});

test("OpenRouter usage is normalized through the OpenAI-compatible usage shape",()=>{
 const usage=normalizeProviderUsage("openrouter",{usage:{prompt_tokens:12,completion_tokens:8,total_tokens:20}});
 assert.deepEqual(usage,{input_tokens:12,output_tokens:8,total_tokens:20,usage_reported:true});
});
