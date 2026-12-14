import { cloudIconCount, windCloudCount } from './weather-decode.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs = {}, label = '') => { const node = document.createElementNS(NS, name); Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value)); if (label) node.textContent = label; return node; };
const add = (root, name, attrs, label) => root.append(el(name, attrs, label));
const cloud = (root, x, y, scale = 1, color = '#fff', opacity = 1) => {
  const g = opacity < 1 ? add(root, 'g', { opacity }) : root;
  const d = `M ${x-23*scale} ${y+7*scale} Q ${x-29*scale} ${y-4*scale} ${x-14*scale} ${y-8*scale} Q ${x-7*scale} ${y-23*scale} ${x+6*scale} ${y-15*scale} Q ${x+23*scale} ${y-17*scale} ${x+23*scale} ${y-3*scale} Q ${x+36*scale} ${y+4*scale} ${x+23*scale} ${y+10*scale} Z`;
  add(g, 'path', { d, fill: '#a6cce8', transform: `translate(1 ${3*scale})`, opacity: .7 });
  add(g, 'path', { d, fill: color, stroke: '#80b6dc', 'stroke-width': 1.4 });
};
const text = (root, x, y, value, size = 13, anchor = 'start') => add(root, 'text', { x, y, fill: '#ffffff', 'font-size': size, 'text-anchor': anchor }, value);
const fmtTime = time => new Date(time).toLocaleString('zh-TW', { timeZone: 'UTC', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });

export function cloudY(feet, maxFeet) { return 345 - Math.max(0, Math.min(1, feet / maxFeet)) * 288; }
export function windCloudDistances(speed) { return Array.from({ length: Math.min(4, Math.max(0, Math.round((speed || 0) / 5))) }, (_, i) => 116 - i * 29); }
export function ceilingLabel(decoded) {
  if (decoded?.ceiling != null) return `Ceiling ${decoded.ceiling.toLocaleString()} ft`;
  const layers = [...new Set((decoded?.clouds || []).map(c => c.cover).filter(c => c === 'FEW' || c === 'SCT'))];
  return layers.length ? `Ceiling 無 ceiling（${layers.join('/')}）` : 'Ceiling 無雲';
}
export function tafBarLabel(group) {
  const wind = group.conditions.wind?.label || '';
  const visibility = group.conditions.visibility?.label || '';
  const weather = group.conditions.weather.map(item => item.text ? `${item.code} ${item.text.split(' ')[0]}` : item.code).join(' ');
  const ceiling = group.conditions.clouds.find(layer => ['BKN','OVC','VV'].includes(layer.cover))?.code || '';
  const time = new Date(group.start).toLocaleString('zh-TW', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hour12: false });
  return [group.kind, time, wind, visibility, weather, ceiling].filter(Boolean).join(' ');
}
export function renderCloudChart(svg, decoded) {
  svg.replaceChildren();
  const layers = decoded?.clouds || [], max = Math.max(12000, ...layers.map(layer => layer.feet + 2000));
  add(svg, 'rect', { x: 1, y: 1, width: 358, height: 398, rx: 18, fill: '#155a94' });
  for (let feet = 0; feet <= max; feet += max / 4) { const y = cloudY(feet, max); add(svg, 'line', { x1: 54, x2: 345, y1: y, y2: y, stroke: '#80b6dc', 'stroke-dasharray': '4 5' }); text(svg, 8, y + 4, `${Math.round(feet)} ft`, 11); }
  add(svg, 'line', { x1: 55, x2: 345, y1: 345, y2: 345, stroke: '#35a852', 'stroke-width': 3 });
  layers.forEach((layer, index) => { const y = cloudY(layer.feet, max), count = cloudIconCount(layer.cover); for (let i = 0; i < count; i++) cloud(svg, 72 + (i % 3) * 48, y + Math.floor(i / 3) * 10, .48, layer.cover === 'OVC' ? '#e1ebf3' : '#fff'); text(svg, 224, Math.max(35, y + 3 - index * 8), `${layer.cover} ${layer.feet.toLocaleString()} ft${layer.convective ? ` ${layer.convective}` : ''}`, 11); });
  if (!layers.length) text(svg, 180, 190, '沒有雲層高度資料', 16, 'middle');
}
export function renderWindChart(svg, heading, wind) {
  const cx = 180, cy = 166;
  svg.replaceChildren(); add(svg, 'rect', { x: 1, y: 1, width: 358, height: 358, rx: 18, fill: '#155a94' });
  add(svg, 'circle', { cx, cy, r: 116, fill: 'none', stroke: '#80b6dc', 'stroke-width': 2 });
  ['N','E','S','W'].forEach((label, i) => { const a = i * Math.PI/2; text(svg, cx + Math.sin(a)*131, cy + 4 - Math.cos(a)*131, label, 14, 'middle'); });
  const hasDirWind = wind && Number.isFinite(wind.direction) && wind.speed > 0;
  const windA = hasDirWind ? wind.direction * Math.PI/180 : 0;
  const windUnit = { x: Math.sin(windA), y: -Math.cos(windA) };
  const clouds = [];
  if (hasDirWind) {
    const counts = windCloudCount(wind.speed, wind.gust);
    const dists = windCloudDistances(wind.speed);
    dists.forEach(d => clouds.push({ d, x: cx + windUnit.x*d, y: cy + windUnit.y*d, opacity: 1, color: '#fff' }));
    if (counts.gust) {
      const gd = Math.max(20, 116 - dists.length * 29);
      clouds.push({ d: gd, x: cx + windUnit.x*gd, y: cy + windUnit.y*gd, opacity: 0.45, color: '#ffdfad' });
    }
  }
  if (Number.isFinite(heading)) {
    const a = heading * Math.PI/180, rx = Math.sin(a), ry = -Math.cos(a);
    add(svg, 'line', { x1: cx-rx*90, y1: cy-ry*90, x2: cx+rx*90, y2: cy+ry*90, stroke: '#172f44', 'stroke-width': 22, 'stroke-linecap': 'round' });
    for (let pos = -72; pos <= 72; pos += 16) {
      const mx = cx + rx*pos, my = cy + ry*pos;
      if (clouds.some(c => Math.hypot(c.x - mx, c.y - my) < 16)) continue;
      add(svg, 'line', { x1: cx + rx*(pos-4), y1: cy + ry*(pos-4), x2: cx + rx*(pos+4), y2: cy + ry*(pos+4), stroke: '#fff', 'stroke-width': 2 });
    }
    let px = Math.cos(a), py = Math.sin(a);
    if (hasDirWind && (px * windUnit.x + py * windUnit.y) > 0) { px = -px; py = -py; }
    text(svg, cx + px*40, cy + 4 + py*40, `${Math.round(heading)}°`, 14, 'middle');
  }
  clouds.forEach(c => cloud(svg, c.x, c.y, .30, c.color, c.opacity));
  const label = !wind ? 'Wind 無資料'
    : wind.speed === 0 ? '靜風'
    : wind.variable || !Number.isFinite(wind.direction) ? 'Wind 不定 VRB'
    : `Wind ${String(wind.direction).padStart(3,'0')}° ${wind.speed}${wind.gust ? `G${wind.gust}` : ''} kt`;
  text(svg, cx, 342, label, 13, 'middle');
}
export function renderGauge(svg, decoded, category) {
  svg.replaceChildren(); add(svg, 'rect', { x: 1, y: 1, width: 358, height: 128, rx: 16, fill: '#155a94' });
  const colors = ['#35a852','#6db4eb','#c0392b','#8c2d88']; ['VFR','MVFR','IFR','LIFR'].forEach((label,i) => { add(svg, 'rect', { x: 18+i*81, y: 31, width: 75, height: 18, rx: 4, fill: colors[i] }); text(svg, 55+i*81, 25, label, 11, 'middle'); });
  const i = ['VFR','MVFR','IFR','LIFR'].indexOf(category); if (i >= 0) add(svg, 'circle', { cx: 55+i*81, cy: 57, r: 6, fill: '#ffffff' });
  text(svg, 18, 82, `Visibility ${decoded?.visibility?.label || '—'}`, 13); text(svg, 18, 105, ceilingLabel(decoded), 13);
}
export function renderTafTimeline(svg, forecast) {
  svg.replaceChildren(); const { validity, groups } = forecast; if (!validity) return;
  const visible = groups.slice(0, 12), height = Math.max(245, 78 + visible.length * 59); svg.setAttribute('viewBox', `0 0 360 ${height}`);
  add(svg, 'rect', { x: 1, y: 1, width: 358, height: height - 2, rx: 16, fill: '#155a94' }); text(svg, 14, 23, `${fmtTime(validity.start)}Z → ${fmtTime(validity.end)}Z`, 13);
  const x = time => 18 + Math.max(0, Math.min(1, (time - validity.start)/(validity.end-validity.start))) * 324;
  add(svg, 'line', { x1: 18, y1: 48, x2: 342, y2: 48, stroke: '#ffffff', 'stroke-width': 2 });
  const spanHours = (validity.end - validity.start) / 3600000, stepHours = spanHours > 24 ? 6 : 3;
  const firstTick = new Date(validity.start); firstTick.setUTCMinutes(0, 0, 0);
  if (firstTick.getTime() < validity.start || firstTick.getUTCHours() % stepHours !== 0) {
    firstTick.setUTCHours(firstTick.getUTCHours() + (stepHours - (firstTick.getUTCHours() % stepHours)));
  }
  for (let t = firstTick.getTime(); t <= validity.end; t += stepHours * 3600000) {
    const tx = x(t);
    add(svg, 'line', { x1: tx, y1: 44, x2: tx, y2: 52, stroke: '#ffffff', 'stroke-width': 1.5 });
    text(svg, tx, 40, String(new Date(t).getUTCHours()).padStart(2, '0'), 9, 'middle');
  }
  visible.forEach((g, i) => { const y = 68+i*59, label = tafBarLabel(g), words = label.split(' '), lines = [''];
    words.forEach(word => { const last = lines.length - 1; if (`${lines[last]} ${word}`.trim().length > 43) lines.push(word); else lines[last] = `${lines[last]} ${word}`.trim(); });
    lines.slice(0, 2).forEach((line, n) => text(svg, 18, y+n*13, line, 10));
    add(svg, 'rect', { x: x(g.start), y: y+28, width: Math.max(3, x(g.end)-x(g.start)), height: 12, rx: 4, fill: g.kind === 'BASE' ? '#35a852' : g.kind.includes('PROB') ? '#b76baf' : g.kind === 'TEMPO' ? '#f2a541' : '#6db4eb' });
  });
  text(svg, 18, height-12, 'BASE=基本預報 BECMG=逐漸轉變 TEMPO=短時變化', 10);
}
