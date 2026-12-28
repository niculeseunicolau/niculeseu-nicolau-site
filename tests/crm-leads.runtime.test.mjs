import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrReuseLead, INSERT_LEAD_IF_NO_ACTIVE_MATCH_SQL, FIND_ACTIVE_LEAD_MATCH_SQL, RECORD_LEAD_PRIVACY_NOTICE_SQL } from '../worker/crm-leads.js';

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
  assert.equal(DB.calls[0].values[15], 0);
  assert.equal(DB.calls[0].values[16], null);
  assert.equal(DB.calls[0].values[17], 0);
});

test('CRM reuses an active matching lead and does not create another record', async () => {
  const DB = mockDb({ insertChanges: 0, existing: { id: 'lead-existing', status: 'qualified', source: 'website' } });
  const result = await createOrReuseLead({ DB }, lead);
  assert.deepEqual(result, { id: 'lead-existing', created: false, duplicate: true, status: 'qualified', source: 'website', privacy_notice_acknowledged: false });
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


test('CRM website privacy notice acknowledgement never grants commercial consent', async () => {
  const DB = mockDb({ insertChanges: 1 });
  await createOrReuseLead({ DB }, { ...lead, consent_status: 'unknown', privacy_notice_version: '2026-12-18-v2', privacy_notice_accepted: true });
  assert.equal(DB.calls[0].values[14], 'unknown');
  assert.equal(DB.calls[0].values[15], 1);
  assert.equal(DB.calls[0].values[16], '2026-12-18-v2');
  assert.equal(DB.calls[0].values[17], 1);
});


test('CRM rejects manual granted status when no explicit consent event exists', async () => {
  const DB = mockDb({ insertChanges: 1 });
  await assert.rejects(createOrReuseLead({ DB }, { ...lead, consent_status: 'granted', privacy_notice_version: 'privacy-v2', privacy_notice_accepted: true }), /CRM_LEAD_CONSENT_EVENT_REQUIRED/);
  assert.equal(DB.calls.length, 0);
});


test('CRM records only privacy notice acknowledgement on an existing agent-created lead', async () => {
  const DB = mockDb({ insertChanges: 0, existing: { id: 'lead-agent', status: 'new', source: 'agent' } });
  const result = await createOrReuseLead({ DB }, { ...lead, consent_status: 'unknown', privacy_notice_version: 'privacy-v2', privacy_notice_accepted: true });
  assert.equal(result.id, 'lead-agent');
  assert.equal(result.created, false);
  assert.equal(result.privacy_notice_acknowledged, true);
  assert.equal(DB.calls[2].sql, RECORD_LEAD_PRIVACY_NOTICE_SQL);
  assert.deepEqual(DB.calls[2].values, ['privacy-v2', 'lead-agent']);
});
