const SITE_ORIGIN = "https://niculeseu-nicolau-site.pages.dev";
const cors = {"Access-Control-Allow-Origin":SITE_ORIGIN,"Access-Control-Allow-Methods":"GET, POST, PATCH, OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization","Vary":"Origin"};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...cors}})}
function authorized(request,env){const a=request.headers.get("Authorization")||"";const expected="Bearer "+(env.ADMIN_TOKEN||"");if(!env.ADMIN_TOKEN||a.length!==expected.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^expected.charCodeAt(i);return diff===0}
const statuses=["new","contacted","qualified","proposal_sent","won","lost"];
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get("Origin");
 if(url.pathname==="/health"&&request.method==="GET"){try{const r=await env.DB.prepare("SELECT COUNT(*) AS total FROM leads").first();return json({status:"ok",database:"connected",leads_table:true,total_leads:r.total})}catch{return json({status:"error",database:"unavailable"},503)}}
 if(origin!==SITE_ORIGIN)return json({error:"Origin not allowed."},403);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(url.pathname==="/api/contact"&&request.method==="POST"){
  if(Number(request.headers.get("Content-Length")||0)>12000)return json({error:"Request too large."},413);
  let body;try{body=await request.json()}catch{return json({error:"Invalid JSON."},400)}
  if(typeof body.website==="string"&&body.website.trim())return json({ok:true});
  const name=String(body.name||"").trim().slice(0,120),email=String(body.email||"").trim().toLowerCase().slice(0,254),service=String(body.service||"").trim().slice(0,100),message=String(body.message||"").trim().slice(0,5000),locale=body.locale==="en"?"en":"pt";
  if(name.length<2||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||service.length<2||message.length<15)return json({error:"Please complete the required fields correctly."},422);
  try{const recent=await env.DB.prepare("SELECT COUNT(*) AS total FROM leads WHERE email=? AND datetime(created_at)>=datetime('now','-10 minutes')").bind(email).first();if(Number(recent.total)>=3)return json({error:"Too many requests. Please try again later."},429);const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO leads(id,name,email,company,service,message,locale,status,source) VALUES(?,?,?,NULL,?,?,?,'new','website')").bind(id,name,email,service,message,locale).run();return json({ok:true,reference:id},201)}catch{return json({error:"Unable to save your request right now."},503)}
 }
 if(url.pathname==="/api/admin/leads"&&request.method==="GET"){
  if(!authorized(request,env))return json({error:"Unauthorized"},401);
  const status=url.searchParams.get("status")||"",q=(url.searchParams.get("q")||"").trim().slice(0,100),limit=Math.min(Math.max(Number(url.searchParams.get("limit")||100),1),200);
  if(status&&!statuses.includes(status))return json({error:"Invalid status"},400);
  try{let sql="SELECT id,name,email,company,service,message,locale,status,source,created_at,updated_at FROM leads";const clauses=[],params=[];if(status){clauses.push("status=?");params.push(status)}if(q){clauses.push("(name LIKE ? OR email LIKE ? OR company LIKE ?)");params.push("%"+q+"%","%"+q+"%","%"+q+"%")}if(clauses.length)sql+=" WHERE "+clauses.join(" AND ");sql+=" ORDER BY created_at DESC LIMIT ?";params.push(limit);const rows=await env.DB.prepare(sql).bind(...params).all();return json({leads:rows.results||[],count:(rows.results||[]).length})}catch{return json({error:"Unable to load leads"},503)}
 }
 const match=url.pathname.match(/^\/api\/admin\/leads\/([0-9a-f-]{36})$/i);
 if(match&&request.method==="PATCH"){
  if(!authorized(request,env))return json({error:"Unauthorized"},401);
  let body;try{body=await request.json()}catch{return json({error:"Invalid JSON"},400)}
  const status=String(body.status||"");if(!statuses.includes(status))return json({error:"Invalid status"},422);
  try{const result=await env.DB.prepare("UPDATE leads SET status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(status,match[1]).run();if(!result.meta.changes)return json({error:"Lead not found"},404);return json({ok:true})}catch{return json({error:"Unable to update lead"},503)}
 }
 return json({error:"Not found."},404);
}};
