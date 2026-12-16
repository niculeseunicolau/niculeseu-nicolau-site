import test from "node:test";
import assert from "node:assert/strict";
import { handleMediaLibraryRequest } from "../worker/media-library.js";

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
