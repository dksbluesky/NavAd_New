import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNoaaTaf } from '../taf.js';

test('NOAA tgftp TAF parser skips timestamp and keeps forecast lines', () => {
  const now = Date.UTC(2026, 11, 14, 1);
  const parsed = parseNoaaTaf('2026/12/13 18:03\nTAF RCTP 131700Z 1318/1424 02012KT 8000\n      TEMPO 1400/1404 03017KT', 'RCTP', now);
  assert.equal(parsed.issued, '13日 17:00 UTC');
  assert.match(parsed.raw, /^TAF RCTP/);
  assert.match(parsed.raw, /TEMPO/);
  assert.equal(parseNoaaTaf('2026/12/13 18:03\nTAF RJTT 131700Z', 'RCTP', now), null);
  assert.equal(parseNoaaTaf('2026/11/01 18:03\nTAF RCTP 011700Z', 'RCTP', now), null);
});
