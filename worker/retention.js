const RETENTION_DAYS = 30;

/**
 * Idempotent daily retention. Sensitive/security/audit and legal evidence is not
 * deleted by this routine. Task identities are retained while their free-text
 * payloads are minimised, preventing broken task references and false history.
 */
export async function cleanupOperationalRetention(env) {
  const table = await env.DB.prepare("SELECT 1 AS available FROM sqlite_master WHERE type='table' AND name='retention_runs'").first().catch(() => null);
  if (!table) return { skipped: "migration_required", retention_days: RETENTION_DAYS };
  const mediaJobsTable = await env.DB.prepare("SELECT 1 AS available FROM sqlite_master WHERE type='table' AND name='media_generation_jobs'").first().catch(() => null);
  const retentionColumns = await env.DB.prepare("PRAGMA table_info(retention_runs)").all().catch(() => ({ results: [] }));
  const hasMediaJobsRedacted = (retentionColumns.results || []).some(column => column.name === "media_jobs_redacted");
  const day = await env.DB.prepare("SELECT date('now') AS run_date").first();
  const runDate = String(day?.run_date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(runDate)) throw new Error("Unable to resolve UTC retention date.");

  const claim = await env.DB.prepare(
    "INSERT OR IGNORE INTO retention_runs(run_date) VALUES(?)"
  ).bind(runDate).run();
  if (Number(claim?.meta?.changes || 0) !== 1) return { skipped: "already_processed_today", run_date: runDate };

  try {
    const statements = [
      env.DB.prepare(
        "UPDATE tasks SET status=CASE WHEN status IN ('pending','failed') THEN 'cancelled' ELSE status END, archived_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'), archived_by='retention_policy', archive_reason='retention_30_days', description='', result=NULL, result_json=NULL, last_error=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE archived_at IS NULL AND status IN ('pending','failed','completed','cancelled') AND COALESCE(updated_at,created_at) < strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days') AND (lease_expires_at IS NULL OR lease_expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ','now'))"
      ),
      env.DB.prepare(
        "UPDATE task_runs SET input_text='[redacted: 30-day retention]',output_text=NULL,error_text=NULL WHERE status IN ('completed','failed') AND COALESCE(finished_at,started_at) < strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days') AND task_id IN (SELECT id FROM tasks WHERE archived_by='retention_policy') AND (COALESCE(input_text,'')<>'[redacted: 30-day retention]' OR output_text IS NOT NULL OR error_text IS NOT NULL)"
      ),
      env.DB.prepare(
        "UPDATE task_tool_executions SET arguments_summary_json='{}',result_json=NULL,error_text=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE status IN ('completed','failed') AND COALESCE(finished_at,updated_at,created_at) < strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days') AND task_id IN (SELECT id FROM tasks WHERE archived_by='retention_policy') AND (arguments_summary_json<>'{}' OR result_json IS NOT NULL OR error_text IS NOT NULL)"
      ),
      env.DB.prepare(
        "DELETE FROM department_messages WHERE created_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days')"
      ),
      env.DB.prepare(
        "DELETE FROM operational_events WHERE created_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days') AND lower(event_type) NOT LIKE 'security.%' AND lower(event_type) NOT LIKE '%consent%' AND lower(event_type) NOT LIKE '%approval%' AND lower(event_type) NOT LIKE '%contract%' AND lower(event_type) NOT LIKE '%payment%' AND lower(event_type) NOT LIKE '%legal%' AND lower(event_type) NOT LIKE '%privacy%' AND COALESCE(lower(entity_type),'') NOT IN ('approval','contract','payment','legal_evidence','consent')"
      ),
      env.DB.prepare(
        "UPDATE ai_conversations SET status='closed' WHERE channel='internal' AND status='open' AND updated_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days')"
      ),
      env.DB.prepare(
        "DELETE FROM ai_conversations WHERE channel='internal' AND status='closed' AND updated_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days')"
      ),
      env.DB.prepare(
        "UPDATE customer_conversations SET status='closed',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE status IN ('open','waiting_customer','waiting_team') AND retention_until IS NOT NULL AND retention_until <= strftime('%Y-%m-%dT%H:%M:%fZ','now')"
      ),
      env.DB.prepare(
        "DELETE FROM customer_conversations WHERE status='closed' AND retention_until IS NOT NULL AND retention_until <= strftime('%Y-%m-%dT%H:%M:%fZ','now') AND NOT EXISTS (SELECT 1 FROM customer_appointments a WHERE a.conversation_id=customer_conversations.id AND a.status IN ('requested','confirmed'))"
      ),
      env.DB.prepare(
        "DELETE FROM leads WHERE status IN ('new','contacted','qualified','proposal_sent','lost') AND retention_until IS NOT NULL AND retention_until <= strftime('%Y-%m-%dT%H:%M:%fZ','now')"
      ),
      env.DB.prepare(
        "DELETE FROM contact_rate_limits WHERE created_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-24 hours')"
      ),
    ];
    if (mediaJobsTable) statements.push(env.DB.prepare(
      "UPDATE media_generation_jobs SET input_json='{}',result_json=NULL,metadata_json='{}',error_text=NULL,object_key=NULL,provider_operation_id=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),version=version+1 WHERE retention_expires_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') AND status IN ('completed','failed','blocked','cancelled','awaiting_approval') AND (input_json<>'{}' OR result_json IS NOT NULL OR metadata_json<>'{}' OR error_text IS NOT NULL OR object_key IS NOT NULL OR provider_operation_id IS NOT NULL)"
    ));
    const results = await env.DB.batch(statements);

    const counts = {
      tasks_archived: Number(results[0]?.meta?.changes || 0),
      task_runs_redacted: Number(results[1]?.meta?.changes || 0),
      tool_runs_redacted: Number(results[2]?.meta?.changes || 0),
      department_messages_deleted: Number(results[3]?.meta?.changes || 0),
      operational_events_deleted: Number(results[4]?.meta?.changes || 0),
      ai_conversations_deleted: Number(results[6]?.meta?.changes || 0),
      customer_conversations_deleted: Number(results[8]?.meta?.changes || 0),
      leads_deleted: Number(results[9]?.meta?.changes || 0),
      media_jobs_redacted: mediaJobsTable ? Number(results[11]?.meta?.changes || 0) : 0
    };
    if (hasMediaJobsRedacted) {
      await env.DB.prepare(
        "UPDATE retention_runs SET tasks_archived=?,task_runs_redacted=?,tool_runs_redacted=?,department_messages_deleted=?,operational_events_deleted=?,ai_conversations_deleted=?,customer_conversations_deleted=?,leads_deleted=?,media_jobs_redacted=? WHERE run_date=?"
      ).bind(counts.tasks_archived,counts.task_runs_redacted,counts.tool_runs_redacted,counts.department_messages_deleted,counts.operational_events_deleted,counts.ai_conversations_deleted,counts.customer_conversations_deleted,counts.leads_deleted,counts.media_jobs_redacted,runDate).run();
    } else {
      await env.DB.prepare(
        "UPDATE retention_runs SET tasks_archived=?,task_runs_redacted=?,tool_runs_redacted=?,department_messages_deleted=?,operational_events_deleted=?,ai_conversations_deleted=?,customer_conversations_deleted=?,leads_deleted=? WHERE run_date=?"
      ).bind(counts.tasks_archived,counts.task_runs_redacted,counts.tool_runs_redacted,counts.department_messages_deleted,counts.operational_events_deleted,counts.ai_conversations_deleted,counts.customer_conversations_deleted,counts.leads_deleted,runDate).run();
    }
    return { run_date: runDate, retention_days: RETENTION_DAYS, ...counts };
  } catch (error) {
    await env.DB.prepare("DELETE FROM retention_runs WHERE run_date=?").bind(runDate).run().catch(() => {});
    throw error;
  }
}
