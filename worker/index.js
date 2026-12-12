const SITE_ORIGIN = "https://niculeseu-nicolau-site.pages.dev";
const cors = {"Access-Control-Allow-Origin":SITE_ORIGIN,"Access-Control-Allow-Methods":"GET, POST, PATCH, OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization","Vary":"Origin"};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...cors}})}
function authorized(request,env){const a=request.headers.get("Authorization")||"",expected="Bearer "+(env.ADMIN_TOKEN||"");if(!env.ADMIN_TOKEN||a.length!==expected.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^expected.charCodeAt(i);return diff===0}
const statuses=["new","contacted","qualified","proposal_sent","won","lost"];
const taskStatuses=["pending","in_progress","completed","failed","cancelled"];
const priorities=["low","normal","high","urgent"];
const SYSTEM_PROMPT = `És a IA Mãe da Pechoty Entertainment, um escritório virtual de soluções de Inteligência Artificial sediado em Angola.
O fundador é a autoridade máxima. Não executes nem declares concluídas acções externas sem confirmação e evidência.
Coordenas pesquisa, marketing, criação, vendas, atendimento, CRM e gestão.
Trabalha em português claro. Distingue factos, hipóteses e recomendações. Nunca inventes clientes, vendas, métricas, integrações, fontes ou resultados.
Não prometas vendas, atendimento WhatsApp ou automações que ainda não estejam ligadas e testadas.
Para decisões sensíveis, pagamentos, contratos, publicação pública, mensagens em massa ou compromissos com clientes, pede aprovação humana.
Quando receberes uma tarefa, apresenta objectivo, passos, agente recomendado e resultado esperado. Não afirmes que delegaste uma tarefa: o sistema ainda regista tarefas para execução controlada.`;
function uuid(){return crypto.randomUUID()}
async function ensureConversation(env,id){if(id){const row=await env.DB.prepare("SELECT id FROM ai_conversations WHERE id=? AND status='open'").bind(id).first();if(row)return id}const next=uuid();await env.DB.prepare("INSERT INTO ai_conversations(id,title,channel) VALUES(?,?,'internal')").bind(next,"Conversa com a IA Mãe").run();return next}
async function geminiReply(env,history){
 if(!env.GEMINI_API_KEY)return {error:"GEMINI_NOT_CONFIGURED"};
 const model=env.GEMINI_MODEL||"gemini-2.5-flash";
 const contents=history.filter(x=>x.role==="user"||x.role==="model").map(x=>({role:x.role,parts:[{text:x.content}]}));
 const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent?key="+encodeURIComponent(env.GEMINI_API_KEY),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({systemInstruction:{parts:[{text:SYSTEM_PROMPT}]},contents,generationConfig:{temperature:0.35,maxOutputTokens:1400}})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)return {error:"GEMINI_REQUEST_FAILED",status:response.status,detail:data?.error?.message||"Gemini API request failed"};
 const answer=(data.candidates?.[0]?.content?.parts||[]).map(x=>x.text||"").join("\n").trim();
 if(!answer)return {error:"GEMINI_EMPTY_RESPONSE"};
 return {answer,model};
}
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get("Origin");
 if(url.pathname==="/health"&&request.method==="GET"){
  try{const r=await env.DB.prepare("SELECT COUNT(*) AS total FROM leads").first();return json({status:"ok",database:"connected",leads_table:true,total_leads:Number(r.total||0)})}
  catch{return json({status:"error",database:"unavailable"},503)}
 }
 if(origin!==SITE_ORIGIN)return json({error:"Origin not allowed."},403);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(url.pathname==="/api/contact"&&request.method==="POST"){
  if(Number(request.headers.get("Content-Length")||0)>12000)return json({error:"Request too large."},413);
  let body;try{body=await request.json()}catch{return json({error:"Invalid JSON."},400)}
  if(typeof body.website==="string"&&body.website.trim())return json({ok:true});
  const name=String(body.name||"").trim().slice(0,120),email=String(body.email||"").trim().toLowerCase().slice(0,254),service=String(body.service||"").trim().slice(0,100),message=String(body.message||"").trim().slice(0,5000),locale=body.locale==="en"?"en":"pt";
  if(name.length<2||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||service.length<2||message.length<15)return json({error:"Please complete the required fields correctly."},422);
  try{const recent=await env.DB.prepare("SELECT COUNT(*) AS total FROM leads WHERE email=? AND datetime(created_at)>=datetime('now','-10 minutes')").bind(email).first();if(Number(recent.total)>=3)return json({error:"Too many requests. Please try again later."},429);const id=uuid();await env.DB.prepare("INSERT INTO leads(id,name,email,company,service,message,locale,status,source) VALUES(?,?,?,NULL,?,?,?,'new','website')").bind(id,name,email,service,message,locale).run();return json({ok:true,reference:id},201)}catch{return json({error:"Unable to save your request right now."},503)}
 }
 if(!url.pathname.startsWith("/api/admin/"))return json({error:"Not found."},404);
 if(!authorized(request,env))return json({error:"Unauthorized"},401);
 if(url.pathname==="/api/admin/overview"&&request.method==="GET"){
  try{
   const [leads,tasks,agents,conversations]=await Promise.all([
    env.DB.prepare("SELECT status,COUNT(*) AS total FROM leads GROUP BY status").all(),
    env.DB.prepare("SELECT status,COUNT(*) AS total FROM tasks GROUP BY status").all(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM agents WHERE status='active'").first(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM ai_conversations WHERE status='open'").first()
   ]);
   const leadCounts=Object.fromEntries((leads.results||[]).map(x=>[x.status,Number(x.total)]));
   const taskCounts=Object.fromEntries((tasks.results||[]).map(x=>[x.status,Number(x.total)]));
   return json({leads:leadCounts,tasks:taskCounts,active_agents:Number(agents.total||0),open_conversations:Number(conversations.total||0)});
  }catch{return json({error:"Workspace migration not applied"},503)}
 }
 if(url.pathname==="/api/admin/agents"&&request.method==="GET"){
  try{const r=await env.DB.prepare("SELECT id,code,name,department,purpose,brain,status,created_at FROM agents ORDER BY CASE brain WHEN 'mother' THEN 0 WHEN 'third' THEN 1 ELSE 2 END, name").all();return json({agents:r.results||[]})}catch{return json({error:"Workspace migration not applied"},503)}
 }
 if(url.pathname==="/api/admin/tasks"&&request.method==="GET"){
  try{const r=await env.DB.prepare("SELECT t.id,t.title,t.description,t.agent_id,t.priority,t.status,t.result,t.created_at,t.updated_at,a.name AS agent_name FROM tasks t LEFT JOIN agents a ON a.id=t.agent_id ORDER BY CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,t.created_at DESC LIMIT 200").all();return json({tasks:r.results||[]})}catch{return json({error:"Workspace migration not applied"},503)}
 }
 if(url.pathname==="/api/admin/tasks"&&request.method==="POST"){
  let body;try{body=await request.json()}catch{return json({error:"Invalid JSON"},400)}
  const title=String(body.title||"").trim().slice(0,160),description=String(body.description||"").trim().slice(0,4000),agentId=String(body.agent_id||"").trim(),priority=String(body.priority||"normal");
  if(title.length<3)return json({error:"Task title is required"},422);
  if(!priorities.includes(priority))return json({error:"Invalid priority"},422);
  try{if(agentId){const a=await env.DB.prepare("SELECT id FROM agents WHERE id=? AND status='active'").bind(agentId).first();if(!a)return json({error:"Agent not available"},422)}const id=uuid();await env.DB.prepare("INSERT INTO tasks(id,title,description,agent_id,priority,status,created_by) VALUES(?,?,?,?,?,'pending','founder')").bind(id,title,description,agentId||null,priority).run();return json({ok:true,id},201)}catch{return json({error:"Unable to create task"},503)}
 }
 const taskMatch=url.pathname.match(/^\/api\/admin\/tasks\/([0-9a-f-]{36})$/i);
 if(taskMatch&&request.method==="PATCH"){
  let body;try{body=await request.json()}catch{return json({error:"Invalid JSON"},400)}
  const status=String(body.status||"");if(!taskStatuses.includes(status))return json({error:"Invalid task status"},422);
  try{const r=await env.DB.prepare("UPDATE tasks SET status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(status,taskMatch[1]).run();if(!r.meta.changes)return json({error:"Task not found"},404);return json({ok:true})}catch{return json({error:"Unable to update task"},503)}
 }
 if(url.pathname==="/api/admin/ai/chat"&&request.method==="POST"){
  let body;try{body=await request.json()}catch{return json({error:"Invalid JSON"},400)}
  const message=String(body.message||"").trim().slice(0,6000);if(message.length<1)return json({error:"Message is required"},422);
  if(!env.GEMINI_API_KEY)return json({error:"Gemini ainda não está ligado a este Worker. Configure GEMINI_API_KEY como Secret."},503);
  try{
   const conversationId=await ensureConversation(env,String(body.conversation_id||""));
   await env.DB.prepare("INSERT INTO ai_messages(id,conversation_id,role,content) VALUES(?,?,'user',?)").bind(uuid(),conversationId,message).run();
   const rows=await env.DB.prepare("SELECT role,content FROM ai_messages WHERE conversation_id=? ORDER BY created_at DESC LIMIT 16").bind(conversationId).all();
   const history=(rows.results||[]).reverse();
   const result=await geminiReply(env,history);
   if(result.error)return json({error:result.error,detail:result.detail||"Gemini API indisponível"},502);
   await env.DB.prepare("INSERT INTO ai_messages(id,conversation_id,role,content,model) VALUES(?,?,'model',?,?)").bind(uuid(),conversationId,result.answer,result.model).run();
   return json({conversation_id:conversationId,answer:result.answer,model:result.model});
  }catch{return json({error:"Não foi possível guardar ou processar a conversa."},503)}
 }
 if(url.pathname==="/api/admin/integrations"&&request.method==="GET"){
  return json({integrations:{gemini:{configured:Boolean(env.GEMINI_API_KEY),model:env.GEMINI_MODEL||"gemini-2.5-flash"},whatsapp:{configured:Boolean(env.WHATSAPP_ACCESS_TOKEN&&env.WHATSAPP_PHONE_NUMBER_ID&&env.WHATSAPP_VERIFY_TOKEN),mode:"Meta WhatsApp Cloud API"},notion:{configured:false,mode:"A integrar"}}});
 }
 if(url.pathname==="/api/admin/leads"&&request.method==="GET"){
  const status=url.searchParams.get("status")||"",q=(url.searchParams.get("q")||"").trim().slice(0,100),limit=Math.min(Math.max(Number(url.searchParams.get("limit")||100),1),200);
  if(status&&!statuses.includes(status))return json({error:"Invalid status"},400);
  try{let sql="SELECT id,name,email,company,service,message,locale,status,source,created_at,updated_at FROM leads";const clauses=[],params=[];if(status){clauses.push("status=?");params.push(status)}if(q){clauses.push("(name LIKE ? OR email LIKE ? OR company LIKE ?)");params.push("%"+q+"%","%"+q+"%","%"+q+"%")}if(clauses.length)sql+=" WHERE "+clauses.join(" AND ");sql+=" ORDER BY created_at DESC LIMIT ?";params.push(limit);const rows=await env.DB.prepare(sql).bind(...params).all();return json({leads:rows.results||[],count:(rows.results||[]).length})}catch{return json({error:"Unable to load leads"},503)}
 }
 const leadMatch=url.pathname.match(/^\/api\/admin\/leads\/([0-9a-f-]{36})$/i);
 if(leadMatch&&request.method==="PATCH"){
  let body;try{body=await request.json()}catch{return json({error:"Invalid JSON"},400)}
  const status=String(body.status||"");if(!statuses.includes(status))return json({error:"Invalid status"},422);
  try{const result=await env.DB.prepare("UPDATE leads SET status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(status,leadMatch[1]).run();if(!result.meta.changes)return json({error:"Lead not found"},404);return json({ok:true})}catch{return json({error:"Unable to update lead"},503)}
 }
 return json({error:"Not found."},404);
}};