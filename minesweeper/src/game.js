// Board model. Holds the truth (mine positions); the solver never sees it,
// only the player's view returned by view().

export const HIDDEN = -1, FLAG = -2;

export const LEVELS = {
  beginner: { w: 9, h: 9, mines: 10 },
  intermediate: { w: 16, h: 16, mines: 40 },
  expert: { w: 30, h: 16, mines: 99 },
};

const nbCache = new Map();
export function neighbours(w, h) {
  const key = w + 'x' + h;
  if (nbCache.has(key)) return nbCache.get(key);
  const out = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) n.push(ny * w + nx);
    }
    out.push(n);
  }
  nbCache.set(key, out);
  return out;
}

// mulberry32: small, fast, seedable, so every game can be replayed exactly.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Game {
  constructor({ w, h, mines }, seed) {
    Object.assign(this, { w, h, mines, seed });
    this.n = w * h;
    this.nb = neighbours(w, h);
    this.mine = null; // placed on first reveal so the first click opens a region
    this.cells = new Int8Array(this.n).fill(HIDDEN);
    this.left = this.n - mines; // safe cells still hidden
    this.over = false;
    this.won = false;
    this.fatal = -1;
  }

  place(first) {
    const rand = rng(this.seed);
    const banned = new Set([first, ...this.nb[first]]);
    const pool = [];
    for (let i = 0; i < this.n; i++) if (!banned.has(i)) pool.push(i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.mine = new Uint8Array(this.n);
    for (let k = 0; k < this.mines; k++) this.mine[pool[k]] = 1;
  }

  count(i) {
    let c = 0;
    for (const j of this.nb[i]) c += this.mine[j];
    return c;
  }

  // Returns the cells opened, each with its flood-fill depth (for a ripple).
  reveal(i) {
    if (this.over || this.cells[i] !== HIDDEN) return { opened: [], hit: false };
    if (!this.mine) this.place(i);
    if (this.mine[i]) {
      this.over = true;
      this.fatal = i;
      return { opened: [], hit: true };
    }
    const opened = [];
    const q = [[i, 0]];
    this.cells[i] = this.count(i);
    while (q.length) {
      const [c, d] = q.shift();
      opened.push({ i: c, d });
      this.left--;
      if (this.cells[c] !== 0) continue;
      for (const j of this.nb[c]) {
        if (this.cells[j] !== HIDDEN) continue;
        this.cells[j] = this.count(j);
        q.push([j, d + 1]);
      }
    }
    if (this.left === 0) { this.over = true; this.won = true; }
    return { opened, hit: false };
  }

  flag(i) {
    if (this.cells[i] === HIDDEN) this.cells[i] = FLAG;
  }

  flags() {
    let f = 0;
    for (const c of this.cells) if (c === FLAG) f++;
    return f;
  }

  view() {
    return { w: this.w, h: this.h, mines: this.mines, cells: this.cells };
  }
}
