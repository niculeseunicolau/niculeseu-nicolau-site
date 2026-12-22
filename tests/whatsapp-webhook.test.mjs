import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { extractWhatsAppInboundMessages, readWhatsAppRequestBody, verifyWhatsAppSignature } from '../worker/whatsapp.js';

const body = Buffer.from('{"object":"whatsapp_business_account"}');
const secret = 'test-app-secret';
const signature = 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');

test('WhatsApp webhook accepts only a valid HMAC SHA-256 signature', async () => {
  assert.equal(await verifyWhatsAppSignature(body, signature, secret), true);
  assert.equal(await verifyWhatsAppSignature(body, signature, ''), false);
  assert.equal(await verifyWhatsAppSignature(body, 'sha1=invalid', secret), false);
  assert.equal(await verifyWhatsAppSignature(Buffer.from('tampered'), signature, secret), false);
});

test('WhatsApp webhook extracts text and interactive inbound messages only', () => {
  const messages = extractWhatsAppInboundMessages({
    entry: [{ changes: [{ value: {
      metadata: { phone_number_id: '1234567890' },
      contacts: [{ wa_id: '244923456789', profile: { name: 'Cliente' } }],
      messages: [
        { id: 'wamid.text', from: '244923456789', type: 'text', text: { body: 'Preciso de apoio.' } },
        { id: 'wamid.interactive', from: '244923456789', type: 'interactive', interactive: { button_reply: { title: 'Agendar' } } },
        { id: 'wamid.image', from: '244923456789', type: 'image', image: { id: 'media-1' } }
      ],
      statuses: [{ id: 'wamid.status', status: 'delivered' }]
    } }] }]
  });
  assert.equal(messages.length, 3);
  assert.equal(messages[0].content, 'Preciso de apoio.');
  assert.equal(messages[0].customerName, 'Cliente');
  assert.equal(messages[1].content, 'Agendar');
  assert.match(messages[2].content, /image recebida/);
  assert.equal(messages.some(message => message.providerMessageId === 'wamid.status'), false);
});

test('WhatsApp webhook rejects malformed identifiers and limits inbound text length', () => {
  const messages = extractWhatsAppInboundMessages({
    entry: [{ changes: [{ value: {
      metadata: { phone_number_id: 'bad' },
      messages: [{ id: 'x', from: '123', type: 'text', text: { body: 'invalid' } }]
    } }] }]
  });
  assert.deepEqual(messages, []);
});

test('WhatsApp webhook reader accepts a body exactly at the configured byte limit', async () => {
  const bytes = new Uint8Array([1, 2, 3, 4]);
  const request = new Request('https://example.test/webhook', { method: 'POST', body: bytes });
  const result = await readWhatsAppRequestBody(request, 4);
  assert.equal(result.tooLarge, false);
  assert.deepEqual([...result.bytes], [1, 2, 3, 4]);
});

test('WhatsApp webhook reader cancels an oversized streaming body before buffering it fully', async () => {
  const chunks = [new Uint8Array(6), new Uint8Array(5)];
  let index = 0;
  let cancelled = false;
  const request = {
    headers: { get: () => null },
    body: {
      getReader() {
        return {
          async read() {
            if (index >= chunks.length) return { done: true };
            return { done: false, value: chunks[index++] };
          },
          async cancel() { cancelled = true; }
        };
      }
    }
  };
  const result = await readWhatsAppRequestBody(request, 10);
  assert.equal(result.tooLarge, true);
  assert.equal(result.bytes, null);
  assert.equal(cancelled, true);
});

test('WhatsApp webhook reader rejects oversized Content-Length without opening the body stream', async () => {
  let opened = false;
  const request = {
    headers: { get: () => '11' },
    body: { getReader() { opened = true; throw new Error('must not open'); } }
  };
  const result = await readWhatsAppRequestBody(request, 10);
  assert.equal(result.tooLarge, true);
  assert.equal(opened, false);
});

test('WhatsApp webhook marks long inbound text when the parser truncates it', () => {
  const messages = extractWhatsAppInboundMessages({
    entry: [{ changes: [{ value: {
      metadata: { phone_number_id: '1234567890' },
      messages: [{ id: 'wamid.long', from: '244923456789', type: 'text', text: { body: 'x'.repeat(4500) } }]
    } }] }]
  });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].content.length, 4000);
  assert.equal(messages[0].contentTruncated, true);
});
