import { windComponents, densityAltitude, flightCategory, bearingDistance, recommendRunway, angleDiff } from './logic.js';
import { initHolding } from './holding.js';
import { fetchTaf } from './taf.js';
import { raceWeather } from './weather-race.js';
import { decodeMetar, tafGroupWindows } from './weather-decode.js';
import { renderCloudChart, renderWindChart, renderGauge, renderTafTimeline } from './weather-charts.js';
import { initPattern, updatePattern } from './pattern-ui.js';

const $ = id => document.getElementById(id);
const defaults = ['RCTP','RCSS','RCKH','RCMQ','KNZY','KNKX','RJTT','RJAA','RKSS','RKSI'];
const taiwan = ['RCTP','RCSS','RCKH','RCMQ','RCNN','RCFN','RCYU','RCBS','RCQC','RCKU','RCMT','RCFG','RCDC','RCCM','RCWA'];
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const state = { icao: read('navad-airport', 'RCTP'), cachedName: read('navad-airport-name', null), favorites: read('navad-favorites', defaults), recents: read('navad-recents', []), airport: null, database: null, databasePromise: null, lite: {}, navaids: null, metar: null, taf: null, selectedRunway: null, manualRunway: null, recommendedWindFrom: null, editFavorites: false, weatherRequest: 0 };
state.metarError = state.tafError = null;
state.weatherAbort = null;
const cleanIcao = s => String(s || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
const fmt = (n, digits = 0) => Number.isFinite(n) ? n.toFixed(digits) : '—';
const age = date => date ? `${Math.max(0, Math.floor((Date.now() - date) / 60000))} 分鐘前` : '資料時間未知';

async function loadDatabase() {
  if (state.database) return state.database;
  if (!state.databasePromise) {
    $('navLoading').hidden = false;
    state.databasePromise = fetch('./database.json').then(r => { if (!r.ok) throw Error(`資料載入失敗 ${r.status}`); return r.json(); }).then(data => {
      state.database = data;
      $('navLoading').hidden = true;
      return data;
    }).catch(error => { state.databasePromise = null; $('navLoading').textContent = error.message; throw error; });
  }
  return state.databasePromise;
}

function airportName(icao) { return state.database?.find(a => a.code === icao)?.name || (state.cachedName?.code === icao ? state.cachedName.name : '') || (icao === 'RCTP' ? 'TAIWAN TAOYUAN INTL' : ''); }
function restoreWeather(code) {
  const cached = read(`navad-weather-${code}`, {});
  state.metar = cached.metar?.record || null;
  state.metarSource = cached.metar?.source || null;
  state.metarSavedAt = cached.metar?.savedAt || null;
  state.metarIsCached = !!state.metar;
  state.taf = cached.taf?.data || null;
  state.tafSavedAt = cached.taf?.savedAt || null;
  state.tafIsCached = !!state.taf;
  state.metarError = state.tafError = null;
}
function saveWeatherPart(code, kind, data) {
  try {
    const key = `navad-weather-${code}`;
    const cached = read(key, {});
    cached[kind] = { ...(kind === 'metar' ? { record: data.record, source: data.source } : { data }), savedAt: Date.now() };
    localStorage.setItem(key, JSON.stringify(cached));
  } catch { /* weather remains usable when local storage is full or unavailable */ }
}
function setAirport(code) {
  state.icao = cleanIcao(code); save('navad-airport', state.icao);
  restoreWeather(state.icao);
  state.recents = [state.icao, ...state.recents.filter(c => c !== state.icao)].slice(0, 8); save('navad-recents', state.recents);
  state.airport = state.database?.find(a => a.code === state.icao) || null;
  if (state.airport) { state.cachedName = { code: state.icao, name: state.airport.name }; save('navad-airport-name', state.cachedName); }
  state.manualRunway = null; state.recommendedWindFrom = null;
  state.selectedRunway = state.airport?.runways[0] || runwayList()[0] || null;
  $('airportCode').textContent = $('wxAirport').textContent = state.icao;
  $('airportName').textContent = airportName(state.icao);
  renderPicker(); renderWeather(); fetchWeather();
  if ($('picker').open) $('picker').close();
}

function airportItem(code, name = '', section = '') {
  const row = document.createElement('div'); row.className = 'airportitem';
  const pick = document.createElement('button'); pick.type = 'button'; pick.textContent = `${code}  ${name || airportName(code)}`; pick.onclick = () => setAirport(code); row.append(pick);
  const action = document.createElement('button'); action.type = 'button';
  if (section === 'favorites' && state.editFavorites) {
    action.textContent = '刪除'; action.setAttribute('aria-label', `移除 ${code} 最愛`);
    action.onclick = () => { state.favorites = state.favorites.filter(c => c !== code); save('navad-favorites', state.favorites); renderPicker(); };
  } else {
    action.textContent = state.favorites.includes(code) ? '★' : '☆'; action.setAttribute('aria-label', `${state.favorites.includes(code) ? '移除' : '加入'} ${code} 最愛`);
    action.onclick = () => { state.favorites = state.favorites.includes(code) ? state.favorites.filter(c => c !== code) : [...state.favorites, code]; save('navad-favorites', state.favorites); renderPicker(); };
  }
  row.append(action); return row;
}

function renderPicker() {
  const query = $('airportSearch').value.trim().toUpperCase();
  const results = state.database ? state.database.filter(a => a.code.includes(query) || a.name.toUpperCase().includes(query)).slice(0, query ? 80 : 0) : [];
  $('searchResults').replaceChildren(...results.map(a => airportItem(a.code, a.name)));
  $('favorites').replaceChildren(...state.favorites.map(c => airportItem(c, '', 'favorites')));
  $('recents').replaceChildren(...state.recents.map(c => airportItem(c)));
  $('taiwan').replaceChildren(...taiwan.map(c => airportItem(c)));
}

async function openPicker() {
  $('picker').showModal(); renderPicker(); $('airportSearch').focus();
  try { await loadDatabase(); renderPicker(); } catch { $('searchResults').textContent = '機場資料暫時無法載入'; }
}

function rawText(record) { return record?.rawOb || record?.rawTAF || record?.rawTaf || record?.raw || ''; }
function fetchMetar(icao, signal) {
  const url = `https://aviationweather.gov/api/data/metar?ids=${icao}&format=json&hours=2`;
  const parseJson = async response => {
    const data = await response.json();
    const record = Array.isArray(data) ? data.find(item => rawText(item)?.replace(/^(METAR|SPECI)\s+/, '').startsWith(icao)) : null;
    return record ? { record } : null;
  };
  const routes = [
    { url, parse: parseJson, source: 'AviationWeather · direct' },
    { url: `https://corsproxy.io/?${encodeURIComponent(url)}`, parse: parseJson, source: 'AviationWeather · corsproxy.io' },
    { url: `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`, parse: parseJson, source: 'AviationWeather · allorigins' },
    { url: `https://metar.vatsim.net/metar.php?id=${icao}`, source: 'VATSIM', parse: async response => {
      const raw = (await response.text()).trim().replace(/^(METAR|SPECI)\s+/, '');
      return raw.startsWith(icao) ? { record: { rawOb: raw } } : null;
    } }
  ];
  return raceWeather(routes, 7000, { signal });
}

function parseMetar(raw, record) {
  const wind = raw.match(/\b(\d{3}|VRB)(\d{2,3})(?:G\d{2,3})?KT\b/);
  const qnh = raw.match(/\bQ(\d{4})\b/);
  const altimeter = raw.match(/\bA(\d{4})\b/);
  const temp = raw.match(/\b(M?\d{2})\/(M?\d{2}|\/{2})\b/);
  const parseTemp = s => s?.startsWith('M') ? -Number(s.slice(1)) : Number(s);
  const vis = raw.match(/\b(P?\d+(?:\/\d+)?|\d+ \d+\/\d+|M\d+\/\d+)SM\b/);
  const visMiles = vis ? vis[1].replace(/^[PM]/, '').split(' ').reduce((sum, part) => { const [a,b] = part.split('/'); return sum + Number(a) / (b ? Number(b) : 1); }, 0) : (raw.includes('9999') ? 6.2 : null);
  const clouds = [...raw.matchAll(/\b(FEW|SCT|BKN|OVC|VV)(\d{3})\b/g)];
  const ceiling = Math.min(...clouds.filter(m => ['BKN','OVC','VV'].includes(m[1])).map(m => Number(m[2]) * 100));
  const time = raw.match(/\b(\d{2})(\d{2})(\d{2})Z\b/);
  let observed = null;
  if (time) {
    const now = new Date(); observed = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), Number(time[1]), Number(time[2]), Number(time[3]));
    if (observed > Date.now() + 86400000) observed = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, Number(time[1]), Number(time[2]), Number(time[3]));
  }
  return { windFrom: wind && wind[1] !== 'VRB' ? Number(wind[1]) : null, windSpeed: wind ? Number(wind[2]) : null,
    qnh: qnh ? Number(qnh[1]) : altimeter ? Number(altimeter[1]) / 100 * 33.8639 : null,
    temp: temp ? parseTemp(temp[1]) : null, dew: temp && temp[2] !== '//' ? parseTemp(temp[2]) : null,
    vis: record?.visib != null && Number.isFinite(Number(record.visib)) ? Number(record.visib) : visMiles,
    ceiling: Number.isFinite(ceiling) ? ceiling : null,
    clouds: clouds.map(m => `${m[1]} ${m[2]}`).join(' · ') || '—', observed };
}

function cell(label, value) { const div = document.createElement('div'); div.className = 'cell'; const small = document.createElement('small'); small.textContent = label; const strong = document.createElement('strong'); strong.textContent = value; div.append(small, strong); return div; }
function renderWeatherMeta() {
  $('weatherAge').textContent = state.parsed
    ? `觀測 ${age(state.parsed.observed)} · 來源 ${state.metarSource || '未知'}${state.metarIsCached ? ` · 快取 ${age(state.metarSavedAt)}` : ''}${state.metarError ? ' · 更新失敗' : ''}`
    : state.metarError ? (state.metarError === 'no-data' ? '沒有 METAR' : 'METAR 擷取失敗') : '更新中…';
  $('tafMeta').textContent = state.taf?.raw
    ? `發布 ${state.taf.issued} · 來源 ${state.taf.source}${state.tafIsCached ? ` · 快取 ${age(state.tafSavedAt)}` : ''}${state.tafError ? ' · 更新失敗' : ''}` : '';
}
function renderWeather() {
  const raw = rawText(state.metar); const parsed = raw ? parseMetar(raw, state.metar) : null;
  state.parsed = parsed;
  const decoded = raw ? decodeMetar(raw) : null;
  state.decoded = decoded;
  $('rawMetar').textContent = raw || (state.metarError === 'no-data' ? '沒有天氣資料' : state.metarError ? 'METAR 擷取失敗' : '載入中…');
  $('rawTaf').textContent = state.taf?.raw || (state.tafError === 'no-taf' ? '此機場沒有 TAF' : state.tafError ? 'TAF 擷取失敗' : '載入中…');
  $('retryTaf').hidden = state.tafError !== 'fetch-failed';
  renderWeatherMeta();
  const category = parsed && (parsed.vis != null || parsed.ceiling != null) ? flightCategory(parsed.vis, parsed.ceiling) : '—';
  $('flightCategory').textContent = category; $('flightCategory').className = `badge ${category}`;
  $('decodedGrid').hidden = !parsed;
  if (parsed) {
    const elevation = state.lite[state.icao]?.elevation_ft;
    const da = densityAltitude(elevation, parsed.qnh, parsed.temp);
    $('decodedGrid').replaceChildren(
      cell('WIND', decoded?.wind?.label || '—'),
      cell('VIS', decoded?.visibility?.label || (parsed.vis == null ? '—' : `${fmt(parsed.vis, 1)} SM`)),
      cell('QNH', decoded?.qnh ? `${fmt(decoded.qnh.hpa, 1)} hPa / ${fmt(decoded.qnh.inhg, 2)} inHg` : '—'),
      cell('TEMP / 露點', parsed.temp == null ? '—' : `${parsed.temp}° / ${parsed.dew ?? '—'}°C`),
      cell('CLOUD', parsed.clouds), cell('DENSITY ALTITUDE', da == null ? '—' : `${fmt(da)} ft`));
  }
  $('weatherVisuals').hidden = !decoded;
  $('metarDecoded').replaceChildren();
  if (decoded) {
    decoded.rows.forEach(row => { const p = document.createElement('p'); const code = document.createElement('code'); code.textContent = row.code; p.append(code, document.createTextNode(`  ${row.text}`)); $('metarDecoded').append(p); });
    renderCloudChart($('cloudDiagram'), decoded); renderGauge($('visibilityGauge'), decoded, category);
  }
  const forecast = state.taf?.raw ? tafGroupWindows(state.taf.raw) : null;
  $('tafTimeline').toggleAttribute('hidden', !forecast?.validity);
  $('tafDecoded').replaceChildren();
  if (forecast?.validity) {
    renderTafTimeline($('tafTimeline'), forecast);
    forecast.groups.forEach(group => { const section = document.createElement('section'); section.className = 'taf-group'; const title = document.createElement('strong'); title.textContent = `${group.kind}${group.probability ? ` ${group.probability}%` : ''} · ${new Date(group.start).toLocaleString('zh-TW', { timeZone:'UTC', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false })}Z`;
      section.append(title); group.conditions.rows.forEach(row => { const p = document.createElement('p'); const code = document.createElement('code'); code.textContent = row.code; p.append(code, document.createTextNode(`  ${row.text}`)); section.append(p); }); $('tafDecoded').append(section); });
  }
  syncRecommendedRunway();
  renderWind(); renderNav();
}

async function fetchWeather() {
  state.weatherAbort?.abort();
  const controller = new AbortController(); state.weatherAbort = controller;
  const request = ++state.weatherRequest, code = state.icao;
  state.metarError = state.tafError = null;
  renderWeather();
  await Promise.all([
    fetchMetar(code, controller.signal).then(result => {
      if (request !== state.weatherRequest) return;
      if (result.record) {
        state.metar = result.record; state.metarSource = result.source; state.metarSavedAt = Date.now(); state.metarIsCached = false;
        saveWeatherPart(code, 'metar', result);
      } else state.metarError = result.error;
      renderWeather();
    }),
    fetchTaf(code, controller.signal).then(result => {
      if (request !== state.weatherRequest) return;
      if (result.raw) { state.taf = result; state.tafSavedAt = Date.now(); state.tafIsCached = false; saveWeatherPart(code, 'taf', result); }
      else state.tafError = result.error;
      renderWeather();
    })
  ]);
}

function runwayWind(runway) {
  const heading = state.lite[state.icao]?.runways?.[runway];
  return state.parsed?.windFrom == null || state.parsed.windSpeed == null ? null : windComponents(heading, state.parsed.windFrom, state.parsed.windSpeed);
}
function windLabel(wind) { if (!wind) return 'Wind 資料不足'; return `${wind.headwind < -0.1 ? 'Tailwind' : 'Headwind'} ${fmt(Math.abs(wind.headwind))} kt · Crosswind ${fmt(Math.abs(wind.crosswind))} kt ${wind.crosswind > 0.1 ? '右' : wind.crosswind < -0.1 ? '左' : ''}`; }
function runwayList() { return state.airport?.runways || Object.keys(state.lite[state.icao]?.runways || {}); }
function reciprocalRunway(runway) {
  const m = String(runway || '').match(/^(\d{2})([LRC]?)$/);
  if (!m) return null;
  const num = ((Number(m[1]) + 17) % 36) + 1;
  const suffix = m[2] === 'L' ? 'R' : m[2] === 'R' ? 'L' : m[2];
  return `${String(num).padStart(2, '0')}${suffix}`;
}
function compassWindText(rwy, w) {
  const dir = w.headwind < -0.1 ? 'Tailwind' : 'Headwind';
  const cross = `Crosswind ${fmt(Math.abs(w.crosswind))} kt${w.crosswind > 0.1 ? ' 右' : w.crosswind < -0.1 ? ' 左' : ''}`;
  return `RWY ${rwy} ${dir} ${fmt(Math.abs(w.headwind))} kt · ${cross}`;
}
function syncRecommendedRunway() {
  const headings = state.lite[state.icao]?.runways || {};
  const rec = recommendRunway(headings, state.parsed?.windFrom, state.parsed?.windSpeed);
  if (state.manualRunway && state.recommendedWindFrom != null && state.parsed?.windFrom != null && angleDiff(state.parsed.windFrom, state.recommendedWindFrom) >= 30) {
    state.manualRunway = null;
  }
  const all = runwayList();
  if (state.manualRunway && all.includes(state.manualRunway)) {
    state.selectedRunway = state.manualRunway;
  } else if (rec.recommended) {
    state.selectedRunway = rec.recommended;
    state.recommendedWindFrom = state.parsed.windFrom;
  } else {
    state.selectedRunway = all.includes(state.selectedRunway) ? state.selectedRunway : (all[0] || null);
  }
  return rec;
}
function renderWind() {
  const all = runwayList(), runway = state.selectedRunway || all[0], heading = state.lite[state.icao]?.runways?.[runway];
  renderWindChart($('windDiagram'), heading, state.decoded?.wind);
  const w = state.decoded?.wind;
  if (!w) { $('windComponents').textContent = 'Wind 資料不足'; return; }
  if (w.speed === 0) { $('windComponents').textContent = '靜風'; return; }
  if (w.variable || state.parsed?.windFrom == null) { $('windComponents').textContent = 'Wind 不定 VRB'; return; }
  const opp = reciprocalRunway(runway);
  const pair = [runway, opp].filter((r, i, arr) => r && arr.indexOf(r) === i && state.lite[state.icao]?.runways?.[r] != null);
  $('windComponents').textContent = pair.length
    ? pair.map(r => compassWindText(r, runwayWind(r))).join(' / ')
    : '沒有跑道資料';
}

function parseCsv(text) {
  const rows = []; let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (c === '"') { if (quoted && text[i+1] === '"') { field += '"'; i++; } else quoted = !quoted; }
    else if (c === ',' && !quoted) { row.push(field); field = ''; }
    else if ((c === '\n' || c === '\r') && !quoted) { if (c === '\r' && text[i+1] === '\n') i++; row.push(field); if (row.some(Boolean)) rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const headers = rows.shift() || []; return rows.map(values => Object.fromEntries(headers.map((h,i) => [h, values[i] || ''])));
}
async function loadNavaids() { if (state.navaids) return state.navaids; const r = await fetch('./navaids.csv'); if (!r.ok) throw Error('導航台資料無法載入'); state.navaids = parseCsv(await r.text()).filter(n => /VOR|TACAN|DME|NDB/.test(n.type)); return state.navaids; }
async function enterNav() {
  try { await Promise.all([loadDatabase(), loadNavaids()]); state.airport = state.database.find(a => a.code === state.icao) || null; syncRecommendedRunway(); renderNav(); renderWind(); }
  catch (e) { $('navLoading').hidden = false; $('navLoading').textContent = e.message; }
}
function renderNavaids() {
  const target = $('navaidsTable'); target.replaceChildren(); const place = state.lite[state.icao];
  if (!state.navaids) { target.textContent = '沒有導航台資料'; return; }
  const hasPlace = place?.lat != null && place?.lon != null;
  const mapped = state.navaids.map(n => {
    const lat = Number(n.latitude_deg), lon = Number(n.longitude_deg);
    const coords = hasPlace && Number.isFinite(lat) && Number.isFinite(lon);
    return { ...n, ...(coords ? bearingDistance(place.lat, place.lon, lat, lon) : { bearing: null, distance: null }) };
  });
  const associated = mapped.filter(n => n.associated_airport === state.icao).sort((a,b) => (a.distance ?? 999) - (b.distance ?? 999));
  const nearest = hasPlace ? mapped.filter(n => n.associated_airport !== state.icao && n.distance != null && n.distance <= 50).sort((a,b) => a.distance - b.distance) : [];
  const selected = [...associated, ...nearest].slice(0, 8);
  if (!selected.length) { target.textContent = hasPlace ? '50 NM 內沒有導航台' : '沒有導航台位置資料'; return; }
  selected.forEach(n => { const row = document.createElement('div'); row.className = 'station';
    const type = n.type === 'VOR-DME' ? 'VOR / DME' : n.type;
    const frequency = n.type === 'TACAN' || n.type === 'DME' ? n.dme_channel : n.type === 'NDB' ? `${n.frequency_khz} kHz` : `${fmt(Number(n.frequency_khz) / 1000, 2)} MHz${n.dme_channel ? ` / ${n.dme_channel}` : ''}`;
    const pos = n.distance != null ? `${fmt(n.bearing)}° / ${fmt(n.distance, 1)} NM` : '座標未提供';
    row.textContent = `${n.ident} · ${n.name} · ${type} · ${frequency || '—'} · ${n.associated_airport === state.icao ? '本場 · ' : ''}${pos}`; target.append(row); });
}
function renderProcedures(kind) {
  const list = state.airport?.[kind] || [], filter = $('procedureFilter').value.trim().toUpperCase();
  $(kind === 'sids' ? 'sidSummary' : 'starSummary').textContent = `${kind === 'sids' ? 'SID' : 'STAR'} (${list.length})`;
  const container = $(kind === 'sids' ? 'sidList' : 'starList'); container.replaceChildren();
  const matches = list.filter(p => `${p.name} ${p.transition || ''}`.toUpperCase().includes(filter));
  matches.forEach(p => { const detail = document.createElement('details'); detail.className = 'procedure'; detail.open = !!filter; const summary = document.createElement('summary'); summary.textContent = `${p.name} · ${(p.rwy || []).join(', ') || '全部跑道'} · ${p.transition || '—'}`; detail.append(summary); if (p.path) { const path = document.createElement('p'); path.textContent = p.path; detail.append(path); } container.append(detail); });
  $(kind === 'sids' ? 'sidDetails' : 'starDetails').open = !!filter && matches.length > 0;
}
function renderNav() {
  if (!$('nav').hidden && !state.database) return;
  const buttons = $('runwayButtons'), note = $('runwayNote'); buttons.replaceChildren();
  if (!state.airport) { buttons.textContent = '沒有導航資料'; $('ilsPanel').textContent = '沒有導航資料'; $('navaidsTable').textContent = '沒有導航資料'; note.hidden = true; return; }
  const headings = state.lite[state.icao]?.runways || {};
  const rec = recommendRunway(headings, state.parsed?.windFrom, state.parsed?.windSpeed);
  const order = rec.recommended
    ? rec.ranked.map(r => r.runway).filter(r => state.airport.runways.includes(r)).concat(state.airport.runways.filter(r => !rec.ranked.some(x => x.runway === r)))
    : state.airport.runways;
  order.forEach(runway => {
    const w = runwayWind(runway), isRec = runway === rec.recommended;
    const button = document.createElement('button'); button.type = 'button';
    button.className = `${runway === state.selectedRunway ? 'selected ' : ''}${w?.headwind < -0.1 ? 'tailwind' : w ? 'best' : ''}`;
    const label = document.createElement('strong'); label.textContent = runway;
    if (isRec) { const badge = document.createElement('span'); badge.className = 'rec-badge'; badge.textContent = '建議跑道 / Recommended'; label.append(badge); }
    const sub = document.createElement('small'); sub.textContent = w ? windLabel(w) : '';
    button.append(label, sub);
    button.onclick = () => { state.manualRunway = runway; state.selectedRunway = runway; state.recommendedWindFrom = state.parsed?.windFrom ?? null; renderNav(); renderWind(); };
    buttons.append(button);
  });
  if (!rec.recommended) {
    note.hidden = false; note.className = 'note'; note.textContent = '無風資料，無法建議跑道';
  } else if (state.manualRunway && state.selectedRunway !== rec.recommended) {
    const selW = runwayWind(state.selectedRunway);
    note.hidden = false; note.className = 'note warning';
    note.textContent = `目前選擇 ${state.selectedRunway}${selW && selW.headwind < -0.1 ? ' 為順風' : ''}，建議 ${rec.recommended}`;
  } else {
    note.hidden = true; note.textContent = '';
  }
  const ils = state.airport.ils_data?.[state.selectedRunway]; const panel = $('ilsPanel'); panel.replaceChildren();
  if (!ils) panel.textContent = `${state.selectedRunway} · 沒有 ILS`;
  else { const pair = document.createElement('div'); pair.className = 'ils'; pair.innerHTML = '<div><small>ILS 頻率</small><div class="freq"></div></div><div><small>Course</small><div class="freq course"></div></div>'; pair.querySelector('.freq').textContent = ils.freq; pair.querySelector('.course').textContent = `${ils.crs}°`; const meta = document.createElement('p'); meta.textContent = `${ils.ident} · Glide slope ${ils.gs == null ? '—' : `${ils.gs}°`}`; panel.append(pair, meta); }
  renderNavaids(); renderProcedures('sids'); renderProcedures('stars');
  updatePattern();
}

function route() {
  const screen = location.hash.slice(2); const active = ['weather','nav','holding'].includes(screen) ? screen : 'weather';
  ['weather','nav','holding'].forEach(id => { $(id).hidden = id !== active; document.querySelector(`[data-route="${id}"]`).classList.toggle('active', id === active); });
  $('airportBar').hidden = active === 'holding';
  if (active === 'nav') enterNav();
}

$('openPicker').onclick = openPicker;
$('closePicker').onclick = () => $('picker').close();
$('airportSearch').oninput = renderPicker;
$('editFavorites').onclick = () => { state.editFavorites = !state.editFavorites; $('editFavorites').textContent = state.editFavorites ? '完成' : '編輯'; renderPicker(); };
$('restoreFavorites').onclick = () => { state.favorites = [...defaults]; save('navad-favorites', state.favorites); renderPicker(); };
$('refreshWeather').onclick = fetchWeather;
$('retryTaf').onclick = async () => {
  const code = state.icao, request = state.weatherRequest;
  state.tafError = null; renderWeather();
  const result = await fetchTaf(code);
  if (code !== state.icao || request !== state.weatherRequest) return;
  if (result.raw) { state.taf = result; state.tafSavedAt = Date.now(); state.tafIsCached = false; saveWeatherPart(code, 'taf', result); }
  else state.tafError = result.error;
  renderWeather();
};
$('procedureFilter').oninput = () => { renderProcedures('sids'); renderProcedures('stars'); };
if (!read('navad-decoder-collapsed-v1', false)) {
  localStorage.removeItem('navad-metarDecoder-open');
  localStorage.removeItem('navad-tafDecoder-open');
  save('navad-decoder-collapsed-v1', true);
}
['metarDecoder','tafDecoder'].forEach(id => { const detail = $(id); detail.open = read(`navad-${id}-open`, false); detail.ontoggle = () => save(`navad-${id}-open`, detail.open); });
initPattern(() => { const place = state.lite[state.icao]; const nearby = (state.navaids || []).filter(n => Number.isFinite(Number(n.latitude_deg)) && Number.isFinite(Number(n.longitude_deg)) && place && bearingDistance(place.lat, place.lon, Number(n.latitude_deg), Number(n.longitude_deg)).distance <= 50).sort((a,b) => bearingDistance(place.lat,place.lon,Number(a.latitude_deg),Number(a.longitude_deg)).distance - bearingDistance(place.lat,place.lon,Number(b.latitude_deg),Number(b.longitude_deg)).distance); const variation = nearby.map(n => n.magnetic_variation_deg === '' ? NaN : Number(n.magnetic_variation_deg)).find(Number.isFinite); const wind = state.decoded?.wind ? { ...state.parsed, ...state.decoded.wind } : state.parsed; return { icao: state.icao, runway: state.selectedRunway, place, wind, nearby: nearby.slice(0,12), variation, ils: state.airport?.ils_data?.[state.selectedRunway] }; });
window.addEventListener('hashchange', route);
setInterval(() => { if (!document.hidden && !($('weather').hidden)) fetchWeather(); }, 5 * 60 * 1000);
setInterval(renderWeatherMeta, 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('weather').hidden && Date.now() - (state.metarSavedAt || 0) > 5 * 60 * 1000) fetchWeather(); });
navigator.serviceWorker?.addEventListener('message', event => { if (event.data?.type === 'DATA_CACHE_FAILED') $('cacheStatus').textContent = '離線資料未快取'; });
if ('serviceWorker' in navigator) {
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const key = 'navad-sw-v11-reloaded';
    if (reloaded || sessionStorage.getItem(key)) return;
    reloaded = true; sessionStorage.setItem(key, '1'); location.reload();
  });
  navigator.serviceWorker.register('./sw.js?v=11', { updateViaCache: 'none' }).catch(() => {});
}
fetch('./airports-lite.json').then(r => r.json()).then(data => { state.lite = data; renderWeather(); }).catch(() => {});
initHolding(); route(); setAirport(state.icao);
