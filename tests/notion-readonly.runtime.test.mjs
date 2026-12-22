import test from 'node:test';
import assert from 'node:assert/strict';
import { notionBlockText, notionTitleFromPage, readNotionPage, searchNotion } from '../worker/notion.js';

const pageId = '11111111-1111-4111-8111-111111111111';
const env = { NOTION_API_KEY: 'test-token' };
const response = payload => new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } });

test('Notion title and block text extraction handles rich text and table rows', () => {
  assert.equal(notionTitleFromPage({ properties: { Name: { type: 'title', title: [{ plain_text: 'Plano' }] } } }), 'Plano');
  assert.equal(notionBlockText({ type: 'paragraph', paragraph: { rich_text: [{ plain_text: 'Texto ' }, { text: { content: 'da página' } }] } }), 'Texto da página');
  assert.equal(notionBlockText({ type: 'table_row', table_row: { cells: [[{ plain_text: 'A' }], [{ plain_text: 'B' }]] } }), 'A | B');
});

test('Notion page reader paginates root blocks and reads nested children using GET only', async t => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), method: init.method });
    if (String(url).endsWith('/pages/' + pageId)) return response({ object: 'page', id: pageId, url: 'https://notion.so/example', properties: { Name: { type: 'title', title: [{ plain_text: 'Plano comercial' }] } } });
    if (String(url).includes('/blocks/' + pageId + '/children?') && !String(url).includes('start_cursor')) return response({ results: [{ id: '22222222-2222-4222-8222-222222222222', type: 'heading_1', heading_1: { rich_text: [{ plain_text: 'Secção 1' }] }, has_children: true }], has_more: true, next_cursor: 'cursor-1' });
    if (String(url).includes('/blocks/' + pageId + '/children?') && String(url).includes('start_cursor=cursor-1')) return response({ results: [{ id: '33333333-3333-4333-8333-333333333333', type: 'paragraph', paragraph: { rich_text: [{ plain_text: 'Continuação' }] }, has_children: false }], has_more: false });
    if (String(url).includes('/blocks/22222222-2222-4222-8222-222222222222/children?')) return response({ results: [{ id: '44444444-4444-4444-8444-444444444444', type: 'paragraph', paragraph: { rich_text: [{ plain_text: 'Texto interno' }] }, has_children: false }], has_more: false });
    throw new Error('Unexpected Notion URL: ' + url);
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  const result = await readNotionPage(env, pageId);
  assert.equal(result.page.title, 'Plano comercial');
  assert.equal(result.blocks.length, 2);
  assert.equal(result.blocks[0].children[0].text, 'Texto interno');
  assert.equal(result.blocks[1].text, 'Continuação');
  assert.equal(result.truncated, false);
  assert.equal(result.writes_enabled, false);
  assert.ok(calls.every(call => call.method === 'GET'));
  assert.equal(calls.length, 4);
});

test('Notion page reader rejects invalid IDs before any network request', async t => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return response({}); };
  t.after(() => { globalThis.fetch = originalFetch; });
  await assert.rejects(readNotionPage(env, 'not-a-page-id'), /NOTION_PAGE_ID_INVALID/);
  assert.equal(calls, 0);
});

test('Notion page reader enforces block and request ceilings and marks truncated content', async t => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), method: init.method });
    if (String(url).endsWith('/pages/' + pageId)) return response({ object: 'page', id: pageId, properties: {} });
    return response({ results: Array.from({ length: 3 }, (_, i) => ({ id: `${i + 1}2222222-2222-4222-8222-222222222222`, type: 'paragraph', paragraph: { rich_text: [{ plain_text: 'x' }] }, has_children: false })), has_more: true, next_cursor: 'next' });
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  const result = await readNotionPage(env, pageId, { maxBlocks: 2, maxRequests: 2 });
  assert.equal(result.blocks.length, 2);
  assert.equal(result.limits.blocks_read, 2);
  assert.equal(result.limits.requests_used, 2);
  assert.equal(result.truncated, true);
  assert.ok(calls.every(call => call.method === 'GET'));
});

test('Notion search returns page objects only and never enables writes', async t => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => response({ results: [
    { id: pageId, object: 'page', url: 'https://notion.so/page', properties: { Name: { type: 'title', title: [{ plain_text: 'Página' }] } } },
    { id: '22222222-2222-4222-8222-222222222222', object: 'database', url: 'https://notion.so/database', title: [{ plain_text: 'Base' }] },
    { id: '33333333-3333-4333-8333-333333333333', object: 'page', url: 'javascript:alert(1)', properties: { Name: { type: 'title', title: [{ plain_text: 'Link inválido' }] } } }
  ] });
  t.after(() => { globalThis.fetch = originalFetch; });
  const result = await searchNotion(env, 'Página');
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0].title, 'Página');
  assert.equal(result.results.length, 1);
  assert.equal(result.writes_enabled, false);
});


test('Notion page reader caps aggregate text payload size', async t => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (String(url).endsWith('/pages/' + pageId)) return response({ object: 'page', id: pageId, properties: {} });
    return response({ results: [{ id: '22222222-2222-4222-8222-222222222222', type: 'paragraph', paragraph: { rich_text: [{ plain_text: 'x'.repeat(4000) }] }, has_children: false }, { id: '33333333-3333-4333-8333-333333333333', type: 'paragraph', paragraph: { rich_text: [{ plain_text: 'y'.repeat(4000) }] }, has_children: false }], has_more: false });
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  const result = await readNotionPage(env, pageId, { maxCharacters: 5000 });
  assert.equal(result.limits.characters_read, 5000);
  assert.equal(result.blocks[0].text.length + result.blocks[1].text.length, 5000);
  assert.equal(result.truncated, true);
});
