// The bot. think() sees only what a player sees — the digits on the grid and
// its own pencil marks — and returns ONE step: what it concluded, which cells,
// units and candidates it used, and a plain-English reason.
// Techniques run cheapest-first; each is tried only when all above find nothing:
//   1. single — a cell has one candidate left
//   2. hidden — a digit has one place left in a row, column or box
//   3. locked — a digit's places in a box share a line (or the reverse)
//   4. subset — naked or hidden pairs and triples
//   5. xwing  — a digit confined to the same two lines in two parallel lines
//   6. ywing  — a pivot and two pincers that rule out a shared digit
//   7. trial  — suppose a candidate, follow forced moves to a contradiction
//   8. brute  — exhaustive search. A safety net: the generator rejects any
//               puzzle that would need it, so it should never run on screen.

import { UNITS, UNITS_OF, PEERS, sees, bit, pop, digits, name, unitName, solutions } from './grid.js';

export const LADDER = ['single', 'hidden', 'locked', 'subset', 'xwing', 'ywing', 'trial', 'brute'];
export const TIER = { single: 0, hidden: 0, locked: 1, subset: 1, xwing: 2, ywing: 2, trial: 3, brute: 4 };

const cap = s => s[0].toUpperCase() + s.slice(1);
const and = (a, word = 'and') => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ` ${word} ` + a.at(-1));
const cellsText = a => and(a.map(name));
const count = ['no', 'one', 'two', 'three', 'four'];

// "3 from F2 and H2; 8 from H2"
function removed(elim) {
  const by = new Map();
  for (const { i, d } of elim) by.set(d, [...(by.get(d) || []), i]);
  return [...by].map(([d, cs]) => `${d} from ${cellsText(cs)}`).join('; ');
}

function* combos(arr, n, start = 0, acc = []) {
  if (acc.length === n) { yield acc.slice(); return; }
  for (let k = start; k <= arr.length - (n - acc.length); k++) {
    acc.push(arr[k]);
    yield* combos(arr, n, k + 1, acc);
    acc.pop();
  }
}

export function think(view, last = -1) {
  return single(view, last) || hidden(view) || locked(view) || subset(view)
    || xwing(view) || ywing(view) || trial(view) || brute(view);
}

// 1. One candidate left in a cell. Starts scanning after the last move so the
// action travels across the grid rather than always restarting top-left.
function single({ cells, cand }, last) {
  for (let k = 0; k < 81; k++) {
    const i = (last + 1 + k) % 81;
    if (cells[i] || pop(cand[i]) !== 1) continue;
    const d = digits(cand[i])[0];
    const step = { kind: 'single', place: [{ i, d }], elim: [], focus: [{ at: i, tone: 'a' }], hot: [{ i, d }] };
    const gap = UNITS_OF[i].find(u => UNITS[u].every(j => j === i || cells[j]));
    if (gap !== undefined) {
      return {
        ...step, units: [{ u: gap, tone: 'a' }],
        text: `${cap(unitName(gap))} has one gap left, at ${name(i)}, and the only digit it is missing is ${d}.`,
        eq: `${unitName(gap)}: 8 of 9 filled  ⇒  ${name(i)} = ${d}`,
      };
    }
    let seen = 0;
    for (const p of PEERS[i]) if (cells[p]) seen |= bit(cells[p]);
    return {
      ...step, units: UNITS_OF[i].map(u => ({ u, tone: 'a' })),
      text: pop(seen) === 8
        ? `${name(i)} already sees every other digit in its row, column or box, so it has to be ${d}.`
        : `The digits around ${name(i)} and the bot's earlier eliminations rule out everything except ${d}, so it has to be ${d}.`,
      eq: `${name(i)}: one candidate left  ⇒  ${name(i)} = ${d}`,
    };
  }
}

// 2. One place left for a digit in a unit. Boxes first, as a person scans.
const BOXES_FIRST = [...Array(27).keys()].map(k => (k + 18) % 27);
function hidden({ cells, cand }) {
  for (const u of BOXES_FIRST) for (let d = 1; d <= 9; d++) {
    const places = UNITS[u].filter(j => !cells[j] && cand[j] & bit(d));
    if (places.length !== 1) continue;
    const i = places[0];
    return {
      kind: 'hidden', place: [{ i, d }], elim: [],
      units: [{ u, tone: 'a' }], focus: [{ at: i, tone: 'a' }], hot: [{ i, d }],
      text: `${cap(unitName(u))} still needs a ${d}, and ${name(i)} is the only cell in it that can take one.`,
      eq: `${d} in ${unitName(u)}: one place  ⇒  ${name(i)} = ${d}`,
    };
  }
}

// 3. Locked candidates. If every place for d in unit A also lies in unit B,
// then B's d is in the overlap, and the rest of B loses d.
function locked({ cells, cand }) {
  const scan = (from, pick) => {
    for (const a of from) for (let d = 1; d <= 9; d++) {
      const places = UNITS[a].filter(j => !cells[j] && cand[j] & bit(d));
      if (places.length < 2) continue;
      for (const b of pick(places[0])) {
        if (!places.every(j => UNITS_OF[j].includes(b))) continue;
        const out = UNITS[b].filter(j => !cells[j] && cand[j] & bit(d) && !places.includes(j));
        if (!out.length) continue;
        return {
          kind: 'locked', place: [], elim: out.map(i => ({ i, d })),
          units: [{ u: a, tone: 'a' }, { u: b, tone: 'b' }], focus: [], hot: places.map(i => ({ i, d })),
          text: `In ${unitName(a)}, ${d} can only go in ${cellsText(places)}, which all lie in ${unitName(b)}. Wherever it lands, that is also the ${d} for ${unitName(b)}, so the rest of ${unitName(b)} cannot have one: ${d} comes out of ${cellsText(out)}.`,
          eq: `${d} in ${unitName(a)} ⊂ ${unitName(b)}  ⇒  ${d} removed from ${out.map(name).join(', ')}`,
        };
      }
    }
  };
  const boxes = [18, 19, 20, 21, 22, 23, 24, 25, 26], lines = [...Array(18).keys()];
  return scan(boxes, i => UNITS_OF[i].slice(0, 2)) || scan(lines, i => [UNITS_OF[i][2]]);
}

// 4. Pairs and triples. Naked: n cells whose candidates are n digits between
// them. Hidden: n digits whose only places are n cells. Either way those
// cells and digits belong to each other.
function subset({ cells, cand }) {
  for (const n of [2, 3]) {
    for (let u = 0; u < 27; u++) {
      const empty = UNITS[u].filter(j => !cells[j]);
      if (empty.length <= n) continue;
      for (const set of combos(empty.filter(j => pop(cand[j]) <= n), n)) {
        const mask = set.reduce((m, j) => m | cand[j], 0);
        if (pop(mask) !== n) continue;
        const elim = [];
        for (const j of empty) if (!set.includes(j)) for (const d of digits(cand[j] & mask)) elim.push({ i: j, d });
        if (!elim.length) continue;
        const ds = digits(mask);
        return {
          kind: 'subset', place: [], elim,
          units: [{ u, tone: 'a' }], focus: set.map(at => ({ at, tone: 'a' })),
          hot: set.flatMap(i => digits(cand[i]).map(d => ({ i, d }))),
          text: n === 2
            ? `${cellsText(set)} in ${unitName(u)} can each only be ${and(ds, 'or')}. Between them they use up both digits, so nothing else in ${unitName(u)} can be ${and(ds, 'or')}: removes ${removed(elim)}.`
            : `${cellsText(set)} in ${unitName(u)} hold only ${and(ds)} between them: three cells for three digits. Nothing else in ${unitName(u)} can take those digits: removes ${removed(elim)}.`,
          eq: `{${ds.join(', ')}} fills ${set.map(name).join(', ')}  ⇒  ${elim.length} ${elim.length === 1 ? 'candidate' : 'candidates'} removed`,
        };
      }
    }
    for (let u = 0; u < 27; u++) {
      const empty = UNITS[u].filter(j => !cells[j]);
      if (empty.length <= n) continue;
      const places = d => empty.filter(j => cand[j] & bit(d));
      const open = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(d => { const k = places(d).length; return k >= 2 && k <= n; });
      for (const ds of combos(open, n)) {
        const set = empty.filter(j => ds.some(d => cand[j] & bit(d)));
        if (set.length !== n) continue;
        const mask = ds.reduce((m, d) => m | bit(d), 0);
        const elim = set.flatMap(i => digits(cand[i] & ~mask).map(d => ({ i, d })));
        if (!elim.length) continue;
        return {
          kind: 'subset', place: [], elim,
          units: [{ u, tone: 'a' }], focus: set.map(at => ({ at, tone: 'a' })),
          hot: set.flatMap(i => digits(cand[i] & mask).map(d => ({ i, d }))),
          text: `In ${unitName(u)}, ${and(ds)} can only go in ${cellsText(set)}. ${cap(count[n])} digits need all ${count[n]} of those cells, so the cells can hold nothing else: removes ${removed(elim)}.`,
          eq: `{${ds.join(', ')}} only in ${set.map(name).join(', ')}  ⇒  ${elim.length} ${elim.length === 1 ? 'candidate' : 'candidates'} removed`,
        };
      }
    }
  }
}

// 5. X-Wing. If d has exactly two places in each of two rows and they share
// the same two columns, those columns get their d from these rows (and the
// same with rows and columns swapped).
function xwing({ cells, cand }) {
  for (let d = 1; d <= 9; d++) for (const o of [0, 1]) {
    const at = (line, p) => (o ? p * 9 + line : line * 9 + p);
    const lineU = l => (o ? 9 + l : l), crossU = p => (o ? p : 9 + p);
    const spots = [];
    for (let l = 0; l < 9; l++) {
      const ps = [];
      for (let p = 0; p < 9; p++) if (!cells[at(l, p)] && cand[at(l, p)] & bit(d)) ps.push(p);
      if (ps.length === 2) spots.push({ l, ps });
    }
    for (const [a, b] of combos(spots, 2)) {
      if (a.ps[0] !== b.ps[0] || a.ps[1] !== b.ps[1]) continue;
      const out = [];
      for (const p of a.ps) for (let l = 0; l < 9; l++) {
        const j = at(l, p);
        if (l !== a.l && l !== b.l && !cells[j] && cand[j] & bit(d)) out.push(j);
      }
      if (!out.length) continue;
      const corners = [at(a.l, a.ps[0]), at(a.l, a.ps[1]), at(b.l, a.ps[0]), at(b.l, a.ps[1])];
      const [c1, c2] = a.ps.map(p => unitName(crossU(p)));
      return {
        kind: 'xwing', place: [], elim: out.map(i => ({ i, d })),
        units: [{ u: lineU(a.l), tone: 'a' }, { u: lineU(b.l), tone: 'a' }, { u: crossU(a.ps[0]), tone: 'b' }, { u: crossU(a.ps[1]), tone: 'b' }],
        focus: corners.map(c => ({ at: c, tone: 'a' })), hot: corners.map(i => ({ i, d })),
        text: `In both ${unitName(lineU(a.l))} and ${unitName(lineU(b.l))}, ${d} can only go in ${c1} or ${c2}. The two ${d}s must take opposite corners of that rectangle, and either way ${c1} and ${c2} each get their ${d} from it. So ${d} comes out of every other cell in those two ${o ? 'rows' : 'columns'}: ${cellsText(out)}.`,
        eq: `${d}: ${corners.map(name).join(', ')} form a rectangle  ⇒  ${d} removed from ${out.map(name).join(', ')}`,
      };
    }
  }
}

// 6. Y-Wing. Pivot P is x or y; pincer A is x or z; pincer B is y or z; both
// pincers see P. Whichever P is, one pincer becomes z, so a cell that sees
// both pincers cannot be z.
function ywing({ cells, cand }) {
  const two = i => !cells[i] && pop(cand[i]) === 2;
  for (let p = 0; p < 81; p++) {
    if (!two(p)) continue;
    const wings = PEERS[p].filter(j => two(j) && pop(cand[j] & cand[p]) === 1);
    for (const [a, b] of combos(wings, 2)) {
      const z = cand[a] & ~cand[p];
      if (z !== (cand[b] & ~cand[p]) || (cand[a] & cand[p]) === (cand[b] & cand[p])) continue;
      const out = [];
      for (let j = 0; j < 81; j++) if (!cells[j] && j !== p && cand[j] & z && sees(j, a) && sees(j, b)) out.push(j);
      if (!out.length) continue;
      const [x] = digits(cand[a] & cand[p]), [y] = digits(cand[b] & cand[p]), [zd] = digits(z);
      return {
        kind: 'ywing', place: [], elim: out.map(i => ({ i, d: zd })), units: [],
        focus: [{ at: p, tone: 'a' }, { at: a, tone: 'b' }, { at: b, tone: 'b' }],
        hot: [p, a, b].flatMap(i => digits(cand[i]).map(d => ({ i, d }))),
        text: `${name(p)} is either ${x} or ${y}. If it is ${x}, then ${name(a)} (${x} or ${zd}) must be ${zd}. If it is ${y}, then ${name(b)} (${y} or ${zd}) must be ${zd}. Either way one of ${name(a)} and ${name(b)} is ${zd}, so a cell that sees both cannot be: ${zd} comes out of ${cellsText(out)}.`,
        eq: `${name(a)} = ${zd} or ${name(b)} = ${zd}  ⇒  ${zd} removed from ${out.map(name).join(', ')}`,
      };
    }
  }
}

// Places d at i on a copy, then keeps making forced moves (singles only)
// until something breaks or nothing more is forced.
function follow(cells0, cand0, i0, d0) {
  const cells = cells0.slice(), cand = cand0.slice(), chain = [];
  const set = (i, d) => {
    cells[i] = d; cand[i] = 0;
    for (const p of PEERS[i]) cand[p] &= ~bit(d);
  };
  set(i0, d0);
  for (;;) {
    let next = null;
    for (let j = 0; j < 81; j++) {
      if (cells[j]) continue;
      if (!cand[j]) return { chain, dead: { i: j } };
      if (!next && pop(cand[j]) === 1) next = { i: j, d: digits(cand[j])[0] };
    }
    for (let u = 0; u < 27; u++) {
      let placed = 0;
      for (const j of UNITS[u]) if (cells[j]) placed |= bit(cells[j]);
      for (let d = 1; d <= 9; d++) {
        if (placed & bit(d)) continue;
        const where = UNITS[u].filter(j => cand[j] & bit(d));
        if (!where.length) return { chain, dead: { u, d } };
        if (!next && where.length === 1) next = { i: where[0], d };
      }
    }
    if (!next) return { chain, dead: null };
    set(next.i, next.d);
    chain.push(next);
  }
}

// 7. Trial and contradiction. Tests cells with the fewest candidates first
// and reports the shortest chain that breaks, so it stays easy to follow.
function trial({ cells, cand }) {
  for (let n = 2; n <= 9; n++) {
    let best = null;
    for (let i = 0; i < 81; i++) {
      if (cells[i] || pop(cand[i]) !== n) continue;
      for (const d of digits(cand[i])) {
        const r = follow(cells, cand, i, d);
        if (r.dead && (!best || r.chain.length < best.chain.length)) best = { i, d, ...r };
      }
    }
    if (!best) continue;
    const { i, d, chain, dead } = best;
    const k = chain.length, shown = chain.slice(0, 4).map(c => `${name(c.i)} = ${c.d}`);
    const forced = !k ? '' : ` That forces ${shown.join(', then ')}${k > 4 ? `, and ${k - 4} more forced ${k - 4 === 1 ? 'move' : 'moves'}` : ''}.`;
    const broke = dead.u === undefined ? `${name(dead.i)} has no digit left that fits` : `${unitName(dead.u)} has nowhere left for a ${dead.d}`;
    return {
      kind: 'trial', place: [], elim: [{ i, d }], units: [], focus: [{ at: i, tone: 'a' }], hot: [],
      assume: { i, d }, chain, dead,
      text: `No pattern settles anything, so test a candidate. Suppose ${name(i)} is ${d}.${forced} ${k ? 'But then' : 'Then'} ${broke}. That cannot happen, so ${name(i)} is not ${d}.`,
      eq: `${name(i)} = ${d}  ⇒  ${k} forced ${k === 1 ? 'move' : 'moves'}  ⇒  contradiction  ⇒  ${name(i)} ≠ ${d}`,
    };
  }
}

// 8. Last resort: search every continuation from the most constrained cell.
function brute({ cells, cand }) {
  let i = -1;
  for (let j = 0; j < 81; j++) if (!cells[j] && (i < 0 || pop(cand[j]) < pop(cand[i]))) i = j;
  const elim = [];
  for (const d of digits(cand[i])) {
    const g = cells.slice();
    g[i] = d;
    if (!solutions(g, 1).count) elim.push({ i, d });
  }
  if (!elim.length) throw new Error('No progress: the puzzle does not have a unique solution');
  return {
    kind: 'brute', place: [], elim, units: [], focus: [{ at: i, tone: 'a' }], hot: [],
    text: `No reasoning technique makes progress and no chain of forced moves reaches a contradiction, so the bot searched every continuation from ${name(i)}. No finished grid has ${and(elim.map(e => e.d), 'or')} there.`,
    eq: `exhaustive search  ⇒  removes ${removed(elim)}`,
  };
}
