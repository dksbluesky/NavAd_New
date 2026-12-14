import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

test('service worker keeps database online when Cache Storage fails', async () => {
  const handlers = {}, messages = [];
  const worker = {
    location: { origin: 'https://example.test' },
    clients: { matchAll: async () => [{ postMessage: message => messages.push(message) }] },
    addEventListener: (type, handler) => { handlers[type] = handler; },
    skipWaiting() {}
  };
  const response = { ok: true, clone() { return this; } };
  runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), {
    self: worker, URL, fetch: async () => response,
    caches: { open: async () => { throw Error('quota'); } }
  });
  let delivered;
  handlers.fetch({ request: { url: 'https://example.test/database.json', method: 'GET' }, respondWith: promise => { delivered = promise; } });
  assert.equal(await delivered, response);
  assert.equal(messages[0].type, 'DATA_CACHE_FAILED');
  assert.ok(!readFileSync(new URL('../sw.js', import.meta.url), 'utf8').split('const shellFiles = ')[1].split(';')[0].includes('database.json'));
});
