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
    company: "Kwanza Exemplo Lda",
    service: "CRM inteligente",
    consent_status: "granted",
    message: "Precisamos de organizar pedidos comerciais recebidos pelo website e redes sociais, evitar duplicados e criar guiões internos.",
    utm_source: "instagram",
    email: "ana@kwanzaexemplo.ao"
  }, { activity_count: 1 });
  assert.equal(high.score, 100);
  assert.equal(high.tier, "high");
  assert.ok(high.evidence.length >= 6);

  const blocked = computeLeadScore({ consent_status: "withdrawn", company: "X", service: "Y", message: "Z".repeat(100) });
  assert.equal(blocked.score, 0);
  assert.equal(blocked.tier, "blocked");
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
  sqlite.prepare("INSERT INTO leads(id,name,email,company,service,message,consent_status) VALUES(?,?,?,?,?,?,?)")
    .run(leadId, "Ana Teste", "ana.teste@example.invalid", "Kwanza Exemplo Lda", "Organização CRM", "Precisamos de estruturar o funil comercial e evitar duplicados.", "granted");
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

  // Operator cannot approve service prices, mark won/realized, approve/send proposal, or export CRM
  const opSession = { role: "operator", actor_id: "op-1" };
  assert.equal((await call("PATCH", "/api/admin/crm/services/svc-pechoty-crm-leads-v1", { approved_price_minor: 500000, price_status: "approved" }, opSession)).status, 403);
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
