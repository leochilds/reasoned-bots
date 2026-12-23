// Cube model. The state is 54 stickers; every turn is a permutation derived
// from the geometry, so the model, the 3D view and the flat net cannot disagree.
//
// Axes: x points right, y up, z towards the viewer. Faces are named by where
// they sit — U(p), R(ight), F(ront), D(own), L(eft), B(ack) — and a colour is
// named after the face whose centre carries it. Centres never move.

import { rng } from '../../shared/rng.js';

export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'];
export const SIDES = ['F', 'R', 'B', 'L']; // each face's right-hand neighbour comes next

export const NORMAL = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
// Which way "right" and "down" run on each face when the cube is unfolded
// into a cross: U above F, D below it, then L F R B in a row.
const RIGHT = { U: [1, 0, 0], F: [1, 0, 0], R: [0, 0, -1], B: [-1, 0, 0], L: [0, 0, 1], D: [1, 0, 0] };
const DOWN = { U: [0, 0, 1], F: [0, -1, 0], R: [0, -1, 0], B: [0, -1, 0], L: [0, -1, 0], D: [0, 0, -1] };

const key = (pos, n) => pos.map(v => v + 0).join() + '|' + n.map(v => v + 0).join(); // + 0 turns -0 into 0

// Sticker slots: face f, row r and column c of the net; the cubie it belongs
// to (pos) and the way it faces (n).
export const SLOTS = [];
const INDEX = new Map();
for (const face of FACES) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
  const n = NORMAL[face];
  const pos = n.map((v, a) => v + (c - 1) * RIGHT[face][a] + (r - 1) * DOWN[face][a]);
  INDEX.set(key(pos, n), SLOTS.length);
  SLOTS.push({ face, r, c, pos, n });
}
export const slotAt = (pos, n) => INDEX.get(key(pos, n));

// A quarter turn anticlockwise about an axis, seen from its positive end.
export const rot90 = ([x, y, z], axis) => (axis === 0 ? [x, -z, y] : axis === 1 ? [z, y, -x] : [-y, x, z]);

// "R", "R'" or "R2" as: which axis, which layer along it, and how many
// quarter turns in rot90's direction. A plain letter is clockwise as seen
// from outside that face.
export function turnOf(m) {
  const n = NORMAL[m[0]];
  const axis = n.findIndex(v => v);
  const sign = n[axis];
  return { axis, layer: sign, quarters: m[1] === "'" ? sign : m[1] === '2' ? -2 * sign : -sign };
}

const PERM = {};
for (const f of FACES) for (const suffix of ['', "'", '2']) {
  const { axis, layer, quarters } = turnOf(f + suffix);
  PERM[f + suffix] = SLOTS.map((s, i) => {
    if (s.pos[axis] !== layer) return i;
    let { pos, n } = s;
    for (let k = ((quarters % 4) + 4) % 4; k > 0; k--) { pos = rot90(pos, axis); n = rot90(n, axis); }
    return slotAt(pos, n);
  });
}

// The 12 edges and 8 corners, each as the slots of its stickers.
const byCubie = new Map();
SLOTS.forEach((s, i) => byCubie.set(s.pos.join(), [...(byCubie.get(s.pos.join()) || []), i]));
const PIECES = [...byCubie.values()].filter(p => p.length > 1);

export const inverse = m => (m[1] === '2' ? m : m[1] ? m[0] : m[0] + "'");

// Merges neighbouring turns of the same face: U U -> U2, R R' -> nothing.
export function tidy(moves) {
  const out = [];
  const q = m => (m[1] === '2' ? 2 : m[1] ? 3 : 1);
  for (const m of moves) {
    const prev = out.at(-1);
    if (!prev || prev[0] !== m[0]) { out.push(m); continue; }
    out.pop();
    const k = (q(prev) + q(m)) % 4;
    if (k) out.push(m[0] + ['', '', '2', "'"][k]);
  }
  return out;
}

// Random turns, never the same face twice running nor three on one axis.
export function shuffle(seed, length = 22) {
  const rand = rng(seed), out = [];
  const axis = f => FACES.indexOf(f) % 3;
  while (out.length < length) {
    const f = FACES[Math.floor(rand() * 6)];
    const a = out.at(-1)?.[0], b = out.at(-2)?.[0];
    if (f === a || (a && b && axis(f) === axis(a) && axis(a) === axis(b))) continue;
    out.push(f + ['', "'", '2'][Math.floor(rand() * 3)]);
  }
  return out;
}

export class Cube {
  constructor(s) {
    this.s = s ? s.slice() : SLOTS.map(slot => FACES.indexOf(slot.face));
  }

  clone() { return new Cube(this.s); }

  move(m) {
    const to = PERM[m], old = this.s.slice();
    for (let i = 0; i < 54; i++) this.s[to[i]] = old[i];
    return this;
  }

  apply(moves) {
    for (const m of moves) this.move(m);
    return this;
  }

  // The colour showing on `face` of the cubie where `faces` meet.
  look(face, faces) {
    const pos = [0, 1, 2].map(a => faces.reduce((v, f) => v + NORMAL[f][a], 0));
    return FACES[this.s[slotAt(pos, NORMAL[face])]];
  }

  // Finds the piece with these colours. `at` says which face each colour is
  // on: find('D', 'F').at.D === 'U' means its D-coloured sticker faces up.
  find(...colours) {
    const want = [...colours].sort().join();
    for (const slots of PIECES) {
      const cols = slots.map(i => FACES[this.s[i]]);
      if ([...cols].sort().join() !== want) continue;
      return { slots, at: Object.fromEntries(cols.map((c, k) => [c, SLOTS[slots[k]].face])) };
    }
  }

  // How many of the 20 movable pieces are in place and the right way round.
  home() {
    return PIECES.filter(slots => slots.every(i => FACES[this.s[i]] === SLOTS[i].face)).length;
  }

  solved() { return this.home() === 20; }
}
