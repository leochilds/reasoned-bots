import { Cube, FACES, NORMAL, SLOTS, slotAt, turnOf, shuffle } from './cube.js';
import { think, STAGES, COLOUR } from './solver.js';

const $ = id => document.getElementById(id);
const el = {
  spin: $('spin'), net: $('net'), stages: $('stages'), count: $('count'), meta: $('meta'),
  play: $('play'), step: $('step'), new: $('new'), replay: $('replay'), speed: $('speed'), auto: $('auto'),
  think: $('think'), kind: $('kind'), why: $('why'), eq: $('eq'),
  sMoves: $('sMoves'), sSteps: $('sSteps'), sHome: $('sHome'), sAvg: $('sAvg'),
  tech: $('tech'), rec: $('rec'), log: $('log'),
};

const TINT = { cross: 'var(--bone)', corners: 'var(--sun)', middle: 'var(--aqua)', topcross: 'var(--peri)', topface: 'var(--violet)', topcorners: 'var(--rose)', topedges: 'var(--orange)' };
const SHUFFLE = 22;

// ---- persisted conveniences --------------------------------------------
const store = {
  get(k, d) { try { const v = localStorage.getItem('cube.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cube.' + k, JSON.stringify(v)); } catch {} },
};
const record = store.get('record', { solved: 0, moves: 0, best: null });
el.speed.value = store.get('speed', 4);
el.auto.checked = store.get('auto', true);

// ---- state -------------------------------------------------------------
let cube, seed, gen = 0, playing = true, resume = null, stepOnce = false;
let moves, steps, spent, tracked = null;

const pace = () => 1500 * 0.62 ** (el.speed.value - 1); // ms to read a step
const turnTime = () => Math.max(70, pace() * 0.75); // ms per quarter turn
const nap = (ms, g) => new Promise(r => setTimeout(r, ms)).then(() => { if (g !== gen) throw 'stale'; });

function gate(g) {
  if (g !== gen) throw 'stale';
  if (playing) return Promise.resolve();
  if (stepOnce) { stepOnce = false; return Promise.resolve(); }
  return new Promise(r => (resume = r)).then(() => gate(g));
}
function wake() { const r = resume; resume = null; r?.(); }

// ---- the two views -----------------------------------------------------
// Both are built once. A sticker element exists per slot in each view, and
// paint() colours them from the model, so the views never hold cube state.
const cubies = [], sticker3d = [], stickerNet = [];
const FACING = { U: 'rotateX(90deg)', D: 'rotateX(-90deg)', R: 'rotateY(90deg)', L: 'rotateY(-90deg)', F: '', B: 'rotateY(180deg)' };

// Screen y points down, so y is negated between the model and CSS.
function place(c, turn = '') {
  const [x, y, z] = c.pos;
  c.el.style.transform = `${turn} translate3d(calc(var(--q) * ${x}), calc(var(--q) * ${-y}), calc(var(--q) * ${z}))`;
}

// The model's rotation about an axis, as a CSS matrix.
function rotation(axis, t) {
  const c = Math.cos(t), s = Math.sin(t);
  const M = axis === 0 ? [[1, 0, 0], [0, c, -s], [0, s, c]] : axis === 1 ? [[c, 0, s], [0, 1, 0], [-s, 0, c]] : [[c, -s, 0], [s, c, 0], [0, 0, 1]];
  const flip = [1, -1, 1], m = (i, j) => +(flip[i] * flip[j] * M[i][j]).toFixed(5);
  return `matrix3d(${m(0, 0)},${m(1, 0)},${m(2, 0)},0,${m(0, 1)},${m(1, 1)},${m(2, 1)},0,${m(0, 2)},${m(1, 2)},${m(2, 2)},0,0,0,0,1)`;
}

function build() {
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    if (!x && !y && !z) continue;
    const c = { pos: [x, y, z], el: document.createElement('div') };
    c.el.className = 'cubie';
    for (const f of FACES) {
      const side = document.createElement('b');
      side.style.transform = `${FACING[f]} translateZ(calc(var(--q) / 2))`;
      const n = NORMAL[f];
      if (n.some((v, a) => v && v === c.pos[a])) { // this side faces outwards, so it carries a sticker
        const st = document.createElement('i');
        sticker3d[slotAt(c.pos, n)] = st;
        side.append(st);
      }
      c.el.append(side);
    }
    place(c);
    cubies.push(c);
    el.spin.append(c.el);
  }

  const spot = { U: [2, 1], L: [1, 2], F: [2, 2], R: [3, 2], B: [4, 2], D: [2, 3] };
  for (const f of FACES) {
    const face = document.createElement('div');
    face.className = 'face';
    face.style.gridColumn = spot[f][0];
    face.style.gridRow = spot[f][1];
    face.title = `${f}: ${COLOUR[f]}`;
    SLOTS.forEach((s, i) => {
      if (s.face !== f) return;
      const st = document.createElement('i');
      if (s.r === 1 && s.c === 1) st.textContent = f;
      stickerNet[i] = st;
      face.append(st);
    });
    el.net.append(face);
  }

  el.stages.innerHTML = STAGES.map(s => `<li style="--k:${TINT[s.id]}">${s.label}</li>`).join('');
}

function paint() {
  const hot = new Set(tracked ? cube.find(...tracked).slots : []);
  for (let i = 0; i < 54; i++) {
    const cls = 'c' + FACES[cube.s[i]] + (hot.has(i) ? ' hot' : '');
    sticker3d[i].className = cls;
    stickerNet[i].className = cls;
  }
}

// Animates one turn in 3D, then commits it to the model and repaints. When
// the layer comes to rest it looks exactly like the repainted cube, so the
// cubies can snap back to their home positions unseen.
function turn(m, g, ms = turnTime()) {
  const { axis, layer, quarters } = turnOf(m);
  const group = cubies.filter(c => c.pos[axis] === layer);
  const total = (quarters * Math.PI) / 2;
  if (Math.abs(quarters) === 2) ms *= 1.5;
  return new Promise((done, stale) => {
    const t0 = performance.now();
    const frame = now => {
      if (g !== gen) return stale('stale');
      const p = Math.min(1, (now - t0) / ms);
      const eased = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
      if (p < 1) {
        for (const c of group) place(c, rotation(axis, total * eased));
        return requestAnimationFrame(frame);
      }
      cube.move(m);
      for (const c of group) place(c);
      paint();
      done();
    };
    requestAnimationFrame(frame);
  });
}

// ---- panel -------------------------------------------------------------
function say(label, tint, text, seq = []) {
  el.think.style.setProperty('--k', tint);
  el.kind.lastElementChild.textContent = label;
  el.why.textContent = text;
  el.eq.innerHTML = seq.map(m => `<b>${m}</b>`).join(' ');
}
function mark(i) {
  [...el.eq.children].forEach((b, k) => { b.className = k < i ? 'done' : k === i ? 'on' : ''; });
}
function renderStages(current) {
  const at = STAGES.findIndex(s => s.id === current);
  [...el.stages.children].forEach((li, k) => { li.className = current === 'done' || (at >= 0 && k < at) ? 'done' : k === at ? 'on' : ''; });
}
function renderStats() {
  el.sMoves.textContent = moves;
  el.sSteps.textContent = steps;
  el.sHome.textContent = cube.home();
  el.sAvg.textContent = record.solved ? Math.round(record.moves / record.solved) : '–';
  el.count.innerHTML = `<span>${moves}</span> ${moves === 1 ? 'move' : 'moves'}`;
  const max = Math.max(1, ...Object.values(spent));
  el.tech.innerHTML = STAGES.map(s =>
    `<div class="tr" style="--k:${TINT[s.id]}"><span>${s.label}</span><div class="t"><i style="--v:${(100 * spent[s.id]) / max}%"></i></div><b>${spent[s.id]}</b></div>`
  ).join('');
}
function renderRecord() {
  el.rec.innerHTML = record.solved
    ? `<b>${record.solved}</b> ${record.solved === 1 ? 'cube' : 'cubes'} solved · fewest moves ${record.best}`
    : 'No cubes solved yet.';
}
function logStep(st) {
  const s = STAGES.find(x => x.id === st.stage);
  const li = document.createElement('li');
  li.style.setProperty('--k', TINT[st.stage]);
  li.innerHTML = `<span>${steps}</span><span></span><span></span>`;
  li.children[1].textContent = s.label;
  li.children[2].textContent = st.moves.join(' ');
  el.log.prepend(li);
}

// ---- the loop ----------------------------------------------------------
async function run(g, mix) {
  try {
    await nap(Math.max(500, pace()), g);
    await gate(g);
    say('Shuffling', 'var(--mute)', `A solved cube gets ${mix.length} random turns. The bot will then solve it layer by layer, the way a person learns to: the bottom first, then the middle, then the top.`, mix);
    for (let i = 0; i < mix.length; i++) {
      mark(i);
      await turn(mix[i], g, Math.max(60, turnTime() * 0.6));
      el.sHome.textContent = cube.home();
    }
    mark(mix.length);
    await nap(pace(), g);

    for (let st; (st = think(cube));) {
      await gate(g);
      steps++;
      tracked = st.piece || null;
      paint();
      renderStages(st.stage);
      say(STAGES.find(s => s.id === st.stage).label, TINT[st.stage], st.text, st.moves);
      logStep(st);
      el.sSteps.textContent = steps;
      await nap(pace() * 1.6, g);
      for (let i = 0; i < st.moves.length; i++) {
        mark(i);
        await turn(st.moves[i], g);
        moves++; spent[st.stage]++;
        renderStats();
      }
      mark(st.moves.length);
      await nap(pace() * 0.4, g);
    }

    tracked = null;
    paint();
    renderStages('done');
    record.solved++;
    record.moves += moves;
    record.best = Math.min(record.best ?? moves, moves);
    store.set('record', record);
    renderStats();
    renderRecord();
    const longest = STAGES.reduce((a, b) => (spent[b.id] > spent[a.id] ? b : a));
    say('Cube solved', 'var(--aqua)', `Solved in ${moves} moves over ${steps} steps, with no searching: every step was a case the bot recognised. The ${longest.label.toLowerCase()} took the most work, ${spent[longest.id]} moves.`);

    if (el.auto.checked) {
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
  cube = new Cube();
  moves = 0; steps = 0; tracked = null;
  spent = Object.fromEntries(STAGES.map(x => [x.id, 0]));
  for (const c of cubies) place(c);
  el.log.innerHTML = '';
  paint();
  renderStages(null);
  renderStats();
  renderRecord();
  el.meta.textContent = `Cube #${seed}, shuffled with ${SHUFFLE} turns. A letter turns that face clockwise as seen from outside, ' means anticlockwise and 2 a half turn. The flat view labels each face.`;
  say('New cube', 'var(--bone)', playing ? 'A fresh cube, about to be shuffled.' : 'Press Play to watch, or Step to go one step at a time.');
  run(gen, shuffle(seed, SHUFFLE));
}

function setPlaying(p) {
  playing = p;
  el.play.textContent = p ? 'Pause' : 'Play';
  if (p) wake();
}

// ---- controls ----------------------------------------------------------
el.play.addEventListener('click', () => {
  if (cube.solved() && moves && !el.auto.checked) { setPlaying(true); newGame(); return; }
  setPlaying(!playing);
});
el.step.addEventListener('click', () => {
  setPlaying(false);
  if (cube.solved() && moves) { newGame(); return; }
  stepOnce = true;
  wake();
});
el.new.addEventListener('click', () => newGame());
el.replay.addEventListener('click', () => newGame(seed));
el.speed.addEventListener('input', () => store.set('speed', +el.speed.value));
el.auto.addEventListener('change', () => store.set('auto', el.auto.checked));
document.addEventListener('keydown', e => {
  if (e.target.closest('input, button')) return;
  if (e.key === ' ') { e.preventDefault(); el.play.click(); }
  else if (e.key === 'ArrowRight') el.step.click();
  else if (e.key === 'n') el.new.click();
});

build();
newGame();
