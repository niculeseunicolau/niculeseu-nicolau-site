export const INSERT_LEAD_IF_NO_ACTIVE_MATCH_SQL = `
INSERT INTO leads(
 id,name,email,company,service,message,locale,status,source,retention_until,
 utm_source,utm_medium,utm_campaign,utm_content,utm_term,landing_path,
 consent_status,privacy_notice_version,privacy_notice_accepted_at
)
SELECT ?,?,?,?,?,?,?,'new',?,strftime('%Y-%m-%dT%H:%M:%fZ','now','+30 days'),?,?,?,?,?,?,?,
 CASE WHEN ?=1 THEN ? ELSE NULL END,
 CASE WHEN ?=1 THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE NULL END
WHERE NOT EXISTS (
 SELECT 1 FROM leads
 WHERE lower(trim(email))=lower(trim(?))
   AND lower(trim(service))=lower(trim(?))
   AND COALESCE(retention_until,strftime('%Y-%m-%dT%H:%M:%fZ',created_at,'+30 days')) > strftime('%Y-%m-%dT%H:%M:%fZ','now')
)`;

export const RECORD_LEAD_PRIVACY_NOTICE_SQL = `
UPDATE leads
SET privacy_notice_version=?,
    privacy_notice_accepted_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
    updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE id=?`;

export const FIND_ACTIVE_LEAD_MATCH_SQL = `
SELECT id,status,source,created_at
FROM leads
WHERE lower(trim(email))=lower(trim(?))
  AND lower(trim(service))=lower(trim(?))
  AND COALESCE(retention_until,strftime('%Y-%m-%dT%H:%M:%fZ',created_at,'+30 days')) > strftime('%Y-%m-%dT%H:%M:%fZ','now')
ORDER BY created_at DESC,id DESC
LIMIT 1`;

export async function createOrReuseLead(env, lead) {
  if (!env?.DB?.prepare || !lead?.id || !lead?.email || !lead?.service) throw new Error("CRM_LEAD_ARGUMENTS_INVALID");
  if (lead.consent_status === "granted") throw new Error("CRM_LEAD_CONSENT_EVENT_REQUIRED");
  const consent = lead.consent_status === "withdrawn" ? "withdrawn" : "unknown";
  const noticeAccepted = lead.privacy_notice_accepted === true ? 1 : 0;
  const values = [
    lead.id, lead.name, lead.email, lead.company || null, lead.service, lead.message,
    lead.locale || "pt", lead.source || "website", lead.utm_source || null,
    lead.utm_medium || null, lead.utm_campaign || null, lead.utm_content || null,
    lead.utm_term || null, lead.landing_path || null, consent,
    noticeAccepted, lead.privacy_notice_version || null, noticeAccepted, lead.email, lead.service
  ];
  const inserted = await env.DB.prepare(INSERT_LEAD_IF_NO_ACTIVE_MATCH_SQL).bind(...values).run();
  if (Number(inserted?.meta?.changes || 0) === 1) return { id: lead.id, created: true, duplicate: false, status: "new" };
  const existing = await env.DB.prepare(FIND_ACTIVE_LEAD_MATCH_SQL).bind(lead.email, lead.service).first();
  if (!existing?.id) throw new Error("CRM_LEAD_DEDUPE_STATE_CONFLICT");
  if (noticeAccepted) {
    await env.DB.prepare(RECORD_LEAD_PRIVACY_NOTICE_SQL).bind(lead.privacy_notice_version || null, existing.id).run();
  }
  return { id: String(existing.id), created: false, duplicate: true, status: String(existing.status || "new"), source: String(existing.source || ""), privacy_notice_acknowledged: Boolean(noticeAccepted) };
}
