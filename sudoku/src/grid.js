// Grid geometry, candidate bitmasks, naming, and a plain backtracking counter.
// Cells are 0..80, row-major. Candidates are 9-bit masks: bit d-1 is digit d.

export const UNITS = []; // 0-8 rows, 9-17 columns, 18-26 boxes
for (let r = 0; r < 9; r++) UNITS.push(Array.from({ length: 9 }, (_, c) => r * 9 + c));
for (let c = 0; c < 9; c++) UNITS.push(Array.from({ length: 9 }, (_, r) => r * 9 + c));
for (let b = 0; b < 9; b++) {
  const r0 = 3 * Math.floor(b / 3), c0 = 3 * (b % 3);
  UNITS.push(Array.from({ length: 9 }, (_, k) => (r0 + Math.floor(k / 3)) * 9 + c0 + (k % 3)));
}

export const row = i => Math.floor(i / 9);
export const col = i => i % 9;
export const box = i => 3 * Math.floor(row(i) / 3) + Math.floor(col(i) / 3);
export const UNITS_OF = Array.from({ length: 81 }, (_, i) => [row(i), 9 + col(i), 18 + box(i)]);
export const PEERS = UNITS_OF.map((us, i) => [...new Set(us.flatMap(u => UNITS[u]))].filter(j => j !== i));
const SEES = PEERS.map(p => new Set(p));
export const sees = (a, b) => SEES[a].has(b);

export const ALL = 511;
export const bit = d => 1 << (d - 1);
export const pop = m => { let n = 0; for (; m; m &= m - 1) n++; return n; };
export const digits = m => { const out = []; for (let d = 1; d <= 9; d++) if (m & bit(d)) out.push(d); return out; };

export const COLS = 'ABCDEFGHI';
export const name = i => COLS[col(i)] + (row(i) + 1);
const BOXES = ['top-left', 'top-middle', 'top-right', 'middle-left', 'centre', 'middle-right', 'bottom-left', 'bottom-middle', 'bottom-right'];
export const unitName = u => (u < 9 ? `row ${u + 1}` : u < 18 ? `column ${COLS[u - 9]}` : `the ${BOXES[u - 18]} box`);
export const unitRect = u => (
  u < 9 ? { x: 0, y: u, w: 9, h: 1 }
    : u < 18 ? { x: u - 9, y: 0, w: 1, h: 9 }
      : { x: 3 * ((u - 18) % 3), y: 3 * Math.floor((u - 18) / 3), w: 3, h: 3 });

// Pencil marks implied by the digits alone.
export function candidates(cells) {
  const cand = new Uint16Array(81);
  for (let i = 0; i < 81; i++) {
    if (cells[i]) continue;
    let m = ALL;
    for (const p of PEERS[i]) if (cells[p]) m &= ~bit(cells[p]);
    cand[i] = m;
  }
  return cand;
}

// Counts completions of a grid by backtracking, stopping at `limit`. The
// generator uses it to make grids and prove a puzzle has exactly one answer;
// the solver only reaches for it when every reasoning technique has failed.
// Pass `rand` to try digits in random order.
export function solutions(cells, limit = 2, rand) {
  const g = Uint8Array.from(cells);
  const used = new Uint16Array(27);
  for (let i = 0; i < 81; i++) {
    if (!g[i]) continue;
    for (const u of UNITS_OF[i]) {
      if (used[u] & bit(g[i])) return { count: 0, grid: null };
      used[u] |= bit(g[i]);
    }
  }
  let count = 0, grid = null;
  const rec = () => {
    let best = -1, bm = 0, bn = 10;
    for (let i = 0; i < 81 && bn > 1; i++) {
      if (g[i]) continue;
      const [r, c, b] = UNITS_OF[i];
      const m = ALL & ~(used[r] | used[c] | used[b]);
      const n = pop(m);
      if (n < bn) { best = i; bm = m; bn = n; }
    }
    if (best < 0) { count++; grid ??= g.slice(); return; }
    const ds = digits(bm);
    if (rand) for (let i = ds.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [ds[i], ds[j]] = [ds[j], ds[i]];
    }
    const [r, c, b] = UNITS_OF[best];
    for (const d of ds) {
      const k = bit(d);
      g[best] = d; used[r] |= k; used[c] |= k; used[b] |= k;
      rec();
      g[best] = 0; used[r] &= ~k; used[c] &= ~k; used[b] &= ~k;
      if (count >= limit) return;
    }
  };
  rec();
  return { count, grid };
}
