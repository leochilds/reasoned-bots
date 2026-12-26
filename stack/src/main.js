import { deal, SETS } from './game.js';
import { think, read, where } from './solver.js';

const $ = id => document.getElementById(id);
const el = {
  board: $('board'), well: $('well'), next: $('next'), score: $('score'), meta: $('meta'),
  play: $('play'), step: $('step'), new: $('new'), replay: $('replay'), speed: $('speed'),
  ahead: $('ahead'), marks: $('marks'), auto: $('auto'),
  think: $('think'), kind: $('kind'), why: $('why'), eq: $('eq'),
  sPieces: $('sPieces'), sRows: $('sRows'), sHoles: $('sHoles'), sTall: $('sTall'),
  tech: $('tech'), facts: $('facts'), rec: $('rec'), log: $('log'),
};

const TINTS = ['sun', 'peri', 'aqua', 'violet', 'rose', 'orange', 'red', 'bone'];
const KIND = {
  clear: ['Clear', 'var(--aqua)'],
  setup: ['Set up the next piece', 'var(--sun)'],
  hole: ['Least bad', 'var(--orange)'],
  fit: ['Fit', 'var(--peri)'],
};
const KEY = { turn: '↻', left: '←', right: '→', drop: '↓' };
const num = n => n.toLocaleString('en-GB');
const rowsOf = n => `${num(n)} ${n === 1 ? 'row' : 'rows'}`;
const css = getComputedStyle(document.documentElement);
const C = Object.fromEntries(['open', 'line', 'ink', 'deep', ...TINTS].map(k => [k, css.getPropertyValue('--' + k).trim()]));
const tint = piece => TINTS[piece.id % TINTS.length];

// ---- persisted conveniences --------------------------------------------
const store = {
  get(k, d) { try { const v = localStorage.getItem('stack.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('stack.' + k, JSON.stringify(v)); } catch {} },
};
let set = store.get('set', 'fours');
if (!SETS[set]) set = 'fours';
const record = store.get('record', { games: {}, best: {} });
el.speed.value = store.get('speed', 5);
for (const k of ['ahead', 'marks', 'auto']) el[k].checked = store.get(k, true);

// ---- state -------------------------------------------------------------
let game, seed, gen = 0, playing = true, resume = null, stepOnce = false, ended = false, redo = false;
let view;          // the cells as drawn, which lag the game while a piece lands
let aim = null;    // the bot's decision for the piece in the well
let live = null;   // the falling piece, gliding from one move to the next
let flash = null;  // completed rows on their way out
let painted = 0;

const pace = () => 420 * 0.66 ** (el.speed.value - 1); // ms a move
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
let cs = 30, frame = 0;

function fit() {
  if (!game) return;
  const wide = (el.well.clientWidth - 94) / game.w, high = Math.max(360, window.innerHeight - 300) / game.h;
  cs = Math.max(12, Math.min(36, Math.floor(Math.min(wide, high))));
  const dpr = window.devicePixelRatio || 1;
  el.board.style.width = game.w * cs + 'px';
  el.board.style.height = game.h * cs + 'px';
  el.board.width = Math.round(game.w * cs * dpr);
  el.board.height = Math.round(game.h * cs * dpr);
  el.next.width = el.next.height = Math.round(76 * dpr);
  renderTray();
  paint();
}
new ResizeObserver(fit).observe(el.well);
window.addEventListener('resize', fit);

function paint() { frame ||= requestAnimationFrame(draw); }

// All drawn in units of one cell.
function block(c, x, y, colour) {
  c.fillStyle = colour;
  c.beginPath(); c.roundRect(x + 0.05, y + 0.05, 0.9, 0.9, 0.18); c.fill();
  c.fillStyle = '#ffffff38';
  c.beginPath(); c.roundRect(x + 0.17, y + 0.15, 0.66, 0.13, 0.065); c.fill();
}
// The outer edge of a piece with its corner at x, y.
function edge(c, cells, x, y) {
  const has = new Set(cells.map(p => p.join()));
  c.beginPath();
  for (const [dx, dy] of cells) {
    const l = x + dx, t = y + dy;
    if (!has.has(`${dx},${dy - 1}`)) { c.moveTo(l, t); c.lineTo(l + 1, t); }
    if (!has.has(`${dx},${dy + 1}`)) { c.moveTo(l, t + 1); c.lineTo(l + 1, t + 1); }
    if (!has.has(`${dx - 1},${dy}`)) { c.moveTo(l, t); c.lineTo(l, t + 1); }
    if (!has.has(`${dx + 1},${dy}`)) { c.moveTo(l + 1, t); c.lineTo(l + 1, t + 1); }
  }
  c.stroke();
}

function draw(now) {
  frame = 0;
  const { w, h } = game;
  let moving = false;
  ctx.setTransform(el.board.width / w, 0, 0, el.board.height / h, 0, 0);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.fillStyle = C.open;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = C.line; ctx.lineWidth = 0.03;
  ctx.beginPath();
  for (let x = 1; x < w; x++) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  ctx.stroke();

  for (let i = 0; i < w * h; i++) if (view[i]) block(ctx, i % w, Math.floor(i / w), C[tint(game.pieces[view[i] - 1])]);

  if (aim) {
    const second = aim.ranked[1];
    if (el.marks.checked) {
      if (second) { // the runner-up
        ctx.strokeStyle = C.peri; ctx.lineWidth = 0.07;
        ctx.setLineDash([0.16, 0.2]);
        edge(ctx, second.turn.cells, second.x, second.y);
      }
      if (aim.then && !aim.own.lines) { // where the next piece is meant to go
        ctx.strokeStyle = C.ink; ctx.lineWidth = 0.09;
        ctx.setLineDash([0.001, 0.25]);
        edge(ctx, aim.then.turn.cells, aim.then.x, aim.then.y);
      }
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = C.sun;
    for (const [dx, dy] of aim.turn.cells) ctx.fillRect(aim.x + dx, aim.y + dy, 1, 1);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = C.sun; ctx.lineWidth = 0.1;
    edge(ctx, aim.turn.cells, aim.x, aim.y);
  }

  if (live) {
    const t = live.ms ? Math.min(1, (now - live.t0) / live.ms) : 1;
    const x = live.fx + (live.x - live.fx) * t, y = live.fy + (live.y - live.fy) * t;
    for (const [dx, dy] of live.turn.cells) block(ctx, x + dx, y + dy, live.colour);
    moving ||= t < 1;
  }
  if (flash) {
    const t = Math.min(1, (now - flash.t0) / flash.ms);
    ctx.fillStyle = C.ink;
    ctx.globalAlpha = 0.85 * (1 - t);
    for (const r of flash.rows) ctx.fillRect(0, r, w, 1);
    ctx.globalAlpha = 1;
    moving ||= t < 1;
  }
  if (moving) paint();
}

function renderTray() {
  const c = el.next.getContext('2d'), unit = el.next.width / 5.6, turn = game.next.turns[0];
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, el.next.width, el.next.height);
  c.setTransform(unit, 0, 0, unit, 0, 0);
  for (const [dx, dy] of turn.cells) block(c, (5.6 - turn.w) / 2 + dx, (5.6 - turn.h) / 2 + dy, C[tint(game.next)]);
}

// ---- panel -------------------------------------------------------------
function say(label, colour, text, eq = '') {
  el.think.style.setProperty('--k', colour);
  el.kind.lastElementChild.textContent = label;
  el.why.textContent = text;
  el.eq.textContent = eq;
}
function renderOptions(st) {
  if (!st) { el.tech.innerHTML = ''; return; }
  const top = st.ranked.slice(0, 5), best = top[0].score;
  const low = Math.min(...st.ranked.map(c => c.score).filter(s => s > best - 500));
  el.tech.innerHTML = top.map((c, i) => {
    const { turn } = c, dug = c.own.holes - st.before.holes;
    const note = c.own.lines ? rowsOf(c.own.lines) : dug > 0 ? `${dug} ${dug === 1 ? 'hole' : 'holes'}` : 'no holes';
    const width = c.score < low ? 0 : 6 + 94 * (best === low ? 1 : (c.score - low) / (best - low));
    const icon = `<svg viewBox="0 0 ${turn.w} ${turn.h}" width="${turn.w * 7}" height="${turn.h * 7}" aria-hidden="true">${turn.cells.map(([x, y]) => `<rect x="${x + 0.06}" y="${y + 0.06}" width=".88" height=".88" rx=".15" fill="currentColor"/>`).join('')}</svg>`;
    return `<div class="tr ${i ? '' : 'best'}" style="--k:${i ? 'var(--line)' : KIND[st.kind][1]};--p:var(--${tint(game.piece)})">${icon}<span>${where(c).replace('column', 'col').replace(' to ', '–')}</span><div class="t"><i style="--v:${width}%"></i></div><b>${note}</b></div>`;
  }).join('');
}
function renderFacts(st) {
  const r = read({ w: game.w, h: game.h, cells: view });
  el.facts.innerHTML = [
    ['Holes under the surface', num(r.holes)],
    ['Steps along the top', num(r.steps)],
    ['Tallest column', `${r.tallest} of ${game.h}`],
    ['Places weighed for this piece', st ? num(st.weighed) : '0'],
    ['Moves to get it there', st ? st.path.map(m => KEY[m]).join(' ') : 'none'],
    ['Next piece', el.ahead.checked ? 'in view' : 'ignored'],
  ].map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`).join('');
  el.sPieces.textContent = num(game.placed);
  el.sRows.textContent = num(game.lines);
  el.sHoles.textContent = num(r.holes);
  el.sTall.textContent = num(r.tallest);
  el.score.innerHTML = `<span>${num(game.lines)}</span> ${game.lines === 1 ? 'row' : 'rows'}`;
}
function renderRecord() {
  const games = record.games[set] || 0, best = record.best[set] || 0;
  el.rec.innerHTML = best || games
    ? `Most rows with these pieces: <b>${num(best)}</b>. ${games ? `${num(games)} ${games === 1 ? 'game' : 'games'} played to the end.` : 'No game has ended yet.'}`
    : 'Nothing cleared yet.';
}
function logClear(st, n) {
  const li = document.createElement('li');
  li.style.setProperty('--k', n > 1 ? 'var(--sun)' : 'var(--aqua)');
  li.innerHTML = `<span>${num(game.placed)}</span><span>${rowsOf(n)}</span><span></span>`;
  li.lastChild.textContent = `${where(st)}, stack ${rowsOf(read(game).tallest)} high`;
  el.log.prepend(li);
  while (el.log.children.length > 120) el.log.lastChild.remove();
}

// ---- the loop ----------------------------------------------------------
function finish() {
  ended = true;
  aim = live = null;
  record.games[set] = (record.games[set] || 0) + 1;
  store.set('record', record);
  renderRecord();
  renderFacts(null);
  renderOptions(null);
  renderTray();
  paint();
  say('Topped out', 'var(--red)', `The next piece has no room to enter the well. The bot placed ${num(game.placed)} pieces and cleared ${rowsOf(game.lines)}.`);
}

async function run(g) {
  try {
    while (!game.over) {
      // Decide, and show the decision before acting on it.
      const st = think(game, { ahead: el.ahead.checked }), piece = game.piece, colour = C[tint(piece)];
      const glide = (from, ms) => ({ turn: piece.turns[game.at.k], x: game.at.x, y: game.at.y, fx: from.x, fy: from.y, colour, t0: performance.now(), ms });
      aim = st;
      live = glide(game.at, 0);
      const now = performance.now();
      if (!playing || now - painted > 70) { // the panel need not keep up at top speed
        painted = now;
        const label = st.kind === 'clear' ? `Clear ${rowsOf(st.own.lines)}` : KIND[st.kind][0];
        say(label, KIND[st.kind][1], st.text, st.eq);
        renderOptions(st);
        renderFacts(st);
      }
      paint();
      await nap(pace() * 3, g);
      await gate(g);
      if (redo) { redo = false; continue; }

      // One move at a time. The piece falls a row with each turn or step.
      let res = null, was;
      for (const move of st.path) {
        const from = { ...game.at };
        was = game.cells.slice();
        res = game.act(move);
        if (res) break;
        live = glide(from, pace());
        paint();
        await nap(live.ms, g);
      }
      aim = null;
      view = was;
      const top = Math.min(res.y, live.y); // the drop is quicker than the fall, but still a fall
      live = { turn: st.turn, x: res.x, y: res.y, fx: res.x, fy: top, colour, t0: performance.now(), ms: pace() * Math.max(1, 0.4 * (res.y - top)) };
      renderTray();
      paint();
      await nap(live.ms, g);
      live = null;
      if (res.rows.length) {
        view = res.before;
        flash = { rows: res.rows, t0: performance.now(), ms: pace() * 2 };
        paint();
        await nap(flash.ms, g);
        flash = null;
        logClear(st, res.rows.length);
        if (game.lines > (record.best[set] || 0)) { record.best[set] = game.lines; store.set('record', record); renderRecord(); }
      }
      view = game.cells;
      paint();
    }
    finish();
    if (el.auto.checked) {
      await nap(Math.max(3000, pace() * 20), g);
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
  game = deal(set, seed);
  view = game.cells;
  ended = redo = false; aim = live = flash = null; painted = 0;
  el.log.innerHTML = '';
  fit();
  renderRecord();
  el.meta.textContent = `Game #${seed}. The piece falls a row with each turn or step, then drops. The bright outline is where it will land. The dashed outline is the runner-up, and the dotted one is where the bot means to put the next piece.`;
  document.querySelectorAll('#sets button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === set));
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
document.querySelectorAll('#sets button').forEach(b => b.addEventListener('click', () => {
  set = b.dataset.s;
  store.set('set', set);
  newGame();
}));
el.speed.addEventListener('input', () => store.set('speed', +el.speed.value));
for (const k of ['ahead', 'marks', 'auto']) el[k].addEventListener('change', () => {
  store.set(k, el[k].checked);
  if (k === 'ahead' && aim && !playing) { redo = true; stepOnce = true; wake(); } // think again about the piece in hand
  paint();
});
document.addEventListener('keydown', e => {
  if (e.target.closest('input, button')) return;
  if (e.key === ' ') { e.preventDefault(); el.play.click(); }
  else if (e.key === 'ArrowRight') el.step.click();
  else if (e.key === 'n') el.new.click();
});

newGame();
