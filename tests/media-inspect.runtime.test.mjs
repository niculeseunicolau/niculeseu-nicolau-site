import test from "node:test";
import assert from "node:assert/strict";
import { inspectLinkedMedia } from "../worker/media-inspect.js";

const FIVE_MB = 5 * 1024 * 1024;
function jpegBytes(width,height){
 return new Uint8Array([
  0xff,0xd8,0xff,0xc0,0x00,0x11,0x08,
  (height>>8)&255,height&255,(width>>8)&255,width&255,0x03,
  0x01,0x11,0x00,0x02,0x11,0x00,0x03,0x11,0x00,0xff,0xd9
 ]);
}
function pngBytes(width,height){
 const bytes=new Uint8Array(24),view=new DataView(bytes.buffer);
 bytes.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
 view.setUint32(16,width,false);view.setUint32(20,height,false);
 return bytes;
}

function fixture({ asset, children = [], imageBytes = jpegBytes(1920,1080) } = {}) {
 let requestBody = null;
 let calls = 0;
 const DB = {
  prepare(sql) {
   let params = [];
   return {
    bind(...values) { params = values; return this; },
    async first() {
     if (sql.includes("JOIN media_task_links")) return asset;
     if (sql.includes("SELECT circuit_open_until")) return null;
     return null;
    },
    async all() {
     if (sql.includes("FROM media_library_assets WHERE parent_asset_id")) return { results: children };
     return { results: [] };
    },
    async run() { return { meta: { changes: 1 } }; }
   };
  }
 };
 const env = {
  DB,
  ZAI_API_KEY: "unit-test-only",
  ZAI_FREE_QUOTA_CONFIRMED: "true",
  ZAI_BILLING_MODE: "free",
  ZAI_PAID_OVERAGE_DISABLED: "true",
  ZAI_MODEL_GLM_46V_FLASH_FREE_CONFIRMED: "true",
  ZAI_FREE_TIER_DATA_POLICY_ACCEPTED: "false",
  MEDIA_BUCKET: {
   async get(key) {
    const child = children.find(item => item.object_key === key);
    if (!child && key !== asset?.object_key) return null;
    const bytes = child ? imageBytes : imageBytes;
    return { async arrayBuffer() { return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); } };
   }
  }
 };
 return { env, getRequestBody: () => requestBody, getCalls: () => calls, setRequestBody: value => { requestBody = value; }, increment: () => { calls++; } };
}

function mediaAsset(overrides = {}) {
 return {
  id: "asset-1", kind: "image", object_key: "library/image/original/source.webp",
  content_type: "image/webp", original_filename: "source.webp", size_bytes: 8 * 1024 * 1024,
  metadata_json: JSON.stringify({ image_dimensions: { width: 1200, height: 900 } }), ...overrides
 };
}

test("vision analysis uses a private JPEG derivative when the original format is unsupported", async () => {
 const asset = mediaAsset();
 const child = {
  id: "asset-derived", kind: "image", object_key: "library/image/derived/source.jpg",
  content_type: "image/jpeg", original_filename: "source_analise.jpg", size_bytes: FIVE_MB - 1, metadata_json: JSON.stringify({ image_dimensions: { width: 1920, height: 1080 } })
 };
 const f = fixture({ asset, children: [child] });
 f.env.ZAI_FREE_TIER_DATA_POLICY_ACCEPTED = "true";
 const originalFetch = globalThis.fetch;
 let captured = null;
 globalThis.fetch = async (_url, init) => {
  captured = JSON.parse(init.body);
  return new Response(JSON.stringify({ choices: [{ message: { content: "Análise de teste" } }], usage: { total_tokens: 20 } }), { status: 200 });
 };
 try {
  const result = await inspectLinkedMedia(f.env, { assetId: asset.id, taskId: "task-1", objective: "Analisar imagem" });
  assert.equal(result.provider, "zai");
  assert.equal(result.model, "glm-4.6v-flash");
  assert.ok(Array.isArray(captured.messages[0].content));
  const content = captured.messages[0].content;
  assert.equal(content.filter(part => part.type === "image_url").length, 1);
  assert.ok(content.find(part => part.type === "image_url").image_url.url.startsWith("data:image/jpeg;base64,"));
  assert.equal(content.some(part => part.type === "video_url" || part.type === "file_url"), false);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("vision analysis rejects an oversized JPEG when no valid derivative exists", async () => {
 const asset = mediaAsset({ content_type: "image/jpeg", original_filename: "large.jpg", size_bytes: FIVE_MB + 1 });
 const f = fixture({ asset });
 const originalFetch = globalThis.fetch;
 let calls = 0;
 globalThis.fetch = async () => { calls++; return new Response("unexpected", { status: 200 }); };
 try {
  await assert.rejects(
   () => inspectLinkedMedia(f.env, { assetId: asset.id, taskId: "task-1" }),
   /MEDIA_IMAGE_EXCEEDS_GLM_LIMIT/
  );
  assert.equal(calls, 0);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("vision analysis does not send WebP without a normalized JPEG or PNG derivative", async () => {
 const asset = mediaAsset();
 const f = fixture({ asset });
 const originalFetch = globalThis.fetch;
 let calls = 0;
 globalThis.fetch = async () => { calls++; return new Response("unexpected", { status: 200 }); };
 try {
  await assert.rejects(
   () => inspectLinkedMedia(f.env, { assetId: asset.id, taskId: "task-1" }),
   /MEDIA_IMAGE_FORMAT_REQUIRES_JPEG_OR_PNG_DERIVATIVE/
  );
  assert.equal(calls, 0);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("private vision analysis is blocked before any provider call until Z.AI data policy is accepted", async () => {
 const asset = mediaAsset({
  content_type: "image/jpeg", original_filename: "private.jpg",
  object_key: "library/image/private.jpg", size_bytes: 1024 * 1024
 });
 const f = fixture({ asset });
 f.env.ZAI_FREE_TIER_DATA_POLICY_ACCEPTED = "false";
 const originalFetch = globalThis.fetch;
 let calls = 0;
 globalThis.fetch = async () => { calls++; return new Response("unexpected", { status: 200 }); };
 try {
  await assert.rejects(
   () => inspectLinkedMedia(f.env, { assetId: asset.id, taskId: "task-1", objective: "Analisar ficheiro privado" }),
   /MEDIA_CAPABILITY_BLOCKED:vision:data_policy_accepted/
  );
  assert.equal(calls, 0);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("audio assets are preserved but never sent to the unpaid vision endpoint", async () => {
 const asset = mediaAsset({
  kind: "audio", content_type: "audio/mpeg", original_filename: "voice.mp3",
  object_key: "library/audio/voice.mp3", size_bytes: 1024
 });
 const f = fixture({ asset });
 const originalFetch = globalThis.fetch;
 let calls = 0;
 globalThis.fetch = async () => { calls++; return new Response("unexpected", { status: 200 }); };
 try {
  await assert.rejects(
   () => inspectLinkedMedia(f.env, { assetId: asset.id, taskId: "task-1" }),
   /MEDIA_AUDIO_TRANSCRIPTION_PROVIDER_NOT_ENABLED/
  );
  assert.equal(calls, 0);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("audio transcription uses Gemini 3.5 Flash-Lite only when every free-tier guard is active", async () => {
 const audioBytes = new Uint8Array([73,68,51,4,0,0,0,0,0,0,1]);
 const asset = mediaAsset({
  kind: "audio", content_type: "audio/mpeg", original_filename: "voice.mp3",
  object_key: "library/audio/voice.mp3", size_bytes: audioBytes.length
 });
 const f = fixture({ asset, imageBytes: audioBytes });
 f.env.B2_FETCH = async () => new Response(audioBytes, { status: 200, headers: { "content-length": String(audioBytes.length) } });
 Object.assign(f.env, {
  GEMINI_API_KEY: "unit-test-only",
  GEMINI_FREE_QUOTA_CONFIRMED: "true",
  GEMINI_BILLING_MODE: "free",
  GEMINI_PAID_OVERAGE_DISABLED: "true",
  GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED: "true",
  GEMINI_MODEL_GEMINI_35_FLASH_LITE_FREE_CONFIRMED: "true",
  GEMINI_TRANSCRIPTION_FREE_QUOTA_CONFIRMED: "true",
  MEDIA_STORAGE_PROVIDER: "backblaze_b2",
  B2_S3_ENDPOINT: "https://s3.eu-central-003.backblazeb2.com",
  B2_REGION: "eu-central-003", B2_BUCKET_NAME: "pechoty2",
  B2_KEY_ID: "test-id", B2_APPLICATION_KEY: "test-secret"
 });
 const originalFetch = globalThis.fetch;
 let requestUrl = "", captured = null;
 globalThis.fetch = async (url, init) => {
  requestUrl = String(url);
  captured = JSON.parse(init.body);
  return new Response(JSON.stringify({
   candidates: [{ content: { parts: [{ text: "Olá. Esta é a transcrição de teste." }] } }],
   usageMetadata: { promptTokenCount: 18, candidatesTokenCount: 9 }
  }), { status: 200 });
 };
 try {
  const result = await inspectLinkedMedia(f.env, { assetId: asset.id, taskId: "task-1", objective: "Transcrição fiel" });
  assert.match(requestUrl, /models\/gemini-3\.5-flash-lite:generateContent/);
  assert.equal(result.provider, "gemini");
  assert.equal(result.model, "gemini-3.5-flash-lite");
  assert.equal(result.transcription, "Olá. Esta é a transcrição de teste.");
  const audioPart = captured.contents[0].parts.find(part => part.inline_data);
  assert.equal(audioPart.inline_data.mime_type, "audio/mpeg");
  assert.equal(audioPart.inline_data.data, btoa(String.fromCharCode(...audioBytes)));
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("audio larger than the free inline limit is rejected before provider inference", async () => {
 const asset = mediaAsset({
  kind: "audio", content_type: "audio/mpeg", original_filename: "long.mp3",
  object_key: "library/audio/long.mp3", size_bytes: 14 * 1024 * 1024 + 1
 });
 const f = fixture({ asset });
 Object.assign(f.env, {
  GEMINI_API_KEY: "unit-test-only", GEMINI_FREE_QUOTA_CONFIRMED: "true", GEMINI_BILLING_MODE: "free",
  GEMINI_PAID_OVERAGE_DISABLED: "true", GEMINI_FREE_TIER_DATA_POLICY_ACCEPTED: "true",
  GEMINI_MODEL_GEMINI_35_FLASH_LITE_FREE_CONFIRMED: "true", GEMINI_TRANSCRIPTION_FREE_QUOTA_CONFIRMED: "true",
  MEDIA_STORAGE_PROVIDER: "backblaze_b2", B2_S3_ENDPOINT: "https://s3.eu-central-003.backblazeb2.com",
  B2_REGION: "eu-central-003", B2_BUCKET_NAME: "pechoty2", B2_KEY_ID: "test-id", B2_APPLICATION_KEY: "test-secret"
 });
 const originalFetch = globalThis.fetch;
 let calls = 0;
 globalThis.fetch = async () => { calls++; return new Response("unexpected", { status: 200 }); };
 try {
  await assert.rejects(() => inspectLinkedMedia(f.env, { assetId: asset.id, taskId: "task-1" }), /MEDIA_AUDIO_EXCEEDS_GEMINI_INLINE_LIMIT/);
  assert.equal(calls, 0);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("GLM-4.6V receives video by signed URL and not base64", async () => {
 const asset = mediaAsset({
  kind: "video", content_type: "video/mp4", original_filename: "clip.mp4",
  object_key: "library/video/clip.mp4", size_bytes: 100 * 1024 * 1024
 });
 const f = fixture({ asset });
 f.env.ZAI_FREE_TIER_DATA_POLICY_ACCEPTED = "true";
 Object.assign(f.env, {
  CF_ACCOUNT_ID: "account-id", R2_BUCKET_NAME: "bucket",
  R2_ACCESS_KEY_ID: "access-id", R2_SECRET_ACCESS_KEY: "secret-key"
 });
 const originalFetch = globalThis.fetch;
 let captured = null;
 globalThis.fetch = async (_url, init) => {
  captured = JSON.parse(init.body);
  return new Response(JSON.stringify({ choices: [{ message: { content: "Vídeo analisado" } }] }), { status: 200 });
 };
 try {
  const result = await inspectLinkedMedia(f.env, { assetId: asset.id, taskId: "task-1", objective: "Analisar vídeo" });
  assert.equal(result.provider, "zai");
  const content = captured.messages[0].content;
  assert.equal(content.filter(part => part.type === "video_url").length, 1);
  assert.match(content.find(part => part.type === "video_url").video_url.url, /^https:\/\/bucket\.account-id\.r2\.cloudflarestorage\.com\//);
  assert.equal(content.some(part => part.type === "image_url" || part.type === "file_url"), false);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("GLM-4.6V receives PDFs by signed file URL and does not mix media part types", async () => {
 const asset = mediaAsset({
  kind: "document", content_type: "application/pdf", original_filename: "brief.pdf",
  object_key: "library/document/brief.pdf", size_bytes: 1024 * 1024
 });
 const f = fixture({ asset });
 f.env.ZAI_FREE_TIER_DATA_POLICY_ACCEPTED = "true";
 Object.assign(f.env, {
  CF_ACCOUNT_ID: "account-id", R2_BUCKET_NAME: "bucket",
  R2_ACCESS_KEY_ID: "access-id", R2_SECRET_ACCESS_KEY: "secret-key"
 });
 const originalFetch = globalThis.fetch;
 let captured = null;
 globalThis.fetch = async (_url, init) => {
  captured = JSON.parse(init.body);
  return new Response(JSON.stringify({ choices: [{ message: { content: "PDF analisado" } }] }), { status: 200 });
 };
 try {
  await inspectLinkedMedia(f.env, { assetId: asset.id, taskId: "task-1", objective: "Analisar PDF" });
  const content = captured.messages[0].content;
  assert.equal(content.filter(part => part.type === "file_url").length, 1);
  assert.equal(content.some(part => part.type === "image_url" || part.type === "video_url"), false);
  assert.match(content.find(part => part.type === "file_url").file_url.url, /^https:\/\//);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("video above the documented size boundary is rejected before provider inference", async () => {
 const asset = mediaAsset({
  kind: "video", content_type: "video/mp4", original_filename: "large.mp4",
  object_key: "library/video/large.mp4", size_bytes: 200 * 1024 * 1024 + 1
 });
 const f = fixture({ asset });
 const originalFetch = globalThis.fetch;
 let calls = 0;
 globalThis.fetch = async () => { calls++; return new Response("unexpected", { status: 200 }); };
 try {
  await assert.rejects(
   () => inspectLinkedMedia(f.env, { assetId: asset.id, taskId: "task-1" }),
   /MEDIA_VIDEO_EXCEEDS_GLM_LIMIT/
  );
  assert.equal(calls, 0);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("actual stored dimensions are sufficient when browser metadata is absent", async () => {
 const asset = mediaAsset({
  content_type: "image/jpeg", original_filename: "source.jpg", object_key: "library/image/source.jpg",
  size_bytes: 1024, metadata_json: "{}"
 });
 const f = fixture({ asset, imageBytes: jpegBytes(1920,1080) });
 f.env.ZAI_FREE_TIER_DATA_POLICY_ACCEPTED = "true";
 const originalFetch = globalThis.fetch;
 let calls = 0;
 globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({choices:[{message:{content:"Imagem analisada"}}]}),{status:200}); };
 try {
  const result=await inspectLinkedMedia(f.env,{assetId:asset.id,taskId:"task-1"});
  assert.equal(result.analysis,"Imagem analisada");
  assert.equal(calls,1);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("metadata cannot hide an oversized JPEG stored in R2", async () => {
 const asset = mediaAsset({
  content_type: "image/jpeg", original_filename: "source.jpg", object_key: "library/image/source.jpg",
  size_bytes: 1024, metadata_json: JSON.stringify({image_dimensions:{width:1920,height:1080}})
 });
 const f = fixture({ asset, imageBytes: jpegBytes(6001,1080) });
 const originalFetch = globalThis.fetch;
 let calls = 0;
 globalThis.fetch = async () => { calls++; return new Response("unexpected",{status:200}); };
 try {
  await assert.rejects(
   () => inspectLinkedMedia(f.env,{assetId:asset.id,taskId:"task-1"}),
   /MEDIA_IMAGE_DIMENSIONS_EXCEED_GLM_LIMIT/
  );
  assert.equal(calls,0);
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("metadata cannot hide an oversized PNG derivative stored in R2", async () => {
 const asset = mediaAsset({ content_type: "image/webp" });
 const child = {
  id:"asset-derived",kind:"image",object_key:"library/image/derived/source.png",
  content_type:"image/png",original_filename:"source_analise.png",size_bytes:1024,
  metadata_json:JSON.stringify({image_dimensions:{width:1920,height:1080}})
 };
 const f=fixture({asset,children:[child],imageBytes:pngBytes(1920,6001)});
 const originalFetch=globalThis.fetch;
 let calls=0;
 globalThis.fetch=async()=>{calls++;return new Response("unexpected",{status:200});};
 try{
  await assert.rejects(
   ()=>inspectLinkedMedia(f.env,{assetId:asset.id,taskId:"task-1"}),
   /MEDIA_IMAGE_DIMENSIONS_EXCEED_GLM_LIMIT/
  );
  assert.equal(calls,0);
 }finally{
  globalThis.fetch=originalFetch;
 }
});

test("PNG dimensions require a valid 13-byte IHDR header", async () => {
 const asset=mediaAsset({content_type:"image/png",original_filename:"broken.png",object_key:"library/image/broken.png",size_bytes:1024,metadata_json:JSON.stringify({image_dimensions:{width:1920,height:1080}})});
 const bytes=pngBytes(1920,1080);
 bytes[11]=12;
 const f=fixture({asset,imageBytes:bytes});
 const originalFetch=globalThis.fetch;
 let calls=0;
 globalThis.fetch=async()=>{calls++;return new Response("unexpected",{status:200});};
 try{
  await assert.rejects(
   ()=>inspectLinkedMedia(f.env,{assetId:asset.id,taskId:"task-1"}),
   /MEDIA_IMAGE_DIMENSIONS_UNVERIFIED/
  );
  assert.equal(calls,0);
 }finally{
  globalThis.fetch=originalFetch;
 }
});

test("malformed or truncated JPEG bytes are rejected even when metadata claims valid dimensions", async () => {
 const asset=mediaAsset({
  content_type:"image/jpeg",original_filename:"broken.jpg",object_key:"library/image/broken.jpg",
  size_bytes:1024,metadata_json:JSON.stringify({image_dimensions:{width:1920,height:1080}})
 });
 const f=fixture({asset,imageBytes:new Uint8Array([0xff,0xd8,0xff,0xc0,0x00,0x03])});
 const originalFetch=globalThis.fetch;
 let calls=0;
 globalThis.fetch=async()=>{calls++;return new Response("unexpected",{status:200});};
 try{
  await assert.rejects(
   ()=>inspectLinkedMedia(f.env,{assetId:asset.id,taskId:"task-1"}),
   /MEDIA_IMAGE_DIMENSIONS_UNVERIFIED/
  );
  assert.equal(calls,0);
 }finally{
  globalThis.fetch=originalFetch;
 }
});

test("GLM-4.6V receives DOCX and XLSX through file_url without mixing media blocks", async () => {
 const originalFetch=globalThis.fetch;let captured=null;
 globalThis.fetch=async (_url,init)=>{captured=JSON.parse(init.body);return new Response(JSON.stringify({choices:[{message:{content:"Documento analisado"}}]}),{status:200});};
 try{
  for(const [contentType,filename] of [
   ["application/vnd.openxmlformats-officedocument.wordprocessingml.document","brief.docx"],
   ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","data.xlsx"]
  ]){
   const asset=mediaAsset({kind:"document",content_type:contentType,original_filename:filename,object_key:"library/document/"+filename,size_bytes:1024});
   const f=fixture({asset});
   f.env.ZAI_FREE_TIER_DATA_POLICY_ACCEPTED = "true";
   Object.assign(f.env,{CF_ACCOUNT_ID:"account-id",R2_BUCKET_NAME:"bucket",R2_ACCESS_KEY_ID:"access-id",R2_SECRET_ACCESS_KEY:"secret-key"});
   await inspectLinkedMedia(f.env,{assetId:asset.id,taskId:"task-1",objective:"Analisar documento"});
   const content=captured.messages[0].content;
   assert.equal(content.filter(part=>part.type==="file_url").length,1);
   assert.match(content.find(part=>part.type==="file_url").file_url.url,/^https:\/\//);
   assert.equal(content.some(part=>part.type==="image_url"||part.type==="video_url"),false);
  }
 }finally{globalThis.fetch=originalFetch}
});


test("B2-backed image inspection reads bytes from Backblaze instead of requiring an R2 binding", async () => {
 const asset = mediaAsset({ content_type: "image/jpeg", original_filename: "source.jpg", size_bytes: 1024 });
 const f = fixture({ asset, imageBytes: jpegBytes(1920, 1080) });
 f.env.ZAI_FREE_TIER_DATA_POLICY_ACCEPTED = "true";
 delete f.env.MEDIA_BUCKET;
 Object.assign(f.env, {
  B2_S3_ENDPOINT: "https://s3.eu-central-003.backblazeb2.com",
  B2_REGION: "eu-central-003",
  B2_BUCKET_NAME: "pechoty2",
  B2_KEY_ID: "test-key-id",
  B2_APPLICATION_KEY: "test-application-key"
 });
 const originalFetch = globalThis.fetch;
 let providerPayload = null;
 globalThis.fetch = async (url, init) => {
  if (new URL(url).hostname === "s3.eu-central-003.backblazeb2.com") {
   assert.equal(init.method, "GET");
   assert.match(new Headers(init.headers).get("authorization") || "", /^AWS4-HMAC-SHA256/);
   return new Response(jpegBytes(1920, 1080), { status: 200, headers: { "content-type": "image/jpeg" } });
  }
  providerPayload = JSON.parse(init.body);
  return new Response(JSON.stringify({ choices: [{ message: { content: "Imagem analisada via B2" } }] }), { status: 200 });
 };
 try {
  const result = await inspectLinkedMedia(f.env, { assetId: asset.id, taskId: "task-1", objective: "Analisar imagem" });
  assert.equal(result.analysis, "Imagem analisada via B2");
  assert.ok(providerPayload.messages[0].content.find(part => part.type === "image_url").image_url.url.startsWith("data:image/jpeg;base64,"));
 } finally {
  globalThis.fetch = originalFetch;
 }
});

test("B2-backed video and PDF inspection use short-lived signed GET URLs", async () => {
 const f = fixture({ asset: mediaAsset({
  kind: "video", content_type: "video/mp4", original_filename: "clip.mp4",
  object_key: "library/video/clip.mp4", size_bytes: 1024
 }) });
 f.env.ZAI_FREE_TIER_DATA_POLICY_ACCEPTED = "true";
 delete f.env.MEDIA_BUCKET;
 Object.assign(f.env, {
  B2_S3_ENDPOINT: "https://s3.eu-central-003.backblazeb2.com",
  B2_REGION: "eu-central-003",
  B2_BUCKET_NAME: "pechoty2",
  B2_KEY_ID: "test-key-id",
  B2_APPLICATION_KEY: "test-application-key"
 });
 const originalFetch = globalThis.fetch;
 let providerPayload = null;
 globalThis.fetch = async (_url, init) => {
  providerPayload = JSON.parse(init.body);
  return new Response(JSON.stringify({ choices: [{ message: { content: "Vídeo analisado via B2" } }] }), { status: 200 });
 };
 try {
  await inspectLinkedMedia(f.env, { assetId: "asset-1", taskId: "task-1", objective: "Analisar vídeo" });
  const videoUrl = new URL(providerPayload.messages[0].content.find(part => part.type === "video_url").video_url.url);
  assert.equal(videoUrl.hostname, "s3.eu-central-003.backblazeb2.com");
  assert.equal(videoUrl.pathname, "/pechoty2/library/video/clip.mp4");
  assert.ok(videoUrl.searchParams.has("X-Amz-Signature"));


 const pdfFixture = fixture({ asset: mediaAsset({
  kind: "document", content_type: "application/pdf", original_filename: "brief.pdf",
  object_key: "library/document/brief.pdf", size_bytes: 2048
 }) });
 pdfFixture.env.ZAI_FREE_TIER_DATA_POLICY_ACCEPTED = "true";
 delete pdfFixture.env.MEDIA_BUCKET;
 Object.assign(pdfFixture.env, {
  B2_S3_ENDPOINT: "https://s3.eu-central-003.backblazeb2.com",
  B2_REGION: "eu-central-003",
  B2_BUCKET_NAME: "pechoty2",
  B2_KEY_ID: "test-key-id",
  B2_APPLICATION_KEY: "test-application-key"
 });
 providerPayload = null;
 await inspectLinkedMedia(pdfFixture.env, { assetId: "asset-1", taskId: "task-1", objective: "Analisar PDF" });
 const pdfUrl = new URL(providerPayload.messages[0].content.find(part => part.type === "file_url").file_url.url);
 assert.equal(pdfUrl.hostname, "s3.eu-central-003.backblazeb2.com");
 assert.equal(pdfUrl.pathname, "/pechoty2/library/document/brief.pdf");
 assert.ok(pdfUrl.searchParams.has("X-Amz-Signature"));
 } finally {
  globalThis.fetch = originalFetch;
 }
});
