import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createOrReuseLead } from "../worker/crm-leads.js";

function createDb() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE leads(
      id TEXT PRIMARY KEY, name TEXT, email TEXT NOT NULL, company TEXT, service TEXT NOT NULL,
      message TEXT, locale TEXT, status TEXT, source TEXT, retention_until TEXT,
      utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, utm_content TEXT, utm_term TEXT, landing_path TEXT,
      consent_status TEXT NOT NULL DEFAULT 'unknown', privacy_notice_version TEXT, privacy_notice_accepted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `);
  const env = { DB: { prepare(sql) {
    let params = [];
    const statement = {
      bind(...values) { params = values; return statement; },
      async first() { return sqlite.prepare(sql).get(...params) ?? null; },
      async run() { const result = sqlite.prepare(sql).run(...params); return { meta: { changes: Number(result.changes || 0) } }; }
    };
    return statement;
  } } };
  return { sqlite, env };
}

const baseLead = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Lead Sintético",
  email: "lead@example.invalid",
  service: "CRM inteligente",
  message: "Pedido de contacto sintético para teste de consentimento.",
  consent_status: "unknown",
  privacy_notice_version: "privacy-v2",
  privacy_notice_accepted: true
};

test("privacy notice acknowledgement is stored separately from explicit consent", async () => {
  const { sqlite, env } = createDb();
  const result = await createOrReuseLead(env, baseLead);
  assert.equal(result.created, true);
  const row = sqlite.prepare("SELECT consent_status,privacy_notice_version,privacy_notice_accepted_at FROM leads WHERE id=?").get(baseLead.id);
  assert.equal(row.consent_status, "unknown");
  assert.equal(row.privacy_notice_version, "privacy-v2");
  assert.ok(row.privacy_notice_accepted_at);
  sqlite.close();
});

test("an explicit granted field is rejected unless a real consent event is recorded separately", async () => {
  const { sqlite, env } = createDb();
  await assert.rejects(
    createOrReuseLead(env, { ...baseLead, consent_status: "granted" }),
    /CRM_LEAD_CONSENT_EVENT_REQUIRED/
  );
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS total FROM leads").get().total, 0);
  sqlite.close();
});

test("duplicate notice acknowledgement never overwrites an existing withdrawal", async () => {
  const { sqlite, env } = createDb();
  await createOrReuseLead(env, { ...baseLead, privacy_notice_accepted: false });
  sqlite.prepare("UPDATE leads SET consent_status='withdrawn' WHERE id=?").run(baseLead.id);
  const duplicate = await createOrReuseLead(env, { ...baseLead, id: "22222222-2222-4222-8222-222222222222" });
  assert.equal(duplicate.duplicate, true);
  const row = sqlite.prepare("SELECT consent_status,privacy_notice_version FROM leads WHERE id=?").get(baseLead.id);
  assert.equal(row.consent_status, "withdrawn");
  assert.equal(row.privacy_notice_version, "privacy-v2");
  sqlite.close();
});
