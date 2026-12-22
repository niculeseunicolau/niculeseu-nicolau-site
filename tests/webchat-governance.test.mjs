import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const worker = readFileSync(new URL('../worker/index.js', import.meta.url), 'utf8');
const routeStart = worker.indexOf('const publicChatMatch=');
const routeEnd = worker.indexOf('if(!url.pathname.startsWith("/api/admin/"))', routeStart);
const publicRoute = worker.slice(routeStart, routeEnd);

test('public webchat queues every inbound message for human review', () => {
  assert.ok(routeStart >= 0 && routeEnd > routeStart, 'public webchat route is present');
  assert.match(publicRoute, /eventKey:"webchat_review:"\+inboundMessageId/);
  assert.match(publicRoute, /queued_for_human_review:reviewQueued/);
  assert.match(publicRoute, /status=CASE WHEN status=\'escalated\' OR \?=1 THEN \'escalated\' ELSE \'waiting_team\' END/);
  assert.match(publicRoute, /const answer=urgentClinical/);
  assert.match(publicRoute, /contacte os serviços de emergência locais/);
  assert.match(publicRoute, /const answer=urgentClinical[\s\S]*reviewQueued/);
});

test('public webchat does not generate or persist an automatic AI reply', () => {
  assert.doesNotMatch(publicRoute, /runModel\(env,"gemini"/);
  assert.doesNotMatch(publicRoute, /direction,content,sender_type,delivery_status\) VALUES\(\?,\?,'outbound',\?,'agent','sent'\)/);
});

test('only human-approved outbound messages are exposed to public polling', () => {
  assert.match(publicRoute, /sender_type='human' AND direction='outbound'/);
});

test('webchat reports when human-review enqueue fails', () => {
  assert.match(publicRoute, /const reviewResult=await enqueueEventTask/);
  assert.match(publicRoute, /return \{queued:false,reason:"dispatch_failed"\}/);
  assert.match(publicRoute, /const reviewQueued=reviewResult\?\.queued===true/);
  assert.match(publicRoute, /queued_for_human_review:reviewQueued/);
  assert.match(publicRoute, /não foi possível encaminhá-la para a fila de atendimento/);
});
