const weatherWords = {
  RA: '雨 Rain', DZ: '毛毛雨 Drizzle', SN: '雪 Snow', SG: '雪粒 Snow grains',
  GR: '冰雹 Hail', GS: '霰 Small hail', PL: '冰珠 Ice pellets', IC: '冰晶 Ice crystals',
  BR: '薄霧 Mist', FG: '霧 Fog', HZ: '霾 Haze', FU: '煙 Smoke',
  DU: '塵 Dust', SA: '沙 Sand', VA: '火山灰 Volcanic ash', SQ: '颮 Squall',
  PO: '塵捲風 Dust whirls', FC: '漏斗雲 Funnel cloud', UP: '不明降水 Unknown precipitation',
  DS: '塵暴 Duststorm', SS: '沙暴 Sandstorm',
  VC: '附近 Vicinity', SH: '陣 Shower', TS: '雷暴 Thunderstorm', FZ: '凍結 Freezing',
  MI: '淺 Shallow', PR: '部分 Partial', BC: '片狀 Patches', DR: '低吹 Drifting', BL: '高吹 Blowing'
};
const cloudWords = { FEW: '少量 Few', SCT: '疏雲 Scattered', BKN: '多雲 Broken', OVC: '陰天 Overcast', VV: '垂直能見度 Vertical visibility' };
const clearWords = { SKC: '晴空 Sky clear', CLR: '晴空 Clear', NSC: '無顯著雲 No significant cloud', NCD: '未偵測到雲 No cloud detected', CAVOK: '能見度至少 10 km、無顯著雲或天氣 Ceiling and visibility OK' };
const trendWords = { NOSIG: '未來兩小時無顯著變化 No significant change', BECMG: '逐漸轉變 Becoming', TEMPO: '短暫變化 Temporary' };
const phenomena = new Set(['RA','DZ','SN','SG','GR','GS','PL','IC','BR','FG','HZ','FU','DU','SA','VA','SQ','PO','FC','UP','DS','SS']);
const descriptors = ['MI','PR','BC','DR','BL','SH','TS','FZ'];

export function decodeWeatherCode(token) {
  let remaining = token, parts = [];
  if (remaining.startsWith('-') || remaining.startsWith('+')) { parts.push(remaining[0] === '-' ? '輕 Light' : '強 Heavy'); remaining = remaining.slice(1); }
  if (remaining.startsWith('VC')) { parts.push(weatherWords.VC); remaining = remaining.slice(2); }
  const descriptor = descriptors.find(code => remaining.startsWith(code));
  if (descriptor) { parts.push(weatherWords[descriptor]); remaining = remaining.slice(2); }
  let found = !!descriptor;
  while (remaining.length >= 2) {
    const code = remaining.slice(0, 2);
    if (!phenomena.has(code)) return null;
    parts.push(weatherWords[code]); remaining = remaining.slice(2); found = true;
  }
  return !remaining && found ? parts.join(' · ') : null;
}

const tempValue = text => text?.startsWith('M') ? -Number(text.slice(1)) : Number(text);
const visibilityMiles = text => text.split(' ').reduce((total, item) => {
  const [numerator, denominator] = item.replace(/^[PM]/, '').split('/');
  return total + Number(numerator) / (denominator ? Number(denominator) : 1);
}, 0);
export function cloudIconCount(cover) { return { FEW: 2, SCT: 4, BKN: 6, OVC: 8, VV: 8 }[cover] || 0; }
export function windCloudCount(speed, gust = null) { return { regular: Number.isFinite(speed) ? Math.max(1, Math.round(speed / 5)) : 0, gust: Number.isFinite(gust) && gust > speed ? 1 : 0 }; }

export function decodeConditions(tokens) {
  const rows = [], clouds = [], weather = [];
  let wind = null, visibility = null, temperature = null, qnh = null, variation = null;
  let inRemarks = false;
  for (const token of tokens) {
    if (token === 'RMK') { inRemarks = true; rows.push({ code: token, text: '備註開始 Remarks' }); continue; }
    if (token === 'AUTO' || token === 'COR') { rows.push({ code: token, text: token === 'AUTO' ? '自動觀測 Automated report' : '修正報告 Corrected report' }); continue; }
    const windMatch = token.match(/^(VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?KT$/);
    if (windMatch) {
      const direction = windMatch[1] === 'VRB' ? null : Number(windMatch[1]);
      wind = { direction, speed: Number(windMatch[2]), gust: windMatch[3] ? Number(windMatch[3]) : null, variable: windMatch[1] === 'VRB' };
      wind.label = `${wind.variable ? 'VRB' : `${String(direction).padStart(3, '0')}°`} ${wind.speed}${wind.gust == null ? '' : `G${wind.gust}`} kt`;
      rows.push({ code: token, text: `風 Wind：${wind.label}${wind.variable ? '，方向不定 Variable direction' : ''}` });
      continue;
    }
    const variableMatch = token.match(/^(\d{3})V(\d{3})$/);
    if (variableMatch) { variation = [Number(variableMatch[1]), Number(variableMatch[2])]; rows.push({ code: token, text: `風向在 ${variation[0]}° 至 ${variation[1]}° 間變動 Variable direction` }); continue; }
    if (token === 'CAVOK') { visibility = { label: '≥10 km', miles: 6.2, meters: 10000 }; rows.push({ code: token, text: clearWords[token] }); continue; }
    if (/^\d{4}$/.test(token)) { const meters = Number(token); visibility = { label: meters === 9999 ? '≥10 km' : meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(1)} km`, miles: meters / 1609.344, meters }; rows.push({ code: token, text: `能見度 Visibility：${visibility.label}` }); continue; }
    if (/^(?:P?\d+(?:\/\d+)?|\d+ \d+\/\d+|M\d+\/\d+)SM$/.test(token)) { const miles = visibilityMiles(token.slice(0, -2)); visibility = { label: `${token.slice(0, -2)} SM`, miles, meters: miles * 1609.344 }; rows.push({ code: token, text: `能見度 Visibility：${visibility.label}` }); continue; }
    const rvr = token.match(/^R(\d{2}[LRC]?)\/([MP]?\d{4})(?:V([MP]?\d{4}))?(FT)?(?:\/?[UDN])?$/);
    if (rvr) { const unit = rvr[4] ? 'ft' : 'm'; rows.push({ code: token, text: `跑道 ${rvr[1]} 視程 Runway visual range：${rvr[2]}${rvr[3] ? `–${rvr[3]}` : ''} ${unit}` }); continue; }
    const cloud = token.match(/^(FEW|SCT|BKN|OVC|VV)(\d{3})(CB|TCU)?$/);
    if (cloud) { const layer = { cover: cloud[1], feet: Number(cloud[2]) * 100, convective: cloud[3] || null, code: token }; clouds.push(layer); rows.push({ code: token, text: `${cloudWords[layer.cover]}，高度 ${layer.feet.toLocaleString()} ft${layer.convective ? `，${layer.convective === 'CB' ? '積雨雲 Cumulonimbus' : '塔狀積雲 Towering cumulus'}` : ''}${['BKN','OVC','VV'].includes(layer.cover) ? '；可能構成雲底 Ceiling' : ''}` }); continue; }
    if (clearWords[token]) { rows.push({ code: token, text: clearWords[token] }); continue; }
    const temp = token.match(/^(M?\d{2})\/(M?\d{2}|\/{2})$/);
    if (temp) { const oat = tempValue(temp[1]), dew = temp[2] === '//' ? null : tempValue(temp[2]); temperature = { oat, dew, spread: dew == null ? null : oat - dew }; rows.push({ code: token, text: `氣溫 Temperature ${oat}°C，露點 Dewpoint ${dew == null ? '未知' : `${dew}°C`}${dew == null ? '' : `，溫差 Spread ${temperature.spread}°C`}` }); continue; }
    const pressure = token.match(/^([QA])(\d{4})$/);
    if (pressure && (!inRemarks || pressure[1] === 'A')) { const hpa = pressure[1] === 'Q' ? Number(pressure[2]) : Number(pressure[2]) / 100 * 33.8639; const inhg = pressure[1] === 'A' ? Number(pressure[2]) / 100 : hpa * 0.02953; if (!inRemarks) qnh = { hpa, inhg }; rows.push({ code: token, text: `${inRemarks ? '備註高度表 Altimeter remark' : '氣壓 QNH'}：${hpa.toFixed(1)} hPa / ${inhg.toFixed(2)} inHg` }); continue; }
    if (trendWords[token]) { rows.push({ code: token, text: trendWords[token] }); continue; }
    const slp = token.match(/^SLP(\d{3})$/);
    if (slp) { const n = Number(slp[1]); rows.push({ code: token, text: `海平面氣壓 Sea-level pressure：${(n >= 500 ? 900 + n / 10 : 1000 + n / 10).toFixed(1)} hPa` }); continue; }
    const meaning = decodeWeatherCode(token);
    if (meaning) { weather.push({ code: token, text: meaning }); rows.push({ code: token, text: meaning }); }
  }
  const ceiling = Math.min(...clouds.filter(layer => ['BKN','OVC','VV'].includes(layer.cover)).map(layer => layer.feet));
  if (wind && variation) { wind.variation = variation; wind.label += `（${variation[0]}°–${variation[1]}°）`; }
  return { rows, wind, visibility, temperature, qnh, clouds, ceiling: Number.isFinite(ceiling) ? ceiling : null, weather };
}

export function decodeMetar(raw) {
  const tokens = raw.replace(/^(METAR|SPECI)\s+/, '').trim().split(/\s+/);
  return decodeConditions(tokens.slice(2));
}

function dateNear(day, hour, minute, reference) {
  const base = new Date(reference), candidates = [-1,0,1].map(offset => Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + offset, day, hour, minute));
  return candidates.reduce((best, value) => Math.abs(value - reference) < Math.abs(best - reference) ? value : best);
}
function windowFromToken(token, reference) {
  const match = token?.match(/^(\d{2})(\d{2})\/(\d{2})(\d{2})$/);
  if (!match) return null;
  const start = dateNear(Number(match[1]), Number(match[2]), 0, reference);
  let end = dateNear(Number(match[3]), Number(match[4]), 0, start);
  if (end <= start) end = Date.UTC(new Date(start).getUTCFullYear(), new Date(start).getUTCMonth() + 1, Number(match[3]), Number(match[4]));
  return { start, end };
}
export function tafGroupWindows(raw, reference = Date.now()) {
  const tokens = raw.replace(/\s+/g, ' ').trim().split(' ');
  const issueIndex = tokens.findIndex(token => /^\d{6}Z$/.test(token));
  const validity = windowFromToken(tokens[issueIndex + 1], reference);
  if (issueIndex < 0 || !validity) return { validity: null, groups: [] };
  const groups = [{ kind: 'BASE', probability: null, start: validity.start, end: validity.end, tokens: [] }];
  let current = groups[0];
  for (let i = issueIndex + 2; i < tokens.length; i++) {
    const token = tokens[i];
    if (/^FM\d{6}$/.test(token)) { const start = dateNear(Number(token.slice(2,4)), Number(token.slice(4,6)), Number(token.slice(6,8)), validity.start); current = { kind: 'FM', probability: null, start, end: validity.end, tokens: [] }; groups.push(current); continue; }
    if (['TEMPO','BECMG'].includes(token) || /^PROB(?:30|40)$/.test(token)) {
      let kind = token, probability = null;
      if (kind.startsWith('PROB')) { probability = Number(kind.slice(4)); if (tokens[i+1] === 'TEMPO') { kind = 'PROB TEMPO'; i++; } }
      const range = windowFromToken(tokens[i+1], validity.start);
      if (range) i++;
      current = { kind, probability, start: range?.start ?? validity.start, end: range?.end ?? validity.end, tokens: [] };
      groups.push(current); continue;
    }
    current.tokens.push(token);
  }
  for (let i = 0; i < groups.length - 1; i++) if (groups[i].kind === 'FM') groups[i].end = Math.min(groups[i].end, groups[i+1].start);
  groups.forEach(group => { group.conditions = decodeConditions(group.tokens); });
  return { validity, groups };
}
