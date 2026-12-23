// The bot. No strategy is known that plays this game perfectly: every move is
// followed by a random tile. So the bot does the next best thing and looks
// ahead (expectimax). For each move it could make it imagines every tile that
// could then appear, weighted by how likely it is, then its own best reply,
// and so on for a few moves. Where it stops looking, it judges the position
// by rules of thumb a strong player uses:
//   - empty cells are room to manoeuvre
//   - neighbouring equal tiles are merges waiting to happen
//   - rows and columns that run in order keep big tiles together and
//     small ones reachable
//   - large tiles scattered about are a liability
// think() returns the move with the best expected outlook, every move's
// score, and a plain-English account of what the move does.
//
// The search works on a packed copy of the grid: each row is 16 bits, four
// bits a tile, and sliding a row or scoring it is a table lookup.

import { DIRS, slide } from './game.js';

const SLIDE_LOW = new Uint16Array(65536), SLIDE_HIGH = new Uint16Array(65536); // towards the low or high end of a line
const WORTH = new Float64Array(65536), EMPTY = new Uint8Array(65536);
const flip = r => ((r & 15) << 12) | ((r & 0xf0) << 4) | ((r >> 4) & 0xf0) | (r >> 12);

// Weights for the rules of thumb, from Robert Xiao's well-known expectimax player.
const W = { alive: 200000, empty: 270, merges: 700, order: 47, orderPower: 4, weight: 11, weightPower: 3.5 };

for (let row = 0; row < 65536; row++) {
  const line = [row & 15, (row >> 4) & 15, (row >> 8) & 15, row >> 12];
  let weight = 0, empty = 0, merges = 0, prev = 0, run = 0;
  for (const v of line) {
    weight += v ** W.weightPower;
    if (!v) { empty++; continue; }
    if (v === prev) run++;
    else { if (run) merges += run + 1; run = 0; }
    prev = v;
  }
  if (run) merges += run + 1;
  let falling = 0, rising = 0; // how badly the line breaks each ordering
  for (let i = 1; i < 4; i++) {
    const d = line[i - 1] ** W.orderPower - line[i] ** W.orderPower;
    if (d > 0) falling += d; else rising -= d;
  }
  WORTH[row] = W.alive + W.empty * empty + W.merges * merges - W.order * Math.min(falling, rising) - W.weight * weight;
  EMPTY[row] = empty;

  const tiles = line.filter(v => v), out = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] === tiles[i + 1] && tiles[i] < 15) out.push(tiles[i++] + 1);
    else out.push(tiles[i]);
  }
  const res = (out[0] | 0) | (out[1] | 0) << 4 | (out[2] | 0) << 8 | (out[3] | 0) << 12;
  SLIDE_LOW[row] = res;
  SLIDE_HIGH[flip(row)] = flip(res);
}

// ---- search ------------------------------------------------------------
const column = (a, b, c, d, j) => ((a >> j) & 15) | ((b >> j) & 15) << 4 | ((c >> j) & 15) << 8 | ((d >> j) & 15) << 12;

let m0, m1, m2, m3; // result of the last push()
function push(dir, a, b, c, d) {
  if (dir === 3) { m0 = SLIDE_LOW[a]; m1 = SLIDE_LOW[b]; m2 = SLIDE_LOW[c]; m3 = SLIDE_LOW[d]; }
  else if (dir === 1) { m0 = SLIDE_HIGH[a]; m1 = SLIDE_HIGH[b]; m2 = SLIDE_HIGH[c]; m3 = SLIDE_HIGH[d]; }
  else {
    const T = dir === 0 ? SLIDE_LOW : SLIDE_HIGH;
    m0 = m1 = m2 = m3 = 0;
    for (let j = 0; j < 16; j += 4) {
      const r = T[column(a, b, c, d, j)];
      m0 |= (r & 15) << j; m1 |= ((r >> 4) & 15) << j; m2 |= ((r >> 8) & 15) << j; m3 |= (r >> 12) << j;
    }
  }
  return m0 !== a || m1 !== b || m2 !== c || m3 !== d;
}

const worth = (a, b, c, d) => WORTH[a] + WORTH[b] + WORTH[c] + WORTH[d]
  + WORTH[column(a, b, c, d, 0)] + WORTH[column(a, b, c, d, 4)] + WORTH[column(a, b, c, d, 8)] + WORTH[column(a, b, c, d, 12)];

// Positions already judged during this decision, so each is searched once.
const BITS = 18, SIZE = 1 << BITS;
const keyLo = new Uint32Array(SIZE), keyHi = new Uint32Array(SIZE), stamp = new Uint32Array(SIZE);
const seenAt = new Uint8Array(SIZE), value = new Float64Array(SIZE);
let now = 0, depth = 0, limit = 0, positions = 0;

export const SETTINGS = { maxDepth: 4, minChance: 0.002 };

// A tile is about to appear: the average over every tile and place it could be.
function afterTile(a, b, c, d, chance) {
  if (chance < SETTINGS.minChance || depth >= limit) { positions++; return worth(a, b, c, d); }
  const lo = (a | b << 16) >>> 0, hi = (c | d << 16) >>> 0;
  const h = (Math.imul(lo, 0x9e3779b1) ^ Math.imul(hi, 0x85ebca6b)) >>> (32 - BITS);
  if (stamp[h] === now && keyLo[h] === lo && keyHi[h] === hi && seenAt[h] <= depth) return value[h];
  const open = EMPTY[a] + EMPTY[b] + EMPTY[c] + EMPTY[d];
  const each = chance / open;
  let total = 0;
  for (let i = 0; i < 4; i++) {
    const row = i === 0 ? a : i === 1 ? b : i === 2 ? c : d;
    for (let j = 0; j < 16; j += 4) {
      if ((row >> j) & 15) continue;
      const two = row | 1 << j, four = row | 2 << j;
      total += 0.9 * myMove(i === 0 ? two : a, i === 1 ? two : b, i === 2 ? two : c, i === 3 ? two : d, each * 0.9);
      total += 0.1 * myMove(i === 0 ? four : a, i === 1 ? four : b, i === 2 ? four : c, i === 3 ? four : d, each * 0.1);
    }
  }
  total /= open;
  keyLo[h] = lo; keyHi[h] = hi; stamp[h] = now; seenAt[h] = depth; value[h] = total;
  return total;
}

// The bot's turn: the best of the moves available. A dead end scores 0.
function myMove(a, b, c, d, chance) {
  let best = 0;
  depth++;
  for (let dir = 0; dir < 4; dir++) {
    if (!push(dir, a, b, c, d)) continue;
    const v = afterTile(m0, m1, m2, m3, chance);
    if (v > best) best = v;
  }
  depth--;
  return best;
}

// ---- the decision ------------------------------------------------------
const tile = v => (1 << v).toLocaleString('en-GB');
const CORNERS = [0, 3, 12, 15], CORNER_NAME = { 0: 'top-left', 3: 'top-right', 12: 'bottom-left', 15: 'bottom-right' };
const freeCells = cells => cells.reduce((n, v) => n + !v, 0);
const cornerOf = cells => { const top = Math.max(...cells); return CORNERS.find(i => cells[i] === top); };

// What a player would notice about a position.
export function read(cells) {
  let pairs = 0, ordered = 0;
  for (let i = 0; i < 16; i++) {
    if (cells[i] && i % 4 < 3 && cells[i] === cells[i + 1]) pairs++;
    if (cells[i] && i < 12 && cells[i] === cells[i + 4]) pairs++;
  }
  for (let k = 0; k < 4; k++) for (const line of [[0, 1, 2, 3].map(i => cells[k * 4 + i]), [0, 1, 2, 3].map(i => cells[i * 4 + k])]) {
    if (line.every((v, i) => !i || line[i - 1] >= v) || line.every((v, i) => !i || line[i - 1] <= v)) ordered++;
  }
  return { free: freeCells(cells), pairs, ordered, corner: cornerOf(cells) !== undefined, top: Math.max(...cells) };
}

export function think(cells) {
  const rows = [0, 1, 2, 3].map(r => cells[r * 4] | cells[r * 4 + 1] << 4 | cells[r * 4 + 2] << 8 | cells[r * 4 + 3] << 12);
  const distinct = new Set(cells).size - (cells.includes(0) ? 1 : 0);
  limit = Math.max(3, Math.min(SETTINGS.maxDepth, distinct - 2));
  now++; depth = 0; positions = 0;
  const scores = DIRS.map((_, dir) => {
    if (!push(dir, ...rows)) return null;
    return afterTile(m0, m1, m2, m3, 1);
  });
  const ranked = [0, 1, 2, 3].filter(d => scores[d] !== null).sort((x, y) => scores[y] - scores[x]);
  if (!ranked.length) return null;
  const dir = ranked[0];

  // Say what the move does, in terms a player would use.
  const res = slide(cells, dir), after = res.cells, top = Math.max(...cells);
  const made = res.merges.map(i => after[i]).sort((x, y) => y - x);
  const merged = !made.length ? 'It merges nothing yet'
    : made.length === 1 ? `It merges a pair into ${tile(made[0])}`
      : `It makes ${made.length} merges, the biggest into ${tile(made[0])}`;
  const corner = cornerOf(after), was = cornerOf(cells);
  const anchor = top < 4 ? ''
    : corner !== undefined ? ` The ${tile(Math.max(...after))} ${was === corner ? 'stays' : 'is now'} in the ${CORNER_NAME[corner]} corner, out of the way.`
      : ` The ${tile(Math.max(...after))} is not in a corner, which the bot will try to put right.`;
  const blocked = [0, 1, 2, 3].filter(d => scores[d] === null);
  let other = '';
  if (ranked.length === 1) other = ' It is the only move available.';
  else {
    const worst = ranked.at(-1), bad = slide(cells, worst).cells;
    other = was !== undefined && cornerOf(bad) === undefined && top >= 4
      ? ` Sliding ${DIRS[worst]} looks worst: it would pull the ${tile(top)} out of its corner.`
      : ` Sliding ${DIRS[worst]} looks worst: ${freeCells(bad) < freeCells(after) ? 'it would leave less room' : 'it would leave the tiles in worse order'}.`;
    if (blocked.length) other += ` Nothing can move ${blocked.map(d => DIRS[d]).join(' or ')}.`;
  }
  return {
    dir, scores, depth: limit, positions,
    text: `Looking ${limit} moves ahead, sliding ${DIRS[dir]} gives the best outlook. ${merged} and leaves ${freeCells(after)} ${freeCells(after) === 1 ? 'cell' : 'cells'} free before the next tile appears.${anchor}${other}`,
    eq: `${positions.toLocaleString('en-GB')} positions weighed  ⇒  ${DIRS[dir]}`,
  };
}

// For the bench: the packed slide must agree with the game's own.
export function pushCells(cells, dir) {
  const rows = [0, 1, 2, 3].map(r => cells[r * 4] | cells[r * 4 + 1] << 4 | cells[r * 4 + 2] << 8 | cells[r * 4 + 3] << 12);
  push(dir, ...rows);
  return [m0, m1, m2, m3].flatMap(r => [r & 15, (r >> 4) & 15, (r >> 8) & 15, r >> 12]);
}
