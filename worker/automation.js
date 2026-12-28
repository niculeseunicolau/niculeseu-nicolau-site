import { dependencyReadySql } from "./dependency-gates.js";
import { summarizeOperationalError } from "./operational-errors.js";

export function agentExecutionPolicy(env = {}) {
  const enabled = key => String(env[key] || "").toLowerCase() === "true";
  return {
    automations: enabled("AGENT_AUTOMATIONS_ENABLED"),
    schedulerExecution: enabled("AGENT_SCHEDULER_EXECUTION_ENABLED"),
    automaticRecovery: enabled("AGENT_AUTO_RECOVERY_ENABLED")
  };
}
function localClock(now, timezone) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone || "Africa/Luanda",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23"
  });
  const parts = Object.fromEntries(formatter.formatToParts(now).map(part => [part.type, part.value]));
  return {
    date: parts.year + "-" + parts.month + "-" + parts.day,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
    weekday: parts.weekday
  };
}

export function isAutomationDue(schedule, now = new Date()) {
  if (!schedule || schedule.enabled === 0 || schedule.enabled === "0") return null;
  const time = String(schedule.local_time || "");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  let local;
  try {
    local = localClock(now, String(schedule.timezone || "Africa/Luanda"));
  } catch {
    return null;
  }
  const [hour, minute] = time.split(":").map(Number);
  if (local.minute < hour * 60 + minute) return null;
  if (schedule.frequency === "weekdays" && ["Sat", "Sun"].includes(local.weekday)) return null;
  if (!["daily", "weekdays"].includes(schedule.frequency)) return null;
  return local.date;
}

export async function buildFounderOpeningSnapshot(env) {
  const since="strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day')";
  const safe=async(sql)=>{try{return (await env.DB.prepare(sql).all()).results||[]}catch{return []}};
  const [tasks,recentTasks,events,agents,usage,socialTables]=await Promise.all([
   safe("SELECT status,COUNT(*) AS total FROM tasks WHERE created_at>="+since+" GROUP BY status"),
   safe("SELECT title,status,created_by,created_at,last_error FROM tasks ORDER BY created_at DESC LIMIT 6"),
   safe("SELECT event_type,message,created_at FROM operational_events WHERE created_at>="+since+" ORDER BY created_at DESC LIMIT 6"),
   safe("SELECT status,COUNT(*) AS total FROM agents GROUP BY status"),
   safe("SELECT provider,model,channel,requests_total,requests_succeeded,requests_failed,updated_at FROM provider_usage_daily ORDER BY updated_at DESC LIMIT 5"),
   safe("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE '%social%' AND (name LIKE '%metric%' OR name LIKE '%insight%')")
  ]);
  return {window:"24 horas",tasks,recent_tasks:recentTasks,recent_events:events,agents,provider_usage:usage,social_analytics_tables:socialTables,social_metrics_note:socialTables.length?"Existem tabelas relacionadas com métricas; confirmar cobertura e actualidade antes de usar.":"Não foram encontradas tabelas de métricas sociais nesta base de dados; não inventar seguidores, visualizações ou comentários."};
}

export async function enqueueDueAgentAutomationSchedules(env, options = {}) {
  if (!env?.DB || typeof options.enqueueTask !== "function") {
    return { status: "unavailable", queued: 0, reused: 0, skipped: 0 };
  }
  let schedules;
  try {
    schedules = await env.DB.prepare(
      "SELECT schedule_key,title,agent_code,frequency,local_time,timezone,enabled FROM agent_automation_schedules WHERE enabled=1 AND agent_code<>'FOUNDER_ADVISOR' AND schedule_key<>'daily_founder_briefing' ORDER BY schedule_key"
    ).all();
  } catch {
    return { status: "schema_unavailable", queued: 0, reused: 0, skipped: 0 };
  }

  let queued = 0;
  let reused = 0;
  let skipped = 0;
  const errors = [];
  for (const schedule of schedules.results || []) {
    if (String(schedule.agent_code||"").toUpperCase()==="FOUNDER_ADVISOR" || schedule.schedule_key==="daily_founder_briefing") {
      skipped += 1;
      continue;
    }
    const runDate = isAutomationDue(schedule, options.now || new Date());
    if (!runDate) {
      skipped += 1;
      continue;
    }
    try {
      const existing = await env.DB.prepare(
        "SELECT id,first_task_id,last_task_id,status FROM agent_automation_runs WHERE schedule_key=? AND run_date=?"
      ).bind(schedule.schedule_key, runDate).first();
      if (existing) {
        skipped += 1;
        continue;
      }

      const founderOpening = schedule.schedule_key === "daily_founder_briefing";
      const founderSnapshot = founderOpening ? await buildFounderOpeningSnapshot(env) : null;
      const research = await options.enqueueTask(env, schedule.agent_code, {
        eventKey: "automation:" + schedule.schedule_key + ":" + runDate + ":research",
        title: founderOpening ? schedule.title + " — diagnóstico e plano do dia" : schedule.title + " — pesquisa e ideação",
        description: (founderOpening ? [
          "ABERTURA DIÁRIA — ESPECIALISTA PESSOAL DO FUNDADOR. Prepara um briefing accionável para o início do dia.",
          "Lê o snapshot operacional real anexado; resume tarefas concluídas, pendentes e falhadas, eventos recentes, agentes activos e consumo dos modelos. Distingue dados ausentes de resultados zero.",
          "Pesquisa oportunidades actuais para o Fundador em Angola, África e mercados lusófonos. Usa web.search/Tavily; cita URLs e datas efectivamente consultadas. Verifica elegibilidade geográfica, requisitos, custos, pagamento, riscos e prova de procura.",
          "Separa oportunidades pessoais, da Pechoty e conjuntas. Não usa recursos, marca, contactos ou orçamento da empresa numa oportunidade pessoal sem autorização.",
          "Entrega: (1) o que aconteceu desde o último briefing; (2) o que os agentes fizeram e encontraram; (3) três prioridades de hoje em ordem; (4) uma oportunidade principal com passos de validação; (5) um desafio diário; (6) conteúdo recomendado e canais a testar; (7) métricas que existem e métricas ainda não ligadas; (8) decisões que exigem o Fundador.",
          "Quando houver oportunidade empresarial, prepara um pedido claro para a IA Mãe coordenar SCOUT, SALES, CREATOR, PRODUCER e ADMIN. Quando for pessoal, mantém-na separada.",
          "SNAPSHOT OPERACIONAL: "+JSON.stringify(founderSnapshot||{}).slice(0,2200),
          "Não inventes seguidores, visualizações, comentários, receitas, clientes, tendências ou métricas. Não publicar, enviar mensagens, candidatar-se, contratar ou gastar dinheiro."
        ] : [
          "AUTOMAÇÃO RECORRENTE — ETAPA 1/2: INTELIGÊNCIA E IDEAÇÃO.",
          "Usa o objectivo editorial, a memória empresarial aprovada, os conteúdos anteriores disponíveis e feedback autorizado.",
          "Gera entre 5 e 8 ideias distintas apenas quando houver fundamento. Para cada ideia indica problema, público, evidência disponível, hipótese, diferenciação, esforço, risco e prioridade.",
          "Cria para cada ideia seleccionada um briefing para o Copywriter CREATOR: objectivo, público, ângulo, mensagem central, formato, fontes, restrições, CTA permitido e prompt de criação.",
          "Distingue factos de hipóteses. Não inventes tendências, métricas, preços, concorrentes ou feedback. Sem pesquisa web realmente executada, declara que a actualidade externa não foi verificada.",
          "A entrega será encaminhada automaticamente para CREATOR apenas depois de esta tarefa ser concluída e verificada. Não publicar, enviar mensagens, contratar ou gastar dinheiro."
        ]).join("\n"),
        priority: "normal",
        executionChannel: "advanced",
        semanticCriteria: founderOpening ? [
          "O briefing distingue dados reais, lacunas e hipóteses; inclui o estado das tarefas e eventos recentes.",
          "Cada oportunidade tem fonte verificável, elegibilidade em Angola, custos, requisitos, pagamento e riscos.",
          "O plano contém prioridades, desafio diário, passos e indicadores sem prometer rendimento.",
          "Oportunidades pessoais e empresariais estão separadas; nenhuma acção externa é executada."
        ] : [
          "Cada ideia separa factos, hipóteses, evidência e lacunas.",
          "A entrega contém briefings e prompts accionáveis para CREATOR.",
          "Não existem alegações de pesquisa externa sem fontes efectivamente consultadas.",
          "Não são executadas acções externas."
        ]
      });
      if (!research?.queued || !research.task_id) {
        errors.push({ schedule_key: schedule.schedule_key, stage: "research", reason: research?.reason || "enqueue_failed" });
        continue;
      }

      const copy = await options.enqueueTask(env, "CREATOR", {
        eventKey: "automation:" + schedule.schedule_key + ":" + runDate + ":copy",
        title: founderOpening ? schedule.title + " — conteúdos e desafios do dia" : schedule.title + " — copywriting e produção de rascunhos",
        description: (founderOpening ? [
          "ABERTURA DIÁRIA — ETAPA 2/2: CONTEÚDO E EXECUÇÃO EDITORIAL.",
          "Usa o briefing verificado do FOUNDER_ADVISOR como dependência. Selecciona apenas ideias compatíveis com a estratégia da Pechoty.",
          "Produz calendário de hoje, formatos e rascunhos para Instagram/Facebook, TikTok e YouTube; inclui ganchos, copy, guiões curtos, CTA, prompts para Canva/Adobe e direcção visual para PRODUCER.",
          "Define um desafio de conteúdo e um teste mensurável. Só apresenta metas numéricas quando existir baseline real; caso contrário, propõe recolha de baseline.",
          "Entrega material interno para revisão. Não cria rascunhos em plataformas externas, não agenda e não publica."
        ] : [
          "AUTOMAÇÃO RECORRENTE — ETAPA 2/2: COPYWRITING.",
          "Recebe e utiliza a entrega verificada da tarefa antecedente de RESEARCH, incluída no contexto da dependência.",
          "Transforma os briefings aprovados no próprio resultado antecedente em rascunhos prontos: gancho, copy, legenda, guião quando aplicável, CTA, variantes por canal e prompts visuais/audiovisuais.",
          "Regista fontes, pressupostos, direitos e elementos que exigem validação. Não inventes dados, testemunhos, preços, promessas ou resultados.",
          "Produz apenas material interno para revisão. Não cria rascunhos em plataformas externas, não agenda e não publica."
        ]).join("\n"),
        priority: "normal",
        executionChannel: "advanced",
        parentTaskId: research.task_id,
        semanticCriteria: [
          "O copy corresponde aos briefings e à evidência da tarefa RESEARCH.",
          "A entrega contém variantes e prompts utilizáveis pelo responsável de produção.",
          "Factos, hipóteses, direitos e aprovações pendentes estão identificados.",
          "Nenhuma publicação ou comunicação externa foi efectuada."
        ]
      });
      if (!copy?.queued || !copy.task_id) {
        errors.push({ schedule_key: schedule.schedule_key, stage: "copy", reason: copy?.reason || "enqueue_failed" });
        continue;
      }

      const runId = crypto.randomUUID();
      const result = await env.DB.prepare(
        "INSERT OR IGNORE INTO agent_automation_runs(id,schedule_key,run_date,first_task_id,last_task_id,status) VALUES(?,?,?,?,?,'queued')"
      ).bind(runId, schedule.schedule_key, runDate, research.task_id, copy.task_id).run();
      if (Number(result?.meta?.changes || 0) === 1) queued += 1;
      else reused += 1;

      if (typeof options.logEvent === "function") {
        await options.logEvent(env, {
          type: "agent.automation_enqueued",
          actor_type: "system",
          actor_id: "agent-automation",
          entity_type: "agent_automation_run",
          entity_id: runId,
          message: "Automação diária de ideação encaminhada para RESEARCH e CREATOR.",
          payload: {
            schedule_key: schedule.schedule_key,
            run_date: runDate,
            research_task_id: research.task_id,
            copy_task_id: copy.task_id,
            idempotent: Number(result?.meta?.changes || 0) !== 1
          }
        }).catch(() => {});
      }
    } catch (error) {
      errors.push({
        schedule_key: schedule.schedule_key,
        reason: summarizeOperationalError(error)
      });
    }
  }
  return { status: errors.length ? "partial" : "ok", queued, reused, skipped, errors };
}

export async function syncAgentAutomationRuns(env) {
  if (!env?.DB) return false;
  try {
    await env.DB.prepare(
      "UPDATE agent_automation_runs SET status=CASE " +
      "WHEN EXISTS (SELECT 1 FROM tasks t WHERE t.id=agent_automation_runs.last_task_id AND t.status='completed' AND t.verification_status='passed') THEN 'completed' " +
      "WHEN EXISTS (SELECT 1 FROM tasks t WHERE t.id=agent_automation_runs.last_task_id AND t.status='completed' AND t.verification_status='needs_human_review' AND " + dependencyReadySql("t") + ") THEN 'needs_human_review' " +
      "WHEN EXISTS (SELECT 1 FROM tasks t WHERE t.id=agent_automation_runs.last_task_id AND t.status='cancelled') OR EXISTS (SELECT 1 FROM tasks t WHERE t.id=agent_automation_runs.first_task_id AND t.status='cancelled') THEN 'cancelled' " +
      "WHEN EXISTS (SELECT 1 FROM tasks t WHERE t.id=agent_automation_runs.last_task_id AND t.status='failed' AND t.attempt_count>=t.max_attempts) THEN 'failed' " +
      "WHEN EXISTS (SELECT 1 FROM tasks t WHERE t.id=agent_automation_runs.first_task_id AND t.status='failed' AND t.attempt_count>=t.max_attempts) THEN 'blocked' " +
      "WHEN EXISTS (SELECT 1 FROM tasks t WHERE t.id=agent_automation_runs.first_task_id AND t.status='in_progress') OR EXISTS (SELECT 1 FROM tasks t WHERE t.id=agent_automation_runs.last_task_id AND t.status='in_progress') THEN 'running' " +
      "ELSE 'queued' END, " +
      "last_error=CASE " +
      "WHEN EXISTS (SELECT 1 FROM tasks t WHERE t.id=agent_automation_runs.first_task_id AND t.status IN ('pending','in_progress')) OR EXISTS (SELECT 1 FROM tasks t WHERE t.id=agent_automation_runs.last_task_id AND t.status IN ('pending','in_progress')) THEN NULL " +
      "WHEN EXISTS (SELECT 1 FROM tasks t WHERE t.id=agent_automation_runs.last_task_id AND t.status='completed' AND t.verification_status IN ('passed','needs_human_review')) THEN NULL " +
      "ELSE COALESCE((SELECT t.last_error FROM tasks t WHERE t.id=agent_automation_runs.last_task_id),(SELECT t.last_error FROM tasks t WHERE t.id=agent_automation_runs.first_task_id)) END, " +
      "updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') " +
      "WHERE status NOT IN ('completed','cancelled')"
    ).run();
    return true;
  } catch {
    return false;
  }
}


export async function handleAgentAutomationRequest({ env, request, url, json, enqueueTask, logEvent, session }) {
  if (request.method === "POST" && url.pathname === "/api/admin/company-opening") {
    if (session?.role !== "founder") return json({error:"FOUNDER_ONLY"},403);
    if (typeof enqueueTask !== "function") return json({error:"COMPANY_OPENING_UNAVAILABLE"},503);
    try {
      const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Luanda",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).map(p=>[p.type,p.value]));
      const runDate=parts.year+"-"+parts.month+"-"+parts.day;
      const snapshot=await buildFounderOpeningSnapshot(env);
      const founder=await enqueueTask("FOUNDER_ADVISOR",{
        eventKey:"automation:daily_founder_briefing:"+runDate+":research",
        title:"Abertura diária — diagnóstico e plano do Fundador",
        description:[
          "ABERTURA DIÁRIA — ESPECIALISTA PESSOAL DO FUNDADOR.",
          "Resume tarefas concluídas, pendentes e falhadas, eventos recentes, estado dos agentes e utilização dos modelos a partir do snapshot real.",
          "Pesquisa oportunidades actuais em Angola, África e mercados lusófonos; cita fontes e datas, confirma elegibilidade, requisitos, custos, pagamentos e riscos.",
          "Entrega três prioridades, uma oportunidade principal, passos de validação, um desafio diário, conteúdo recomendado, métricas disponíveis e decisões do Fundador.",
          "Separa oportunidades pessoais, empresariais e conjuntas. Não inventes métricas ou rendimentos. Não contactar, publicar, candidatar-se, contratar ou gastar.",
          "SNAPSHOT OPERACIONAL: "+JSON.stringify(snapshot).slice(0,2200)
        ].join("\n"),
        priority:"high",executionChannel:"advanced",
        semanticCriteria:["Snapshot e resultados reais separados de dados ausentes.","Oportunidades com fontes, elegibilidade, custos, pagamentos e riscos.","Plano diário com passos, desafio e indicadores sem prometer rendimento.","Separação pessoal/empresa e nenhuma acção externa."]
      });
      if(!founder?.queued||!founder.task_id)return json({error:"FOUNDER_ADVISOR_UNAVAILABLE",detail:founder?.reason||"agent_unavailable"},503);
      const copy=await enqueueTask("CREATOR",{
        eventKey:"automation:daily_founder_briefing:"+runDate+":copy",
        title:"Abertura diária — conteúdos e desafios do dia",
        description:[
          "Prepara um plano editorial empresarial independente, usando apenas o conhecimento empresarial aprovado e os dados da Pechoty disponíveis para CREATOR.",
          "Não uses nem solicites o conteúdo pessoal do FOUNDER_ADVISOR. Se precisares de uma decisão do Fundador, regista-a como aprovação pendente, não como acesso a dados pessoais.",
          "Prepara calendário editorial do dia, ganchos, copy, guiões curtos, CTA e prompts para Canva/Adobe e direcção visual para PRODUCER.",
          "Propõe um desafio de conteúdo e um teste mensurável. Sem baseline, propõe primeiro recolha de dados.",
          "Material interno para revisão; não cria rascunhos externos, não agenda e não publica."
        ].join("\n"),
        priority:"normal",executionChannel:"advanced",
        semanticCriteria:["Conteúdo coerente com o briefing e fontes.","Prompts e formatos accionáveis por canal.","Sem publicação, agendamento ou contacto externo."]
      });
      if(!copy?.queued||!copy.task_id)return json({error:"CREATOR_UNAVAILABLE",founder_task_id:founder.task_id,detail:copy?.reason||"agent_unavailable"},503);
      if(typeof logEvent==="function")await logEvent(env,{type:"company.opening_started",actor_type:"founder",actor_id:"founder",entity_type:"agent_automation",entity_id:runDate,message:"O Fundador abriu o escritório; o briefing diário foi iniciado.",payload:{run_date:runDate,founder_task_id:founder.task_id,copy_task_id:copy.task_id,reused:!!(founder.reused&&copy.reused)}}).catch(()=>{});
      return json({ok:true,run_date:runDate,reused:!!(founder.reused&&copy.reused),tasks:{founder_advisor:founder.task_id,creator:copy.task_id},message:founder.reused?"A abertura diária já estava iniciada; as tarefas existentes foram reutilizadas.":"A abertura diária foi iniciada."},202);
    } catch(error) {
      return json({error:"COMPANY_OPENING_FAILED",detail:summarizeOperationalError(error)},503);
    }
  }
  if (request.method !== "GET" || url.pathname !== "/api/admin/automation") return null;
  try {
    const table = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='agent_automation_schedules'"
    ).first();
    if (!table) {
      return json({
        configured: false,
        status: "migration_required",
        required_migration: "0030_specialist_agents_and_workflows",
        schedules: [],
        runs: []
      }, 200);
    }

    const schedules = await env.DB.prepare(
      "SELECT s.schedule_key,s.title,s.agent_code,COALESCE(a.name,s.agent_code) AS agent_name," +
      "s.frequency,s.local_time,s.timezone,s.enabled,s.updated_at," +
      "(SELECT r.status FROM agent_automation_runs r WHERE r.schedule_key=s.schedule_key ORDER BY r.run_date DESC LIMIT 1) AS last_run_status," +
      "(SELECT r.run_date FROM agent_automation_runs r WHERE r.schedule_key=s.schedule_key ORDER BY r.run_date DESC LIMIT 1) AS last_run_date " +
      "FROM agent_automation_schedules s LEFT JOIN agents a ON a.code=s.agent_code " +
      "WHERE (?=1 OR s.agent_code<>'FOUNDER_ADVISOR') ORDER BY s.schedule_key"
    ).bind(session?.role==="founder"?1:0).all();

    const runs = await env.DB.prepare(
      "SELECT r.id,r.schedule_key,r.run_date,r.status,r.last_error,r.created_at,r.updated_at," +
      "r.first_task_id,r.last_task_id,first.status AS first_task_status,first.verification_status AS first_verification_status,first_agent.code AS first_agent_code," +
      "last.status AS last_task_status,last.verification_status AS last_verification_status,last_agent.code AS last_agent_code " +
      "FROM agent_automation_runs r " +
      "LEFT JOIN tasks first ON first.id=r.first_task_id " +
      "LEFT JOIN tasks last ON last.id=r.last_task_id " +
      "LEFT JOIN agents first_agent ON first_agent.id=first.agent_id " +
      "LEFT JOIN agents last_agent ON last_agent.id=last.agent_id " +
      "WHERE (?=1 OR (COALESCE(first_agent.code,'')<>'FOUNDER_ADVISOR' AND COALESCE(last_agent.code,'')<>'FOUNDER_ADVISOR')) " +
      "ORDER BY r.run_date DESC,r.created_at DESC LIMIT 20"
    ).bind(session?.role==="founder"?1:0).all();

    const scheduleRows = (schedules.results || [])
      .filter(item => session?.role==="founder" || (String(item.agent_code||"").toUpperCase()!=="FOUNDER_ADVISOR" && item.schedule_key!=="daily_founder_briefing"))
      .map(item => String(item.agent_code||"").toUpperCase()==="FOUNDER_ADVISOR" || item.schedule_key==="daily_founder_briefing"
        ? {...item,configured_enabled:Number(item.enabled)===1,enabled:0,execution_mode:"founder_triggered_manual"}
        : {...item,execution_mode:"scheduler"});
    const runRows = (runs.results || []).filter(item => session?.role==="founder" || (String(item.first_agent_code||"").toUpperCase()!=="FOUNDER_ADVISOR" && String(item.last_agent_code||"").toUpperCase()!=="FOUNDER_ADVISOR"));
    return json({
      configured: scheduleRows.length > 0,
      status: scheduleRows.some(item => Number(item.enabled) === 1) ? "ready" : "disabled",
      timezone: "Africa/Luanda",
      enabled_schedules: scheduleRows.filter(item => Number(item.enabled) === 1).length,
      schedules: scheduleRows,
      runs: runRows
    });
  } catch (error) {
    return json({
      configured: false,
      status: "unavailable",
      error: "AUTOMATION_STATUS_UNAVAILABLE",
      detail: summarizeOperationalError(error),
      schedules: [],
      runs: []
    }, 503);
  }
}
