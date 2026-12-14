import { norm, holdingEntry, holdingBuffer } from './logic.js';

const $ = id => document.getElementById(id);
const svgNS = 'http://www.w3.org/2000/svg';
const point = (origin, bearing, distance) => ({ x: origin.x + Math.sin(bearing * Math.PI / 180) * distance, y: origin.y - Math.cos(bearing * Math.PI / 180) * distance });
const xy = p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
function element(name, attrs = {}, text = '') { const node = document.createElementNS(svgNS, name); for (const [key,value] of Object.entries(attrs)) node.setAttribute(key, String(value)); if (text) node.textContent = text; return node; }
function line(from, to, color, width = 2, dash = '') { return element('line', { x1: from.x, y1: from.y, x2: to.x, y2: to.y, stroke: color, 'stroke-width': width, 'stroke-dasharray': dash }); }
function label(position, text, color = '#ffffff', size = 15) { return element('text', { x: position.x, y: position.y, fill: color, 'font-size': size, 'font-family': 'ui-monospace,monospace', 'text-anchor': 'middle', 'paint-order': 'stroke', stroke: '#155a94', 'stroke-width': 3 }, text); }
const center = { x: 250, y: 250 };
let quiz = null;
let score = (() => { try { return JSON.parse(localStorage.getItem('navad-holding-score')) || { correct: 0, total: 0, streak: 0 }; } catch { return { correct: 0, total: 0, streak: 0 }; } })();

function diagram(inbound, arrival, standard, reveal) {
  const svg = $('holdDiagram'); svg.replaceChildren();
  const turn = standard ? 1 : -1, outbound = norm(inbound + 180), side = norm(inbound + 90 * turn);
  const inboundFar = point(center, outbound, 145), outboundNear = point(center, side, 68), outboundFar = point(outboundNear, outbound, 145);
  const sweep = standard ? 1 : 0;
  const track = element('path', { d: `M ${xy(center)} A 34 34 0 0 ${sweep} ${xy(outboundNear)} L ${xy(outboundFar)} A 34 34 0 0 ${sweep} ${xy(inboundFar)} L ${xy(center)}`, fill: 'none', stroke: '#ffffff', 'stroke-width': 4 });
  svg.append(track, element('circle', { cx: 250, cy: 250, r: 7, fill: '#fff', stroke: '#ffffff', 'stroke-width': 2 }), label(point(center, inbound, 30), 'FIX'));
  svg.append(label(point(inboundFar, norm(inbound - 90 * turn), 52), `INBOUND ${String(inbound).padStart(3,'0')}°`, '#bdf1c9', 13));
  svg.append(label(point(outboundFar, norm(inbound + 90 * turn), 52), `OUTBOUND ${String(outbound).padStart(3,'0')}°`, '#ffd18a', 13));
  const limits = standard ? [110,180,290] : [70,180,250];
  limits.forEach((theta,i) => { const spatial = norm(inbound + theta + 180); const end = point(center, spatial, 200); const boundary = line(center, end, i === 1 ? '#ffd18a' : '#a7d0ec', 2, '5 5'); svg.append(boundary);
    if (reveal) boundary.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, delay: i * 450, fill: 'both' }); });
  const sectors = standard ? [{ at: 0, text:'DIRECT' },{ at: 145, text:'TEARDROP 70°' },{ at: 235, text:'PARALLEL' }] : [{ at: 0, text:'DIRECT' },{ at: 125, text:'PARALLEL' },{ at: 215, text:'TEARDROP 70°' }];
  if (reveal) sectors.forEach(s => svg.append(label(point(center, norm(inbound + s.at + 180), 135), s.text, '#ffd18a', 12)));
  const start = point(center, norm(arrival + 180), 210), near = point(center, norm(arrival + 180), 38);
  svg.append(line(start, near, '#35a852', 4));
  const arrowTip = point(near, arrival, 14), left = point(near, norm(arrival + 145), 13), right = point(near, norm(arrival - 145), 13);
  svg.append(element('polygon', { points: `${xy(arrowTip)} ${xy(left)} ${xy(right)}`, fill: '#35a852' }), label(point(start, norm(arrival + 180), 18), `ARRIVAL ${String(arrival).padStart(3,'0')}° → FIX`, '#bdf1c9', 13));
  if (!reveal) return;
  const entry = holdingEntry(inbound, arrival, standard);
  let path;
  if (entry === 'Direct') {
    path = `M ${xy(center)} Q ${xy(point(center, norm(inbound + 135 * turn), 55))} ${xy(outboundNear)} L ${xy(outboundFar)}`;
  } else if (entry === 'Teardrop') {
    const teardropEnd = point(center, norm(outbound - 30 * turn), 135);
    path = `M ${xy(center)} L ${xy(teardropEnd)} Q ${xy(point(teardropEnd, norm(inbound + 90 * turn), 65))} ${xy(inboundFar)} L ${xy(center)}`;
  } else {
    const parallelEnd = point(point(center, norm(inbound - 90 * turn), 28), outbound, 140);
    path = `M ${xy(center)} L ${xy(parallelEnd)} Q ${xy(point(parallelEnd, norm(inbound - 90 * turn), 85))} ${xy(inboundFar)} L ${xy(center)}`;
  }
  const entryPath = element('path', { d: path, fill: 'none', stroke: '#35a852', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  svg.append(entryPath);
  try { const length = entryPath.getTotalLength(); entryPath.style.strokeDasharray = String(length); entryPath.style.strokeDashoffset = String(length); entryPath.animate([{ strokeDashoffset: length }, { strokeDashoffset: 0 }], { duration: 2600, delay: 1400, fill: 'forwards', easing: 'ease-in-out' }); }
  catch { /* static path remains visible */ }
}

function values() {
  return { inbound: norm(Number($('inbound').value) || 0), arrival: norm(Number($('arrival').value) || 0), standard: $('turn').value === 'standard' };
}
function reveal({ inbound, arrival, standard }) {
  const answer = holdingEntry(inbound, arrival, standard), buffer = holdingBuffer(inbound, arrival, standard);
  diagram(inbound, arrival, standard, true);
  $('holdingResult').textContent = `${answer}${buffer ? ` · 邊界 ±5°：${buffer.entries.join(' / ')} 均可` : ''}`;
  const explanations = { Direct: '通過定位點後，直接轉入標準航線。', Teardrop: '通過定位點後，沿 outbound 朝 holding 側偏 30°，再轉回 inbound。', Parallel: '通過定位點後，在非 holding 側平行飛出，再轉回 inbound。' };
  $('holdingSteps').replaceChildren(...['界線：依 arrival heading 與 inbound course 的角差判定。', `進入：${explanations[answer]}`, '沿 inbound course 飛回定位點。'].map((text,i) => { const row = document.createElement('div'); row.textContent = `${i+1}. ${text}`; return row; }));
  return { answer, buffer };
}
function updateScore() { $('quizScore').textContent = `正確 ${score.correct} / ${score.total} · 連續 ${score.streak}`; localStorage.setItem('navad-holding-score', JSON.stringify(score)); }

export function initHolding() {
  $('showHolding').onclick = () => { quiz = null; $('quizPanel').hidden = true; reveal(values()); };
  for (const id of ['inbound','arrival','turn']) $(id).onchange = () => { if (!quiz) reveal(values()); };
  $('newQuiz').onclick = () => {
    quiz = { inbound: Math.floor(Math.random()*360), arrival: Math.floor(Math.random()*360), standard: Math.random() < .5, answered: false };
    $('inbound').value = quiz.inbound; $('arrival').value = quiz.arrival; $('turn').value = quiz.standard ? 'standard' : 'nonstandard';
    $('quizPanel').hidden = false; $('quizPrompt').textContent = `Inbound ${quiz.inbound}° · Arrival heading ${quiz.arrival}° · ${quiz.standard ? '標準右轉' : '非標準左轉'}`;
    $('quizResult').textContent = ''; $('holdingResult').textContent = ''; $('holdingSteps').replaceChildren();
    diagram(quiz.inbound, quiz.arrival, quiz.standard, false); updateScore();
  };
  $('quizPanel').querySelectorAll('[data-answer]').forEach(button => button.onclick = () => {
    if (!quiz || quiz.answered) return;
    quiz.answered = true; const chosen = button.dataset.answer, { answer, buffer } = reveal(quiz);
    const accepted = chosen === answer || buffer?.entries.includes(chosen);
    score.total++; if (accepted) { score.correct++; score.streak++; } else score.streak = 0;
    $('quizResult').textContent = `${accepted ? '正確' : '再試一次'} · 答案 ${answer}${buffer ? ` · 邊界可接受 ${buffer.entries.join(' / ')}` : ''} · θ=${norm(quiz.arrival-quiz.inbound)}°`;
    updateScore();
  });
  reveal(values()); updateScore();
}
