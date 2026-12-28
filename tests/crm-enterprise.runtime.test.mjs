import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  handleEnterpriseCrmRequest,
  computeLeadScore,
  suggestCommercialOwner,
  csvEscape
} from "../worker/crm-enterprise.js";

const MIG_0048 = fs.readFileSync(new URL("../migrations/0048_enterprise_crm.sql", import.meta.url), "utf8");

function makeD1(sqlite) {
  return {
    prepare(sql) {
      let args = [];
      const stmt = {
        bind(...values) { args = values; return stmt; },
        async first() {
          const row = sqlite.prepare(sql).get(...args);
          return row ?? null;
        },
        async all() {
          const results = sqlite.prepare(sql).all(...args);
          return { results };
        },
        async run() {
          const info = sqlite.prepare(sql).run(...args);
          return { meta: { changes: Number(info.changes || 0) } };
        }
      };
      return stmt;
    },
    async batch(statements) {
      sqlite.exec("BEGIN");
      try {
        const out = [];
        for (const s of statements) out.push(await s.run());
        sqlite.exec("COMMIT");
        return out;
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
    }
  };
}

function createFixture({ withMigration0048 = true } = {}) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");
  sqlite.exec(`
    CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT NOT NULL);
    CREATE TABLE client_workspaces(id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active');
    CREATE TABLE customer_conversations(id TEXT PRIMARY KEY, workspace_id TEXT, channel TEXT, status TEXT, consent_status TEXT, last_message_at TEXT, created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
    CREATE TABLE leads(
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, company TEXT, service TEXT NOT NULL, message TEXT NOT NULL,
      locale TEXT DEFAULT 'pt', status TEXT DEFAULT 'new', source TEXT DEFAULT 'website',
      utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, utm_content TEXT, utm_term TEXT, landing_path TEXT,
      retention_until TEXT, consent_status TEXT DEFAULT 'unknown', privacy_notice_version TEXT, privacy_notice_accepted_at TEXT,
      created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    INSERT INTO client_workspaces(id, name, status) VALUES
      ('11111111-1111-4111-8111-111111111111', 'Workspace A', 'active'),
      ('22222222-2222-4222-8222-222222222222', 'Workspace B', 'active');
  `);
  if (withMigration0048) sqlite.exec(MIG_0048);
  const env = { DB: makeD1(sqlite) };
  const auditLogs = [];
  const events = [];
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  const call = async (method, path, body = null, session = { role: "founder", actor_id: "founder-1" }) => {
    const url = new URL("https://pechoty.test" + path);
    const req = new Request(url.toString(), {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined
    });
    return handleEnterpriseCrmRequest({
      env, request: req, url, session, json,
      logEvent: async (_e, ev) => events.push(ev),
      logSecurity: async (_e, ev) => auditLogs.push(ev)
    });
  };
  return { sqlite, env, call, auditLogs, events };
}

test("CRM enterprise fails closed with 503 when migration 0048 is missing", async () => {
  const { call } = createFixture({ withMigration0048: false });
  const res = await call("GET", "/api/admin/crm/summary");
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.equal(body.error, "CRM_ENTERPRISE_SCHEMA_NOT_READY");
  assert.equal(body.required_migration, "0048_enterprise_crm");
});

test("deterministic lead scoring explains evidence and blocks withdrawn consent", () => {
  const high = computeLeadScore({
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    company: "Kwanza Exemplo Lda",
    service: "CRM inteligente",
    consent_status: "granted",
    privacy_notice_version: "privacy-v1",
    privacy_notice_accepted_at: "2026-12-20T10:00:00.000Z",
    message: "Precisamos de organizar pedidos comerciais recebidos pelo website e redes sociais, evitar duplicados e criar guiões internos.",
    utm_source: "instagram",
    email: "ana@kwanzaexemplo.ao"
  }, {
    activity_count: 1,
    latest_consent_event: {
      subject_type: "lead", subject_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      purpose: "CRM follow-up", channel: "email", status: "granted", notice_version: "privacy-v1",
      occurred_at: "2026-12-20T10:00:00.000Z", source: "synthetic_form", evidence: "Synthetic consent receipt ref: score-001", recorded_by: "test-founder"
    }
  });
  assert.equal(high.score, 90);
  assert.equal(high.tier, "high");
  const emailEvidence = high.evidence.find(item => item.criterion === "email_domain_provided");
  assert.equal(emailEvidence.points, 0);
  assert.match(emailEvidence.detail, /não comprova/i);
  assert.ok(high.evidence.length >= 6);

  const unprovenGrant = computeLeadScore({ consent_status: "granted", company: "X", service: "Y", message: "Z".repeat(100) });
  assert.ok(!unprovenGrant.evidence.some(item => item.criterion === "explicit_consent_event_verified"));
  assert.equal(unprovenGrant.evidence.find(item => item.criterion === "consent_evidence_missing").points, 0);
  const mismatchedEvent = computeLeadScore({ id: "lead-a", consent_status: "granted", company: "X", service: "Y", message: "Z".repeat(100) }, {
    latest_consent_event: { subject_type: "lead", subject_id: "lead-b", purpose: "CRM", channel: "email", status: "granted", notice_version: "v1", occurred_at: "2026-12-20T10:00:00Z", source: "test", evidence: "synthetic evidence", recorded_by: "test" }
  });
  assert.equal(mismatchedEvent.evidence.find(item => item.criterion === "consent_evidence_missing").points, 0);
  const invalidTimestampEvent = computeLeadScore({ id: "lead-a", consent_status: "granted", company: "X", service: "Y", message: "Z".repeat(100) }, {
    latest_consent_event: { subject_type: "lead", subject_id: "lead-a", purpose: "CRM", channel: "email", status: "granted", notice_version: "v1", occurred_at: "2026-12-20 10:00:00", source: "test", evidence: "synthetic evidence", recorded_by: "test" }
  });
  assert.equal(invalidTimestampEvent.evidence.find(item => item.criterion === "consent_evidence_missing").points, 0);

  const blocked = computeLeadScore({ consent_status: "withdrawn", company: "X", service: "Y", message: "Z".repeat(100) });
  assert.equal(blocked.score, 0);
  assert.equal(blocked.tier, "blocked");
  const eventWithdrawal = computeLeadScore({ id: "lead-c", consent_status: "granted", company: "X", service: "Y", message: "Z".repeat(100) }, {
    latest_consent_event: { subject_type: "lead", subject_id: "lead-c", purpose: "CRM", channel: "email", status: "withdrawn", notice_version: "v1", occurred_at: "2026-12-20T10:00:00Z", source: "test", evidence: "synthetic revocation", recorded_by: "test" }
  });
  assert.equal(eventWithdrawal.score, 0);
  assert.equal(eventWithdrawal.tier, "blocked");
});

test("CRM service UI separates editing, proposal, and explicit Founder approval actions", () => {
  const html = fs.readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  assert.match(html, /id="crmServiceId"/);
  assert.match(html, /data-crm-edit-service/);
  assert.match(html, /id="crmServiceCancel"/);
  assert.match(html, /id="crmPriceApprove"/);
  assert.match(html, /price_status:\"pending_founder_approval\"/);
  assert.match(html, /price_status:\"approved\"/);
});

test("suggestCommercialOwner routes to valid business agents and never FOUNDER_ADVISOR", () => {
  assert.equal(suggestCommercialOwner("Atendimento WhatsApp"), "SUPPORT");
  assert.equal(suggestCommercialOwner("Pesquisa de mercado"), "RESEARCH");
  assert.equal(suggestCommercialOwner("Produção de vídeo"), "PRODUCER");
  assert.equal(suggestCommercialOwner("Copywriting editorial"), "CREATOR");
  assert.equal(suggestCommercialOwner("Campanha tráfego pago"), "MARKETING");
  assert.equal(suggestCommercialOwner("Qualquer coisa", "negotiation"), "SALES");
  assert.notEqual(suggestCommercialOwner("assunto pessoal fundador"), "FOUNDER_ADVISOR");
});

test("csvEscape neutralizes spreadsheet formula injection", () => {
  assert.equal(csvEscape("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
  assert.equal(csvEscape("+123"), "'+123");
  assert.equal(csvEscape("-1+1"), "'-1+1");
  assert.equal(csvEscape("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(csvEscape('a,"b"'), '"a,""b"""');
});

test("end-to-end CRM lifecycle: lead -> convert (idempotent) -> opportunity -> proposal -> RBAC -> post-sale -> export", async () => {
  const { call, sqlite, auditLogs } = createFixture();
  const leadId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const dupLeadId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  sqlite.prepare("INSERT INTO leads(id,name,email,company,service,message,consent_status,privacy_notice_version,privacy_notice_accepted_at) VALUES(?,?,?,?,?,?,?,?,?)")
    .run(leadId, "Ana Teste", "ana.teste@example.invalid", "Kwanza Exemplo Lda", "Organização CRM", "Precisamos de estruturar o funil comercial e evitar duplicados.", "granted", "privacy-v1", "2026-12-20T10:00:00.000Z");
  sqlite.prepare(`INSERT INTO crm_consent_events(id,subject_type,subject_id,purpose,channel,status,notice_version,occurred_at,source,evidence,recorded_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
    .run("consent-lead-e2e", "lead", leadId, "CRM follow-up", "email", "granted", "privacy-v1", "2026-12-20T10:00:00.000Z", "synthetic_form", "Synthetic consent receipt ref: e2e-001", "founder-1");
  sqlite.prepare("INSERT INTO leads(id,name,email,company,service,message,consent_status) VALUES(?,?,?,?,?,?,?)")
    .run(dupLeadId, "Ana Teste", "ana.teste@example.invalid", "Kwanza Exemplo Lda", "Pacote Editorial", "Segundo interesse distinto para o mesmo email.", "unknown");

  // Duplicate detection flags the email without auto-merging
  const dupsRes = await call("GET", "/api/admin/crm/duplicates");
  const dups = await dupsRes.json();
  assert.equal(dups.auto_merge_enabled, false);
  assert.equal(dups.duplicates.length, 1);
  assert.equal(dups.duplicates[0].count, 2);

  // Enriched lead shows deterministic score & duplicate flag
  const enrichedRes = await call("GET", "/api/admin/crm/leads/enriched");
  const enriched = await enrichedRes.json();
  assert.equal(enriched.count, 2);
  const firstLead = enriched.leads.find(l => l.id === leadId);
  assert.ok(firstLead.score >= 50);
  assert.equal(firstLead.duplicate_detected, true);

  // Explicit lead conversion is idempotent and preserves original lead row
  const conv1 = await (await call("POST", `/api/admin/crm/leads/${leadId}/convert`, { workspace_id: "11111111-1111-4111-8111-111111111111" })).json();
  assert.equal(conv1.already_converted, false);
  const conv2 = await (await call("POST", `/api/admin/crm/leads/${leadId}/convert`, {})).json();
  assert.equal(conv2.already_converted, true);
  assert.equal(conv2.opportunity_id, conv1.opportunity_id);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM leads WHERE id=?").get(leadId).c, 1);
  const convertedContact = sqlite.prepare("SELECT consent_status,consent_updated_at FROM crm_contacts WHERE id=?").get(conv1.contact_id);
  assert.equal(convertedContact.consent_status, "unknown", "lead-level consent must not be fabricated into contact-level consent");
  assert.equal(convertedContact.consent_updated_at, null, "privacy notice acknowledgement is not contact consent evidence");
  assert.equal(sqlite.prepare("SELECT consent_basis FROM crm_accounts WHERE id=?").get(conv1.account_id).consent_basis, "unknown");
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM crm_consent_events WHERE subject_type='contact' AND subject_id=?").get(conv1.contact_id).c, 0);

  // Operator cannot approve service prices, mark won/realized, approve/send proposal, or export CRM
  const opSession = { role: "operator", actor_id: "op-1" };
  assert.equal((await call("PATCH", "/api/admin/crm/services/svc-pechoty-crm-leads-v1", { approved_price_minor: 500000, price_status: "approved" }, opSession)).status, 403);
  const approveWithoutPrice = await call("PATCH", "/api/admin/crm/services/svc-pechoty-crm-leads-v1", { price_status: "approved" });
  assert.equal(approveWithoutPrice.status, 409, "Founder cannot approve a service without an explicit price");
  const approvedService = await call("PATCH", "/api/admin/crm/services/svc-pechoty-crm-leads-v1", { approved_price_minor: 500000, price_status: "approved" });
  assert.equal(approvedService.status, 200);
  assert.equal((await approvedService.json()).price_status, "approved");
  const noOpService = await call("PATCH", "/api/admin/crm/services/svc-pechoty-crm-leads-v1", { name: "Organização Comercial e Qualificação de Leads (CRM Inteligente)" });
  assert.equal(noOpService.status, 200);
  assert.equal((await noOpService.json()).price_status, "approved", "a no-op edit must not invalidate approval");
  const revisedService = await call("PATCH", "/api/admin/crm/services/svc-pechoty-crm-leads-v1", { scope_text: "Âmbito actualizado para validação sintética de serviços." }, opSession);
  assert.equal(revisedService.status, 200);
  assert.equal((await revisedService.json()).price_status, "pending_founder_approval", "commercial edits must invalidate prior approval");
  assert.equal((await call("PATCH", "/api/admin/crm/services/svc-pechoty-crm-leads-v1", { price_status: "approved" }, opSession)).status, 403);
  assert.equal((await call("PATCH", `/api/admin/crm/opportunities/${conv1.opportunity_id}`, { stage: "won", value_status: "realized" }, opSession)).status, 403);
  assert.equal((await call("GET", "/api/admin/crm/export?entity=leads&format=csv", null, opSession)).status, 403);

  // Proposal starts as draft, Founder approval required to approve_for_send
  const prop1 = await (await call("POST", "/api/admin/crm/proposals", {
    opportunity_id: conv1.opportunity_id,
    title: "Proposta CRM Inicial",
    scope_text: "Estruturação de funil comercial e deduplicação."
  })).json();
  assert.equal(prop1.version, 1);
  assert.equal(prop1.status, "draft");
  assert.equal((await call("PATCH", `/api/admin/crm/proposals/${prop1.id}`, { status: "approved_for_send" }, opSession)).status, 403);
  assert.equal((await call("PATCH", `/api/admin/crm/proposals/${prop1.id}`, { status: "approved_for_send" })).status, 200);

  // Workspace isolation check: Workspace B cannot read/update Workspace A account
  const tlOther = await call("GET", `/api/admin/crm/accounts/${conv1.account_id}/timeline?workspace_id=22222222-2222-4222-8222-222222222222`);
  assert.equal(tlOther.status, 403);
  const tlSame = await call("GET", `/api/admin/crm/accounts/${conv1.account_id}/timeline?workspace_id=11111111-1111-4111-8111-111111111111`);
  assert.equal(tlSame.status, 200);

  // Separate realized revenue vs estimated pipeline by currency
  await call("PATCH", `/api/admin/crm/opportunities/${conv1.opportunity_id}`, { estimated_value_minor: 15000000, stage: "won", value_status: "realized" });
  await call("POST", "/api/admin/crm/opportunities", {
    account_id: conv1.account_id,
    title: "Expansão Editorial USD",
    currency: "USD",
    estimated_value_minor: 50000,
    stage: "qualification"
  });
  const summary = await (await call("GET", "/api/admin/crm/summary")).json();
  const aoa = summary.financials_by_currency.find(f => f.currency === "AOA");
  const usd = summary.financials_by_currency.find(f => f.currency === "USD");
  assert.equal(aoa.realized_revenue_minor, 15000000);
  assert.equal(aoa.estimated_pipeline_minor, 0);
  assert.equal(usd.realized_revenue_minor, 0);
  assert.equal(usd.estimated_pipeline_minor, 50000);

  // Global search works across entities
  const search = await (await call("GET", "/api/admin/crm/search?q=kwanza")).json();
  assert.equal(search.results.accounts.length, 1);
  assert.equal(search.results.leads.length, 2);

  // Post-sale record works
  const ps = await call("POST", "/api/admin/crm/post-sale", {
    account_id: conv1.account_id,
    record_type: "onboarding",
    summary: "Arranque inicial do projecto sintético."
  });
  assert.equal(ps.status, 201);

  // Founder CSV export succeeds and logs security audit
  const csvRes = await call("GET", "/api/admin/crm/export?entity=accounts&format=csv");
  assert.equal(csvRes.status, 200);
  assert.ok((await csvRes.text()).includes("Kwanza Exemplo Lda"));
  assert.ok(auditLogs.some(ev => ev.type === "crm.data_exported"));

  // Rejects FOUNDER_ADVISOR as CRM owner
  const badOwner = await call("POST", "/api/admin/crm/accounts", { name: "Conta Inválida", owner_agent_code: "FOUNDER_ADVISOR" });
  assert.equal(badOwner.status, 422);
});


test("CRM never turns privacy notice acknowledgement into a synthetic consent event on lead conversion", async () => {
  const { call, sqlite } = createFixture();
  const leadId = "abababab-abab-4bab-8bab-abababababab";
  sqlite.prepare("INSERT INTO leads(id,name,email,company,service,message,consent_status,privacy_notice_version,privacy_notice_accepted_at) VALUES(?,?,?,?,?,?,?,?,?)")
    .run(leadId, "Lead sem consentimento", "notice-only@example.invalid", "Empresa Sintética", "CRM", "Pedido sintético com aviso lido, mas sem consentimento explícito registado.", "granted", "privacy-v1", "2026-12-20T10:00:00.000Z");
  const enriched = await (await call("GET", "/api/admin/crm/leads/enriched")).json();
  const lead = enriched.leads.find(row => row.id === leadId);
  assert.ok(lead);
  assert.ok(!lead.score_evidence.some(item => item.criterion === "explicit_consent_event_verified"));
  assert.equal(lead.score_evidence.find(item => item.criterion === "consent_evidence_missing").points, 0);

  const conversion = await (await call("POST", `/api/admin/crm/leads/${leadId}/convert`, {})).json();
  assert.equal(conversion.already_converted, false);
  assert.equal(sqlite.prepare("SELECT consent_status FROM crm_contacts WHERE id=?").get(conversion.contact_id).consent_status, "unknown");
  assert.equal(sqlite.prepare("SELECT consent_basis FROM crm_accounts WHERE id=?").get(conversion.account_id).consent_basis, "unknown");
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM crm_consent_events WHERE subject_type='contact' AND subject_id=?").get(conversion.contact_id).c, 0);
});

test("CRM rejects external client identities and treats workspace_id only as an internal staff filter", async () => {
  const { call } = createFixture();
  const external = await call("GET", "/api/admin/crm/summary?workspace_id=11111111-1111-4111-8111-111111111111", null, {
    role: "client", actor_id: "client-1", workspace_id: "11111111-1111-4111-8111-111111111111"
  });
  assert.equal(external.status, 403);
  assert.equal((await external.json()).error, "CRM_INTERNAL_STAFF_ONLY");

  const internal = await call("GET", "/api/admin/crm/summary?workspace_id=11111111-1111-4111-8111-111111111111", null, {
    role: "operator", actor_id: "operator-1"
  });
  assert.equal(internal.status, 200);
  const body = await internal.json();
  assert.equal(body.scope.scope_kind, "internal_staff_filter_only");
});

test("CRM consent is append-only, evidence-backed, and controls outbound activity recording", async () => {
  const { call, sqlite } = createFixture();
  const accountId = "33333333-3333-4333-8333-333333333333";
  sqlite.prepare("INSERT INTO crm_accounts(id,name,normalized_name,created_by) VALUES(?,?,?,?)")
    .run(accountId, "Conta Sintética", "conta sintetica", "founder-1");

  const inventedGrant = await call("POST", "/api/admin/crm/contacts", {
    account_id: accountId, full_name: "Contacto sem prova", email: "sem-prova@example.invalid", consent_status: "granted"
  });
  assert.equal(inventedGrant.status, 409);
  assert.equal((await inventedGrant.json()).error, "CONSENT_EVENT_REQUIRED");

  const contactRes = await call("POST", "/api/admin/crm/contacts", {
    account_id: accountId, full_name: "Contacto Sintético", email: "contacto@example.invalid"
  });
  assert.equal(contactRes.status, 201);
  const contactId = (await contactRes.json()).id;

  const withoutEvidence = await call("POST", "/api/admin/crm/consent", {
    subject_type: "contact", subject_id: contactId, purpose: "CRM follow-up", channel: "email",
    status: "granted", notice_version: "v1", source: "manual", evidence: "Synthetic receipt but no time"
  });
  assert.equal(withoutEvidence.status, 422);
  const withoutTimestamp = await call("POST", "/api/admin/crm/consent", {
    subject_type: "contact", subject_id: contactId, purpose: "CRM follow-up", channel: "email",
    status: "granted", notice_version: "v1", source: "manual", evidence: "Synthetic receipt missing timestamp"
  });
  assert.equal(withoutTimestamp.status, 422);

  const grant = await call("POST", "/api/admin/crm/consent", {
    subject_type: "contact", subject_id: contactId, purpose: "CRM follow-up", channel: "email",
    status: "granted", notice_version: "v1", source: "manual_evidence_capture",
    occurred_at: "2026-12-20T10:00:00.000Z", evidence: "Synthetic consent receipt ref: fixture-consent-001"
  });
  assert.equal(grant.status, 201);
  assert.equal(sqlite.prepare("SELECT consent_status FROM crm_contacts WHERE id=?").get(contactId).consent_status, "granted");

  const outbound = await call("POST", "/api/admin/crm/activities", {
    account_id: accountId, contact_id: contactId, activity_type: "message", subject: "Seguimento autorizado",
    direction: "outbound", channel: "email", purpose: "CRM follow-up", summary: "Registo sintético; nenhuma mensagem foi enviada."
  });
  assert.equal(outbound.status, 201);
  assert.equal((await outbound.json()).external_message_sent, false);

  const withdrawal = await call("POST", "/api/admin/crm/consent", {
    subject_type: "contact", subject_id: contactId, purpose: "CRM follow-up", channel: "email",
    status: "withdrawn", notice_version: "v1", source: "manual_withdrawal_capture",
    occurred_at: "2026-12-21T10:00:00.000Z", evidence: "Synthetic withdrawal receipt ref: fixture-withdrawal-001"
  });
  assert.equal(withdrawal.status, 201);
  assert.equal((await withdrawal.json()).current_state_updated, true);
  assert.equal(sqlite.prepare("SELECT consent_status FROM crm_contacts WHERE id=?").get(contactId).consent_status, "withdrawn");

  const staleGrant = await call("POST", "/api/admin/crm/consent", {
    subject_type: "contact", subject_id: contactId, purpose: "CRM follow-up", channel: "email",
    status: "granted", notice_version: "v1", source: "late_imported_record",
    occurred_at: "2026-12-19T10:00:00.000Z", evidence: "Synthetic older consent event imported late"
  });
  assert.equal(staleGrant.status, 201);
  assert.equal((await staleGrant.json()).current_state_updated, false, "older event must not overwrite the latest withdrawal projection");
  assert.equal(sqlite.prepare("SELECT consent_status FROM crm_contacts WHERE id=?").get(contactId).consent_status, "withdrawn");

  const blocked = await call("POST", "/api/admin/crm/activities", {
    account_id: accountId, contact_id: contactId, activity_type: "message", subject: "Seguimento bloqueado",
    direction: "outbound", channel: "email", purpose: "CRM follow-up"
  });
  assert.equal(blocked.status, 409);
  assert.equal((await blocked.json()).error, "CONSENT_REQUIRED_OR_WITHDRAWN");

  const history = await call("GET", `/api/admin/crm/consent?subject_type=contact&subject_id=${contactId}`);
  const events = await history.json();
  assert.equal(events.events.length, 3);
  assert.equal(events.events[0].status, "withdrawn");
  assert.equal(events.append_only, true);
  const eventId = events.events[0].id;
  assert.throws(() => sqlite.prepare("UPDATE crm_consent_events SET evidence='tampered' WHERE id=?").run(eventId), /CRM_CONSENT_EVENTS_APPEND_ONLY/);
  assert.throws(() => sqlite.prepare("DELETE FROM crm_consent_events WHERE id=?").run(eventId), /CRM_CONSENT_EVENTS_APPEND_ONLY/);

  const directPatch = await call("PATCH", `/api/admin/crm/contacts/${contactId}`, { consent_status: "granted" });
  assert.equal(directPatch.status, 409);
});

test("CRM rejects cross-account and cross-workspace activity relationships and scopes legacy leads", async () => {
  const { call, sqlite } = createFixture();
  const accountA = "33333333-3333-4333-8333-333333333333";
  const accountB = "44444444-4444-4444-8444-444444444444";
  sqlite.prepare("INSERT INTO crm_accounts(id,workspace_id,name,normalized_name,created_by) VALUES(?,?,?,?,?)")
    .run(accountA, "11111111-1111-4111-8111-111111111111", "Conta A", "conta a", "founder-1");
  sqlite.prepare("INSERT INTO crm_accounts(id,workspace_id,name,normalized_name,created_by) VALUES(?,?,?,?,?)")
    .run(accountB, "22222222-2222-4222-8222-222222222222", "Conta B", "conta b", "founder-1");
  const contactB = "55555555-5555-4555-8555-555555555555";
  sqlite.prepare("INSERT INTO crm_contacts(id,account_id,workspace_id,full_name,created_by) VALUES(?,?,?,?,?)")
    .run(contactB, accountB, "22222222-2222-4222-8222-222222222222", "Contacto B", "founder-1");

  const mismatch = await call("POST", "/api/admin/crm/activities", {
    account_id: accountA, contact_id: contactB, activity_type: "note", subject: "Ligação inconsistente"
  });
  assert.equal(mismatch.status, 409);
  assert.equal((await mismatch.json()).error, "CRM_RELATION_ACCOUNT_MISMATCH");

  const invalidWorkspace = await call("POST", "/api/admin/crm/activities", {
    account_id: accountA, workspace_id: "22222222-2222-4222-8222-222222222222",
    activity_type: "note", subject: "Workspace divergente"
  });
  assert.equal(invalidWorkspace.status, 409);
  assert.equal((await invalidWorkspace.json()).error, "CRM_RELATION_WORKSPACE_MISMATCH");

  const leadA = "66666666-6666-4666-8666-666666666666";
  const leadB = "77777777-7777-4777-8777-777777777777";
  sqlite.prepare("INSERT INTO leads(id,name,email,company,service,message,status,consent_status) VALUES(?,?,?,?,?,?,?,?)")
    .run(leadA, "Lead A", "shared@example.invalid", "Conta A", "CRM", "Necessidade A", "new", "unknown");
  sqlite.prepare("INSERT INTO leads(id,name,email,company,service,message,status,consent_status) VALUES(?,?,?,?,?,?,?,?)")
    .run(leadB, "Lead B", "shared@example.invalid", "Conta B", "CRM", "Necessidade B", "new", "unknown");
  sqlite.prepare("INSERT INTO crm_opportunities(id,account_id,lead_id,workspace_id,title,created_by) VALUES(?,?,?,?,?,?)")
    .run("88888888-8888-4888-8888-888888888888", accountA, leadA, "11111111-1111-4111-8111-111111111111", "Oportunidade A", "founder-1");
  sqlite.prepare("INSERT INTO crm_opportunities(id,account_id,lead_id,workspace_id,title,created_by) VALUES(?,?,?,?,?,?)")
    .run("99999999-9999-4999-8999-999999999999", accountB, leadB, "22222222-2222-4222-8222-222222222222", "Oportunidade B", "founder-1");

  const scopedSearch = await call("GET", "/api/admin/crm/search?q=shared&workspace_id=11111111-1111-4111-8111-111111111111");
  assert.deepEqual((await scopedSearch.json()).results.leads.map(item => item.id), [leadA]);
  const enriched = await call("GET", "/api/admin/crm/leads/enriched?workspace_id=11111111-1111-4111-8111-111111111111");
  assert.deepEqual((await enriched.json()).leads.map(item => item.id), [leadA]);
  const duplicatesA = await call("GET", "/api/admin/crm/duplicates?workspace_id=11111111-1111-4111-8111-111111111111");
  assert.equal((await duplicatesA.json()).duplicates.filter(item => item.entity === "lead").length, 0);
  const duplicatesAll = await call("GET", "/api/admin/crm/duplicates");
  assert.equal((await duplicatesAll.json()).duplicates.filter(item => item.entity === "lead").length, 1);

  const exported = await call("GET", "/api/admin/crm/export?entity=leads&format=json&workspace_id=11111111-1111-4111-8111-111111111111");
  assert.equal(exported.status, 200);
  assert.deepEqual((await exported.json()).rows.map(item => item.id), [leadA]);
});
