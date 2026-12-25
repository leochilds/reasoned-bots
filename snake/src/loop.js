// up, right, down, left
export const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

// A closed loop that visits every cell once. Group the cells into 2×2 blocks,
// grow a random tree that joins the blocks, then walk clockwise around the
// tree. Needs an even width and height.
//   cells[i] is the i-th cell of the loop; order[cell] is its place in it.
export function makeLoop(w, h, rand) {
  const bw = w / 2, bh = h / 2, link = new Uint8Array(bw * bh); // bit d: joined to the block in direction d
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

  const n = w * h, cells = new Int32Array(n), order = new Int32Array(n);
  for (let i = 0, x = 0, y = 0; i < n; i++) {
    cells[i] = y * w + x;
    order[y * w + x] = i;
    // Corners of a block, clockwise from top left, are numbered like the
    // directions. From corner c, cross into the next block if the tree goes
    // that way; otherwise turn the corner.
    const corner = y & 1 ? (x & 1 ? 2 : 3) : x & 1;
    const d = (link[(y >> 1) * bw + (x >> 1)] >> corner) & 1 ? corner : (corner + 1) % 4;
    x += DX[d];
    y += DY[d];
  }
  return { cells, order };
}
