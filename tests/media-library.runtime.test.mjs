import test from "node:test";
import assert from "node:assert/strict";
import { handleMediaLibraryRequest, classifyMediaStorageFailure, expireStaleMediaUploads } from "../worker/media-library.js";

const json=(data,status=200)=>new Response(JSON.stringify(data),{status});
const url=path=>new URL("https://unit.test"+path);
function db(){return {prepare(sql){return {bind(){return this},async first(){return null},async all(){return {results:[]}},async run(){return {meta:{changes:1}}}}}}}
const base={env:{DB:db()},request:new Request("https://unit.test/api/admin/media-library/assets"),url:url("/api/admin/media-library/assets"),json,logSecurity:async()=>{},enqueueTask:async()=>({queued:true,task_id:"task-id"})};

test("unregistered routes are left to the main router",async()=>{
 const result=await handleMediaLibraryRequest({...base,url:url("/api/admin/media-library/unknown"),request:new Request("https://unit.test/api/admin/media-library/unknown"),session:{role:"founder",actor_id:"founder-1"}});
 assert.equal(result,null);
});
test("library requires a founder session",async()=>{
 const response=await handleMediaLibraryRequest({...base,session:null});
 assert.equal(response.status,403);
 assert.equal((await response.json()).error,"FOUNDER_SESSION_REQUIRED");
});
test("operator cannot upload or inspect founder media",async()=>{
 const response=await handleMediaLibraryRequest({...base,session:{role:"operator",actor_id:"operator-1"},url:url("/api/admin/media-library/uploads"),request:new Request("https://unit.test/api/admin/media-library/uploads",{method:"POST"})});
 assert.equal(response.status,403);
});
test("upload fails closed when private R2 binding is absent",async()=>{
 const response=await handleMediaLibraryRequest({...base,session:{role:"founder",actor_id:"founder-1"},url:url("/api/admin/media-library/uploads"),request:new Request("https://unit.test/api/admin/media-library/uploads",{method:"POST",body:"{}"})});
 assert.equal(response.status,503);
 assert.equal((await response.json()).error,"MEDIA_STORAGE_NOT_CONFIGURED");
});
test("library listing remains readable before migration 0026 and exposes legacy mode",async()=>{
 const response=await handleMediaLibraryRequest({...base,session:{role:"founder",actor_id:"founder-1"}});
 assert.equal(response.status,200);
 const data=await response.json();
 assert.equal(data.migration_ready,false);
 assert.equal(data.required_migration,"0026_unified_media_library");
 assert.equal(data.storage_ready,false);
 assert.deepEqual(data.assets,[]);
});
test("library listing enables new assets only after migration 0026 exists",async()=>{
 const migratedDb={prepare(sql){return {bind(){return this},async first(){return sql.includes("sqlite_master")?{name:"media_library_assets"}:null},async all(){return {results:[{id:"asset-1",status:"stored"}]}},async run(){return {meta:{changes:1}}}}}};
 const response=await handleMediaLibraryRequest({...base,env:{DB:migratedDb},session:{role:"founder",actor_id:"founder-1"}});
 assert.equal(response.status,200);
 const data=await response.json();
 assert.equal(data.migration_ready,true);
 assert.equal(data.storage_ready,false);
 assert.equal(data.assets.length,1);
});

test("library listing reflects failed analysis task instead of stale queued metadata",async()=>{
 const asset={id:"asset-failed",kind:"image",content_type:"image/png",original_filename:"failed.png",size_bytes:1024,sha256:null,status:"stored",parent_asset_id:null,is_derived:0,metadata_json:JSON.stringify({analysis:{state:"queued",reason_label:"Análise encaminhada para a fila."}}),created_at:"2026-12-19T00:00:00.000Z",updated_at:"2026-12-19T00:01:00.000Z",analysis_status:"failed",analysis_task_status:"failed",analysis_task_error:"AGENT_DELIVERABLE_TYPE_INVALID"};
 const migratedDb={prepare(sql){return {bind(){return this},async first(){return sql.includes("sqlite_master")?{name:"media_library_assets"}:null},async all(){return sql.includes("FROM media_library_assets a")?{results:[{...asset}]}:{results:[]}},async run(){return {meta:{changes:1}}}}}};
 const response=await handleMediaLibraryRequest({...base,env:{DB:migratedDb},session:{role:"founder",actor_id:"founder-1"}});
 assert.equal(response.status,200);
 const data=await response.json();
 const metadata=JSON.parse(data.assets[0].metadata_json);
 assert.equal(metadata.analysis.state,"failed");
 assert.equal(metadata.analysis.reason,"AGENT_DELIVERABLE_TYPE_INVALID");
});

test("failed media asset can be removed without an available storage provider",async()=>{
 const calls=[],asset={id:"asset-failed",owner_id:"founder-1",kind:"image",object_key:"library/image/asset-failed/source.png",content_type:"image/png",original_filename:"failed.png",size_bytes:1024,status:"failed",upload_id:null};
 const DB={prepare(sql){let params=[];return {bind(...values){params=values;return this},async first(){return sql.includes("FROM media_library_assets WHERE id=? AND owner_id=?")?{...asset}:null},async run(){calls.push({sql,params});return {meta:{changes:1}}}}}};
 const events=[];
 const response=await handleMediaLibraryRequest({...base,env:{DB},url:url("/api/admin/media-library/assets/asset-failed"),request:new Request("https://unit.test/api/admin/media-library/assets/asset-failed",{method:"DELETE"}),session:{role:"founder",actor_id:"founder-1"},logSecurity:async(_env,event)=>events.push(event)});
 assert.equal(response.status,200);
 assert.equal((await response.json()).asset.status,"deleted");
 assert.ok(calls.some(x=>x.sql.startsWith("DELETE FROM media_library_upload_parts")));
 assert.equal(events.at(-1).type,"media.asset_deleted");
});

function startFixture() {
 const state={insertArgs:null,createdUploads:0};
 const DB={
  prepare(sql){
   let params=[];
   return {
    bind(...values){params=values;return this;},
    async first(){return null;},
    async all(){return {results:[]};},
    async run(){
     if(sql.startsWith("INSERT INTO media_library_assets"))state.insertArgs=params;
     return {meta:{changes:1}};
    }
   };
  }
 };
 const MEDIA_BUCKET={
  async createMultipartUpload(){state.createdUploads++;return {uploadId:"multipart-1"};}
 };
 return {env:{DB,MEDIA_BUCKET},state};
}
async function startUpload({body,headers:extraHeaders={}}){
 const f=startFixture();
 const response=await handleMediaLibraryRequest({
  ...base,
  env:f.env,
  session:{role:"founder",actor_id:"founder-1"},
  url:url("/api/admin/media-library/uploads"),
  request:new Request("https://unit.test/api/admin/media-library/uploads",{
   method:"POST",
   headers:{"Content-Type":"application/json","X-Request-Id":"image-request-0001",...extraHeaders},
   body:JSON.stringify(body)
  })
 });
 return {response,...f};
}

test("image upload requires dimensions before automatic vision analysis",async()=>{
 const {response,state}=await startUpload({body:{
  original_filename:"photo.jpg",content_type:"image/jpeg",size_bytes:1024
 }});
 assert.equal(response.status,422);
 assert.equal((await response.json()).error,"MEDIA_IMAGE_DIMENSIONS_REQUIRED");
 assert.equal(state.createdUploads,0);
});

test("deferred original image may be stored without decoded dimensions",async()=>{
 const {response,state}=await startUpload({body:{
  original_filename:"unsupported.avif",content_type:"image/avif",size_bytes:1024,
  defer_analysis:true
 }});
 assert.equal(response.status,201);
 assert.equal(state.createdUploads,1);
 assert.equal(JSON.parse(state.insertArgs[10]).image_dimensions,undefined);
});

test("oversized original dimensions require deferred local normalization",async()=>{
 const rejected=await startUpload({body:{
  original_filename:"large.jpg",content_type:"image/jpeg",size_bytes:1024,
  image_dimensions:{width:6001,height:2000}
 }});
 assert.equal(rejected.response.status,422);
 assert.equal((await rejected.response.json()).error,"MEDIA_IMAGE_DIMENSIONS_EXCEED_GLM_LIMIT");
 assert.equal(rejected.state.createdUploads,0);
 const deferred=await startUpload({body:{
  original_filename:"large.jpg",content_type:"image/jpeg",size_bytes:1024,
  image_dimensions:{width:6001,height:2000},defer_analysis:true
 }});
 assert.equal(deferred.response.status,201);
 assert.deepEqual(JSON.parse(deferred.state.insertArgs[10]).image_dimensions,{width:6001,height:2000});
});

test("derived image dimensions must stay inside GLM limits",async()=>{
 const {response,state}=await startUpload({body:{
  original_filename:"derived.jpg",content_type:"image/jpeg",size_bytes:1024,
  image_dimensions:{width:6001,height:2000},defer_analysis:true,
  parent_asset_id:"parent-asset",is_derived:true
 }});
 assert.equal(response.status,422);
 assert.equal((await response.json()).error,"MEDIA_IMAGE_DIMENSIONS_EXCEED_GLM_LIMIT");
 assert.equal(state.createdUploads,0);
});

test("valid image dimensions are persisted with asset metadata",async()=>{
 const {response,state}=await startUpload({body:{
  original_filename:"photo.png",content_type:"image/png",size_bytes:1024,
  image_dimensions:{width:1920,height:1080}
 }});
 assert.equal(response.status,201);
 assert.deepEqual(JSON.parse(state.insertArgs[10]).image_dimensions,{width:1920,height:1080});
});

test("Office documents larger than one megabyte use the document upload limit",async()=>{
 const {response,state}=await startUpload({body:{
  original_filename:"brief.docx",
  content_type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  size_bytes:2*1024*1024
 }});
 assert.equal(response.status,201);
 assert.equal(state.createdUploads,1);
});
test("inline text documents remain limited to one megabyte",async()=>{
 const {response}=await startUpload({body:{
  original_filename:"notes.txt",content_type:"text/plain",size_bytes:1024*1024+1
 }});
 assert.equal(response.status,422);
});

 
test("B2 403 without provider code is non-retryable and preserves the upload record",()=>{
 const result=classifyMediaStorageFailure(new Error("B2_S3_HEAD_OBJECT_FAILED:403"));
 assert.equal(result.error,"B2_ACCESS_FORBIDDEN");
 assert.equal(result.http_status,403);
 assert.equal(result.operation,"HEAD_OBJECT");
 assert.equal(result.preserve_upload_state,true);
 assert.equal(result.retryable,false);
 assert.match(result.detail,/Account\/Caps/);
});

test("B2 AccessDenied preserves provider diagnostics without assuming which permission is missing",()=>{
 const result=classifyMediaStorageFailure(new Error("B2_S3_HEAD_OBJECT_FAILED:403:AccessDenied:Access denied"));
 assert.equal(result.error,"B2_ACCESS_FORBIDDEN");
 assert.equal(result.service_code,"AccessDenied");
 assert.equal(result.service_message,"Access denied");
 assert.equal(result.preserve_upload_state,true);
 assert.equal(result.retryable,false);
});

test("B2 invalid access key is classified as an authentication failure",()=>{
 const result=classifyMediaStorageFailure(new Error("B2_S3_CREATE_MULTIPART_FAILED:403:InvalidAccessKeyId:The key is not valid"));
 assert.equal(result.error,"B2_SIGNATURE_INVALID");
 assert.equal(result.service_code,"InvalidAccessKeyId");
 assert.equal(result.operation,"CREATE_MULTIPART");
 assert.equal(result.preserve_upload_state,true);
 assert.equal(result.retryable,false);
});

test("B2 signature mismatch is classified separately from permission denial",()=>{
 const result=classifyMediaStorageFailure(new Error("B2_S3_UPLOAD_PART_FAILED:403:SignatureDoesNotMatch:The signature does not match"));
 assert.equal(result.error,"B2_SIGNATURE_INVALID");
 assert.equal(result.service_code,"SignatureDoesNotMatch");
 assert.equal(result.operation,"UPLOAD_PART");
});

test("B2 missing multipart session is not reported as resumable",()=>{
 const result=classifyMediaStorageFailure(new Error("B2_S3_UPLOAD_PART_FAILED:404:NoSuchUpload:The upload does not exist"));
 assert.equal(result.error,"B2_MULTIPART_SESSION_NOT_FOUND");
 assert.equal(result.preserve_upload_state,true);
 assert.equal(result.retryable,false);
});

test("unknown media failures preserve the original detail without inventing a fix",()=>{
 const result=classifyMediaStorageFailure(new Error("MEDIA_FINAL_SIZE_MISMATCH"));
 assert.equal(result.error,"MEDIA_UPLOAD_COMPLETION_FAILED");
 assert.match(result.detail,/MEDIA_FINAL_SIZE_MISMATCH/);
 assert.equal(result.retryable,false);
});


function fakeCleanupDb(assets, updateChanges = 1) {
  const updates = [];
  return {
    updates,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            all: async () => ({ results: assets }),
            run: async () => {
              updates.push({ sql, args });
              return { meta: { changes: updateChanges } };
            }
          };
        }
      };
    }
  };
}

const staleUploadAsset = {
  id: "asset-expired-1",
  object_key: "library/image/asset-expired-1/photo.png",
  upload_id: "multipart-1",
  upload_expires_at: "2026-12-17T10:00:00.000Z"
};

test("expired multipart uploads are aborted and marked failed without deleting audit parts", async () => {
  const database = fakeCleanupDb([staleUploadAsset]);
  const events = [];
  let aborted = null;
  const mediaBucket = {
    resumeMultipartUpload(key, uploadId) {
      return { abort: async () => { aborted = { key, uploadId }; } };
    }
  };
  const result = await expireStaleMediaUploads({ DB: database, MEDIA_MULTIPART_CLEANUP_ENABLED: "true" }, {
    mediaBucket,
    now: new Date("2026-12-17T20:00:00.000Z"),
    logEvent: async (_env, event) => events.push(event)
  });
  assert.deepEqual(aborted, { key: staleUploadAsset.object_key, uploadId: staleUploadAsset.upload_id });
  assert.equal(result.status, "ok");
  assert.equal(result.expired, 1);
  assert.equal(result.quarantined, 0);
  assert.match(database.updates[0].sql, /SET status='failed',upload_id=NULL,upload_expires_at=NULL/);
  assert.equal(database.updates.some(x => x.sql.startsWith("DELETE FROM media_library_upload_parts")), false);
  assert.equal(events[0].type, "media.upload_expired_aborted");
  assert.equal(events[0].payload.parts_retained, true);
});

test("missing multipart sessions are quarantined instead of assuming the object is absent", async () => {
  const database = fakeCleanupDb([staleUploadAsset]);
  const events = [];
  const mediaBucket = {
    resumeMultipartUpload() {
      return { abort: async () => { throw new Error("B2_S3_ABORT_MULTIPART_UPLOAD_FAILED:404:NoSuchUpload"); } };
    }
  };
  const result = await expireStaleMediaUploads({ DB: database, MEDIA_MULTIPART_CLEANUP_ENABLED: "true" }, {
    mediaBucket,
    now: new Date("2026-12-17T20:00:00.000Z"),
    logEvent: async (_env, event) => events.push(event)
  });
  assert.equal(result.quarantined, 1);
  assert.match(database.updates[0].sql, /SET status='quarantined',upload_id=NULL,upload_expires_at=NULL/);
  assert.equal(events[0].type, "media.upload_expiry_review_required");
});

test("permission failures preserve expired upload state for a later safe retry", async () => {
  const database = fakeCleanupDb([staleUploadAsset]);
  const events = [];
  const mediaBucket = {
    resumeMultipartUpload() {
      return { abort: async () => { throw new Error("B2_S3_ABORT_MULTIPART_UPLOAD_FAILED:403:AccessDenied"); } };
    }
  };
  const result = await expireStaleMediaUploads({ DB: database, MEDIA_MULTIPART_CLEANUP_ENABLED: "true" }, {
    mediaBucket,
    now: new Date("2026-12-17T20:00:00.000Z"),
    logEvent: async (_env, event) => events.push(event)
  });
  assert.equal(result.status, "partial");
  assert.equal(result.errors.length, 1);
  assert.equal(database.updates.length, 0);
  assert.equal(events[0].type, "media.upload_expiry_cleanup_failed");
});

test("no stale uploads is a clean no-op", async () => {
  const database = fakeCleanupDb([]);
  const result = await expireStaleMediaUploads({ DB: database, MEDIA_MULTIPART_CLEANUP_ENABLED: "true" }, {
    mediaBucket: { resumeMultipartUpload() { throw new Error("must not be called"); } },
    now: new Date("2026-12-17T20:00:00.000Z")
  });
  assert.equal(result.status, "ok");
  assert.equal(result.processed, 0);
  assert.equal(result.expired, 0);
});


test("multipart media completion stores the original SHA-256 and provenance manifest", async () => {
 const original = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]);
 let asset = null;
 let part = null;
 let lastUpdate = null;
 const DB = {
  prepare(sql) {
   let params = [];
   return {
    bind(...values) { params = values; return this; },
    async first() {
     if (sql.includes("FROM media_library_assets WHERE owner_id=? AND idempotency_key=?")) return null;
     if (sql.includes("FROM media_library_assets WHERE id=? AND owner_id=?")) {
      if (!asset || asset.id !== params[0] || asset.owner_id !== params[1]) return null;
      return { ...asset };
     }
     if (sql.includes("sqlite_master")) return { name: "media_library_assets" };
     return null;
    },
    async all() {
     if (sql.includes("FROM media_library_upload_parts")) return { results: part ? [{ ...part }] : [] };
     return { results: asset ? [{ ...asset }] : [] };
    },
    async run() {
     if (sql.startsWith("INSERT INTO media_library_assets")) {
      const [id,owner_id,kind,object_key,content_type,original_filename,size_bytes,idempotency_key,upload_id,upload_expires_at,metadata_json,parent_asset_id,is_derived] = params;
      asset = { id,owner_id,kind,object_key,content_type,original_filename,size_bytes,idempotency_key,upload_id,status:"pending_upload",upload_expires_at,metadata_json,parent_asset_id,is_derived,sha256:null };
      return { meta: { changes: 1 } };
     }
     if (sql.startsWith("INSERT INTO media_library_upload_parts")) {
      part = { asset_id: params[0], part_number: params[1], etag: params[2], size_bytes: params[3] };
      return { meta: { changes: 1 } };
     }
     if (sql.startsWith("UPDATE media_library_assets SET sha256=?")) {
      lastUpdate = { sql, params };
      asset.sha256 = params[0];
      asset.metadata_json = params[1];
      asset.status = "stored";
      asset.upload_id = null;
      asset.upload_expires_at = null;
      return { meta: { changes: 1 } };
     }
     if (sql.startsWith("DELETE FROM media_library_upload_parts")) {
      part = null;
      return { meta: { changes: 1 } };
     }
     if (sql.startsWith("UPDATE media_library_assets")) {
      return { meta: { changes: 1 } };
     }
     return { meta: { changes: 1 } };
    }
   };
  }
 };
 const bucket = {
  async createMultipartUpload() { return { uploadId: "multipart-test" }; },
  resumeMultipartUpload() {
   return {
    async uploadPart() { return { etag: '"etag-test"' }; },
    async complete() { return { completed: true }; },
    async abort() { return { aborted: true }; }
   };
  },
  async head() { return { size: original.byteLength, etag: '"etag-test"' }; },
  async get(_key, options = {}) {
   const bytes = options.range ? original.subarray(0, 64) : original;
   const copy = new Uint8Array(bytes);
   return { async arrayBuffer() { return copy.buffer; } };
  },
  async delete() { return true; }
 };
 const env = { DB, MEDIA_BUCKET: bucket };
 const session = { role: "founder", actor_id: "founder-1" };
 const events = [];
 const logSecurity = async (_env, event) => { events.push(event); };
 const enqueueTask = async () => ({ queued: true, task_id: "unused" });
 const send = async (path, method, body, headers = {}) => {
  const request = new Request("https://unit.test" + path, {
   method,
   headers: { ...(body instanceof Uint8Array ? { "Content-Type": "application/octet-stream", "Content-Length": String(body.byteLength) } : { "Content-Type": "application/json" }), ...headers },
   body: body instanceof Uint8Array ? body : body === null ? undefined : JSON.stringify(body)
  });
  return handleMediaLibraryRequest({
   env, request, url: new URL(request.url), session, json,
   logSecurity, enqueueTask
  });
 };
 const started = await send("/api/admin/media-library/uploads", "POST", {
  original_filename: "source.png",
  content_type: "image/png",
  size_bytes: original.byteLength,
  defer_analysis: true
 }, { "X-Request-Id": "media-test-request-001" });
 assert.equal(started.status, 201);
 const startData = await started.json();
 const assetId = startData.asset_id;
 const partResponse = await send("/api/admin/media-library/uploads/" + assetId + "/parts/1", "PUT", original);
 assert.equal(partResponse.status, 200);
 const completed = await send("/api/admin/media-library/uploads/" + assetId + "/complete", "POST", { defer_analysis: true });
 assert.equal(completed.status, 201, JSON.stringify(await completed.clone().json()));
 const body = await completed.json();
 assert.equal(body.asset.status, "stored");
 assert.match(body.asset.sha256, /^[a-f0-9]{64}$/);
 assert.match(body.asset.manifest_sha256, /^[a-f0-9]{64}$/);
 assert.equal(body.asset.integrity_status, "verified");
 assert.equal(asset.sha256, body.asset.sha256);
 const storedMetadata = JSON.parse(asset.metadata_json);
 assert.equal(storedMetadata.provenance.asset.sha256, body.asset.sha256);
 assert.equal(storedMetadata.provenance.integrity.status, "verified");
 assert.equal(storedMetadata.provenance.storage.provider, "cloudflare_r2");
 assert.ok(lastUpdate.sql.includes("SET sha256=?,metadata_json=?,status='stored'"));
 assert.equal(events.some(event => event.type === "media.asset_uploaded"), true);
});


function verifyFixture({ previousHash = null, sizeBytes = 12 } = {}) {
 const original = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]);
 const asset = {
  id:"asset-existing",owner_id:"founder-1",kind:"image",
  object_key:"library/image/asset-existing/source.png",content_type:"image/png",
  original_filename:"source.png",size_bytes:sizeBytes,sha256:previousHash,
  status:"stored",metadata_json:"{}"
 };
 const updates = [];
 let reads = 0;
 const DB = {
  prepare(sql) {
   let params=[];
   return {
    bind(...values){params=values;return this;},
    async first(){
     if(sql.includes("FROM media_library_assets WHERE id=? AND owner_id=?"))return {...asset};
     return null;
    },
    async run(){
     updates.push({sql,params});
     if(sql.startsWith("UPDATE media_library_assets SET sha256=")){
      const mismatch=Number(params[0])===1;
      asset.sha256=mismatch?asset.sha256:params[1];
      asset.metadata_json=params[2];
      asset.status=params[3];
      return {meta:{changes:1}};
     }
     return {meta:{changes:1}};
    }
   };
  }
 };
 const MEDIA_BUCKET={
  async createMultipartUpload(){return {uploadId:"unused"};},
  async get(){
   reads++;
   const bytes=new Uint8Array(original);
   return {async arrayBuffer(){return bytes.buffer;}};
  }
 };
 return {env:{DB,MEDIA_BUCKET},asset,updates,getReads:()=>reads,original};
}

test("founder can backfill SHA-256 for a previously stored small media asset", async () => {
 const f=verifyFixture();
 const events=[];
 const response=await handleMediaLibraryRequest({
  env:f.env,
  request:new Request("https://unit.test/api/admin/media-library/assets/asset-existing/verify",{method:"POST",headers:{"X-Request-Id":"integrity-check-001"}}),
  url:url("/api/admin/media-library/assets/asset-existing/verify"),
  session:{role:"founder",actor_id:"founder-1"},
  json,logSecurity:async(_env,event)=>events.push(event)
 });
 assert.equal(response.status,200);
 const result=await response.json();
 assert.equal(result.integrity_status,"verified");
 assert.match(result.sha256,/^[a-f0-9]{64}$/);
 assert.equal(f.asset.sha256,result.sha256);
 assert.equal(f.asset.status,"stored");
 assert.equal(f.getReads(),1);
 assert.equal(events[0].type,"media.asset_integrity_verified");
});

test("integrity recheck quarantines an object when its stored hash no longer matches", async () => {
 const originalHash="a".repeat(64);
 const f=verifyFixture({previousHash:originalHash});
 const events=[];
 const response=await handleMediaLibraryRequest({
  env:f.env,
  request:new Request("https://unit.test/api/admin/media-library/assets/asset-existing/verify",{method:"POST"}),
  url:url("/api/admin/media-library/assets/asset-existing/verify"),
  session:{role:"founder",actor_id:"founder-1"},
  json,logSecurity:async(_env,event)=>events.push(event)
 });
 assert.equal(response.status,409);
 const result=await response.json();
 assert.equal(result.integrity_status,"mismatch_quarantined");
 assert.equal(f.asset.status,"quarantined");
 assert.equal(f.asset.sha256,originalHash);
 assert.equal(JSON.parse(f.asset.metadata_json).integrity_mismatch.observed_sha256,result.observed_sha256);
 assert.equal(events[0].type,"media.asset_integrity_mismatch");
});

test("large assets are not read into memory during manual integrity verification", async () => {
 const f=verifyFixture({sizeBytes:16*1024*1024+1});
 const response=await handleMediaLibraryRequest({
  env:f.env,
  request:new Request("https://unit.test/api/admin/media-library/assets/asset-existing/verify",{method:"POST"}),
  url:url("/api/admin/media-library/assets/asset-existing/verify"),
  session:{role:"founder",actor_id:"founder-1"},
  json,logSecurity:async()=>{}
 });
 assert.equal(response.status,413);
 assert.equal((await response.json()).error,"MEDIA_PROVENANCE_HASH_SIZE_LIMIT");
 assert.equal(f.getReads(),0);
});


function b2CleanupFixture({ assets = [staleUploadAsset], lockChanges = 1 } = {}) {
  const calls = [];
  const DB = {
    prepare(sql) {
      let args = [];
      return {
        bind(...values) { args = values; return this; },
        async all() { calls.push({ kind: 'select', sql, args }); return { results: assets }; },
        async run() {
          calls.push({ kind: sql.includes('b2_storage_write_locks') ? 'lock' : 'update', sql, args });
          if (sql.startsWith('INSERT OR IGNORE INTO b2_storage_write_locks')) return { meta: { changes: lockChanges } };
          return { meta: { changes: 1 } };
        }
      };
    }
  };
  const env = { DB, MEDIA_MULTIPART_CLEANUP_ENABLED: 'true', MEDIA_STORAGE_PROVIDER: 'backblaze_b2', B2_S3_ENDPOINT: 'https://s3.eu-central-003.backblazeb2.com', B2_REGION: 'eu-central-003', B2_BUCKET_NAME: 'pechoty2', B2_KEY_ID: 'test-id', B2_APPLICATION_KEY: 'test-secret', B2_STORAGE_USAGE_VERIFIED: 'true', B2_OTHER_BUCKETS_BYTES: '0', B2_MULTIPART_CLEANUP_ENABLED: 'true' };
  return { env, DB, calls };
}

test('multipart cleanup is disabled by policy unless explicitly approved for the storage provider', async () => {
  const fixture = b2CleanupFixture();
  fixture.env.MEDIA_MULTIPART_CLEANUP_ENABLED = 'false';
  let aborted = false;
  const result = await expireStaleMediaUploads(fixture.env, { mediaBucket: { resumeMultipartUpload() { return { abort: async () => { aborted = true; } }; } } });
  assert.equal(result.status, 'disabled_by_policy');
  assert.equal(aborted, false);
  assert.equal(fixture.calls.length, 0);
});

test('B2 expired multipart cleanup refuses to run without account-wide usage attestation', async () => {
  const fixture = b2CleanupFixture();
  fixture.env.B2_STORAGE_USAGE_VERIFIED = 'false';
  let aborted = false;
  const result = await expireStaleMediaUploads(fixture.env, { mediaBucket: { resumeMultipartUpload() { return { abort: async () => { aborted = true; } }; } } });
  assert.equal(result.status, 'blocked_usage_unverified');
  assert.equal(aborted, false);
  assert.equal(fixture.calls.length, 0);
});

test('B2 expired multipart cleanup requires the shared D1 write lease', async () => {
  const fixture = b2CleanupFixture({ lockChanges: 0 });
  let aborted = false;
  const result = await expireStaleMediaUploads(fixture.env, { mediaBucket: { resumeMultipartUpload() { return { abort: async () => { aborted = true; } }; } } });
  assert.equal(result.status, 'blocked_write_lock_unavailable');
  assert.equal(aborted, false);
  assert.ok(fixture.calls.some(call => call.sql.startsWith('INSERT OR IGNORE INTO b2_storage_write_locks')));
});

test('approved B2 multipart cleanup holds and releases the shared D1 write lease', async () => {
  const fixture = b2CleanupFixture();
  let aborted = false;
  const result = await expireStaleMediaUploads(fixture.env, { mediaBucket: { resumeMultipartUpload() { return { abort: async () => { aborted = true; } }; } } });
  assert.equal(result.status, 'ok');
  assert.equal(result.expired, 1);
  assert.equal(aborted, true);
  assert.ok(fixture.calls.some(call => call.sql.startsWith("DELETE FROM b2_storage_write_locks WHERE lock_key=\'global\' AND token=?")));
});


test('R2 multipart cleanup also remains disabled unless the global maintenance flag is enabled', async () => {
  const database = fakeCleanupDb([staleUploadAsset]);
  let aborted = false;
  const result = await expireStaleMediaUploads({ DB: database, MEDIA_BUCKET: {}, MEDIA_STORAGE_PROVIDER: 'r2', MEDIA_MULTIPART_CLEANUP_ENABLED: 'false' }, { mediaBucket: { resumeMultipartUpload() { return { abort: async () => { aborted = true; } }; } } });
  assert.equal(result.status, 'disabled_by_policy');
  assert.equal(aborted, false);
});
