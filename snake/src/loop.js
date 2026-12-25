// up, right, down, left
export const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

// The loop is a clockwise walk around a tree that joins 2×2 blocks of cells,
// so the board needs an even width and height. link[b] has bit d set when
// block b is joined to the block in direction d.

// Which corner of its block a cell is: clockwise from top left, numbered like
// the directions. From corner k the walk crosses into the next block in
// direction k if the tree joins them, and otherwise turns the corner.
export const corner = (x, y) => (y & 1 ? (x & 1 ? 2 : 3) : x & 1);

// Walks around the tree. cells[i] is the i-th cell of the loop; order[cell]
// is its place in it.
export function trace(w, h, link) {
  const n = w * h, cells = new Int32Array(n), order = new Int32Array(n);
  for (let i = 0, x = 0, y = 0; i < n; i++) {
    cells[i] = y * w + x;
    order[y * w + x] = i;
    const k = corner(x, y), d = (link[(y >> 1) * (w / 2) + (x >> 1)] >> k) & 1 ? k : (k + 1) % 4;
    x += DX[d];
    y += DY[d];
  }
  return { cells, order, link };
}

// A loop around a random tree.
export function makeLoop(w, h, rand) {
  const bw = w / 2, bh = h / 2, link = new Uint8Array(bw * bh);
  const seen = new Uint8Array(bw * bh), stack = [Math.floor(rand() * bw * bh)];
  seen[stack[0]] = 1;
  while (stack.length) {
    const b = stack[stack.length - 1], x = b % bw, y = (b - x) / bw, open = [];
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d], ny = y + DY[d];
      if (nx >= 0 && ny >= 0 && nx < bw && ny < bh && !seen[ny * bw + nx]) open.push(d);
    }
    if (!open.length) { stack.pop(); continue; }
    const d = open[Math.floor(rand() * open.length)], to = (y + DY[d]) * bw + x + DX[d];
    link[b] |= 1 << d;
    link[to] |= 1 << ((d + 2) % 4);
    seen[to] = 1;
    stack.push(to);
  }
  return trace(w, h, link);
}
