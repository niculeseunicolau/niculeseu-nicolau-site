import test from 'node:test';
import assert from 'node:assert/strict';
import { persistSocialDispatch } from '../worker/social-dispatch.js';

const input = {
  id: 'job-new',
  packageId: 'package-1',
  idempotencyKey: 'idem-key',
  payloadHash: 'payload-hash',
  channels: ['youtube', 'instagram'],
  scheduledFor: '2027-01-01T10:00:00+01:00',
  createdBy: 'founder-1'
};

function mockEnv({ batchError = null, existing = null } = {}) {
  const calls = { batches: [], reads: [] };
  const DB = {
    prepare(sql) {
      const statement = {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() { calls.reads.push({ sql, values: this.values }); return existing; }
      };
      return statement;
    },
    async batch(statements) {
      calls.batches.push(statements);
      if (batchError) throw batchError;
      return statements.map(() => ({ meta: { changes: 1 } }));
    }
  };
  return { env: { DB }, calls };
}

test('persists the job and every channel through one D1 batch', async () => {
  const { env, calls } = mockEnv();
  const result = await persistSocialDispatch(env, input);
  assert.deepEqual(result, { id: 'job-new', status: 'awaiting_founder_authorization', created: true });
  assert.equal(calls.batches.length, 1);
  assert.equal(calls.batches[0].length, 3);
  assert.match(calls.batches[0][0].sql, /INSERT INTO social_dispatch_jobs/);
  assert.deepEqual(calls.batches[0].slice(1).map(x => x.values[2]), input.channels);
  assert.equal(calls.reads.length, 0);
});

test('reuses the winner after a concurrent idempotency conflict', async () => {
  const { env, calls } = mockEnv({
    batchError: new Error('UNIQUE constraint failed: social_dispatch_jobs.idempotency_key'),
    existing: { id: 'job-winner', status: 'awaiting_founder_authorization' }
  });
  const result = await persistSocialDispatch(env, input);
  assert.deepEqual(result, { id: 'job-winner', status: 'awaiting_founder_authorization', created: false });
  assert.equal(calls.batches.length, 1);
  assert.equal(calls.batches[0].length, 3);
  assert.equal(calls.reads.length, 1);
  assert.match(calls.reads[0].sql, /WHERE idempotency_key=\?/);
});

test('propagates a failed batch when no idempotent winner exists', async () => {
  const failure = new Error('D1 batch failed');
  const { env, calls } = mockEnv({ batchError: failure });
  await assert.rejects(persistSocialDispatch(env, input), error => error === failure);
  assert.equal(calls.batches.length, 1);
  assert.equal(calls.reads.length, 1);
});
