const SQL_ALIAS = /^[A-Za-z_][A-Za-z0-9_]*$/;
function dependencyReadySql(parentAlias = "p") {
 const alias=String(parentAlias||"");
 if(!SQL_ALIAS.test(alias))throw new Error("DEPENDENCY_SQL_ALIAS_INVALID");
 const latestRun="(SELECT latest_run.id FROM task_runs latest_run WHERE latest_run.task_id="+alias+".id ORDER BY latest_run.started_at DESC,latest_run.id DESC LIMIT 1)";
 return "("+alias+".status='completed' AND ("+alias+".verification_status='passed' OR ("+
  alias+".verification_status='needs_human_review' AND "+
  "EXISTS (SELECT 1 FROM task_verifications deterministic_check WHERE deterministic_check.task_id="+alias+".id AND deterministic_check.run_id="+latestRun+" AND deterministic_check.verifier_type='deterministic' AND deterministic_check.status='passed') AND "+
  "NOT EXISTS (SELECT 1 FROM task_verifications independent_check WHERE independent_check.task_id="+alias+".id AND independent_check.run_id="+latestRun+" AND independent_check.verifier_type='independent_agent' AND independent_check.status='failed')"+
  ")))";
}
function dependencyBlockedSql(parentAlias = "p") {
 const alias=String(parentAlias||"");
 if(!SQL_ALIAS.test(alias))throw new Error("DEPENDENCY_SQL_ALIAS_INVALID");
 return "("+alias+".status IN ('failed','cancelled') OR ("+
  alias+".status='completed' AND ("+alias+".verification_status='failed' OR ("+
  alias+".verification_status='needs_human_review' AND NOT "+dependencyReadySql(alias)+"))))";
}
function safeParse(value,fallback){try{return JSON.parse(value||"")}catch{return fallback}}
function runDisplayStatus(run){
 if(run.status!=="active")return run.status;
 if(Number(run.blocked_steps||0)>0)return "blocked";
 if(Number(run.step_count||0)>0&&Number(run.ready_steps||0)===Number(run.step_count||0)){
  return Number(run.verified_steps||0)===Number(run.step_count||0)?"awaiting_approval":"awaiting_founder_review";
 }
 return "active";
}
export async function handlePipelineRequest({env,request,url,session,json,logEvent,summarizeOperationalError}){
 const path=url.pathname;
 const safeError=typeof summarizeOperationalError==="function"?summarizeOperationalError:()=>"OPERATION_FAILED";
 if(path==="/api/admin/pipelines"&&request.method==="GET"){
  try{
   const [templates,runs]=await Promise.all([
    env.DB.prepare("SELECT template_key,version,name,description,definition_json,active FROM pipeline_templates WHERE active=1 ORDER BY name,version DESC").all(),
    env.DB.prepare("SELECT r.id,r.template_key,r.template_version,r.title,r.objective,r.status,r.created_by,r.approved_by,r.reviewed_at,r.decision_note,r.created_at,r.updated_at,t.name AS template_name,COUNT(s.id) AS step_count,SUM(CASE WHEN task.status='completed' AND task.verification_status='passed' THEN 1 ELSE 0 END) AS verified_steps,SUM(CASE WHEN task.status IN ('failed','cancelled') OR (task.status='completed' AND task.verification_status='failed') OR EXISTS (SELECT 1 FROM task_dependencies d JOIN tasks parent ON parent.id=d.depends_on_task_id WHERE d.task_id=task.id AND "+dependencyBlockedSql("parent")+") THEN 1 ELSE 0 END) AS blocked_steps,SUM(CASE WHEN task.status='completed' AND (task.verification_status='passed' OR (task.verification_status='needs_human_review' AND "+dependencyReadySql("task")+")) THEN 1 ELSE 0 END) AS ready_steps FROM pipeline_runs r JOIN pipeline_templates t ON t.template_key=r.template_key AND t.version=r.template_version LEFT JOIN pipeline_run_steps s ON s.pipeline_run_id=r.id LEFT JOIN tasks task ON task.id=s.task_id GROUP BY r.id ORDER BY r.created_at DESC LIMIT 50").all()
   ]);
   const rows=runs.results||[],ids=rows.map(x=>x.id),grouped={};
   if(ids.length){
    const marks=ids.map(()=>"?").join(",");
    const result=await env.DB.prepare("SELECT s.pipeline_run_id,s.step_key,s.step_order,s.agent_code,s.depends_on_step_key,t.id AS task_id,t.title,t.status AS task_status,t.verification_status,t.attempt_count,t.max_attempts,t.last_error,a.name AS agent_name FROM pipeline_run_steps s JOIN tasks t ON t.id=s.task_id LEFT JOIN agents a ON a.code=s.agent_code WHERE s.pipeline_run_id IN ("+marks+") ORDER BY s.pipeline_run_id,s.step_order").bind(...ids).all();
    for(const step of result.results||[])(grouped[step.pipeline_run_id]||(grouped[step.pipeline_run_id]=[])).push(step);
   }
   return json({templates:(templates.results||[]).map(t=>({...t,definition:safeParse(t.definition_json,{steps:[]})})),runs:rows.map(r=>({...r,display_status:runDisplayStatus(r),steps:grouped[r.id]||[]})),can_create:session.role==="founder",can_review:session.role==="founder"});
  }catch(error){return json({error:"Pipeline migration 0024 not applied or schema unavailable",detail:safeError(error)},503)}
 }
 if(path==="/api/admin/pipelines"&&request.method==="POST"){
  if(session.role!=="founder")return json({error:"Only Founder may start a production pipeline."},403);
  let body;try{body=await request.json()}catch{return json({error:"Invalid JSON"},400)}
  const templateKey=String(body.template_key||"").trim().slice(0,80),title=String(body.title||"").trim().slice(0,160),objective=String(body.objective||"").trim().slice(0,4000),rawKey=String(body.idempotency_key||"").trim().slice(0,120);
  if(!/^[a-z0-9_]+$/.test(templateKey)||title.length<3||objective.length<10)return json({error:"Template, título ou objectivo inválido."},422);
  const idempotencyKey="pipeline:"+templateKey+":"+(rawKey||crypto.randomUUID());
  try{
   const existing=await env.DB.prepare("SELECT id,status FROM pipeline_runs WHERE idempotency_key=?").bind(idempotencyKey).first();
   if(existing)return json({ok:true,id:existing.id,status:existing.status,idempotent_reuse:true},200);
   const template=await env.DB.prepare("SELECT template_key,version,name,definition_json FROM pipeline_templates WHERE template_key=? AND active=1 ORDER BY version DESC LIMIT 1").bind(templateKey).first();
   if(!template)return json({error:"Pipeline template not found or inactive."},404);
   const definition=safeParse(template.definition_json,null),steps=Array.isArray(definition?.steps)?definition.steps:[];
   if(!steps.length||steps.length>8)return json({error:"Pipeline template has an invalid step definition."},409);
   const codes=[...new Set(steps.map(step=>String(step.agent_code||"").toUpperCase()))];
   const agentsResult=await env.DB.prepare("SELECT id,code,name,department FROM agents WHERE status='active' AND code IN ("+codes.map(()=>"?").join(",")+")").bind(...codes).all();
   const agents=new Map((agentsResult.results||[]).map(a=>[a.code,a])),missing=codes.filter(code=>!agents.has(code));
   if(missing.length)return json({error:"PIPELINE_AGENT_UNAVAILABLE",agents:missing},409);
   const runId=crypto.randomUUID(),statements=[env.DB.prepare("INSERT INTO pipeline_runs(id,template_key,template_version,title,objective,status,correlation_id,idempotency_key,created_by) VALUES(?,?,?,?,?,'active',?,?,?)").bind(runId,template.template_key,template.version,title,objective,runId,idempotencyKey,session.actor_id)],taskIds=[];
   for(let index=0;index<steps.length;index++){
    const step=steps[index],agent=agents.get(String(step.agent_code||"").toUpperCase()),taskId=crypto.randomUUID(),stepKey=String(step.key||"step_"+index).slice(0,80),stepTitle=String(step.title||stepKey).slice(0,120),channel=["standard","advanced"].includes(step.execution_channel)?step.execution_channel:"standard",priority=["low","normal","high","urgent"].includes(step.priority)?step.priority:"normal";
    const taskTitle=(title+" · "+stepTitle).slice(0,160),description=("OBJECTIVO DA PIPELINE: "+objective+"\n\nETAPA: "+stepTitle+"\n\nENTREGA ESPERADA: "+String(step.description||"").slice(0,1200)+"\n\nREGRAS: Produzir apenas o entregável desta etapa; declarar dados em falta; não simular ferramentas ou resultados; não executar publicação, mensagens, pagamentos, contratos, deploy ou outras acções externas.").slice(0,4000);
    const semantic=Array.isArray(step.acceptance_criteria)?step.acceptance_criteria.map(x=>String(x||"").trim().slice(0,240)).filter(x=>x.length>=5).slice(0,5):[];
    const criteria=JSON.stringify({deterministic:{min_length:80,max_length:12000},semantic}),previous=taskIds[index-1]||null,previousKey=index?String(steps[index-1].key||"step_"+(index-1)).slice(0,80):null;
    statements.push(env.DB.prepare("INSERT INTO tasks(id,title,description,agent_id,priority,status,created_by,parent_task_id,correlation_id,acceptance_criteria_json,idempotency_key,execution_channel) VALUES(?,?,?,?,?,'pending',?,?,?,?,?,?)").bind(taskId,taskTitle,description,agent.id,priority,session.actor_id,previous,runId,criteria,"pipeline:"+runId+":"+stepKey,channel));
    statements.push(env.DB.prepare("INSERT INTO pipeline_run_steps(id,pipeline_run_id,step_key,step_order,task_id,agent_code,depends_on_step_key,acceptance_criteria_json) VALUES(?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),runId,stepKey,index,taskId,agent.code,previousKey,criteria));
    if(previous)statements.push(env.DB.prepare("INSERT INTO task_dependencies(id,task_id,depends_on_task_id,created_by) VALUES(?,?,?,?)").bind(crypto.randomUUID(),taskId,previous,session.actor_id));
    taskIds.push(taskId);
   }
   await env.DB.batch(statements);
   await logEvent(env,{department:"Direcção",type:"pipeline.created",actor_type:"founder",actor_id:session.actor_id,entity_type:"pipeline_run",entity_id:runId,message:"Fluxo de produção iniciado: "+title,payload:{template_key:templateKey,template_version:template.version,task_ids:taskIds,external_effects:false}});
   return json({ok:true,id:runId,status:"active",template_key:templateKey,task_ids:taskIds,idempotent_reuse:false},201);
  }catch(error){
   const rawMessage=String(error.message||error);
   if(rawMessage.includes("UNIQUE constraint failed")){
    try{
     const recovered=await env.DB.prepare("SELECT id,status FROM pipeline_runs WHERE idempotency_key=?").bind(idempotencyKey).first();
     if(recovered)return json({ok:true,id:recovered.id,status:recovered.status,idempotent_reuse:true},200);
    }catch{}
   }
   return json({error:"Unable to start pipeline",detail:safeError(error)},503);
  }
 }
 const review=path.match(/^\/api\/admin\/pipelines\/([0-9a-f-]{36})\/(approve|reject)$/i);
 if(review&&request.method==="POST"){
  if(session.role!=="founder")return json({error:"Founder approval required."},403);
  let body;try{body=await request.json()}catch{return json({error:"Invalid JSON"},400)}
  const decision=review[2],note=String(body.note||"").trim().slice(0,1200);
  if(note.length<10)return json({error:"A review note of at least 10 characters is required."},422);
  try{
   const run=await env.DB.prepare("SELECT id,title,status FROM pipeline_runs WHERE id=?").bind(review[1]).first();
   if(!run)return json({error:"Pipeline run not found."},404);
   if(run.status!=="active")return json({error:"Pipeline run has already been reviewed or closed."},409);
   const progress=await env.DB.prepare("SELECT COUNT(*) AS total,SUM(CASE WHEN t.status='completed' AND t.verification_status='passed' THEN 1 ELSE 0 END) AS verified FROM pipeline_run_steps s JOIN tasks t ON t.id=s.task_id WHERE s.pipeline_run_id=?").bind(run.id).first();
   if(!Number(progress?.total||0)||Number(progress.verified||0)!==Number(progress.total||0))return json({error:"PIPELINE_STEPS_NOT_INDEPENDENTLY_VERIFIED",total:Number(progress?.total||0),verified:Number(progress?.verified||0)},409);
   const status=decision==="approve"?"approved":"rejected",changed=await env.DB.prepare("UPDATE pipeline_runs SET status=?,approved_by=?,reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),decision_note=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='active'").bind(status,session.actor_id,note,run.id).run();
   if(Number(changed.meta?.changes||0)!==1)return json({error:"Pipeline run changed during review. Reload and retry."},409);
   await logEvent(env,{department:"Direcção",type:"pipeline."+decision,actor_type:"founder",actor_id:session.actor_id,entity_type:"pipeline_run",entity_id:run.id,message:"Fundador "+(decision==="approve"?"aprovou":"rejeitou")+" a revisão interna do fluxo: "+run.title,payload:{note,external_effects:false}});
   return json({ok:true,id:run.id,status,external_effects:false});
  }catch(error){return json({error:"Unable to review pipeline run",detail:safeError(error)},503)}
 }
 return null;
}
