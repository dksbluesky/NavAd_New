import { cloudIconCount, windCloudCount } from './weather-decode.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs = {}, label = '') => { const node = document.createElementNS(NS, name); Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value)); if (label) node.textContent = label; return node; };
const add = (root, name, attrs, label) => root.append(el(name, attrs, label));
const cloud = (root, x, y, scale = 1, color = '#fff') => { const d = `M ${x-23*scale} ${y+7*scale} Q ${x-29*scale} ${y-4*scale} ${x-14*scale} ${y-8*scale} Q ${x-7*scale} ${y-23*scale} ${x+6*scale} ${y-15*scale} Q ${x+23*scale} ${y-17*scale} ${x+23*scale} ${y-3*scale} Q ${x+36*scale} ${y+4*scale} ${x+23*scale} ${y+10*scale} Z`; add(root, 'path', { d, fill: '#a6cce8', transform: `translate(1 ${3*scale})`, opacity: .7 }); add(root, 'path', { d, fill: color, stroke: '#80b6dc', 'stroke-width': 1.4 }); };
const text = (root, x, y, value, size = 13, anchor = 'start') => add(root, 'text', { x, y, fill: '#ffffff', 'font-size': size, 'text-anchor': anchor }, value);
const fmtTime = time => new Date(time).toLocaleString('zh-TW', { timeZone: 'UTC', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });

export function cloudY(feet, maxFeet) { return 345 - Math.max(0, Math.min(1, feet / maxFeet)) * 288; }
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
  svg.replaceChildren(); add(svg, 'rect', { x: 1, y: 1, width: 358, height: 358, rx: 18, fill: '#155a94' });
  add(svg, 'circle', { cx: 180, cy: 180, r: 137, fill: 'none', stroke: '#80b6dc', 'stroke-width': 2 });
  ['N','E','S','W'].forEach((label, i) => { const a = i * Math.PI/2; text(svg, 180 + Math.sin(a)*151, 184 - Math.cos(a)*151, label, 14, 'middle'); });
  if (Number.isFinite(heading)) { const a = heading * Math.PI/180; const x = Math.sin(a)*105, y = -Math.cos(a)*105; add(svg, 'line', { x1: 180-x, y1: 180-y, x2: 180+x, y2: 180+y, stroke: '#172f44', 'stroke-width': 22, 'stroke-linecap': 'round' }); add(svg, 'line', { x1: 180-x, y1: 180-y, x2: 180+x, y2: 180+y, stroke: '#fff', 'stroke-width': 2, 'stroke-dasharray': '8 8' }); text(svg, 180, 184, `${Math.round(heading)}°`, 15, 'middle'); }
  if (wind && Number.isFinite(wind.direction)) { const a = wind.direction * Math.PI/180, unit = { x: Math.sin(a), y: -Math.cos(a) }; const counts = windCloudCount(wind.speed, wind.gust); for (let i = 0; i < Math.min(counts.regular, 9); i++) { const distance = 115 - (i % 3) * 30; const side = Math.floor(i / 3) - 1; cloud(svg, 180 + unit.x*distance + unit.y*side*25, 180 + unit.y*distance - unit.x*side*25, .42, counts.gust && i === 0 ? '#ffdfad' : '#fff'); } text(svg, 180, 336, `風自 ${String(wind.direction).padStart(3,'0')}° ${wind.speed}${wind.gust ? `G${wind.gust}` : ''} kt`, 13, 'middle'); }
  else text(svg, 180, 336, '風向不定或無資料', 13, 'middle');
}
export function renderGauge(svg, decoded, category) {
  svg.replaceChildren(); add(svg, 'rect', { x: 1, y: 1, width: 358, height: 128, rx: 16, fill: '#155a94' });
  const colors = ['#35a852','#6db4eb','#c0392b','#8c2d88']; ['VFR','MVFR','IFR','LIFR'].forEach((label,i) => { add(svg, 'rect', { x: 18+i*81, y: 31, width: 75, height: 18, rx: 4, fill: colors[i] }); text(svg, 55+i*81, 25, label, 11, 'middle'); });
  const i = ['VFR','MVFR','IFR','LIFR'].indexOf(category); if (i >= 0) add(svg, 'circle', { cx: 55+i*81, cy: 57, r: 6, fill: '#ffffff' });
  text(svg, 18, 82, `能見度 ${decoded?.visibility?.label || '—'}`, 13); text(svg, 18, 105, `雲底 ${decoded?.ceiling == null ? '—' : `${decoded.ceiling.toLocaleString()} ft`}`, 13);
}
export function renderTafTimeline(svg, forecast) {
  svg.replaceChildren(); const { validity, groups } = forecast; if (!validity) return;
  add(svg, 'rect', { x: 1, y: 1, width: 358, height: 243, rx: 16, fill: '#155a94' }); text(svg, 14, 23, `${fmtTime(validity.start)}Z → ${fmtTime(validity.end)}Z`, 13);
  const x = time => 18 + Math.max(0, Math.min(1, (time - validity.start)/(validity.end-validity.start))) * 324;
  add(svg, 'line', { x1: 18, y1: 52, x2: 342, y2: 52, stroke: '#ffffff', 'stroke-width': 2 });
  groups.slice(0, 7).forEach((g, i) => { const y = 72+i*23; add(svg, 'rect', { x: x(g.start), y, width: Math.max(3, x(g.end)-x(g.start)), height: 13, rx: 4, fill: g.kind === 'BASE' ? '#35a852' : g.kind.includes('PROB') ? '#8c2d88' : g.kind === 'TEMPO' ? '#f2a541' : '#6db4eb' }); text(svg, 18, y-2, `${g.kind} ${fmtTime(g.start)}Z`, 10); });
}
