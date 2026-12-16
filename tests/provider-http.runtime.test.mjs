import test from "node:test";
import assert from "node:assert/strict";
import { fetchWithRetry } from "../worker/provider-http.js";

test("retries transient provider responses and returns the successful response",async()=>{
 const original=globalThis.fetch;let attempts=0;
 globalThis.fetch=async()=>{attempts++;return attempts===1?new Response(JSON.stringify({error:{message:"busy"}}),{status:503,headers:{"Retry-After":"0"}}):new Response(JSON.stringify({ok:true}),{status:200})};
 try{
  const response=await fetchWithRetry("https://provider.invalid",{method:"GET"},{provider:"test",timeoutMs:1000,maxAttempts:3});
  assert.equal(response.status,200);
  assert.equal(attempts,2);
 }finally{globalThis.fetch=original}
});

test("does not retry permanent authentication failures",async()=>{
 const original=globalThis.fetch;let attempts=0;
 globalThis.fetch=async()=>{attempts++;return new Response(JSON.stringify({error:{message:"unauthorized"}}),{status:401})};
 try{
  await assert.rejects(()=>fetchWithRetry("https://provider.invalid",{method:"GET"},{provider:"test",timeoutMs:1000,maxAttempts:3}),error=>error.status===401);
  assert.equal(attempts,1);
 }finally{globalThis.fetch=original}
});

test("bounds retry count for repeated rate-limit responses",async()=>{
 const original=globalThis.fetch;let attempts=0;
 globalThis.fetch=async()=>{attempts++;return new Response("rate limited",{status:429,headers:{"Retry-After":"0"}})};
 try{
  await assert.rejects(()=>fetchWithRetry("https://provider.invalid",{method:"GET"},{provider:"test",timeoutMs:1000,maxAttempts:2}),error=>error.status===429);
  assert.equal(attempts,2);
 }finally{globalThis.fetch=original}
});

test("does not retry ambiguous provider POST failures after a 503 response",async()=>{
 const original=globalThis.fetch;let attempts=0;
 globalThis.fetch=async()=>{attempts++;return new Response("upstream unavailable",{status:503,headers:{"Retry-After":"0"}})};
 try{
  await assert.rejects(()=>fetchWithRetry("https://provider.invalid",{method:"POST",body:"{}"},{provider:"test",timeoutMs:1000,maxAttempts:3}),error=>error.status===503);
  assert.equal(attempts,1);
 }finally{globalThis.fetch=original}
});

test("does not retry ambiguous provider POST network failures",async()=>{
 const original=globalThis.fetch;let attempts=0;
 globalThis.fetch=async()=>{attempts++;throw new TypeError("connection reset after send")};
 try{
  await assert.rejects(()=>fetchWithRetry("https://provider.invalid",{method:"POST",body:"{}"},{provider:"test",timeoutMs:1000,maxAttempts:3}),error=>error.code==="PROVIDER_TRANSPORT_AMBIGUOUS");
  assert.equal(attempts,1);
 }finally{globalThis.fetch=original}
});

test("retries explicit provider POST rate-limit rejection with Retry-After",async()=>{
 const original=globalThis.fetch;let attempts=0;
 globalThis.fetch=async()=>{attempts++;return attempts===1?new Response("rate limited",{status:429,headers:{"Retry-After":"0"}}):new Response("ok",{status:200})};
 try{
  const response=await fetchWithRetry("https://provider.invalid",{method:"POST",body:"{}"},{provider:"test",timeoutMs:1000,maxAttempts:3});
  assert.equal(response.status,200);
  assert.equal(attempts,2);
 }finally{globalThis.fetch=original}
});

test("retries idempotent GET requests after a network failure",async()=>{
 const original=globalThis.fetch;let attempts=0;
 globalThis.fetch=async()=>{attempts++;if(attempts===1)throw new TypeError("network reset");return new Response("ok",{status:200})};
 try{
  const response=await fetchWithRetry("https://provider.invalid",{method:"GET"},{provider:"test",timeoutMs:1000,maxAttempts:2});
  assert.equal(response.status,200);
  assert.equal(attempts,2);
 }finally{globalThis.fetch=original}
});
