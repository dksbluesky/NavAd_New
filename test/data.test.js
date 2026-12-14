import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const data = JSON.parse(readFileSync(new URL('../database.json', import.meta.url), 'utf8'));
const lite = JSON.parse(readFileSync(new URL('../airports-lite.json', import.meta.url), 'utf8'));
const airport = code => data.find(item => item.code === code);

test('source data and derived headings cover the required airports', () => {
  assert.equal(data.length, 1590);
  assert.equal(airport('RCTP').ils_data['05L'].freq, '111.10');
  assert.equal(airport('RCTP').ils_data['05L'].crs, '054');
  assert.equal(airport('RCTP').ils_data['23R'].freq, '109.30');
  assert.deepEqual(airport('KNZY').ils_data, {});
  assert.equal(airport('KNKX').ils_data['24R'].ident, 'INKX');
  assert.equal(airport('KNKX').ils_data['24R'].freq, '111.15');
  assert.equal(airport('RCNN').ils_data['18L'].freq, '111.10');
  assert.equal(airport('RCNN').ils_data['18L'].crs, '183');
  assert.equal(airport('RCNN').ils_data['36R'].freq, '110.10');
  assert.equal(airport('RCNN').ils_data['36R'].crs, '003');
  assert.equal(airport('RCNN').ils_data['36L'], undefined);
  assert.equal(lite.RCTP.runways['05L'], 49.3);
  assert.equal(lite.RCTP.runways['23R'], 229.3);
  assert.equal(lite.RCNN.runways['36R'], 358.7);
});

test('CSV sources include the fields required for reproducible derivation and station display', () => {
  const headers = file => readFileSync(new URL(file, import.meta.url), 'utf8').split(/\r?\n/, 1)[0].split(',').map(value => value.replace(/^"|"$/g, ''));
  const runwayHeaders = headers('../runways.csv');
  const navaidHeaders = headers('../navaids.csv');
  for (const field of ['airport_ident','closed','le_ident','he_ident','le_heading_degT','he_heading_degT','le_elevation_ft','he_elevation_ft','le_latitude_deg','le_longitude_deg','he_latitude_deg','he_longitude_deg']) assert.ok(runwayHeaders.includes(field), field);
  for (const field of ['ident','name','type','frequency_khz','dme_channel','latitude_deg','longitude_deg','associated_airport']) assert.ok(navaidHeaders.includes(field), field);
});
