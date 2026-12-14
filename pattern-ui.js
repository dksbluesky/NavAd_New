import { destination, magneticRunwayHeading, patternGeometry, windCorrection } from './pattern.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const svg = (root, name, attrs = {}, label = '') => { const node = document.createElementNS(NS, name); Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value)); node.textContent = label; root.append(node); return node; };
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const layers = { pattern: true, ils: false, navaids: false, wind: false };
let context, map, leaflet, layerGroups = {}, mapKey = '', loadPromise;
let side = read('navad-pattern-side', 'LEFT'), tas = Number(read('navad-pattern-tas', 250));

function compass(heading, wind) {
  const root = $('patternCompass'); root.replaceChildren(); svg(root, 'rect', { x: 1, y: 1, width: 358, height: 358, rx: 18, fill: '#155a94' }); svg(root, 'circle', { cx: 180, cy: 180, r: 130, fill: 'none', stroke: '#80b6dc', 'stroke-width': 2 });
  ['N','E','S','W'].forEach((s, i) => { const a = i*Math.PI/2; svg(root, 'text', { x: 180+Math.sin(a)*148, y: 185-Math.cos(a)*148, fill: '#ffffff', 'font-size': 16, 'text-anchor': 'middle' }, s); });
  const a = heading*Math.PI/180, x = Math.sin(a)*102, y = -Math.cos(a)*102; svg(root, 'line', { x1:180-x, y1:180-y, x2:180+x, y2:180+y, stroke:'#172f44', 'stroke-width':19, 'stroke-linecap':'round' }); svg(root, 'line', { x1:180-x, y1:180-y, x2:180+x, y2:180+y, stroke:'#fff', 'stroke-width':2, 'stroke-dasharray':'6 6' });
  svg(root, 'text', { x:180, y:190, fill:'#fff', 'font-size':14, 'text-anchor':'middle' }, `${Math.round(heading)}°`);
  if (wind?.windFrom != null) { const b=wind.windFrom*Math.PI/180; const cx=180+Math.sin(b)*110, cy=180-Math.cos(b)*110; for(let i=0;i<3;i++) svg(root,'circle',{cx:cx+i*7,cy:cy+i*5,r:8,fill:'#fff',stroke:'#80b6dc'}); svg(root,'text',{x:180,y:340,fill:'#ffffff','font-size':13,'text-anchor':'middle'},`風自 ${wind.windFrom}° ${wind.windSpeed} kt`); }
}
function schematic(geometry) {
  const root=$('patternSchematic'); root.replaceChildren(); svg(root,'rect',{x:1,y:1,width:358,height:358,rx:18,fill:'#155a94'});
  const points=geometry.points, center=points[0], latScale=60, lonScale=60*Math.cos(center[0]*Math.PI/180);
  const xy=([lat,lon])=>[180+(lon-center[1])*lonScale*40,250-(lat-center[0])*latScale*40];
  const projected=points.map(xy), xs=projected.map(p=>p[0]), ys=projected.map(p=>p[1]); const scale=Math.min(1,270/(Math.max(...xs)-Math.min(...xs)||1),270/(Math.max(...ys)-Math.min(...ys)||1)); const midX=(Math.max(...xs)+Math.min(...xs))/2,midY=(Math.max(...ys)+Math.min(...ys))/2;
  const coords=projected.map(([x,y])=>[180+(x-midX)*scale,180+(y-midY)*scale]); svg(root,'polyline',{points:coords.map(p=>p.join(',')).join(' '),fill:'none',stroke:'#35a852','stroke-width':4,'stroke-linecap':'round','stroke-linejoin':'round'});
  for(let i=0;i<coords.length-1;i++){const [x1,y1]=coords[i],[x2,y2]=coords[i+1],a=Math.atan2(y2-y1,x2-x1),cx=x1+(x2-x1)*.6,cy=y1+(y2-y1)*.6;svg(root,'polygon',{points:[[cx+8*Math.cos(a),cy+8*Math.sin(a)],[cx-6*Math.cos(a)+5*Math.sin(a),cy-6*Math.sin(a)-5*Math.cos(a)],[cx-6*Math.cos(a)-5*Math.sin(a),cy-6*Math.sin(a)+5*Math.cos(a)]].map(p=>p.join(',')).join(' '),fill:'#f2a541'});}
  coords.forEach(([x,y],i)=>{svg(root,'circle',{cx:x,cy:y,r:5,fill:'#ffffff'}); if(i<4)svg(root,'text',{x:x>300?x-9:x+9,y:y-7,fill:'#ffffff','font-size':12,'text-anchor':x>300?'end':'start'},['Upwind','Crosswind','Downwind','Base'][i]);});
  svg(root,'text',{x:180,y:340,fill:'#dceefb','font-size':12,'text-anchor':'middle'},'北朝上 · 概略示意，不供導航');
}
function legs(geometry, wind) {
  const labels=['Upwind','Crosswind','Downwind','Base']; const root=$('patternLegs'); root.replaceChildren();
  const table=document.createElement('table'); table.className='legs-table'; const head=document.createElement('tr'); ['航段','航跡 °M','修正航向 °M','地速 kt'].forEach(s=>{const th=document.createElement('th');th.textContent=s;head.append(th);});table.append(head);
  geometry.headings.forEach((track,i)=>{const calc=windCorrection(track,tas,wind?.windFrom,wind?.windSpeed),tr=document.createElement('tr'); [labels[i],Math.round(track),calc?Math.round(calc.heading):'—',calc?Math.round(calc.groundSpeed):'—'].forEach(v=>{const td=document.createElement('td');td.textContent=v;tr.append(td);});table.append(tr);});root.append(table);
}
function loadLeaflet() {
  if (loadPromise) return loadPromise;
  loadPromise=new Promise((resolve,reject)=>{const link=document.createElement('link');link.rel='stylesheet';link.href='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';document.head.append(link);const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';script.onload=()=>resolve(window.L);script.onerror=()=>reject(Error('地圖元件無法載入'));document.head.append(script);});return loadPromise;
}
async function updateMap(data, reset=false) {
  if (!$('trafficPattern').open || !data) return;
  try { leaflet=await loadLeaflet(); if (!map) { map=leaflet.map('patternMap',{zoomControl:true});leaflet.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxZoom:18}).addTo(map); }
    Object.values(layerGroups).forEach(group=>map.removeLayer(group)); layerGroups={}; const { geometry, place, heading, wind, nearby, ils }=data;
    if (layers.pattern) layerGroups.pattern=leaflet.layerGroup([leaflet.polyline(geometry.points,{color:'#35a852',weight:4}),leaflet.circleMarker([place.lat,place.lon],{radius:5,color:'#ffffff'})]).addTo(map);
    if (layers.ils) {const end=destination(place.lat,place.lon,heading+180,8);layerGroups.ils=leaflet.layerGroup([leaflet.polyline([[place.lat,place.lon],end],{color:'#f2a541',dashArray:'7 5'}),leaflet.marker(end).bindPopup(`ILS final ${ils?.freq||'—'}`)]).addTo(map);}
    if (layers.navaids) layerGroups.navaids=leaflet.layerGroup(nearby.map(n=>leaflet.circleMarker([Number(n.latitude_deg),Number(n.longitude_deg)],{radius:5,color:'#80b6dc'}).bindPopup(`${n.ident} · ${n.type}`))).addTo(map);
    if (layers.wind && wind?.windFrom != null) {const from=destination(place.lat,place.lon,wind.windFrom,3);layerGroups.wind=leaflet.layerGroup([leaflet.polyline([from,[place.lat,place.lon]],{color:'#35a852',dashArray:'3 5'})]).addTo(map);}
    const key=`${data.icao}/${data.runway}`;if(reset||key!==mapKey){map.fitBounds(leaflet.latLngBounds(geometry.points).pad(.5));mapKey=key;}setTimeout(()=>map.invalidateSize(),50);$('patternMapStatus').textContent='OpenStreetMap · 可縮放及拖曳 · 航線為概略示意';
  } catch { $('patternMapStatus').textContent='地圖無法載入；上方航線示意圖仍可使用。'; }
}
export function initPattern(getContext) {
  context=getContext;side=side==='RIGHT'?'RIGHT':'LEFT';tas=Math.max(120,Math.min(350,Number.isFinite(tas)?tas:250));$('patternTas').value=tas;
  const redraw=()=>updatePattern();$('patternLeft').onclick=()=>{side='LEFT';save('navad-pattern-side',side);redraw();};$('patternRight').onclick=()=>{side='RIGHT';save('navad-pattern-side',side);redraw();};$('patternTas').onchange=()=>{tas=Math.max(120,Math.min(350,Number($('patternTas').value)||250));$('patternTas').value=tas;save('navad-pattern-tas',tas);redraw();};
  document.querySelectorAll('[data-layer]').forEach(box=>box.onchange=()=>{layers[box.dataset.layer]=box.checked;redraw();});$('trafficPattern').ontoggle=redraw;$('patternReset').onclick=()=>updateMap(currentData(),true);
}
function currentData() { const c=context?.(),place=c?.place,trueHeading=place?.runways?.[c?.runway],basis=magneticRunwayHeading(c?.ils?.crs,Number(trueHeading),c?.variation,c?.runway);if(!basis||!Number.isFinite(place?.lat)||!Number.isFinite(place?.lon))return null;const heading=basis.heading;return {...c,place,heading,basis:basis.basis,geometry:patternGeometry(place.lat,place.lon,heading,side,tas)}; }
export function updatePattern() {
  const data=currentData();if(!data)return;const {heading,geometry,wind}=data;$('patternLeft').setAttribute('aria-pressed',side==='LEFT');$('patternRight').setAttribute('aria-pressed',side==='RIGHT');$('patternInfo').textContent=`${data.runway} ${heading.toFixed(1)}°M · ${data.basis} · ${side} · TAS ${tas} kt · 30° bank 轉彎半徑 ${geometry.radius.toFixed(2)} NM（直徑 ${(geometry.radius*2).toFixed(2)} NM）`;
  compass(heading,wind);schematic(geometry);legs(geometry,wind);updateMap(data);
}
