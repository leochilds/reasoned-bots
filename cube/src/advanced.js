// The advanced method (CFOP), as speed-solvers use it. Like the beginner
// method it never searches for a solution: every step is a case it
// recognises. The difference is how much it recognises at once.
//   1. cross — the four bottom edges, as before
//   2. f2l   — the first two layers, one corner-and-edge pair at a time:
//              the two are joined in the top layer and inserted together
//   3. oll   — one sequence, chosen from 57, turns the whole top yellow
//   4. pll   — one sequence, chosen from 21, moves the top pieces home
//
// The last-layer sequences are the standard published ones (algs.js). Each is
// checked when the table is built and dropped if it does not do its job, and
// the bot falls back to the beginner steps for any pattern it has no case for.
// The pair table is worked out here rather than typed in: see pairTable().

import { Cube, SLOTS, FACES, SIDES, inverse, tidy } from './cube.js';
import { OLL, PLL, expand } from './algs.js';
import { side, tr, sim, spin, frameOf, cap, face, piece, number, COLOUR, cross, topCross, topFace, topCorners, topEdges } from './beginner.js';

export const STAGES = [
  { id: 'cross', label: 'Cross' },
  { id: 'f2l', label: 'First two layers' },
  { id: 'oll', label: 'Orient last layer' },
  { id: 'pll', label: 'Permute last layer' },
];

const undo = moves => [...moves].reverse().map(inverse);
const lowerDone = cube => SLOTS.every((s, i) => s.pos[1] === 1 || FACES[cube.s[i]] === s.face);
const topYellow = cube => SLOTS.every((s, i) => s.face !== 'U' || FACES[cube.s[i]] === 'U');

// ---- first two layers --------------------------------------------------
// Where a pair's corner and edge are and which way round, written as if the
// pair's slot were at the front right.
function pairKey(cube, k) {
  const f = side(k), r = side(k + 1);
  const rel = x => (SIDES.includes(x) ? side(SIDES.indexOf(x) - k) : x);
  const c = cube.find('D', f, r).at, e = cube.find(f, r).at;
  return [c.D, c[f], c[r], e[f], e[r]].map(rel).join('');
}
const pairDone = (cube, k) => pairKey(cube, k) === 'DFRFR';

// Every arrangement of a pair that keeps both pieces in the top layer or
// their own slot, with the shortest way home from each. Built once, outwards
// from the solved pair, using only moves that leave the cross and the other
// three slots alone: a turn of the top, or lifting the slot, turning the top
// and lowering it again. Solving is then a lookup, as it is for a person who
// has learned these cases.
function pairTable() {
  const steps = ['U', "U'", 'U2', "R U R'", "R U' R'", "R U2 R'", "F' U F", "F' U' F", "F' U2 F"].map(a => a.split(' '));
  const start = new Cube();
  const table = new Map([[pairKey(start, 0), { dist: 0 }]]);
  const queue = [{ cube: start, dist: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.dist - b.dist);
    const { cube, dist } = queue.shift();
    if (dist > table.get(pairKey(cube, 0)).dist) continue;
    for (const step of steps) {
      const before = sim(cube, undo(step)), key = pairKey(before, 0), d = dist + step.length;
      if (table.has(key) && table.get(key).dist <= d) continue;
      table.set(key, { dist: d, step });
      queue.push({ cube: before, dist: d });
    }
  }
  return table;
}
const PAIRS = pairTable();

// The moves that take pair k home, or nothing if one of its pieces is
// stuck in another slot.
function route(cube, k) {
  const moves = [];
  for (let c = cube.clone(), n = 0; !pairDone(c, k); n++) {
    const hit = PAIRS.get(pairKey(c, k));
    if (!hit || n > 12) return;
    const step = tr(hit.step.join(' '), k);
    c.apply(step);
    moves.push(...step);
  }
  return tidy(moves);
}

function f2l(cube) {
  const open = [0, 1, 2, 3].filter(k => !pairDone(cube, k));
  if (!open.length) return;
  const routes = open.map(k => ({ k, moves: route(cube, k) })).filter(x => x.moves);
  const left = `${cap(number[open.length])} ${open.length === 1 ? 'pair is' : 'pairs are'} left`;

  if (!routes.length) {
    // Every open pair has a piece trapped in someone else's slot. Empty one,
    // first turning the top so that what drops in frees a pair if possible.
    const k = open[0], f = side(k), r = side(k + 1);
    const c = cube.find('D', f, r), e = cube.find(f, r);
    const stuck = Object.values(c.at).includes('U') ? e : c;
    const [a, b] = Object.values(stuck.at).filter(x => x !== 'D' && x !== 'U');
    const lift = tr("R U R'", frameOf(a, b));
    const free = c2 => open.filter(j => route(c2, j)).length;
    const u = [[], ['U'], ['U2'], ["U'"]].map(t => [...t, ...lift]).sort((x, y) => free(sim(cube, y)) - free(sim(cube, x)))[0];
    return {
      pieces: [['D', f, r], [f, r]], moves: u,
      text: `${left}, and none is free to pair up: each has a piece stuck in another pair's slot. ${cap(piece(...(stuck === c ? ['D', f, r] : [f, r])))} is in the slot between ${face(a)} and ${face(b)}, so three moves lift that slot's contents to the top layer.`,
    };
  }

  routes.sort((x, y) => x.moves.length - y.moves.length);
  const { k, moves } = routes[0], f = side(k), r = side(k + 1);
  const c = cube.find('D', f, r).at, e = cube.find(f, r).at;
  const corner = Object.values(c).includes('U')
    ? `in the top layer with cream facing ${c.D === 'U' ? 'up' : 'sideways'}`
    : c.D === 'D' ? 'already in the slot' : 'in the slot but twisted';
  const edge = Object.values(e).includes('U')
    ? `in the top layer with ${COLOUR[e[f] === 'U' ? f : r]} facing up`
    : e[f] === f ? 'already in the slot' : 'in the slot but flipped';
  const choice = routes.length > 1 ? `Of the ${number[routes.length] === 'all four' ? 'four' : number[routes.length]} that can be paired now, the ${COLOUR[f]}–${COLOUR[r]} pair is the quickest` : `The ${COLOUR[f]}–${COLOUR[r]} pair is next`;
  return {
    pieces: [['D', f, r], [f, r]], home: ['D', f, r], moves,
    text: `${left}. ${choice}: ${moves.length} moves. Its corner is ${corner} and its edge is ${edge}, a case the bot knows. Rather than placing them one at a time, the sequence joins the two in the top layer and lowers them into the slot together.`,
  };
}

// ---- last layer --------------------------------------------------------
// Which way each top piece's yellow faces, read clockwise from the front:
// corners 0 up, 1 or 2 twisted; edges 0 up, 1 flipped.
function ollKey(cube, k) {
  let key = '';
  for (let j = k; j < k + 4; j++) {
    const f = side(j), r = side(j + 1);
    key += cube.look('U', ['U', f, r]) === 'U' ? 0 : cube.look(f, ['U', f, r]) === 'U' ? 1 : 2;
    key += cube.look('U', ['U', f]) === 'U' ? 0 : 1;
  }
  return key;
}

// The twelve side stickers of the top layer, read clockwise from the front
// and written relative to the first, so the pattern is the same whichever
// colours it happens to be made of.
function pllKey(cube, k) {
  const seen = [];
  for (let j = k; j < k + 4; j++) {
    const f = side(j);
    seen.push(cube.look(f, ['U', f, side(j + 3)]), cube.look(f, ['U', f]), cube.look(f, ['U', f, side(j + 1)]));
  }
  return seen.map(c => (SIDES.indexOf(c) - SIDES.indexOf(seen[0]) + 4) % 4).join('');
}

// Turns a list of published sequences into a lookup from pattern to sequence.
// A sequence earns its place by leaving the first two layers alone and doing
// the job asked of it; the pattern it solves is found by running it backwards.
function caseTable(list, key, valid) {
  const table = new Map();
  for (const [name, alg] of Object.entries(list)) {
    const moves = expand(alg);
    if (!valid(new Cube().apply(moves))) continue;
    const k = key(new Cube().apply(undo(moves)), 0);
    if (!table.has(k) || table.get(k).moves.length > moves.length) table.set(k, { name, moves });
  }
  return table;
}
const OLLS = caseTable(OLL, ollKey, lowerDone); // run backwards from solved, each gives the pattern it orients
const PLLS = caseTable(PLL, pllKey, c => lowerDone(c) && topYellow(c) && !spin(c, x => x.solved()));
OLLS.delete('00000000'); // not a case: nothing to orient
export const CASES = { oll: [...OLLS.values()], pll: [...PLLS.values()] }; // for the bench

const match = (table, key, cube) => {
  for (let k = 0; k < 4; k++) {
    const hit = table.get(key(cube, k));
    if (hit) return { ...hit, moves: tr(hit.moves.join(' '), k) };
  }
};

function oll(cube) {
  if (topYellow(cube)) return;
  const hit = match(OLLS, ollKey, cube);
  if (!hit) return topCross(cube) || topFace(cube);
  const up = [...ollKey(cube, 0)].filter(v => v === '0').length;
  return {
    moves: hit.moves, caseName: `OLL ${hit.name}`,
    text: `The first two layers are done. On top, ${['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'][up]} of the eight outer pieces ${up === 1 ? 'shows' : 'show'} yellow. The bot reads which way each of the others is turned, and the pattern, drawn below, is case ${hit.name} of the 57 it knows. One ${hit.moves.length}-move sequence turns the whole top yellow, where the beginner method would work through the edges and then the corners.`,
  };
}

const SHAPES = {
  A: 'three corners cycle', E: 'the corners swap in two pairs across the sides', F: 'one pair of corners and one pair of edges swap',
  G: 'three corners and three edges cycle', H: 'the edges swap in two opposite pairs', J: 'one pair of corners and one pair of edges swap',
  N: 'one pair of corners and one pair of edges swap, both diagonally', R: 'one pair of corners and one pair of edges swap',
  T: 'one pair of corners and one pair of edges swap', U: 'three edges cycle', V: 'one pair of corners and one pair of edges swap',
  Y: 'one pair of corners swaps diagonally and one pair of edges swaps', Z: 'the edges swap in two neighbouring pairs',
};

function pll(cube) {
  if (cube.solved()) return;
  const last = spin(cube, c => c.solved());
  if (last) return { moves: last, text: `Every top piece is already in the right order, so there is nothing to permute. A turn of the top lines the layer up and the cube is solved.` };
  const hit = match(PLLS, pllKey, cube);
  if (!hit) return topCorners(cube) || topEdges(cube);
  const after = sim(cube, hit.moves), u = spin(after, c => c.solved());
  return {
    moves: [...hit.moves, ...u], core: hit.moves, caseName: `PLL ${hit.name}`,
    text: `The top is all yellow, so the pieces only need to change places. The bot reads the colours round the sides of the top layer: the pattern is the ${hit.name} permutation, one of 21 it knows, in which ${SHAPES[hit.name[0]]}. The arrows below show where each piece has to go. One sequence sends them all home${u.length ? ', and a last turn of the top lines the layer up' : ''}.`,
  };
}

const ORDER = [['cross', cross], ['f2l', f2l], ['oll', oll], ['pll', pll]];

export function think(cube) {
  for (const [id, stage] of ORDER) {
    const st = stage(cube);
    if (st) return { ...st, stage: id, moves: tidy(st.moves) };
  }
  return null;
}
