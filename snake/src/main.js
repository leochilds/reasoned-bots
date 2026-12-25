import { deal, DIRS } from './game.js';
import { think, read } from './solver.js';

const $ = id => document.getElementById(id);
const el = {
  board: $('board'), scroller: $('scroller'), score: $('score'), meta: $('meta'),
  play: $('play'), step: $('step'), new: $('new'), replay: $('replay'), speed: $('speed'),
  cuts: $('cuts'), lines: $('lines'), auto: $('auto'),
  think: $('think'), kind: $('kind'), why: $('why'), eq: $('eq'),
  sMoves: $('sMoves'), sLen: $('sLen'), sLeft: $('sLeft'), sCuts: $('sCuts'),
  tech: $('tech'), facts: $('facts'), rec: $('rec'), log: $('log'),
};

const SIZES = { small: [8, 8], medium: [14, 10], large: [20, 14] };
const ARROW = ['↑', '→', '↓', '←'];
const KIND = {
  eat: ['Eat', 'var(--aqua)'],
  cut: ['Shortcut', 'var(--sun)'],
  loop: ['Follow the loop', 'var(--peri)'],
};
const NOTE = { wall: 'wall', body: 'own body', lane: 'against the lane', ring: 'closes a ring', split: 'cuts cells off' };
const num = n => n.toLocaleString('en-GB');
const css = getComputedStyle(document.documentElement);
const C = Object.fromEntries(['open', 'line', 'sun', 'red', 'ink', 'deep'].map(k => [k, css.getPropertyValue('--' + k).trim()]));

// ---- persisted conveniences --------------------------------------------
const store = {
  get(k, d) { try { const v = localStorage.getItem('snake.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('snake.' + k, JSON.stringify(v)); } catch {} },
};
let size = store.get('size', 'medium');
if (!SIZES[size]) size = 'medium';
const record = store.get('record', { games: 0, best: {} });
el.speed.value = store.get('speed', 5);
for (const k of ['cuts', 'lines', 'auto']) el[k].checked = store.get(k, true);

// ---- state -------------------------------------------------------------
let game, loop, mind, seed, gen = 0, playing = true, resume = null, stepOnce = false;
let ended = false, cuts = 0, last = null, fresh = []; // last: the move just made; fresh: the steps of loop it regrew
let lap = { moves: 0, loop: 0 };           // since the last food: moves made, and what the loop alone would take
let slide = { t0: 0, ms: 0, left: -1 }, painted = 0;

const pace = () => 400 * 0.6 ** (el.speed.value - 1); // ms a move
const nap = (ms, g) => new Promise(r => setTimeout(r, ms)).then(() => { if (g !== gen) throw 'stale'; });

function gate(g) {
  if (g !== gen) throw 'stale';
  if (playing) return Promise.resolve();
  if (stepOnce) { stepOnce = false; return Promise.resolve(); }
  return new Promise(r => (resume = r)).then(() => gate(g));
}
function wake() { const r = resume; resume = null; r?.(); }

// ---- board -------------------------------------------------------------
const ctx = el.board.getContext('2d');
let cs = 32, frame = 0;

function fit() {
  if (!game) return;
  cs = Math.max(12, Math.min(48, Math.floor(el.scroller.clientWidth / game.w)));
  const dpr = window.devicePixelRatio || 1;
  el.board.style.width = game.w * cs + 'px';
  el.board.style.height = game.h * cs + 'px';
  el.board.width = Math.round(game.w * cs * dpr);
  el.board.height = Math.round(game.h * cs * dpr);
  paint();
}
new ResizeObserver(fit).observe(el.scroller);

function paint() { frame ||= requestAnimationFrame(draw); }

// Drawn in units of one cell.
function draw(now) {
  frame = 0;
  const { w, h, body } = game, len = body.length;
  const X = c => c % w + 0.5, Y = c => Math.floor(c / w) + 0.5;
  const t = slide.ms ? Math.min(1, (now - slide.t0) / slide.ms) : 1;
  const path = list => { ctx.beginPath(); list.forEach((c, i) => (i ? ctx.lineTo(X(c), Y(c)) : ctx.moveTo(X(c), Y(c)))); };
  ctx.setTransform(el.board.width / w, 0, 0, el.board.height / h, 0, 0);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.fillStyle = C.open;
  ctx.fillRect(0, 0, w, h);

  if (el.lines.checked) {
    path([...loop.cells]);
    ctx.closePath();
    ctx.strokeStyle = C.line; ctx.lineWidth = 0.07;
    ctx.stroke();
    if (last && !ended) {
      ctx.beginPath();
      for (const [a, b] of fresh) { ctx.moveTo(X(a), Y(a)); ctx.lineTo(X(b), Y(b)); }
      ctx.strokeStyle = C.sun; ctx.lineWidth = 0.14; ctx.globalAlpha = 0.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
      path(last.route); // the rest of the planned route
      ctx.strokeStyle = C.ink; ctx.lineWidth = 0.13;
      ctx.setLineDash([0.001, 0.34]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  if (game.food >= 0) {
    ctx.fillStyle = ctx.shadowColor = C.red;
    ctx.shadowBlur = el.board.width / w * 0.5;
    ctx.beginPath();
    ctx.arc(X(game.food), Y(game.food), 0.27, 0, 7);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // The snake: tail and head glide between cells.
  const mix = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const pts = body.map(c => [X(c), Y(c)]);
  if (slide.left >= 0) pts[0] = mix([X(slide.left), Y(slide.left)], pts[0]);
  pts[len - 1] = mix(pts[len - 2], pts[len - 1]);
  ctx.lineWidth = 0.64;
  for (let i = 0; i < len - 1; i++) {
    const k = i / (len - 1);
    ctx.strokeStyle = `rgb(${27 + 36 * k},${112 + 112 * k},${106 + 91 * k})`;
    ctx.beginPath();
    ctx.moveTo(...pts[i]);
    ctx.lineTo(...pts[i + 1]);
    ctx.stroke();
  }
  ctx.fillStyle = C.ink;
  ctx.beginPath();
  ctx.arc(...pts[len - 1], 0.36, 0, 7);
  ctx.fill();

  if (t < 1) paint();
}

// ---- panel -------------------------------------------------------------
function say(label, tint, text, eq = '') {
  el.think.style.setProperty('--k', tint);
  el.kind.lastElementChild.textContent = label;
  el.why.textContent = text;
  el.eq.textContent = eq;
}
function renderOptions(st) {
  el.tech.innerHTML = DIRS.map((d, i) => {
    const o = st?.options[i], ok = o?.state === 'ok', best = st?.dir === i, near = ok && Math.min(...st.options.filter(x => x.state === 'ok').map(x => x.far));
    const width = !ok ? 0 : o.far === Infinity ? 6 : Math.max(6, (100 * (near + 1)) / (o.far + 1));
    const note = !o ? '' : !ok ? NOTE[o.state] : o.far === Infinity ? 'by the loop' : `${num(o.far + 1)} ${o.far ? 'moves' : 'move'}`;
    return `<div class="tr ${best ? 'best' : ok || !o ? '' : 'off'}" style="--k:${best ? KIND[st.kind][1] : 'var(--line)'}"><span>${ARROW[i]} ${d[0].toUpperCase() + d.slice(1)}</span><div class="t"><i style="--v:${width}%"></i></div><b>${note}</b></div>`;
  }).join('');
}
function renderFacts() {
  const r = read(game, loop), left = game.n - r.length, { w, head, food } = game;
  const line = Math.abs(head % w - food % w) + Math.abs(Math.floor(head / w) - Math.floor(food / w));
  const plan = last && last.route[last.route.length - 1] === food ? last.route.length - 1 : 0;
  el.facts.innerHTML = (game.won ? [] : [
    ['Food, in a straight line', `${num(line)} ${line === 1 ? 'move' : 'moves'}`],
    ['Food, by the planned route', plan ? `${num(plan)} ${plan === 1 ? 'move' : 'moves'}` : 'none yet'],
    ['Food, following the loop', `${num(r.toFood)} ${r.toFood === 1 ? 'move' : 'moves'}`],
    ['Shortcuts', el.cuts.checked ? 'allowed' : 'switched off'],
  ]).map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`).join('');
  el.sMoves.textContent = num(game.moves);
  el.sLen.textContent = num(r.length);
  el.sLeft.textContent = num(left);
  el.sCuts.textContent = num(cuts);
  el.score.innerHTML = `<span>${Math.floor((100 * r.length) / game.n)}%</span> full`;
}
function renderRecord() {
  const best = record.best[size];
  el.rec.innerHTML = record.games
    ? `<b>${num(record.games)}</b> ${record.games === 1 ? 'board' : 'boards'} filled, none lost.${best ? ` Fewest moves on this size: ${num(best)}.` : ''}`
    : 'No boards filled yet.';
}
function logFood() {
  const gain = lap.loop - lap.moves, li = document.createElement('li');
  li.style.setProperty('--k', gain > 0 ? 'var(--sun)' : 'var(--peri)');
  li.innerHTML = `<span>${game.eaten}</span><span>${num(lap.moves)} ${lap.moves === 1 ? 'move' : 'moves'}</span><span></span>`;
  li.lastChild.textContent = gain > 0 ? `${num(gain)} fewer than the loop's ${num(lap.loop)}` : 'the loop all the way';
  el.log.prepend(li);
  while (el.log.children.length > 120) el.log.lastChild.remove();
}

// ---- the loop ----------------------------------------------------------
function finish() {
  ended = true;
  if (game.won) {
    record.games++;
    record.best[size] = Math.min(record.best[size] || Infinity, game.moves);
    store.set('record', record);
  }
  renderRecord();
  renderFacts();
  renderOptions(null);
  paint();
  if (game.won) say('Board full', 'var(--aqua)', `Every cell is snake, after ${num(game.moves)} moves and ${num(cuts)} shortcuts. A snake that never leaves the loop needs about ${num(Math.round(game.n ** 2 / 400) * 100)} moves on a board this size.`);
  else say('Crashed', 'var(--red)', 'The snake hit something. That should never happen: the loop rule has been broken.');
}

async function run(g) {
  try {
    while (!game.won && !game.dead) {
      await gate(g);
      const was = loop, st = think(game, mind, { shortcuts: el.cuts.checked });
      loop = mind.loop;
      fresh = [];
      if (loop !== was) loop.cells.forEach((c, i) => { // the steps of the new loop that the old one did not have
        const to = loop.cells[(i + 1) % game.n], gap = Math.abs(was.order[c] - was.order[to]);
        if (gap !== 1 && gap !== game.n - 1) fresh.push([c, to]);
      });
      const res = game.step(st.dir);
      if (game.dead) break;
      last = st;
      lap.moves++;
      if (st.kind === 'cut') cuts++;
      slide = { t0: performance.now(), ms: pace(), left: res.left };
      paint();
      if (res.ate) {
        logFood();
        lap = { moves: 0, loop: game.won ? 0 : read(game, loop).toFood };
      }
      const now = performance.now();
      if (!playing || res.ate || now - painted > 70) { // the panel need not keep up at top speed
        painted = now;
        say(`${ARROW[st.dir]} ${KIND[st.kind][0]}`, KIND[st.kind][1], st.text, st.eq);
        renderOptions(st);
        renderFacts();
      }
      await nap(slide.ms, g);
    }
    finish();
    if (el.auto.checked && game.won) {
      await nap(Math.max(2500, pace() * 4), g);
      await gate(g);
      newGame();
    } else setPlaying(false);
  } catch (e) {
    if (e !== 'stale') throw e;
  }
}

function newGame(s = Math.floor(Math.random() * 2 ** 31)) {
  gen++;
  wake();
  seed = s;
  ({ game, loop } = deal(...SIZES[size], seed));
  mind = { loop };
  ended = false; cuts = 0; last = null; fresh = [];
  lap = { moves: 0, loop: read(game, loop).toFood };
  slide = { t0: 0, ms: 0, left: -1 };
  el.log.innerHTML = '';
  fit();
  renderOptions(null);
  renderFacts();
  renderRecord();
  el.meta.textContent = `Game #${seed}. The faint line is a loop through every cell. When the bot takes a shortcut it regrows the loop, and the new stretches light up. The dots are the route it plans to the food.`;
  say('New game', 'var(--bone)', playing ? 'A loop through every cell is drawn. The snake starts on it, three cells long.' : 'Press Play to watch, or Step to go one move at a time.');
  document.querySelectorAll('#sizes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === size));
  run(gen);
}

function setPlaying(p) {
  playing = p;
  el.play.textContent = p ? 'Pause' : 'Play';
  if (p) wake();
}

// ---- controls ----------------------------------------------------------
el.play.addEventListener('click', () => {
  if (ended) { setPlaying(true); newGame(); return; }
  setPlaying(!playing);
});
el.step.addEventListener('click', () => {
  setPlaying(false);
  if (ended) { newGame(); return; }
  stepOnce = true;
  wake();
});
el.new.addEventListener('click', () => newGame());
el.replay.addEventListener('click', () => newGame(seed));
document.querySelectorAll('#sizes button').forEach(b => b.addEventListener('click', () => {
  size = b.dataset.s;
  store.set('size', size);
  newGame();
}));
el.speed.addEventListener('input', () => store.set('speed', +el.speed.value));
for (const k of ['cuts', 'lines', 'auto']) el[k].addEventListener('change', () => {
  store.set(k, el[k].checked);
  if (!ended) renderFacts();
  paint();
});
document.addEventListener('keydown', e => {
  if (e.target.closest('input, button')) return;
  if (e.key === ' ') { e.preventDefault(); el.play.click(); }
  else if (e.key === 'ArrowRight') el.step.click();
  else if (e.key === 'n') el.new.click();
});

newGame();
