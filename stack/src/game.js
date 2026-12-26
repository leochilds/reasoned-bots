// Game model: a well of cells, ten wide. A piece enters at the top, lying
// flat in the middle, and falls. The player makes one move at a time: a
// quarter turn, a step left or right, or a drop. After a turn or a step the
// piece falls one row, so there is only so much time to line it up. A piece
// that cannot fall is fixed where it is, a row that fills up is removed, and
// the game is over when the next piece has no room to enter. Pieces come from
// a seeded generator, so a game can be replayed exactly.

import { rng } from '../../shared/rng.js';
import { pieceSet } from './pieces.js';

export const SETS = { fours: [4], mixed: [1, 2, 3, 4, 5], fives: [5] };
const made = {};

// Where a turn or a step takes a piece that is k quarter turns round with its
// left edge in column x. A turn keeps the piece centred on the same columns
// as far as the walls allow.
export function nudge(piece, w, k, x, move) {
  if (move === 'left') return { k, x: x - 1 };
  if (move === 'right') return { k, x: x + 1 };
  const to = (k + 1) % piece.turns.length, a = piece.turns[k], b = piece.turns[to];
  return { k: to, x: Math.max(0, Math.min(w - b.w, x + ((a.w - b.w) >> 1))) };
}

export class Game {
  constructor(w, h, pieces, rand) {
    this.w = w; this.h = h;
    this.pieces = pieces;
    this.rand = rand;
    this.cells = new Uint8Array(w * h); // 0 for empty, otherwise a piece's id + 1; row 0 is the top
    this.placed = 0; this.lines = 0;
    this.piece = this.draw();
    this.next = this.draw();
    this.enter();
  }
  draw() { return this.pieces[Math.floor(this.rand() * this.pieces.length)]; }

  // Puts the current piece at the top of the well. `at` is where it is: k
  // quarter turns round, left edge in column x, top edge in row y.
  enter() {
    const turn = this.piece.turns[0];
    this.at = { k: 0, x: (this.w - turn.w) >> 1, y: 0 };
    this.over = this.hits(turn, this.at.x, 0);
  }
  hits(turn, x, y) {
    if (x < 0 || x + turn.w > this.w || y + turn.h > this.h) return true;
    return turn.cells.some(([dx, dy]) => this.cells[(y + dy) * this.w + x + dx]);
  }

  // Makes one move: 'turn', 'left', 'right' or 'drop'. Returns null while the
  // piece is still falling. Once it is fixed, returns the row it landed in,
  // the rows it completed, and the cells as they were with those rows still
  // in place.
  act(move) {
    const { at, piece } = this;
    if (move === 'drop') {
      while (!this.hits(piece.turns[at.k], at.x, at.y + 1)) at.y++;
      return this.fix();
    }
    const to = nudge(piece, this.w, at.k, at.x, move);
    if (this.hits(piece.turns[to.k], to.x, at.y)) throw new Error(`the piece cannot ${move === 'turn' ? 'turn' : `move ${move}`} there`);
    at.k = to.k; at.x = to.x;
    if (this.hits(piece.turns[at.k], at.x, at.y + 1)) return this.fix();
    at.y++;
    return null;
  }
  fix() {
    const { w, cells } = this, { k, x, y } = this.at, turn = this.piece.turns[k];
    for (const [dx, dy] of turn.cells) cells[(y + dy) * w + x + dx] = this.piece.id + 1;
    const rows = [];
    for (let r = y; r < y + turn.h; r++) if (cells.subarray(r * w, r * w + w).every(v => v)) rows.push(r);
    const before = rows.length ? cells.slice() : null;
    for (const r of rows) { cells.copyWithin(w, 0, r * w); cells.fill(0, 0, w); }
    this.placed++;
    this.lines += rows.length;
    this.piece = this.next;
    this.next = this.draw();
    this.enter();
    return { k, x, y, rows, before };
  }
}

// A seeded game with one of the piece sets.
export function deal(set, seed, w = 10, h = 20) {
  return new Game(w, h, made[set] ||= pieceSet(SETS[set]), rng(seed));
}
