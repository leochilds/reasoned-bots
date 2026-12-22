// The bot. think() sees only the player's view and returns ONE step: what it
// concluded, which cells it looked at, and a plain-English reason.
// Techniques run cheapest-first, the way a careful human works:
//   1. count   — one number: its hidden neighbours are all safe or all mines
//   2. pair    — two overlapping numbers: the cells only one of them sees
//   3. enum    — every consistent mine layout on the frontier, weighted by
//                the global mine count, giving exact probabilities
//   4. guess   — no certainty: take the cell least likely to be a mine

import { HIDDEN, FLAG, neighbours } from './game.js';

const NODE_LIMIT = 2e6;

export const COLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const name = (i, w) => {
  const x = i % w, y = Math.floor(i / w);
  const col = x < 26 ? COLS[x] : COLS[Math.floor(x / 26) - 1] + COLS[x % 26];
  return col + (y + 1);
};

const plural = (n, one, many) => (n === 1 ? one : many);
const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const say = n => (n < words.length ? words[n] : String(n));

export function think(b, last = -1) {
  const { w, h, cells } = b;
  const nb = neighbours(w, h);
  const N = w * h;
  const nm = i => name(i, w);
  const list = a => a.map(nm).join(', ');

  let revealed = 0, flags = 0;
  for (let i = 0; i < N; i++) {
    if (cells[i] >= 0) revealed++;
    else if (cells[i] === FLAG) flags++;
  }

  if (!revealed) {
    const i = Math.floor(h / 2) * w + Math.floor(w / 2);
    return {
      kind: 'open', safe: [i], mines: [], focus: [],
      text: `Nothing is known yet. The first click is always safe, so open the middle, where an opening is most likely to spread.`,
    };
  }

  // Each revealed number with hidden neighbours is a constraint:
  // `need` more mines among `cells`.
  const cons = [];
  for (let i = 0; i < N; i++) {
    if (cells[i] < 0) continue;
    const unk = [];
    let f = 0;
    for (const j of nb[i]) {
      if (cells[j] === HIDDEN) unk.push(j);
      else if (cells[j] === FLAG) f++;
    }
    if (unk.length) cons.push({ at: i, cells: unk, need: cells[i] - f, flags: f });
  }

  // Work near the last move first: easier to follow on screen.
  const lx = last % w, ly = Math.floor(last / w);
  const dist = i => (last < 0 ? 0 : Math.max(Math.abs(i % w - lx), Math.abs(Math.floor(i / w) - ly)));
  cons.sort((a, b) => dist(a.at) - dist(b.at) || a.at - b.at);

  // 1. Single-number count
  for (const c of cons) {
    const n = cells[c.at], k = c.cells.length, fl = c.flags;
    const flagNote = fl ? ` and ${say(fl)} ${plural(fl, 'flag', 'flags')}` : '';
    if (c.need === 0) {
      return {
        kind: 'count', safe: c.cells, mines: [], focus: [{ at: c.at, tone: 'a' }],
        text: `The ${n} at ${nm(c.at)} already touches ${say(fl)} ${plural(fl, 'flag', 'flags')}, so it needs no more mines. Its ${say(k)} hidden ${plural(k, 'neighbour is', 'neighbours are')} safe.`,
        eq: `${n} − ${fl} flagged = 0 left  ⇒  ${list(c.cells)} safe`,
      };
    }
    if (c.need === k) {
      return {
        kind: 'count', safe: [], mines: c.cells, focus: [{ at: c.at, tone: 'a' }],
        text: `The ${n} at ${nm(c.at)} has exactly ${say(k)} hidden ${plural(k, 'neighbour', 'neighbours')}${flagNote ? ' left' + flagNote.replace(' and', ' after') : ''}, so ${plural(k, 'it is a mine', 'every one is a mine')}.`,
        eq: `${c.need} needed, ${k} hidden  ⇒  ${list(c.cells)} ${plural(k, 'is a mine', 'are mines')}`,
      };
    }
  }

  // 2. Two overlapping numbers. If A needs `d` more mines than B and A has
  // exactly d cells B can't see, those cells are all mines and B's private
  // cells are all safe (since xA − xB = d and xA ≤ d, xB ≥ 0).
  for (const a of cons) {
    const ax = a.at % w, ay = Math.floor(a.at / w);
    const setA = new Set(a.cells);
    for (const o of cons) {
      if (o === a) continue;
      const ox = o.at % w, oy = Math.floor(o.at / w);
      if (Math.abs(ox - ax) > 2 || Math.abs(oy - ay) > 2) continue;
      const setO = new Set(o.cells);
      const shared = a.cells.filter(c => setO.has(c));
      if (!shared.length) continue;
      const onlyA = a.cells.filter(c => !setO.has(c));
      const onlyO = o.cells.filter(c => !setA.has(c));
      const d = a.need - o.need;
      if (d !== onlyA.length || !(onlyA.length + onlyO.length)) continue;
      const mines = onlyA, safe = onlyO;
      const A = `<b class=ka>A</b> (the ${cells[a.at]} at ${nm(a.at)})`;
      const B = `<b class=kb>B</b> (the ${cells[o.at]} at ${nm(o.at)})`;
      const head = `${A} needs ${say(a.need)} more ${plural(a.need, 'mine', 'mines')}; ${B} needs ${say(o.need)}. They share ${say(shared.length)} hidden ${plural(shared.length, 'cell', 'cells')}.`;
      let text;
      if (!mines.length) {
        text = `${head} Every hidden cell around A is also around B, so A's ${say(a.need)} ${plural(a.need, 'mine fills', 'mines fill')} B's quota exactly. B's other ${plural(safe.length, 'cell', 'cells')}, ${list(safe)}, ${plural(safe.length, 'is', 'are')} safe.`;
      } else {
        const why = `The shared cells can hold at most B's ${say(o.need)}, so A's other ${say(d)} must sit in the ${say(d)} ${plural(d, 'cell', 'cells')} only A sees: ${list(mines)} ${plural(mines.length, 'is a mine', 'are mines')}.`;
        text = `${head} ${why}${safe.length ? ` That uses up B's quota, so ${list(safe)} ${plural(safe.length, 'is', 'are')} safe.` : ''}`;
      }
      return {
        kind: 'pair', safe, mines,
        focus: [{ at: a.at, tone: 'a' }, { at: o.at, tone: 'b' }],
        shared,
        text,
        eq: `A − B = ${a.need} − ${o.need} = ${d} = cells only A sees  ⇒  ${[mines.length ? list(mines) + ' mine' : '', safe.length ? list(safe) + ' safe' : ''].filter(Boolean).join(', ')}`,
      };
    }
  }

  // 3. Enumerate the frontier.
  return enumerate(b, cons, flags, nm, list);
}

function enumerate(b, cons, flags, nm, list) {
  const { w, h, mines, cells } = b;
  const nb = neighbours(w, h);
  const N = w * h;
  const M = mines - flags;

  const front = new Map(); // cell -> list of constraint indices
  cons.forEach((c, ci) => c.cells.forEach(v => {
    if (!front.has(v)) front.set(v, []);
    front.get(v).push(ci);
  }));
  const interior = [];
  for (let i = 0; i < N; i++) if (cells[i] === HIDDEN && !front.has(i)) interior.push(i);
  const I = interior.length;

  // Split frontier into independent components (cells linked by a shared number).
  const comps = [];
  const seen = new Set();
  for (const start of front.keys()) {
    if (seen.has(start)) continue;
    const vars = [], cset = new Set();
    const q = [start];
    seen.add(start);
    while (q.length) {
      const v = q.shift();
      vars.push(v);
      for (const ci of front.get(v)) {
        cset.add(ci);
        for (const u of cons[ci].cells) if (!seen.has(u)) { seen.add(u); q.push(u); }
      }
    }
    comps.push({ vars, cons: [...cset] });
  }

  let nodes = 0, exact = true;
  for (const comp of comps) {
    const n = comp.vars.length;
    const idx = new Map(comp.vars.map((v, k) => [v, k]));
    const local = comp.cons.map(ci => ({ need: cons[ci].need, vs: cons[ci].cells.map(v => idx.get(v)) }));
    const consOf = comp.vars.map(() => []);
    local.forEach((c, k) => c.vs.forEach(v => consOf[v].push(k)));
    const got = new Int32Array(local.length);
    const left = Int32Array.from(local, c => c.vs.length);
    const asg = new Uint8Array(n);
    const counts = new Float64Array(n + 1);
    const cellCounts = Array.from({ length: n + 1 }, () => new Float64Array(n));
    const rec = (v, k) => {
      if (++nodes > NODE_LIMIT) throw 'limit';
      if (k > M) return;
      if (v === n) {
        counts[k]++;
        const cc = cellCounts[k];
        for (let i = 0; i < n; i++) if (asg[i]) cc[i]++;
        return;
      }
      for (let val = 0; val <= 1; val++) {
        let ok = true;
        for (const c of consOf[v]) {
          got[c] += val; left[c]--;
          if (got[c] > local[c].need || got[c] + left[c] < local[c].need) ok = false;
        }
        if (ok) { asg[v] = val; rec(v + 1, k + val); }
        for (const c of consOf[v]) { got[c] -= val; left[c]++; }
      }
      asg[v] = 0;
    };
    try { rec(0, 0); } catch (e) { if (e !== 'limit') throw e; exact = false; break; }
    Object.assign(comp, { counts, cellCounts });
  }

  const prob = new Map();
  let arrangements = 1;

  if (exact) {
    // Weight each frontier mine total t by the ways to place the remaining
    // M − t mines in the interior: C(I, M − t). Done in log space, scaled.
    const lf = [0];
    for (let i = 1; i <= N; i++) lf[i] = lf[i - 1] + Math.log(i);
    const lc = x => (x < 0 || x > I ? -Infinity : lf[I] - lf[x] - lf[I - x]);
    let top = -Infinity;
    for (let x = 0; x <= Math.min(I, M); x++) top = Math.max(top, lc(x));
    const cw = x => Math.exp(lc(x) - top);
    const conv = (A, B) => {
      const out = new Float64Array(A.length + B.length - 1);
      for (let i = 0; i < A.length; i++) if (A[i]) for (let j = 0; j < B.length; j++) out[i + j] += A[i] * B[j];
      return out;
    };
    const all = comps.reduce((acc, c) => conv(acc, c.counts), new Float64Array([1]));
    let W = 0;
    all.forEach((v, t) => (W += v * cw(M - t)));
    for (const c of comps) arrangements *= c.counts.reduce((s, v) => s + v, 0);

    for (const c of comps) {
      const others = comps.filter(o => o !== c).reduce((acc, o) => conv(acc, o.counts), new Float64Array([1]));
      const p = new Float64Array(c.vars.length);
      for (let k = 0; k < c.counts.length; k++) {
        if (!c.counts[k]) continue;
        let wk = 0;
        others.forEach((v, t) => (wk += v * cw(M - k - t)));
        if (!wk) continue;
        const cc = c.cellCounts[k];
        for (let i = 0; i < p.length; i++) p[i] += cc[i] * wk;
      }
      c.vars.forEach((v, i) => prob.set(v, p[i] / W));
    }
    if (I) {
      let s = 0;
      all.forEach((v, t) => (s += v * cw(M - t) * (M - t)));
      const pi = s / W / I;
      for (const v of interior) prob.set(v, pi);
    }
  } else {
    // Too many layouts to count in time: fall back to the worst local ratio.
    for (const [v, cis] of front) prob.set(v, Math.max(...cis.map(ci => cons[ci].need / cons[ci].cells.length)));
    const fm = [...front.keys()].reduce((s, v) => s + prob.get(v), 0);
    for (const v of interior) prob.set(v, Math.min(1, Math.max(0, (M - fm) / I)));
  }

  const eps = 1e-9;
  const safe = [], mine = [];
  if (exact) for (const [v, p] of prob) {
    if (p < eps) safe.push(v);
    else if (p > 1 - eps) mine.push(v);
  }
  const fmt = n => (n < 1e6 ? Math.round(n).toLocaleString('en-GB') : n.toExponential(1).replace('e+', ' × 10^'));
  const fr = front.size;
  const base = `No single number or pair settles anything. The bot tried every way to place mines on the ${fr} frontier ${plural(fr, 'cell', 'cells')}: ${fmt(arrangements)} ${plural(arrangements, 'layout fits', 'layouts fit')} all the numbers, weighted by the ${M} mines still unaccounted for.`;

  if (safe.length || mine.length) {
    const bits = [];
    if (safe.length) bits.push(`${list(safe)} ${plural(safe.length, 'is', 'are')} empty in every one`);
    if (mine.length) bits.push(`${list(mine)} ${plural(mine.length, 'holds', 'hold')} a mine in every one`);
    return {
      kind: 'enum', safe, mines: mine, prob, focus: [],
      text: `${base} ${bits.join('; ')}.`,
      eq: `${fmt(arrangements)} layouts  ⇒  ${safe.length} safe, ${mine.length} ${plural(mine.length, 'mine', 'mines')}`,
    };
  }

  // 4. Guess: least likely mine; ties go to the cell with fewest hidden
  // neighbours (corners and edges open up more often).
  let best = -1, bp = 2, bh = 9;
  for (const [v, p] of prob) {
    const hn = nb[v].filter(j => cells[j] === HIDDEN).length;
    if (p < bp - 1e-6 || (Math.abs(p - bp) <= 1e-6 && hn < bh)) { best = v; bp = p; bh = hn; }
  }
  const pct = x => (x < 0.01 ? '<1' : Math.round(x * 100)) + '%';
  const where = front.has(best) ? 'on the frontier' : 'away from every number';
  return {
    kind: 'guess', safe: [best], mines: [], prob, focus: [], guess: best, p: bp,
    text: `${exact ? base : `The frontier is too tangled to count exactly in time, so the bot estimated each cell from its tightest number.`} No cell is certain. The safest bet is ${nm(best)}, ${where}, with a ${pct(bp)} chance of a mine. Forced guess.`,
    eq: `min P(mine) = ${pct(bp)} at ${nm(best)}${exact ? '' : ' (estimate)'}`,
  };
}
