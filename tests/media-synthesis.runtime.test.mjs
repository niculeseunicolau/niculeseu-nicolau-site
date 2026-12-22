import test from "node:test";
import assert from "node:assert/strict";
import { synthesizeAudioForTask } from "../worker/media-synthesis.js";

function wavBytes() {
 const bytes = new Uint8Array(44);
 bytes.set([82,73,70,70,36,0,0,0,87,65,86,69,102,109,116,32,16,0,0,0,1,0,1,0,64,31,0,0,128,62,0,0,2,0,16,0,100,97,116,97,0,0,0,0]);
 return bytes;
}

function makeEnv() {
 const audio = wavBytes();
 const writes = [];
 const queries = [];
 const env = {
  GEMINI_API_KEY: "unit-test-only",
  GEMINI_FREE_QUOTA_CONFIRMED: "true",
  GEMINI_BILLING_MODE: "free",
  GEMINI_PAID_OVERAGE_DISABLED: "true",
  GEMINI_TTS_FREE_QUOTA_CONFIRMED: "true",
  GEMINI_TTS_BILLING_MODE: "free",
  GEMINI_TTS_PAID_OVERAGE_DISABLED: "true",
  GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED: "true",
  GEMINI_MODEL_GEMINI_38_FLASH_LITE_TTS_FREE_CONFIRMED: "true",
  MEDIA_STORAGE_PROVIDER: "backblaze_b2",
  B2_STORAGE_USAGE_VERIFIED: "true",
  B2_OTHER_BUCKETS_BYTES: "0",
  B2_S3_ENDPOINT: "https://s3.eu-central-003.backblazeb2.com",
  B2_REGION: "eu-central-003", B2_BUCKET_NAME: "pechoty2",
  B2_KEY_ID: "test-id", B2_APPLICATION_KEY: "test-secret",
  B2_FETCH: async (url, init) => {
   if (init.method === "GET" && new URL(url).searchParams.has("versions")) {
    return new Response("<ListVersionsResult><IsTruncated>false</IsTruncated></ListVersionsResult>", { status: 200 });
   }
   if (init.method === "PUT") writes.push({ url: String(url), method: init.method, body: new Uint8Array(init.body || new Uint8Array()), headers: init.headers });
   return new Response("", { status: 200, headers: { etag: '"test-etag"' } });
  },
  DB: {
   prepare(sql) {
    return {
     async first() {
      queries.push({ sql, args: [] });
      if (sql.includes("AS stored_bytes")) return { stored_bytes: 0 };
      return null;
     },
     bind(...args) {
      return {
       async first() {
        queries.push({ sql, args });
        if (sql.includes("FROM media_task_links")) return { id: "source-asset", owner_id: "owner-1", original_filename: "brief.txt" };
        if (sql.includes("AS stored_bytes")) return { stored_bytes: 0 };
        return null;
       },
       async run() { queries.push({ sql, args }); return { meta: { changes: 1 } }; }
      };
     }
    };
   }
  }
 };
 return { env, writes, queries, audio };
}

test("Gemini Flash-Lite TTS creates a private WAV asset from a task-linked source", async () => {
 const f = makeEnv();
 const originalFetch = globalThis.fetch;
 let requestUrl = "", request = null;
 globalThis.fetch = async (url, init) => {
  requestUrl = String(url);
  request = { headers: init.headers, body: JSON.parse(init.body) };
  return new Response(JSON.stringify({
   steps: [{ type: "model_output", content: [{ type: "audio", data: btoa(String.fromCharCode(...f.audio)) }] }]
  }), { status: 200 });
 };
 try {
  const result = await synthesizeAudioForTask(f.env, {
   taskId: "11111111-1111-4111-8111-111111111111",
   text: "Esta é uma locução de teste para a Pechoty.",
   voice: "Kore", style: "Tom natural e caloroso", language: "Português de Angola"
  });
  assert.equal(requestUrl, "https://generativelanguage.googleapis.com/v1beta/interactions");
  assert.equal(request.headers["x-goog-api-key"], "unit-test-only");
  assert.equal(request.body.model, "gemini-3.8-flash-lite-tts");
  assert.equal(request.body.response_format.type, "audio");
  assert.equal(request.body.response_format.mime_type, "audio/wav");
  assert.equal(request.body.generation_config.speech_config[0].voice, "Kore");
  assert.equal(request.body.input[0].content[0].text, "Esta é uma locução de teste para a Pechoty.");
  assert.equal(result.provider, "gemini");
  assert.equal(result.model, "gemini-3.8-flash-lite-tts");
  assert.equal(result.content_type, "audio/wav");
  assert.equal(result.storage, "private_media_library");
  assert.equal(f.writes.length, 1);
  assert.match(f.writes[0].url, /library\/audio\//);
  assert.equal(f.writes[0].method, "PUT");
  assert.equal(f.queries.some(item => item.sql.includes("INSERT INTO media_library_assets")), true);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("TTS paid-overage gate blocks before any provider request", async () => {
 const f = makeEnv();
 f.env.GEMINI_TTS_PAID_OVERAGE_DISABLED = "false";
 const originalFetch = globalThis.fetch;
 let calls = 0;
 globalThis.fetch = async () => { calls++; return new Response("unexpected", { status: 200 }); };
 try {
  await assert.rejects(() => synthesizeAudioForTask(f.env, {
   taskId: "11111111-1111-4111-8111-111111111111", text: "Texto para locução de teste."
  }), /MEDIA_AUDIO_SYNTHESIS_PROVIDER_NOT_ENABLED/);
  assert.equal(calls, 0);
  assert.equal(f.writes.length, 0);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("TTS storage-usage guard blocks before consuming provider quota", async () => {
 const f = makeEnv();
 f.env.B2_STORAGE_USAGE_VERIFIED = "false";
 const originalFetch = globalThis.fetch;
 let calls = 0;
 globalThis.fetch = async () => { calls++; return new Response("unexpected", { status: 200 }); };
 try {
  await assert.rejects(() => synthesizeAudioForTask(f.env, {
   taskId: "11111111-1111-4111-8111-111111111111", text: "Texto para locução de teste."
  }), /MEDIA_AUDIO_SYNTHESIS_PROVIDER_NOT_ENABLED/);
  assert.equal(calls, 0);
  assert.equal(f.writes.length, 0);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("TTS version-inventory preflight blocks before Gemini when B2 listing fails", async () => {
 const f = makeEnv();
 let providerCalls = 0;
 f.env.B2_FETCH = async () => { throw new Error("B2 ListObjectVersions unavailable"); };
 const originalFetch = globalThis.fetch;
 globalThis.fetch = async () => { providerCalls++; return new Response("unexpected", { status: 200 }); };
 try {
  await assert.rejects(() => synthesizeAudioForTask(f.env, {
   taskId: "11111111-1111-4111-8111-111111111111", text: "Texto para locução de teste."
  }), /B2_FREE_STORAGE_QUOTA_GUARD_BLOCKED/);
  assert.equal(providerCalls, 0);
  assert.equal(f.writes.length, 0);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("TTS requires a task-linked private source asset", async () => {
 const f = makeEnv();
 f.env.DB.prepare = () => ({
  bind: () => ({ async first() { return null; }, async run() { return { meta: { changes: 1 } }; } })
 });
 const originalFetch = globalThis.fetch;
 let calls = 0;
 globalThis.fetch = async () => { calls++; return new Response("unexpected", { status: 200 }); };
 try {
  await assert.rejects(() => synthesizeAudioForTask(f.env, {
   taskId: "11111111-1111-4111-8111-111111111111", text: "Texto para locução de teste."
  }), /MEDIA_AUDIO_SYNTHESIS_SOURCE_ASSET_REQUIRED/);
  assert.equal(calls, 0);
 } finally {
  globalThis.fetch = originalFetch;
 }
});
