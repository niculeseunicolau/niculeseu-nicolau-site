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

export async function enqueueDueAgentAutomationSchedules(env, options = {}) {
  if (!env?.DB || typeof options.enqueueTask !== "function") {
    return { status: "unavailable", queued: 0, reused: 0, skipped: 0 };
  }
  let schedules;
  try {
    schedules = await env.DB.prepare(
      "SELECT schedule_key,title,agent_code,frequency,local_time,timezone,enabled FROM agent_automation_schedules WHERE enabled=1 ORDER BY schedule_key"
    ).all();
  } catch {
    return { status: "schema_unavailable", queued: 0, reused: 0, skipped: 0 };
  }

  let queued = 0;
  let reused = 0;
  let skipped = 0;
  const errors = [];
  for (const schedule of schedules.results || []) {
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

      const research = await options.enqueueTask(env, schedule.agent_code, {
        eventKey: "automation:" + schedule.schedule_key + ":" + runDate + ":research",
        title: schedule.title + " — pesquisa e ideação",
        description: [
          "AUTOMAÇÃO RECORRENTE — ETAPA 1/2: INTELIGÊNCIA E IDEAÇÃO.",
          "Usa o objectivo editorial, a memória empresarial aprovada, os conteúdos anteriores disponíveis e feedback autorizado.",
          "Gera entre 5 e 8 ideias distintas apenas quando houver fundamento. Para cada ideia indica problema, público, evidência disponível, hipótese, diferenciação, esforço, risco e prioridade.",
          "Cria para cada ideia seleccionada um briefing para o Copywriter CREATOR: objectivo, público, ângulo, mensagem central, formato, fontes, restrições, CTA permitido e prompt de criação.",
          "Distingue factos de hipóteses. Não inventes tendências, métricas, preços, concorrentes ou feedback. Sem pesquisa web realmente executada, declara que a actualidade externa não foi verificada.",
          "A entrega será encaminhada automaticamente para CREATOR apenas depois de esta tarefa ser concluída e verificada. Não publicar, enviar mensagens, contratar ou gastar dinheiro."
        ].join("\n"),
        priority: "normal",
        executionChannel: "advanced",
        semanticCriteria: [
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
        title: schedule.title + " — copywriting e produção de rascunhos",
        description: [
          "AUTOMAÇÃO RECORRENTE — ETAPA 2/2: COPYWRITING.",
          "Recebe e utiliza a entrega verificada da tarefa antecedente de RESEARCH, incluída no contexto da dependência.",
          "Transforma os briefings aprovados no próprio resultado antecedente em rascunhos prontos: gancho, copy, legenda, guião quando aplicável, CTA, variantes por canal e prompts visuais/audiovisuais.",
          "Regista fontes, pressupostos, direitos e elementos que exigem validação. Não inventes dados, testemunhos, preços, promessas ou resultados.",
          "Produz apenas material interno para revisão. Não cria rascunhos em plataformas externas, não agenda e não publica."
        ].join("\n"),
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
        reason: String(error?.message || error).slice(0, 180)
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
      "WHEN EXISTS (SELECT 1 FROM tasks t WHERE t.id=agent_automation_runs.last_task_id AND t.status='cancelled') THEN 'cancelled' " +
      "WHEN EXISTS (SELECT 1 FROM tasks t WHERE t.id=agent_automation_runs.last_task_id AND t.status='failed' AND t.attempt_count>=t.max_attempts) THEN 'failed' " +
      "WHEN EXISTS (SELECT 1 FROM tasks t WHERE t.id=agent_automation_runs.first_task_id AND t.status='failed' AND t.attempt_count>=t.max_attempts) THEN 'blocked' " +
      "ELSE 'queued' END, " +
      "last_error=COALESCE((SELECT t.last_error FROM tasks t WHERE t.id=agent_automation_runs.last_task_id), " +
      "(SELECT t.last_error FROM tasks t WHERE t.id=agent_automation_runs.first_task_id)), " +
      "updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') " +
      "WHERE status NOT IN ('completed','cancelled','failed','blocked')"
    ).run();
    return true;
  } catch {
    return false;
  }
}


export async function handleAgentAutomationRequest({ env, request, url, json }) {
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
      "FROM agent_automation_schedules s LEFT JOIN agents a ON a.code=s.agent_code ORDER BY s.schedule_key"
    ).all();

    const runs = await env.DB.prepare(
      "SELECT r.id,r.schedule_key,r.run_date,r.status,r.last_error,r.created_at,r.updated_at," +
      "r.first_task_id,r.last_task_id,first.status AS first_task_status,first.verification_status AS first_verification_status," +
      "last.status AS last_task_status,last.verification_status AS last_verification_status " +
      "FROM agent_automation_runs r " +
      "LEFT JOIN tasks first ON first.id=r.first_task_id " +
      "LEFT JOIN tasks last ON last.id=r.last_task_id " +
      "ORDER BY r.run_date DESC,r.created_at DESC LIMIT 20"
    ).all();

    const scheduleRows = schedules.results || [];
    const runRows = runs.results || [];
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
      detail: String(error?.message || error).slice(0, 160),
      schedules: [],
      runs: []
    }, 503);
  }
}
