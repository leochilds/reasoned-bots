// Game model: a well of cells, ten wide. Pieces are dropped in from the top
// one at a time, a row that fills up is removed, and the game is over when the
// next piece has nowhere to go. Pieces come from a seeded generator, so a game
// can be replayed exactly.

import { rng } from '../../shared/rng.js';
import { pieceSet } from './pieces.js';

export const SETS = { fours: [4], mixed: [1, 2, 3, 4, 5], fives: [5] };
const made = {};

export class Game {
  constructor(w, h, pieces, rand) {
    this.w = w; this.h = h;
    this.pieces = pieces;
    this.rand = rand;
    this.cells = new Uint8Array(w * h); // 0 for empty, otherwise a piece's id + 1; row 0 is the top
    this.placed = 0; this.lines = 0; this.over = false;
    this.piece = this.draw();
    this.next = this.draw();
  }
  draw() { return this.pieces[Math.floor(this.rand() * this.pieces.length)]; }

  // Drops a turn of a piece straight down with its left edge in column x.
  // Returns the row its top edge comes to rest in, or -1 if it does not fit
  // inside the well.
  rest(turn, x) {
    if (x < 0 || x + turn.w > this.w) return -1;
    const hits = y => turn.cells.some(([dx, dy]) => y + dy >= this.h || (y + dy >= 0 && this.cells[(y + dy) * this.w + x + dx]));
    let y = -turn.h;
    while (!hits(y + 1)) y++;
    return y < 0 ? -1 : y;
  }
  fits(piece) {
    return piece.turns.some(turn => { for (let x = 0; x + turn.w <= this.w; x++) if (this.rest(turn, x) >= 0) return true; });
  }

  // Places the current piece, after k quarter turns, in column x. Returns
  // where it landed, the rows it completed, and the cells as they were with
  // those rows still in place.
  place(k, x) {
    const { w, cells } = this, turn = this.piece.turns[k], y = this.rest(turn, x);
    if (y < 0) throw new Error('that placement does not fit');
    for (const [dx, dy] of turn.cells) cells[(y + dy) * w + x + dx] = this.piece.id + 1;
    const rows = [];
    for (let r = y; r < y + turn.h; r++) if (cells.subarray(r * w, r * w + w).every(v => v)) rows.push(r);
    const before = rows.length ? cells.slice() : null;
    for (const r of rows) { cells.copyWithin(w, 0, r * w); cells.fill(0, 0, w); }
    this.placed++;
    this.lines += rows.length;
    this.piece = this.next;
    this.next = this.draw();
    this.over = !this.fits(this.piece);
    return { y, rows, before };
  }
}

// A seeded game with one of the piece sets.
export function deal(set, seed, w = 10, h = 20) {
  return new Game(w, h, made[set] ||= pieceSet(SETS[set]), rng(seed));
}
