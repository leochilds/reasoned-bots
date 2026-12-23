import { Game, DIRS, GOAL, slide } from './game.js';
import { think, read } from './solver.js';

const $ = id => document.getElementById(id);
const el = {
  board: $('board'), scroller: $('scroller'), score: $('score'), meta: $('meta'),
  play: $('play'), step: $('step'), new: $('new'), replay: $('replay'), speed: $('speed'), auto: $('auto'),
  think: $('think'), kind: $('kind'), why: $('why'), eq: $('eq'),
  sTurns: $('sTurns'), sTop: $('sTop'), sFree: $('sFree'), sSeen: $('sSeen'),
  tech: $('tech'), facts: $('facts'), rec: $('rec'), strip: $('strip'), log: $('log'),
};

const ARROW = ['↑', '→', '↓', '←'];
const TINT = ['var(--peri)', 'var(--aqua)', 'var(--violet)', 'var(--sun)']; // up, right, down, left
const num = n => n.toLocaleString('en-GB');
const face = v => num(2 ** v);
const shade = v => `t${Math.min(v, 12)}${v > 13 ? ' wide' : ''}`;
const SHADE = ['', 'var(--bone)', 'var(--bone2)', '#a9e8dc', 'var(--aqua)', '#b9d2ff', 'var(--peri)', 'var(--violet)', 'var(--rose)', 'var(--orange)', 'var(--sun)', 'var(--red)', '#fff'];

// ---- persisted conveniences --------------------------------------------
const store = {
  get(k, d) { try { const v = localStorage.getItem('merge.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('merge.' + k, JSON.stringify(v)); } catch {} },
};
let mode = store.get('mode', 'goal') === 'defeat' ? 'defeat' : 'goal';
const record = store.get('record', { games: 0, reached: 0, recent: [] });
el.speed.value = store.get('speed', 5);
el.auto.checked = store.get('auto', true);

// ---- state -------------------------------------------------------------
let game, seed, gen = 0, playing = true, resume = null, stepOnce = false;
let tileAt = [], seen = 0, ended = null, counted = false;

const pace = () => 1500 * 0.62 ** (el.speed.value - 1); // ms to read a move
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
  const cs = Math.max(56, Math.min(104, Math.floor((el.scroller.clientWidth - 16) / 4)));
  document.documentElement.style.setProperty('--cs', cs + 'px');
}
new ResizeObserver(fit).observe(el.scroller);

function put(t, i) {
  t.style.setProperty('--x', i % 4);
  t.style.setProperty('--y', Math.floor(i / 4));
}
function addTile(i, how = '') {
  const v = game.cells[i], t = document.createElement('div');
  t.className = 'tile';
  t.innerHTML = `<span class="${shade(v)} ${how}">${face(v)}</span>`;
  put(t, i);
  el.board.append(t);
  tileAt[i] = t;
}
function build() {
  el.board.innerHTML = '';
  tileAt = [];
  game.cells.forEach((v, i) => v && addTile(i, 'new'));
  fit();
}

// Slides the tiles, then swaps each merged pair for its sum and adds the new tile.
async function play(dir, g) {
  const res = game.move(dir), ms = Math.min(130, Math.max(30, pace() * 0.45));
  el.board.style.setProperty('--slide', ms + 'ms');
  const next = [], gone = [], moved = new Set(res.moves.map(m => m.from));
  tileAt.forEach((t, i) => { if (t && !moved.has(i)) next[i] = t; });
  for (const { from, to } of res.moves) {
    put(tileAt[from], to);
    if (res.merges.includes(to)) gone.push(tileAt[from]); else next[to] = tileAt[from];
  }
  for (const to of res.merges) if (next[to]) { gone.push(next[to]); next[to] = undefined; }
  tileAt = next;
  await nap(ms, g);
  gone.forEach(t => t.remove());
  for (const to of res.merges) addTile(to, 'pop');
  addTile(res.spawned, 'new');
  return res;
}

// ---- panel -------------------------------------------------------------
function say(label, tint, text, eq = '') {
  el.think.style.setProperty('--k', tint);
  el.kind.lastElementChild.textContent = label;
  el.why.textContent = text;
  el.eq.textContent = eq;
}
function renderMoves(st) {
  const live = st ? st.scores.filter(s => s !== null) : [];
  const hi = Math.max(...live), lo = Math.min(...live);
  el.tech.innerHTML = DIRS.map((d, i) => {
    const s = st?.scores[i];
    const cls = s == null ? 'off' : i === st.dir ? 'best' : '';
    const width = s == null ? 0 : hi === lo ? 100 : 8 + (92 * (s - lo)) / (hi - lo);
    const note = !st ? '' : s === null ? 'blocked' : i === st.dir ? 'best' : '−' + num(Math.round(hi - s));
    return `<div class="tr ${cls}" style="--k:${TINT[i]}"><span>${ARROW[i]} ${d[0].toUpperCase() + d.slice(1)}</span><div class="t"><i style="--v:${width}%"></i></div><b>${note}</b></div>`;
  }).join('');
}
function renderFacts() {
  const r = read(game.cells);
  el.facts.innerHTML = [
    ['Cells free', r.free],
    ['Merges ready to make', r.pairs],
    ['Rows and columns in order', `${r.ordered} of 8`],
    ['Biggest tile', `${face(r.top)}, ${r.corner ? 'in a corner' : 'not in a corner'}`],
  ].map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`).join('');
  el.sTurns.textContent = num(game.turns);
  el.sTop.textContent = face(r.top);
  el.sFree.textContent = r.free;
  el.sSeen.textContent = seen > 99999 ? (seen / 1e6).toFixed(1) + 'm' : num(seen);
  el.score.innerHTML = `<span>${num(game.score)}</span> points`;
}
function renderRecord() {
  el.rec.innerHTML = record.games
    ? `<b>${Math.round((100 * record.reached) / record.games)}%</b> reached 2048 · ${record.reached} of ${record.games} ${record.games === 1 ? 'game' : 'games'}. Each square is a game's largest tile.`
    : 'No games finished yet.';
  el.strip.innerHTML = record.recent.map(v => `<i style="background:${SHADE[Math.min(v, 12)]}" title="${face(v)}"></i>`).join('');
}
function logMove(st, res) {
  const made = res.merges.map(i => game.cells[i]).sort((a, b) => b - a);
  const li = document.createElement('li');
  li.style.setProperty('--k', TINT[st.dir]);
  li.innerHTML = `<span>${game.turns}</span><span>${ARROW[st.dir]} ${DIRS[st.dir]}</span><span></span>`;
  li.lastChild.textContent = made.length ? `made ${made.map(face).join(', ')}` : 'no merge';
  el.log.prepend(li);
  while (el.log.children.length > 120) el.log.lastChild.remove();
}

// ---- the loop ----------------------------------------------------------
function finish(how) {
  ended = how;
  delete el.board.dataset.dir;
  const top = game.max, reached = top >= GOAL;
  if (counted) { // the same game, played on after reaching 2048
    record.recent[record.recent.length - 1] = top;
  } else {
    counted = true;
    record.games++;
    record.reached += reached;
    record.recent = [...record.recent, top].slice(-60);
  }
  store.set('record', record);
  renderRecord();
  renderFacts();
  say(how === 'goal' ? '2048 reached' : 'Defeat', how === 'goal' ? 'var(--aqua)' : 'var(--red)', how === 'goal'
    ? `The 2048 tile is made, after ${num(game.turns)} moves and ${num(seen)} positions weighed. Choose "Play on until defeat" to see how far this game can go.`
    : `The grid is full and nothing can merge. The bot got as far as ${face(top)}${reached ? '' : ', short of 2048'}. Luck decides this in the end: no way of playing survives every run of tiles.`);
}

async function run(g) {
  try {
    for (;;) {
      if (game.stuck) { finish('defeat'); break; }
      if (mode === 'goal' && game.max >= GOAL) { finish('goal'); break; }
      await gate(g);
      const st = think(game.cells);
      seen += st.positions;
      el.board.dataset.dir = DIRS[st.dir];
      say(`${ARROW[st.dir]} Slide ${DIRS[st.dir]}`, TINT[st.dir], st.text, st.eq);
      renderMoves(st);
      el.sSeen.textContent = seen > 99999 ? (seen / 1e6).toFixed(1) + 'm' : num(seen);
      await nap(pace(), g);
      const res = await play(st.dir, g);
      logMove(st, res);
      renderFacts();
    }
    if (el.auto.checked) {
      await nap(Math.max(2500, pace() * 4), g);
      await gate(g);
      if (ended) newGame();
    } else setPlaying(false);
  } catch (e) {
    if (e !== 'stale') throw e;
  }
}

function newGame(s = Math.floor(Math.random() * 2 ** 31)) {
  gen++;
  wake();
  seed = s;
  game = new Game(seed);
  seen = 0; ended = null; counted = false;
  el.log.innerHTML = '';
  delete el.board.dataset.dir;
  build();
  renderMoves(null);
  renderFacts();
  renderRecord();
  el.meta.textContent = `Game #${seed}. Every move slides all the tiles one way; equal tiles that meet merge into their sum, and a new 2 (or sometimes a 4) appears.`;
  say('New game', 'var(--bone)', playing ? 'Two tiles to start with.' : 'Press Play to watch, or Step to go one move at a time.');
  document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === mode));
  run(gen);
}

function setPlaying(p) {
  playing = p;
  el.play.textContent = p ? 'Pause' : 'Play';
  if (p) wake();
}

// ---- controls ----------------------------------------------------------
el.play.addEventListener('click', () => {
  if (ended && !el.auto.checked) { setPlaying(true); newGame(); return; }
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
document.querySelectorAll('#modes button').forEach(b => b.addEventListener('click', () => {
  mode = b.dataset.m;
  store.set('mode', mode);
  document.querySelectorAll('#modes button').forEach(x => x.setAttribute('aria-pressed', x.dataset.m === mode));
  if (mode === 'defeat' && ended === 'goal') { // carry the finished game on
    gen++;
    wake();
    ended = null;
    setPlaying(true);
    run(gen);
  }
}));
el.speed.addEventListener('input', () => store.set('speed', +el.speed.value));
el.auto.addEventListener('change', () => store.set('auto', el.auto.checked));
document.addEventListener('keydown', e => {
  if (e.target.closest('input, button')) return;
  if (e.key === ' ') { e.preventDefault(); el.play.click(); }
  else if (e.key === 'ArrowRight') el.step.click();
  else if (e.key === 'n') el.new.click();
});

newGame();
