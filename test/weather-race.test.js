import test from 'node:test';
import assert from 'node:assert/strict';
import { raceWeather } from '../weather-race.js';

test('weather routes start together; first valid report wins and aborts losers', async () => {
  const started = [], aborted = [];
  const fetcher = (url, { signal }) => new Promise((resolve, reject) => {
    started.push(url);
    const timer = setTimeout(() => resolve({ ok: true, data: { raw: url } }), url === 'fast' ? 20 : 500);
    signal.addEventListener('abort', () => { clearTimeout(timer); aborted.push(url); reject(Error('aborted')); }, { once: true });
  });
  const routes = ['slow', 'fast'].map(url => ({ url, source: url, parse: async response => response.data }));
  const result = await raceWeather(routes, 200, { fetcher });
  assert.deepEqual(started, ['slow', 'fast']);
  assert.equal(result.source, 'fast');
  assert.ok(aborted.includes('slow'));
  assert.ok(!aborted.includes('fast'));
});

test('hung routes return a failure at the overall deadline', async () => {
  const fetcher = (url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Error('aborted')), { once: true }));
  const start = performance.now();
  const result = await raceWeather([{ url: 'hung', source: 'hung', parse: async () => ({ raw: 'x' }) }], 60, { fetcher });
  assert.equal(result.error, 'fetch-failed');
  assert.ok(performance.now() - start < 200);
});

test('reachable empty route is distinct from transport failure', async () => {
  const result = await raceWeather([{ url: 'empty', source: 'empty', parse: async () => null }], 100, { fetcher: async () => ({ ok: true }) });
  assert.equal(result.error, 'no-data');
});
