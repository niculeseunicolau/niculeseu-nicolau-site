import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrReuseLead, INSERT_LEAD_IF_NO_ACTIVE_MATCH_SQL, FIND_ACTIVE_LEAD_MATCH_SQL, GRANT_LEAD_CONSENT_SQL } from '../worker/crm-leads.js';

function mockDb({ insertChanges = 1, existing = null } = {}) {
  const calls = [];
  return {
    calls,
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async run() { calls.push({ kind: sql === INSERT_LEAD_IF_NO_ACTIVE_MATCH_SQL ? 'insert' : 'update', sql, values }); return { meta: { changes: sql === INSERT_LEAD_IF_NO_ACTIVE_MATCH_SQL ? insertChanges : 1 } }; },
            async first() { calls.push({ kind: 'lookup', sql, values }); return existing; }
          };
        }
      };
    }
  };
}

const lead = { id: 'lead-new', name: 'Cliente', email: ' CLIENTE@example.com ', service: 'Produção', message: 'Pedido de orçamento', source: 'website' };

test('CRM creates a new lead with a 30-day retention window and atomic active-match guard', async () => {
  const DB = mockDb({ insertChanges: 1 });
  const result = await createOrReuseLead({ DB }, lead);
  assert.deepEqual(result, { id: 'lead-new', created: true, duplicate: false, status: 'new' });
  assert.equal(DB.calls.length, 1);
  assert.match(DB.calls[0].sql, /INSERT INTO leads[\s\S]*WHERE NOT EXISTS/);
  assert.match(DB.calls[0].sql, /retention_until[\s\S]*\+30 days/);
  assert.match(DB.calls[0].sql, /lower\(trim\(email\)\)=lower\(trim\(\?\)\)/);
  assert.match(DB.calls[0].sql, /lower\(trim\(service\)\)=lower\(trim\(\?\)\)/);
  assert.equal(DB.calls[0].values[14], 'unknown');
  assert.equal(DB.calls[0].values[16], 'unknown');
});

test('CRM reuses an active matching lead and does not create another record', async () => {
  const DB = mockDb({ insertChanges: 0, existing: { id: 'lead-existing', status: 'qualified', source: 'website' } });
  const result = await createOrReuseLead({ DB }, lead);
  assert.deepEqual(result, { id: 'lead-existing', created: false, duplicate: true, status: 'qualified', source: 'website', consent_updated: false });
  assert.equal(DB.calls.length, 2);
  assert.equal(DB.calls[1].sql, FIND_ACTIVE_LEAD_MATCH_SQL);
});

test('CRM refuses an ambiguous insert conflict without an existing active lead', async () => {
  const DB = mockDb({ insertChanges: 0, existing: null });
  await assert.rejects(createOrReuseLead({ DB }, lead), /CRM_LEAD_DEDUPE_STATE_CONFLICT/);
});

test('CRM requires an email, service, identifier and D1 binding', async () => {
  await assert.rejects(createOrReuseLead({}, lead), /CRM_LEAD_ARGUMENTS_INVALID/);
  await assert.rejects(createOrReuseLead({ DB: mockDb() }, { ...lead, email: '' }), /CRM_LEAD_ARGUMENTS_INVALID/);
});


test('CRM website lead consent remains explicitly granted only after privacy notice acceptance', async () => {
  const DB = mockDb({ insertChanges: 1 });
  await createOrReuseLead({ DB }, { ...lead, consent_status: 'granted', privacy_notice_version: '2026-12-18-v2' });
  assert.equal(DB.calls[0].values[14], 'granted');
  assert.equal(DB.calls[0].values[15], '2026-12-18-v2');
  assert.equal(DB.calls[0].values[16], 'granted');
});


test('CRM records explicit website consent on an existing agent-created lead without creating a duplicate', async () => {
  const DB = mockDb({ insertChanges: 0, existing: { id: 'lead-agent', status: 'new', source: 'agent' } });
  const result = await createOrReuseLead({ DB }, { ...lead, consent_status: 'granted', privacy_notice_version: 'privacy-v2' });
  assert.equal(result.id, 'lead-agent');
  assert.equal(result.created, false);
  assert.equal(result.consent_updated, true);
  assert.equal(DB.calls[2].sql, GRANT_LEAD_CONSENT_SQL);
  assert.deepEqual(DB.calls[2].values, ['privacy-v2', 'lead-agent']);
});
