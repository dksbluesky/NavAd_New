const radians = degrees => degrees * Math.PI / 180;
export const normalize = degrees => ((degrees % 360) + 360) % 360;
export function turnRadiusNm(tas, bankDegrees = 30) {
  const speedFeetPerSecond = tas * 6076.12 / 3600;
  return speedFeetPerSecond ** 2 / (32.174 * Math.tan(radians(bankDegrees))) / 6076.12;
}
export function patternHeadings(runwayHeading, side = 'LEFT') {
  const turn = side === 'LEFT' ? -90 : 90;
  return [runwayHeading, runwayHeading + turn, runwayHeading + 180, runwayHeading - turn].map(normalize);
}
export function magneticRunwayHeading(ilsCourse, trueHeading, variation, runway) {
  const ils = Number(ilsCourse);
  if (ilsCourse != null && ilsCourse !== '' && Number.isFinite(ils)) return { heading: normalize(ils), basis: 'ILS course' };
  if (Number.isFinite(trueHeading) && Number.isFinite(variation)) return { heading: normalize(trueHeading - variation), basis: `跑道真航向 ${trueHeading.toFixed(1)}°T、磁差 ${Math.abs(variation).toFixed(1)}°${variation < 0 ? 'W' : 'E'}` };
  const number = Number(String(runway).match(/^\d{1,2}/)?.[0]);
  return Number.isFinite(number) ? { heading: normalize(number * 10), basis: '跑道號碼估計' } : null;
}
export function windCorrection(track, tas, windFrom, windSpeed) {
  if (![track, tas, windFrom, windSpeed].every(Number.isFinite) || tas <= 0) return null;
  const cross = windSpeed * Math.sin(radians(windFrom - track));
  const correction = Math.asin(Math.max(-1, Math.min(1, cross / tas))) * 180 / Math.PI;
  return { heading: normalize(track + correction), correction, groundSpeed: Math.max(0, tas * Math.cos(radians(correction)) - windSpeed * Math.cos(radians(windFrom - track))) };
}
export function destination(lat, lon, bearing, distanceNm) {
  const angular = distanceNm / 3440.065, b = radians(bearing), p = radians(lat), l = radians(lon);
  const p2 = Math.asin(Math.sin(p)*Math.cos(angular) + Math.cos(p)*Math.sin(angular)*Math.cos(b));
  const l2 = l + Math.atan2(Math.sin(b)*Math.sin(angular)*Math.cos(p), Math.cos(angular)-Math.sin(p)*Math.sin(p2));
  return [p2 * 180/Math.PI, ((l2 * 180/Math.PI + 540) % 360) - 180];
}
// lengthNm: turn point distance beyond the runway end (departure end for
// upwind, approach end for final). Airport center to runway end is
// approximated as 0.8 NM (half of a ~3,000 m runway).
// widthNm: downwind offset from runway centerline.
export function patternGeometry(lat, lon, heading, side, tas, lengthNm = 2, widthNm = 2.5) {
  const radius = turnRadiusNm(tas), headings = patternHeadings(heading, side);
  const length = Math.max(1, Math.min(4, lengthNm)), width = Math.max(1.5, Math.min(3.5, widthNm));
  const ext = length + 0.8;
  const start = [lat, lon], upwind = destination(...start, headings[0], ext), cross = destination(...upwind, headings[1], width), downwind = destination(...cross, headings[2], ext * 2), base = destination(...downwind, headings[3], width), final = destination(...base, headings[0], ext);
  return { radius, width, length, headings, points: [start, upwind, cross, downwind, base, final] };
}
