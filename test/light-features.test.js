import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { decodeMetar, tafGroupWindows, cloudIconCount, windCloudCount } from '../weather-decode.js';
import { cloudY } from '../weather-charts.js';
import { magneticRunwayHeading, patternHeadings, turnRadiusNm, windCorrection } from '../pattern.js';

test('METAR decoder handles gusts, variable direction, metric visibility, RVR, clouds and pressure', () => {
  const d = decodeMetar('METAR RCTP 141200Z AUTO 04015G25KT 020V080 4000 R05L/0800U -RA BKN012CB 20/18 Q1013 RMK SLP132');
  assert.equal(d.wind.label, '040° 15G25 kt（20°–80°）');
  assert.equal(d.visibility.label, '4.0 km');
  assert.equal(d.ceiling, 1200);
  assert.equal(d.qnh.hpa, 1013);
  assert.ok(d.rows.some(row => row.code === 'R05L/0800U'));
  assert.ok(d.rows.some(row => row.code === 'AUTO'));
  assert.ok(d.rows.some(row => row.code === 'SLP132'));
});
test('TAF decoder separates change groups and probability windows', () => {
  const taf = tafGroupWindows('TAF RCTP 141100Z 1412/1518 04010KT 9999 SCT020 TEMPO 1414/1418 4000 SHRA BKN012 BECMG 1500/1502 06015KT PROB30 TEMPO 1504/1508 2000 TSRA', Date.UTC(2026,11,14));
  assert.deepEqual(taf.groups.map(g => g.kind), ['BASE','TEMPO','BECMG','PROB TEMPO']);
  assert.equal(taf.groups[3].probability, 30);
  assert.equal(taf.groups[1].conditions.visibility.label, '4.0 km');
});
test('cloud and wind chart data scale with report values', () => {
  assert.ok(cloudY(10000, 12000) < cloudY(1000, 12000));
  assert.equal(cloudIconCount('BKN'), 6);
  assert.deepEqual(windCloudCount(15,25), { regular:3, gust:1 });
});
test('magnetic runway basis prefers ILS, then true heading plus variation', () => {
  assert.deepEqual(patternHeadings(magneticRunwayHeading('097',92,-4,'10').heading,'LEFT'), [97,7,277,187]);
  assert.equal(magneticRunwayHeading(null,92,-4,'10').heading, 96);
  assert.equal(magneticRunwayHeading(null,NaN,NaN,'10').heading, 100);
  assert.deepEqual(patternHeadings(97,'RIGHT'), [97,187,277,7]);
});
test('250 kt and 30 degree bank produce about 1.58 NM radius and 3.16 NM diameter', () => {
  const radius = turnRadiusNm(250);
  assert.ok(radius > 1.55 && radius < 1.61);
  assert.ok(radius*2 > 3.1 && radius*2 < 3.22);
  assert.ok(windCorrection(0,250,0,20).groundSpeed < 250);
  assert.ok(windCorrection(0,250,90,20).heading > 0);
});
test('shell version v11 uses network-first with cache fallback and leaves database cache-first', async () => {
  const source = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(source, /navad-shell-v12/);
  assert.ok(!source.split('const shellFiles = ')[1].split(';')[0].includes('database.json'));
  const handlers = {}, cached = { kind:'cached' }, fresh = { ok:true, kind:'network', clone(){return this;} }, put=[];
  const cache = { match:async()=>cached, put:async(request,response)=>put.push(response) };
  const caches = { open:async()=>cache, match:async()=>cached };
  let fail = false;
  runInNewContext(source,{ self:{location:{origin:'https://example.test'},addEventListener:(event,fn)=>handlers[event]=fn,clients:{claim:async()=>{},matchAll:async()=>[]},skipWaiting(){}},caches,URL,Response:{error:()=>null},fetch:async()=>{if(fail)throw Error('offline');return fresh;} });
  const request={url:'https://example.test/index.html',method:'GET'};let delivered;
  handlers.fetch({request,respondWith:promise=>delivered=promise});assert.equal(await delivered,fresh);assert.equal(put[0],fresh);
  fail=true;handlers.fetch({request,respondWith:promise=>delivered=promise});assert.equal(await delivered,cached);
  const db={url:'https://example.test/database.json',method:'GET'};handlers.fetch({request:db,respondWith:promise=>delivered=promise});assert.equal(await delivered,cached);
});
