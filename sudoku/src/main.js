import { Puzzle, LEVELS } from './puzzle.js';
import { think, LADDER } from './solver.js';
import { COLS, name, unitRect } from './grid.js';

const $ = id => document.getElementById(id);
const el = {
  board: $('board'), ov: $('ov'), rTop: $('rTop'), rSide: $('rSide'), scroller: $('scroller'),
  banner: $('banner'), left: $('left'), meta: $('meta'),
  play: $('play'), step: $('step'), new: $('new'), replay: $('replay'),
  speed: $('speed'), marks: $('marks'), auto: $('auto'),
  think: $('think'), kind: $('kind'), why: $('why'), eq: $('eq'),
  sSteps: $('sSteps'), sFill: $('sFill'), sElim: $('sElim'), sTrial: $('sTrial'),
  tech: $('tech'), rec: $('rec'), recTitle: $('recTitle'), strip: $('strip'), log: $('log'),
};

const KINDS = {
  single: { label: 'Only candidate', short: 'Candidate', color: 'var(--sun)' },
  hidden: { label: 'Only place', short: 'Place', color: 'var(--peri)' },
  locked: { label: 'Locked candidates', short: 'Locked', color: 'var(--aqua)' },
  subset: { label: 'Pairs and triples', short: 'Subset', color: 'var(--violet)' },
  xwing: { label: 'X-Wing', short: 'X-Wing', color: 'var(--rose)' },
  ywing: { label: 'Y-Wing', short: 'Y-Wing', color: 'var(--orange)' },
  trial: { label: 'Trial and contradiction', short: 'Trial', color: 'var(--red)' },
  brute: { label: 'Exhaustive search', short: 'Search', color: 'var(--ink)' },
};
const title = s => s[0].toUpperCase() + s.slice(1);

// ---- persisted conveniences --------------------------------------------
const store = {
  get(k, d) { try { const v = localStorage.getItem('sdk.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('sdk.' + k, JSON.stringify(v)); } catch {} },
};
let level = store.get('level', 'hard');
if (!LEVELS[level]) level = 'hard';
let record = store.get('record', {});
el.speed.value = store.get('speed', 4);
el.marks.checked = store.get('marks', true);
el.auto.checked = store.get('auto', true);

// ---- state -------------------------------------------------------------
let game, seed, gen = 0, playing = true, resume = null, stepOnce = false;
let tally, steps, elims, cellEls, last;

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
  const avail = el.scroller.clientWidth - 34;
  const cs = Math.max(30, Math.min(64, Math.floor(avail / 9)));
  document.documentElement.style.setProperty('--cs', cs + 'px');
}
new ResizeObserver(fit).observe(el.scroller);

function build() {
  el.board.innerHTML = '';
  cellEls = [];
  for (let i = 0; i < 81; i++) {
    const c = document.createElement('div');
    cellEls.push(c);
    el.board.append(c);
    paint(i);
  }
  el.board.append(el.ov);
  el.rTop.innerHTML = [...COLS].map(c => `<span>${c}</span>`).join('');
  el.rSide.innerHTML = Array.from({ length: 9 }, (_, y) => `<span>${y + 1}</span>`).join('');
  fit();
}

function paint(i) {
  const c = cellEls[i], v = game.cells[i];
  if (v) {
    const cls = game.given[i] ? 'c g' : 'c p';
    if (c.className !== cls) { c.className = cls; c.textContent = v; } // leave filled cells alone so they don't re-animate
    return;
  }
  c.className = 'c e';
  let html = '';
  for (let d = 1; d <= 9; d++) html += `<i>${game.cand[i] & (1 << (d - 1)) ? d : ''}</i>`;
  c.innerHTML = html;
}
const paintAll = () => { for (let i = 0; i < 81; i++) paint(i); };
const mark = (i, d, cls) => cellEls[i].children[d - 1]?.classList.add(cls);

// ---- reasoning overlay -------------------------------------------------
const at = (cls, i, extra = '', body = '') => `<div class="${cls}" style="--x:${i % 9};--y:${Math.floor(i / 9)};${extra}">${body}</div>`;
function unitBox(u, tone, extra = '') {
  const r = unitRect(u);
  return `<div class="box ${tone}" style="--x:${r.x};--y:${r.y};--bw:${r.w};--bh:${r.h};${extra}"></div>`;
}
function hotRulers(list) {
  const xs = new Set(list.map(i => i % 9)), ys = new Set(list.map(i => Math.floor(i / 9)));
  [...el.rTop.children].forEach((s, x) => s.classList.toggle('hot', xs.has(x)));
  [...el.rSide.children].forEach((s, y) => s.classList.toggle('hot', ys.has(y)));
}

// How long each forced move of a trial takes to appear, in seconds.
const chainBeat = () => Math.min(0.35, pace() / 3000);

function showStep(st) {
  let html = '';
  for (const u of st.units) html += unitBox(u.u, u.tone);
  if (st.assume) {
    const beat = chainBeat();
    html += at('gh as', st.assume.i, '', st.assume.d);
    st.chain.forEach((c, k) => (html += at('gh', c.i, `--d:${((k + 1) * beat).toFixed(2)}s`, c.d)));
    const d = `--d:${((st.chain.length + 1) * beat).toFixed(2)}s`;
    html += st.dead.u === undefined ? at('mk mine', st.dead.i, d) : unitBox(st.dead.u, 'r', d);
  }
  for (const f of st.focus) if (!st.assume) html += at('ring ' + f.tone, f.at);
  for (const p of st.place) html += at('mk safe', p.i);
  el.ov.innerHTML = html;

  paintAll();
  for (const h of st.hot) mark(h.i, h.d, 'k');
  for (const e of st.elim) mark(e.i, e.d, 'x');
  hotRulers([...st.focus.map(f => f.at), ...st.place.map(p => p.i), ...st.elim.map(e => e.i)]);

  const k = KINDS[st.kind];
  el.think.style.setProperty('--k', k.color);
  el.kind.lastElementChild.textContent = k.label;
  el.why.textContent = st.text;
  el.eq.textContent = st.eq || '';
}

// After acting, keep the boxes and rings so a paused board still shows why.
function settle(st) {
  el.ov.querySelectorAll('.mk, .gh, .box.r').forEach(n => n.remove());
  if (st.assume) el.ov.insertAdjacentHTML('beforeend', at('ring a', st.assume.i));
}

function clearOverlay() {
  el.ov.innerHTML = '';
  hotRulers([]);
}

// ---- panel -------------------------------------------------------------
const hardest = () => LADDER.findLast(k => tally[k]) || 'single';
function renderTech() {
  const max = Math.max(1, ...Object.values(tally));
  el.tech.innerHTML = LADDER.filter(k => k !== 'brute' || tally.brute).map(k =>
    `<div class="tr" style="--k:${KINDS[k].color}"><span>${KINDS[k].label}</span><div class="t"><i style="--v:${(100 * tally[k]) / max}%"></i></div><b>${tally[k]}</b></div>`
  ).join('');
}
function renderStats() {
  const blanks = 81 - game.clues;
  el.sSteps.textContent = steps;
  el.sFill.textContent = Math.floor((100 * (blanks - game.left)) / blanks) + '%';
  el.sElim.textContent = elims;
  el.sTrial.textContent = tally.trial;
  el.left.innerHTML = `<span>${game.left}</span> ${game.left === 1 ? 'cell' : 'cells'} left`;
}
function renderRecord() {
  const r = record[level] || { solved: 0, recent: [] };
  el.recTitle.textContent = `Solved on ${title(level)}`;
  el.rec.innerHTML = r.solved
    ? `<b>${r.solved}</b> ${r.solved === 1 ? 'puzzle' : 'puzzles'}, none by guessing. Each square shows the hardest technique one needed.`
    : 'No puzzles finished yet on this level.';
  el.strip.innerHTML = r.recent.filter(k => KINDS[k]).map(k => `<i style="background:${KINDS[k].color}" title="${KINDS[k].label}"></i>`).join('');
}
function logStep(st) {
  const k = KINDS[st.kind];
  const what = st.place.length
    ? st.place.map(p => `${name(p.i)} = ${p.d}`).join(', ')
    : `${[...new Set(st.elim.map(e => e.d))].join(', ')} out of ${[...new Set(st.elim.map(e => name(e.i)))].join(', ')}`;
  const li = document.createElement('li');
  li.style.setProperty('--k', k.color);
  li.innerHTML = `<span>${steps}</span><span>${k.short}</span><span></span>`;
  li.lastChild.textContent = what;
  el.log.prepend(li);
  while (el.log.children.length > 120) el.log.lastChild.remove();
}

// ---- the loop ----------------------------------------------------------
function endGame() {
  clearOverlay();
  const top = hardest();
  const r = (record[level] ||= { solved: 0, recent: [] });
  r.solved++;
  r.recent = [...r.recent, top].slice(-60);
  store.set('record', record);
  renderRecord();

  el.banner.hidden = false;
  el.banner.innerHTML = `<b>Solved</b>${steps} steps, hardest technique: ${KINDS[top].label}`;
  el.think.style.setProperty('--k', 'var(--aqua)');
  el.kind.lastElementChild.textContent = 'Puzzle solved';
  el.why.textContent = `Every cell is filled and no step was a guess: each digit followed from the ones before it. ${tally.trial
    ? `The bot ran out of patterns ${tally.trial === 1 ? 'once' : tally.trial + ' times'} and had to test a candidate to find a contradiction.`
    : `The hardest technique it needed was ${KINDS[top].label}.`}`;
  el.eq.textContent = '';
}

async function run(g) {
  try {
    while (!game.over) {
      await gate(g);
      const st = think(game.view(), last);
      steps++;
      showStep(st);
      logStep(st);
      const read = st.assume ? 1.8 + ((st.chain.length + 2) * chainBeat() * 1000) / pace() : st.elim.length ? 1.6 : 1;
      await nap(pace() * read, g);
      game.apply(st);
      elims += st.elim.length;
      tally[st.kind]++;
      paintAll();
      settle(st);
      renderTech();
      renderStats();
      last = st.place[0]?.i ?? last;
      await nap(pace() * 0.55, g);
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
  game = new Puzzle(LEVELS[level], seed);
  tally = Object.fromEntries(LADDER.map(k => [k, 0]));
  steps = 0; elims = 0; last = -1;
  el.log.innerHTML = '';
  el.banner.hidden = true;
  build();
  clearOverlay();
  renderTech();
  renderStats();
  renderRecord();
  el.meta.textContent = `${game.clues} given digits · puzzle #${seed}. Cells are named by column letter and row number.`;
  el.think.style.setProperty('--k', 'var(--bone)');
  el.kind.lastElementChild.textContent = 'New puzzle';
  el.why.textContent = playing ? 'Pencilling in the candidates…' : 'Press Play to watch, or Step to go one move at a time.';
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
const showMarks = () => el.board.classList.toggle('nomarks', !el.marks.checked);
el.speed.addEventListener('input', () => store.set('speed', +el.speed.value));
el.marks.addEventListener('change', () => { store.set('marks', el.marks.checked); showMarks(); });
el.auto.addEventListener('change', () => store.set('auto', el.auto.checked));
document.addEventListener('keydown', e => {
  if (e.target.closest('input, button')) return;
  if (e.key === ' ') { e.preventDefault(); el.play.click(); }
  else if (e.key === 'ArrowRight') el.step.click();
  else if (e.key === 'n') el.new.click();
});

showMarks();
newGame();
