import { destination, magneticRunwayHeading, patternGeometry, windCorrection } from './pattern.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const svg = (root, name, attrs = {}, label = '') => { const node = document.createElementNS(NS, name); Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value)); node.textContent = label; root.append(node); return node; };
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const layers = { pattern: true, ils: false, navaids: false, wind: false };
const legNames = ['Upwind','Crosswind','Downwind','Base','Final'];
let context, map, leaflet, layerGroups = {}, mapKey = '', loadPromise;
let side = read('navad-pattern-side', 'LEFT'), tas = Number(read('navad-pattern-tas', 250));

function showFallback(message) {
  $('patternMap').hidden = true;
  $('patternFallback').removeAttribute('hidden');
  $('patternMapStatus').textContent = message;
}
function showMap() {
  $('patternMap').hidden = false;
  $('patternFallback').setAttribute('hidden', '');
  $('patternMapStatus').textContent = 'OpenStreetMap · 可縮放及拖曳 · 航線為概略示意';
}
function fallback(geometry) {
  const root = $('patternFallback'); root.replaceChildren();
  svg(root, 'rect', { x:1, y:1, width:358, height:258, rx:14, fill:'#155a94' });
  const left = side === 'LEFT';
  const points = left ? [[225,205],[225,50],[95,50],[95,205],[225,205],[225,130]]
    : [[95,205],[95,50],[225,50],[225,205],[95,205],[95,130]];
  svg(root, 'polyline', { points:points.map(p=>p.join(',')).join(' '), fill:'none', stroke:'#35a852', 'stroke-width':4 });
  const headings = [...geometry.headings, geometry.headings[0]];
  const positions = left ? [[237,99],[142,37],[8,128],[142,228],[237,169]]
    : [[108,99],[142,37],[238,128],[142,228],[108,169]];
  positions.forEach(([x,y],i) => svg(root, 'text', { x, y, fill:'#fff', 'font-size':11, 'font-family':'ui-monospace,monospace' }, legNames[i]+' '+Math.round(headings[i])+'°M'));
}function legs(geometry, wind) {
  const labels=['Upwind','Crosswind','Downwind','Base']; const root=$('patternLegs'); root.replaceChildren();
  const table=document.createElement('table'); table.className='legs-table'; const head=document.createElement('tr'); ['航段','航跡 °M','修正航向 °M','地速 kt'].forEach(s=>{const th=document.createElement('th');th.textContent=s;head.append(th);});table.append(head);
  geometry.headings.forEach((track,i)=>{const calc=windCorrection(track,tas,wind?.windFrom,wind?.windSpeed),tr=document.createElement('tr'); [labels[i],Math.round(track),calc?Math.round(calc.heading):'—',calc?Math.round(calc.groundSpeed):'—'].forEach(v=>{const td=document.createElement('td');td.textContent=v;tr.append(td);});table.append(tr);});root.append(table);
}
function loadLeaflet() {
  if (loadPromise) return loadPromise;
  loadPromise=new Promise((resolve,reject)=>{const link=document.createElement('link');link.rel='stylesheet';link.href='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';document.head.append(link);const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';script.onload=()=>resolve(window.L);script.onerror=()=>reject(Error('地圖元件無法載入'));document.head.append(script);});return loadPromise;
}
function patternLayer(data) {
  const { geometry, place } = data, headings = [...geometry.headings, geometry.headings[0]];
  const items = [leaflet.polyline(geometry.points, { color:'#35a852', weight:4 }),
    leaflet.circleMarker([place.lat,place.lon], { radius:5, color:'#fff' })];
  for (let i=0; i<5; i++) {
    const p=geometry.points[i], q=geometry.points[i+1], midpoint=[(p[0]+q[0])/2,(p[1]+q[1])/2];
    items.push(leaflet.marker(midpoint, { interactive:false, icon:leaflet.divIcon({
      className:'pattern-leg-label', html:legNames[i]+' '+Math.round(headings[i])+'°M',
      iconSize:[104,20], iconAnchor:[52,10]
    }) }));
  }
  return leaflet.layerGroup(items).addTo(map);
}
async function updateMap(data, reset=false) {
  if (!$('trafficPattern').open || !data) return;
  try {
    leaflet=await loadLeaflet();
    if (!map) {
      map=leaflet.map('patternMap',{zoomControl:true});
      const tiles=leaflet.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxZoom:18}).addTo(map);
      tiles.on('tileerror',()=>showFallback('地圖圖磚無法載入；顯示 SVG 航線示意圖。'));
      tiles.on('tileload',()=>showMap());
    }
    Object.values(layerGroups).forEach(group=>map.removeLayer(group)); layerGroups={};
    const {geometry,place,heading,wind,nearby,ils}=data;
    if (layers.pattern) layerGroups.pattern=patternLayer(data);
    if (layers.ils) { const end=destination(place.lat,place.lon,heading+180,8); layerGroups.ils=leaflet.layerGroup([leaflet.polyline([[place.lat,place.lon],end],{color:'#f2a541',dashArray:'7 5'}),leaflet.marker(end).bindPopup('ILS final '+(ils?.freq||'—'))]).addTo(map); }
    if (layers.navaids) layerGroups.navaids=leaflet.layerGroup(nearby.map(n=>leaflet.circleMarker([Number(n.latitude_deg),Number(n.longitude_deg)],{radius:5,color:'#80b6dc'}).bindPopup(n.ident+' · '+n.type))).addTo(map);
    if (layers.wind && wind?.windFrom != null) { const from=destination(place.lat,place.lon,wind.windFrom,3); layerGroups.wind=leaflet.layerGroup([leaflet.polyline([from,[place.lat,place.lon]],{color:'#35a852',dashArray:'3 5'})]).addTo(map); }
    showMap();
    const key=data.icao+'/'+data.runway; if(reset||key!==mapKey){map.fitBounds(leaflet.latLngBounds(geometry.points).pad(.5));mapKey=key;}
    setTimeout(()=>map.invalidateSize(),50);
    if(!navigator.onLine)showFallback('離線：顯示 SVG 航線示意圖。');
  } catch { showFallback('地圖無法載入；顯示 SVG 航線示意圖。'); }
}export function initPattern(getContext) {
  context=getContext;side=side==='RIGHT'?'RIGHT':'LEFT';tas=Math.max(120,Math.min(350,Number.isFinite(tas)?tas:250));$('patternTas').value=tas;
  const redraw=()=>updatePattern();$('patternLeft').onclick=()=>{side='LEFT';save('navad-pattern-side',side);redraw();};$('patternRight').onclick=()=>{side='RIGHT';save('navad-pattern-side',side);redraw();};$('patternTas').onchange=()=>{tas=Math.max(120,Math.min(350,Number($('patternTas').value)||250));$('patternTas').value=tas;save('navad-pattern-tas',tas);redraw();};
  document.querySelectorAll('[data-layer]').forEach(box=>box.onchange=()=>{layers[box.dataset.layer]=box.checked;redraw();});$('trafficPattern').ontoggle=redraw;$('patternReset').onclick=()=>updateMap(currentData(),true);
}
function currentData() { const c=context?.(),place=c?.place,trueHeading=place?.runways?.[c?.runway],basis=magneticRunwayHeading(c?.ils?.crs,Number(trueHeading),c?.variation,c?.runway);if(!basis||!Number.isFinite(place?.lat)||!Number.isFinite(place?.lon))return null;const heading=basis.heading;return {...c,place,heading,basis:basis.basis,geometry:patternGeometry(place.lat,place.lon,heading,side,tas)}; }
export function updatePattern() {
  const data=currentData();if(!data)return;const {heading,geometry,wind}=data;$('patternLeft').setAttribute('aria-pressed',side==='LEFT');$('patternRight').setAttribute('aria-pressed',side==='RIGHT');$('patternInfo').textContent=`${data.runway} ${heading.toFixed(1)}°M · ${data.basis} · ${side} · TAS ${tas} kt · 30° bank 轉彎半徑 ${geometry.radius.toFixed(2)} NM（直徑 ${(geometry.radius*2).toFixed(2)} NM）`;
  fallback(geometry);legs(geometry,wind);updateMap(data);
}
