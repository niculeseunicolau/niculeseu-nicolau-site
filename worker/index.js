const SITE_ORIGIN = "https://niculeseu-nicolau-site.pages.dev";
const cors = {"Access-Control-Allow-Origin":SITE_ORIGIN,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin"};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...cors}})}
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(request.headers.get("Origin")!==SITE_ORIGIN)return json({error:"Origin not allowed."},403);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(url.pathname==="/health"&&request.method==="GET"){try{const r=await env.DB.prepare("SELECT COUNT(*) AS total FROM leads").first();return json({status:"ok",database:"connected",leads_table:true,total_leads:r.total})}catch{return json({status:"error",database:"unavailable"},503)}}
 if(url.pathname!=="/api/contact"||request.method!=="POST")return json({error:"Not found."},404);
 if(Number(request.headers.get("Content-Length")||0)>12000)return json({error:"Request too large."},413);
 let body;try{body=await request.json()}catch{return json({error:"Invalid JSON."},400)}
 if(typeof body.website==="string"&&body.website.trim())return json({ok:true});
 const name=String(body.name||"").trim().slice(0,120),email=String(body.email||"").trim().toLowerCase().slice(0,254),service=String(body.service||"").trim().slice(0,100),message=String(body.message||"").trim().slice(0,5000),locale=body.locale==="en"?"en":"pt";
 if(name.length<2||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||service.length<2||message.length<15)return json({error:"Please complete the required fields correctly."},422);
 try{const recent=await env.DB.prepare("SELECT COUNT(*) AS total FROM leads WHERE email=? AND datetime(created_at)>=datetime('now','-10 minutes')").bind(email).first();if(Number(recent.total)>=3)return json({error:"Too many requests. Please try again later."},429);const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO leads(id,name,email,company,service,message,locale,status,source) VALUES(?,?,?,NULL,?,?,?,'new','website')").bind(id,name,email,service,message,locale).run();return json({ok:true,reference:id},201)}catch{return json({error:"Unable to save your request right now."},503)}
}};
