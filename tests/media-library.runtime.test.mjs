import test from "node:test";
import assert from "node:assert/strict";
import { handleMediaLibraryRequest, classifyMediaStorageFailure } from "../worker/media-library.js";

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

 
test("B2 HEAD/GET 403 reports access forbidden without falsely asserting missing readFiles",()=>{
 const result=classifyMediaStorageFailure(new Error("B2_S3_HEAD_OBJECT_FAILED:403"));
 assert.equal(result.error,"B2_ACCESS_FORBIDDEN");
 assert.equal(result.required_capability,undefined);
 assert.match(result.detail,/conta suspensa\/restrita/);
 assert.equal(result.preserve_upload_state,true);
 assert.equal(result.retryable,true);
});

test("B2 multipart write 403 reports access forbidden without falsely asserting missing writeFiles",()=>{
 const result=classifyMediaStorageFailure(new Error("B2_S3_COMPLETE_MULTIPART_FAILED:403"));
 assert.equal(result.error,"B2_ACCESS_FORBIDDEN");
 assert.equal(result.required_capability,undefined);
 assert.match(result.detail,/capacidades readFiles\/writeFiles/);
 assert.equal(result.preserve_upload_state,true);
});

test("unknown media failures preserve the original detail without inventing a fix",()=>{
 const result=classifyMediaStorageFailure(new Error("MEDIA_FINAL_SIZE_MISMATCH"));
 assert.equal(result.error,"MEDIA_UPLOAD_COMPLETION_FAILED");
 assert.match(result.detail,/MEDIA_FINAL_SIZE_MISMATCH/);
 assert.equal(result.retryable,false);
});
