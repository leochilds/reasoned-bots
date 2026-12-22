import { Game, LEVELS, HIDDEN, FLAG } from './game.js';
import { think, name } from './solver.js';

const $ = id => document.getElementById(id);
const el = {
  board: $('board'), ov: $('ov'), rTop: $('rTop'), rSide: $('rSide'), scroller: $('scroller'),
  banner: $('banner'), minesLeft: $('minesLeft'), meta: $('meta'),
  play: $('play'), step: $('step'), new: $('new'), replay: $('replay'),
  speed: $('speed'), probs: $('probs'), auto: $('auto'),
  think: $('think'), kind: $('kind'), why: $('why'), eq: $('eq'),
  sSteps: $('sSteps'), sClear: $('sClear'), sGuess: $('sGuess'), sRisk: $('sRisk'),
  tech: $('tech'), rec: $('rec'), recTitle: $('recTitle'), strip: $('strip'), log: $('log'),
};

const KINDS = {
  open: { label: 'Opening move', short: 'Opening', color: 'var(--bone)' },
  count: { label: 'Single count', short: 'Count', color: 'var(--sun)' },
  pair: { label: 'Overlapping pair', short: 'Pair', color: 'var(--peri)' },
  enum: { label: 'Full enumeration', short: 'Enumerate', color: 'var(--aqua)' },
  guess: { label: 'Forced guess', short: 'Guess', color: 'var(--red)' },
};

const FLAG_SVG = '<svg viewBox="0 0 20 20"><rect x="9" y="3" width="2" height="13" rx="1" fill="#2a3a40"/><path d="M11 3 L18 6.5 L11 10 Z" fill="#ff5a3c"/><rect x="5" y="15" width="10" height="2.5" rx="1.2" fill="#2a3a40"/></svg>';
const MINE_SVG = '<svg viewBox="0 0 20 20"><g stroke="#0a1d24" stroke-width="2" stroke-linecap="round"><path d="M10 2v16M2 10h16M4.3 4.3l11.4 11.4M15.7 4.3 4.3 15.7"/></g><circle cx="10" cy="10" r="5.5" fill="#0a1d24"/><circle cx="8" cy="8" r="1.6" fill="#fff9"/></svg>';

// ---- persisted conveniences --------------------------------------------
const store = {
  get(k, d) { try { const v = localStorage.getItem('msb.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('msb.' + k, JSON.stringify(v)); } catch {} },
};
let level = 'expert', record = {};
function load(hot) {
  level = hot.level ?? store.get('level', 'expert');
  el.speed.value = hot.speed ?? store.get('speed', 4);
  el.probs.checked = hot.probs ?? store.get('probs', true);
  el.auto.checked = hot.auto ?? store.get('auto', true);
  record = hot.record ?? store.get('record', {});
}
window.claude?.hot?.snapshot?.(() => ({ level, speed: +el.speed.value, probs: el.probs.checked, auto: el.auto.checked, record }));

// ---- state -------------------------------------------------------------
let game, seed, gen = 0, playing = true, resume = null, stepOnce = false;
let tally, steps, guesses, survival, cellEls, last;

const pace = () => 1500 * 0.62 ** (el.speed.value - 1); // ms per think phase
const nap = (ms, g) => new Promise(r => setTimeout(r, ms)).then(() => { if (g !== gen) throw 'stale'; });

function gate(g) {
  if (g !== gen) throw 'stale';
  if (playing) return Promise.resolve();
  if (stepOnce) { stepOnce = false; return Promise.resolve(); }
  return new Promise(r => (resume = r)).then(() => gate(g));
}
function wake() { const r = resume; resume = null; r?.(); }

// ---- board -------------------------------------------------------------
function fit() {
  if (!game) return;
  const avail = el.scroller.clientWidth - 34;
  const cs = Math.max(20, Math.min(40, Math.floor(avail / game.w)));
  document.documentElement.style.setProperty('--cs', cs + 'px');
  el.board.dataset.small = cs < 26 ? '1' : '';
}
const ro = new ResizeObserver(fit);
ro.observe(el.scroller);

const colName = x => name(x, 1e9).replace(/\d+$/, '');
function build() {
  const { w, h } = game;
  el.board.style.setProperty('--w', w);
  el.board.innerHTML = '';
  cellEls = [];
  for (let i = 0; i < w * h; i++) {
    const c = document.createElement('div');
    c.className = 'c h';
    cellEls.push(c);
    el.board.append(c);
  }
  el.board.append(el.ov);
  el.rTop.innerHTML = Array.from({ length: w }, (_, x) => `<span>${colName(x)}</span>`).join('');
  el.rSide.innerHTML = Array.from({ length: h }, (_, y) => `<span>${y + 1}</span>`).join('');
  fit();
}

function paint(i, delay = 0) {
  const c = cellEls[i], v = game.cells[i];
  if (v === HIDDEN) { c.className = 'c h'; c.innerHTML = ''; }
  else if (v === FLAG) { c.className = 'c f'; c.innerHTML = FLAG_SVG; }
  else {
    c.className = 'c o' + (v ? ' n' + v : '');
    c.style.setProperty('--d', delay + 's');
    c.textContent = v || '';
  }
}

// ---- reasoning overlay -------------------------------------------------
const xy = i => [i % game.w, Math.floor(i / game.w)];
function put(cls, i, extra = '') {
  const [x, y] = xy(i);
  return `<div class="${cls}" style="--x:${x};--y:${y};${extra}"></div>`;
}
function hood(i, tone) {
  const [x, y] = xy(i);
  const x0 = Math.max(0, x - 1), y0 = Math.max(0, y - 1);
  const x1 = Math.min(game.w - 1, x + 1), y1 = Math.min(game.h - 1, y + 1);
  return `<div class="box ${tone}" style="--x:${x0};--y:${y0};--bw:${x1 - x0 + 1};--bh:${y1 - y0 + 1}"></div>`;
}
function hotRulers(cellsList) {
  const xs = new Set(), ys = new Set();
  for (const i of cellsList) { const [x, y] = xy(i); xs.add(x); ys.add(y); }
  [...el.rTop.children].forEach((s, x) => s.classList.toggle('hot', xs.has(x)));
  [...el.rSide.children].forEach((s, y) => s.classList.toggle('hot', ys.has(y)));
}

function showStep(st) {
  let html = '';
  for (const f of st.focus) html += hood(f.at, f.tone);
  for (const s of st.shared || []) html += put('sh', s);
  if (st.prob && el.probs.checked) {
    const small = el.board.dataset.small;
    for (const [v, p] of st.prob) {
      const [x, y] = xy(v);
      const label = small ? '' : (p < 0.005 ? '0' : p > 0.995 ? '100' : Math.round(p * 100));
      html += `<div class="pb" style="--x:${x};--y:${y};--p:${p.toFixed(3)}">${label}</div>`;
    }
  }
  for (const f of st.focus) html += put('ring ' + f.tone, f.at);
  for (const s of st.safe) html += put(st.kind === 'guess' ? 'mk guess' : 'mk safe', s);
  for (const m of st.mines) html += put('mk mine', m);
  el.ov.innerHTML = html;
  hotRulers([...st.focus.map(f => f.at), ...st.safe, ...st.mines]);

  const k = KINDS[st.kind];
  el.think.style.setProperty('--k', k.color);
  el.kind.lastElementChild.textContent = k.label;
  el.why.innerHTML = st.text; // built only by the solver from numbers and cell names
  el.eq.textContent = st.eq || '';
}

// After acting, keep the boxes and rings so a paused board still shows why.
function settle() {
  el.ov.querySelectorAll('.pb, .mk, .sh').forEach(n => n.remove());
}

function clearOverlay() {
  el.ov.innerHTML = '';
  hotRulers([]);
}

// ---- panel -------------------------------------------------------------
function renderTech() {
  const max = Math.max(1, ...Object.values(tally));
  el.tech.innerHTML = ['count', 'pair', 'enum', 'guess'].map(k =>
    `<div class="tr" style="--k:${KINDS[k].color}"><span>${KINDS[k].label}</span><div class="t"><i style="--v:${(100 * tally[k]) / max}%"></i></div><b>${tally[k]}</b></div>`
  ).join('');
}
function renderStats() {
  const safeTotal = game.n - game.mines;
  el.sSteps.textContent = steps;
  el.sClear.textContent = Math.floor((100 * (safeTotal - game.left)) / safeTotal) + '%';
  el.sGuess.textContent = guesses;
  el.sRisk.textContent = (survival * 100 < 99.5 ? Math.round(survival * 100) : 100) + '%';
  const ml = game.mines - game.flags();
  el.minesLeft.parentElement.innerHTML = `<span id="minesLeft">${ml}</span> ${ml === 1 ? 'mine' : 'mines'} left`;
  el.minesLeft = $('minesLeft');
}
function renderRecord() {
  const r = record[level] || { won: 0, lost: 0, recent: [] };
  const played = r.won + r.lost;
  const L = LEVELS[level];
  el.recTitle.textContent = `Record on ${level[0].toUpperCase() + level.slice(1)}`;
  el.rec.innerHTML = played
    ? `<b>${Math.round((100 * r.won) / played)}%</b> won · ${r.won} of ${played} boards`
    : `No boards finished yet on this level (${L.w}×${L.h}, ${L.mines} mines).`;
  el.strip.innerHTML = r.recent.map(w => `<i class="${w ? '' : 'l'}" title="${w ? 'Won' : 'Lost'}"></i>`).join('');
}
function logStep(st) {
  const k = KINDS[st.kind];
  const nm = i => name(i, game.w);
  const what = [
    st.safe.length ? (st.kind === 'guess' ? `try ${nm(st.safe[0])}` : `${st.safe.length} safe`) : '',
    st.mines.length ? `${st.mines.length} ${st.mines.length === 1 ? 'mine' : 'mines'}` : '',
  ].filter(Boolean).join(', ');
  const from = st.focus.length ? ' from ' + st.focus.map(f => nm(f.at)).join(' + ') : '';
  const li = document.createElement('li');
  li.style.setProperty('--k', k.color);
  li.innerHTML = `<span>${steps}</span><span>${k.short}</span><span></span>`;
  li.lastChild.textContent = what + from;
  el.log.prepend(li);
  while (el.log.children.length > 120) el.log.lastChild.remove();
}

// ---- the loop ----------------------------------------------------------
async function act(st, g) {
  const t = pace();
  for (const m of st.mines) { game.flag(m); paint(m); }
  let hit = false;
  for (const s of st.safe) {
    const r = game.reveal(s);
    if (r.hit) { hit = true; break; }
    const ripple = Math.min(0.045, t / 14000);
    for (const o of r.opened) paint(o.i, o.d * ripple);
  }
  tally[st.kind] !== undefined && (tally[st.kind] += st.safe.length + st.mines.length);
  renderTech();
  renderStats();
  await nap(t * 0.55, g);
  return hit;
}

function endGame() {
  const nm = i => name(i, game.w);
  clearOverlay();
  if (game.won) {
    for (let i = 0; i < game.n; i++) if (game.mine[i] && game.cells[i] !== FLAG) { game.flag(i); paint(i); }
    renderStats();
  } else {
    for (let i = 0; i < game.n; i++) {
      if (!game.mine[i]) { if (game.cells[i] === FLAG) cellEls[i].className = 'c wf'; continue; }
      if (game.cells[i] === FLAG) continue;
      cellEls[i].className = i === game.fatal ? 'c x' : 'c m';
      cellEls[i].innerHTML = MINE_SVG;
    }
  }
  const r = (record[level] ||= { won: 0, lost: 0, recent: [] });
  game.won ? r.won++ : r.lost++;
  r.recent = [...r.recent, game.won].slice(-60);
  store.set('record', record);
  renderRecord();

  el.banner.hidden = false;
  el.banner.className = 'banner' + (game.won ? '' : ' lose');
  el.banner.innerHTML = game.won
    ? `<b>Solved</b>${steps} steps, ${guesses} ${guesses === 1 ? 'guess' : 'guesses'}`
    : `<b>Boom</b>A forced guess at ${nm(game.fatal)} hit a mine`;
  el.think.style.setProperty('--k', game.won ? 'var(--aqua)' : 'var(--red)');
  el.kind.lastElementChild.textContent = game.won ? 'Board solved' : 'Board lost';
  el.why.textContent = game.won
    ? `Every safe cell is open. ${guesses ? `It needed ${guesses} forced ${guesses === 1 ? 'guess' : 'guesses'}, with a combined ${Math.round(survival * 100)}% chance of surviving them all.` : 'Pure logic all the way: no guesses needed.'}`
    : `Logic ran out and the least risky cell still held a mine. That is the nature of Minesweeper: some boards can't be solved without luck.`;
  el.eq.textContent = '';
}

async function run(g) {
  try {
    while (!game.over) {
      await gate(g);
      const st = think(game.view(), last);
      steps++;
      if (st.kind === 'guess') { guesses++; survival *= 1 - st.p; }
      showStep(st);
      logStep(st);
      await nap(pace() * (st.kind === 'guess' || st.kind === 'enum' ? 1.8 : 1), g);
      await act(st, g);
      settle();
      last = st.safe[0] ?? st.mines[0] ?? last;
    }
    endGame();
    if (el.auto.checked) {
      await nap(Math.max(1800, pace() * 3), g);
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
  game = new Game(LEVELS[level], seed);
  tally = { count: 0, pair: 0, enum: 0, guess: 0 };
  steps = 0; guesses = 0; survival = 1; last = -1;
  el.log.innerHTML = '';
  el.banner.hidden = true;
  build();
  clearOverlay();
  renderTech();
  renderStats();
  renderRecord();
  const L = LEVELS[level];
  el.meta.textContent = `${L.w}×${L.h}, ${L.mines} mines · board #${seed}. Cells are named by column letter and row number.`;
  el.think.style.setProperty('--k', 'var(--bone)');
  el.kind.lastElementChild.textContent = 'New board';
  el.why.textContent = playing ? 'Looking at the board…' : 'Press Play to watch, or Step to go one move at a time.';
  el.eq.textContent = '';
  document.querySelectorAll('#levels button').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === level));
  run(gen);
}

function setPlaying(p) {
  playing = p;
  el.play.textContent = p ? 'Pause' : 'Play';
  if (p) wake();
}

// ---- controls ----------------------------------------------------------
el.play.addEventListener('click', () => {
  if (game.over && !el.auto.checked) { setPlaying(true); newGame(); return; }
  setPlaying(!playing);
});
el.step.addEventListener('click', () => {
  setPlaying(false);
  if (game.over) { newGame(); return; }
  stepOnce = true;
  wake();
});
el.new.addEventListener('click', () => newGame());
el.replay.addEventListener('click', () => newGame(seed));
document.querySelectorAll('#levels button').forEach(b => b.addEventListener('click', () => {
  level = b.dataset.l;
  store.set('level', level);
  newGame();
}));
el.speed.addEventListener('input', () => store.set('speed', +el.speed.value));
el.probs.addEventListener('change', () => store.set('probs', el.probs.checked));
el.auto.addEventListener('change', () => store.set('auto', el.auto.checked));
document.addEventListener('keydown', e => {
  if (e.target.closest('input, button')) return;
  if (e.key === ' ') { e.preventDefault(); el.play.click(); }
  else if (e.key === 'ArrowRight') el.step.click();
  else if (e.key === 'n') el.new.click();
});

const start = data => { load(data ?? {}); newGame(); };
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
