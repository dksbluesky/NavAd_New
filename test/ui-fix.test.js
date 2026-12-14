import test from 'node:test';
import assert from 'node:assert/strict';
import { ceilingLabel, tafBarLabel, windCloudDistances } from '../weather-charts.js';

test('wind stream uses three separate positions before the airport center', () => {
  assert.deepEqual(windCloudDistances(14), [116, 87, 58]);
  assert.ok(windCloudDistances(14).every(distance => distance > 0));
  assert.ok(windCloudDistances(14).every((distance, i, all) => i === 0 || all[i-1] - distance >= 29));
});

test('no BKN, OVC or VV reports an explanatory ceiling', () => {
  assert.equal(ceilingLabel({ ceiling: null, clouds: [{ cover: 'SCT' }] }), 'Ceiling 無 ceiling（SCT）');
  assert.equal(ceilingLabel({ ceiling: null, clouds: [{ cover: 'FEW' }, { cover: 'SCT' }] }), 'Ceiling 無 ceiling（FEW/SCT）');
  assert.equal(ceilingLabel({ ceiling: null, clouds: [] }), 'Ceiling 無雲');
  assert.equal(ceilingLabel({ ceiling: 1200 }), 'Ceiling 1,200 ft');
});

test('TAF bar label includes the changes without opening the decoder', () => {
  const group = { kind: 'TEMPO', start: Date.UTC(2026, 11, 14, 19), conditions: {
    wind: { label: '360° 14 kt' }, visibility: { label: '4.0 km' },
    weather: [{ code: 'RA' }], clouds: [{ cover: 'BKN', code: 'BKN010' }]
  } };
  const label = tafBarLabel(group);
  for (const part of ['TEMPO', '19:00', '360° 14 kt', '4.0 km', 'RA', 'BKN010']) assert.ok(label.includes(part));
});
