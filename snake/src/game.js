import { rng } from '../../shared/rng.js';
import { DX, DY, makeLoop } from './loop.js';

export const DIRS = ['up', 'right', 'down', 'left'];

export class Game {
  // start: the snake's first cells, tail first
  constructor(w, h, rand, start) {
    this.w = w; this.h = h; this.n = w * h;
    this.rand = rand;
    this.body = [...start]; // tail first, head last
    this.used = new Uint8Array(this.n);
    for (const c of start) this.used[c] = 1;
    this.moves = 0; this.eaten = 0; this.dead = false;
    this.spawn();
  }
  get head() { return this.body[this.body.length - 1]; }
  get won() { return this.body.length === this.n; }

  // The cell next to c in direction d, or -1 at a wall.
  next(c, d) {
    const x = c % this.w + DX[d], y = Math.floor(c / this.w) + DY[d];
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : y * this.w + x;
  }
  spawn() {
    let k = Math.floor(this.rand() * (this.n - this.body.length));
    this.food = -1;
    for (let c = 0; c < this.n; c++) if (!this.used[c] && k-- === 0) { this.food = c; return; }
  }
  // Moves the head one cell. The tail moves up unless the head ate, so the
  // head may step into the cell the tail is leaving.
  step(d) {
    const to = this.next(this.head, d), ate = to === this.food;
    let left = -1;
    if (!ate) { left = this.body.shift(); this.used[left] = 0; }
    if (to < 0 || this.used[to]) { this.dead = true; return { ate: false, left }; }
    this.body.push(to);
    this.used[to] = 1;
    this.moves++;
    if (ate) { this.eaten++; this.spawn(); }
    return { ate, left };
  }
}

// A seeded game: the loop, and a three-cell snake lying along it.
export function deal(w, h, seed) {
  const rand = rng(seed), loop = makeLoop(w, h, rand), at = Math.floor(rand() * w * h);
  return { loop, game: new Game(w, h, rand, [0, 1, 2].map(i => loop.cells[(at + i) % (w * h)])) };
}
