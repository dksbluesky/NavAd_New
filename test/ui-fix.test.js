import test from 'node:test';
import assert from 'node:assert/strict';
import { ceilingLabel, tafBarLabel, windCloudDistances } from '../weather-charts.js';
import { recommendRunway, angleDiff } from '../logic.js';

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


test('recommendRunway picks greatest headwind for RCNN 360/13 and RCTP 040/15, none for calm/VRB', () => {
  const rcnn = recommendRunway({ '18L': 178.7, '36R': 358.7, '18R': 178.6, '36L': 358.6 }, 360, 13);
  assert.ok(['36L', '36R'].includes(rcnn.recommended));
  assert.equal(rcnn.ranked[0].runway, rcnn.recommended);
  assert.ok(rcnn.ranked.find(r => r.runway === '18L').wind.headwind < 0);

  const rctp = recommendRunway({ '05L': 49.3, '23R': 229.3, '05R': 49.3, '23L': 229.3 }, 40, 15);
  assert.ok(['05L', '05R'].includes(rctp.recommended));

  assert.equal(recommendRunway({ '18L': 178.7, '36R': 358.7 }, 360, 0).recommended, null);
  assert.equal(recommendRunway({ '18L': 178.7, '36R': 358.7 }, null, 5).recommended, null);
  assert.equal(angleDiff(350, 20), 30);
});