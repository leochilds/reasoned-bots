// Game model: a 4×4 grid of tiles that slide and merge. A cell holds 0 for
// empty or n for the tile 2^n. New tiles come from a seeded generator, so a
// game can be replayed exactly.

import { rng } from '../../shared/rng.js';

export const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
export const DIRS = ['up', 'right', 'down', 'left'];
export const GOAL = 11; // 2^11 = 2048

// For each direction, the four lines of cells, each listed starting at the
// wall the tiles slide towards.
const LINES = DIRS.map((_, dir) => [0, 1, 2, 3].map(k => [0, 1, 2, 3].map(i =>
  dir === UP ? i * 4 + k : dir === DOWN ? (3 - i) * 4 + k : dir === LEFT ? k * 4 + i : k * 4 + 3 - i)));

// What sliding does to a grid: the new cells, each tile's journey, the cells
// where two tiles merged, and the points gained. `moves` is empty if nothing
// can move that way.
export function slide(cells, dir) {
  const out = new Uint8Array(16), moves = [], merges = [];
  let gained = 0;
  for (const line of LINES[dir]) {
    let t = 0, open = false; // open: the last tile placed can still merge
    for (const from of line) {
      const v = cells[from];
      if (!v) continue;
      if (open && out[line[t - 1]] === v) {
        const to = line[t - 1];
        out[to] = v + 1;
        gained += 1 << (v + 1);
        merges.push(to);
        moves.push({ from, to });
        open = false;
      } else {
        const to = line[t++];
        out[to] = v;
        if (to !== from) moves.push({ from, to });
        open = true;
      }
    }
  }
  return { cells: out, moves, merges, gained };
}

export class Game {
  constructor(seed) {
    this.seed = seed;
    this.rand = rng(seed);
    this.cells = new Uint8Array(16);
    this.score = 0;
    this.turns = 0;
    this.spawn();
    this.spawn();
  }

  // A 2 nine times in ten, otherwise a 4, in a random empty cell.
  spawn() {
    const empty = [];
    for (let i = 0; i < 16; i++) if (!this.cells[i]) empty.push(i);
    const at = empty[Math.floor(this.rand() * empty.length)];
    this.cells[at] = this.rand() < 0.9 ? 1 : 2;
    return at;
  }

  // Slides, and if anything moved adds a new tile. Returns what happened.
  move(dir) {
    const res = slide(this.cells, dir);
    if (!res.moves.length) return null;
    this.cells = res.cells;
    this.score += res.gained;
    this.turns++;
    return { ...res, spawned: this.spawn() };
  }

  get max() { return Math.max(...this.cells); }
  get stuck() { return DIRS.every((_, d) => !slide(this.cells, d).moves.length); }
}
