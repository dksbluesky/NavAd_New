export const norm = degrees => ((degrees % 360) + 360) % 360;
export const angleDiff = (a, b) => Math.abs(norm(a - b + 180) - 180);

export function windComponents(runwayHeading, windFrom, speed) {
  if (![runwayHeading, windFrom, speed].every(Number.isFinite)) return null;
  const angle = (windFrom - runwayHeading) * Math.PI / 180;
  return { headwind: speed * Math.cos(angle), crosswind: speed * Math.sin(angle) };
}

export function recommendRunway(runwayHeadings, windFrom, windSpeed) {
  const entries = Object.entries(runwayHeadings || {}).filter(([, h]) => Number.isFinite(h));
  if (!Number.isFinite(windFrom) || !Number.isFinite(windSpeed) || windSpeed <= 0) {
    return { recommended: null, ranked: entries.map(([runway, heading]) => ({ runway, heading, wind: null })) };
  }
  const ranked = entries.map(([runway, heading]) => ({
    runway, heading, wind: windComponents(heading, windFrom, windSpeed)
  })).sort((a, b) => (b.wind.headwind - a.wind.headwind) || (Math.abs(a.wind.crosswind) - Math.abs(b.wind.crosswind)));
  const best = ranked.find(r => r.wind.headwind >= -0.1);
  return { recommended: best ? best.runway : null, ranked };
}

export function densityAltitude(elevationFeet, qnhHpa, oatC) {
  if (![elevationFeet, qnhHpa, oatC].every(Number.isFinite)) return null;
  const pressureAltitude = elevationFeet + (1013.25 - qnhHpa) * 27;
  const isa = 15 - 1.98 * pressureAltitude / 1000;
  return pressureAltitude + 120 * (oatC - isa);
}

export function flightCategory(visibilityMiles, ceilingFeet) {
  const v = Number.isFinite(visibilityMiles) ? visibilityMiles : Infinity;
  const c = Number.isFinite(ceilingFeet) ? ceilingFeet : Infinity;
  if (v < 1 || c < 500) return 'LIFR';
  if (v < 3 || c < 1000) return 'IFR';
  if (v < 5 || c <= 3000) return 'MVFR';
  return 'VFR';
}

// Arrival is the aircraft heading TOWARD the fix, never its radial from the fix.
export function holdingEntry(inbound, arrival, standard = true) {
  const theta = norm(arrival - inbound);
  if (standard) return theta < 110 || theta >= 290 ? 'Direct' : theta < 180 ? 'Teardrop' : 'Parallel';
  return theta < 70 || theta >= 250 ? 'Direct' : theta < 180 ? 'Parallel' : 'Teardrop';
}

export function holdingBuffer(inbound, arrival, standard = true) {
  const theta = norm(arrival - inbound);
  const boundaries = standard
    ? [{ at: 110, entries: ['Direct', 'Teardrop'] }, { at: 180, entries: ['Teardrop', 'Parallel'] }, { at: 290, entries: ['Parallel', 'Direct'] }]
    : [{ at: 70, entries: ['Direct', 'Parallel'] }, { at: 180, entries: ['Parallel', 'Teardrop'] }, { at: 250, entries: ['Teardrop', 'Direct'] }];
  return boundaries.find(({ at }) => Math.abs(norm(theta - at + 180) - 180) <= 5) || null;
}

export function bearingDistance(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const p1 = lat1 * rad, p2 = lat2 * rad, dl = (lon2 - lon1) * rad;
  const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  const distance = 3440.065 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const bearing = norm(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / rad);
  return { bearing, distance };
}
