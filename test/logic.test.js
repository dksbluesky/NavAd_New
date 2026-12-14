import test from 'node:test';
import assert from 'node:assert/strict';
import { windComponents, densityAltitude, flightCategory, holdingEntry, holdingBuffer, bearingDistance } from '../logic.js';

test('wind components use true heading and keep tailwind sign', () => {
  const aligned = windComponents(50, 50, 10);
  assert.equal(aligned.headwind, 10); assert.equal(aligned.crosswind, 0);
  assert.ok(Math.abs(windComponents(50, 230, 10).headwind + 10) < 1e-10);
  assert.ok(Math.abs(windComponents(50, 140, 10).headwind) < 1e-10);
  assert.equal(windComponents(50, 140, 10).crosswind, 10);
  assert.equal(windComponents(undefined, 140, 10), null);
});
test('density altitude uses field elevation and QNH', () => {
  assert.ok(Math.abs(densityAltitude(1000, 1013.25, 30) - 3037.6) < 1);
  assert.equal(densityAltitude(null, 1013.25, 30), null);
});
test('flight category boundaries', () => {
  assert.equal(flightCategory(5, 3001), 'VFR');
  assert.equal(flightCategory(5, 3000), 'MVFR');
  assert.equal(flightCategory(3, 1000), 'MVFR');
  assert.equal(flightCategory(2.9, 3000), 'IFR');
  assert.equal(flightCategory(1, 500), 'IFR');
  assert.equal(flightCategory(.9, 500), 'LIFR');
  assert.equal(flightCategory(5, 499), 'LIFR');
});
test('holding six specified cases and four old-source conflicts', () => {
  const cases = [
    [true,30,'Direct'],[true,150,'Teardrop'],[true,210,'Parallel'],
    [false,30,'Direct'],[false,90,'Parallel'],[false,210,'Teardrop'],
    [true,150,'Teardrop'],[true,210,'Parallel'],[false,90,'Parallel'],[false,210,'Teardrop']
  ];
  for (const [standard,arrival,expected] of cases) assert.equal(holdingEntry(360, arrival, standard), expected, `${standard} ${arrival}`);
});
test('holding boundaries and five-degree buffer accept the adjacent pair', () => {
  assert.equal(holdingEntry(360,110,true),'Teardrop');
  assert.equal(holdingEntry(360,180,true),'Parallel');
  assert.equal(holdingEntry(360,290,true),'Direct');
  assert.equal(holdingEntry(360,70,false),'Parallel');
  assert.equal(holdingEntry(360,180,false),'Teardrop');
  assert.equal(holdingEntry(360,250,false),'Direct');
  assert.deepEqual(holdingBuffer(360,108,true)?.entries,['Direct','Teardrop']);
  assert.deepEqual(holdingBuffer(360,253,false)?.entries,['Teardrop','Direct']);
  assert.equal(holdingBuffer(360,100,true),null);
});
test('bearing and distance at identical points', () => {
  assert.equal(bearingDistance(25,121,25,121).distance,0);
});
