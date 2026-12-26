// The pieces: every shape made of n squares joined edge to edge. Turning a
// shape does not make a new piece. Flipping it over does, because a piece on
// the board can be turned but not flipped. That gives 1, 1, 2, 7 and 18
// pieces of one to five squares.

const tidy = cells => {
  const x0 = Math.min(...cells.map(c => c[0])), y0 = Math.min(...cells.map(c => c[1]));
  return cells.map(([x, y]) => [x - x0, y - y0]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
};
const key = cells => cells.map(c => c.join()).join(' ');
const quarter = cells => tidy(cells.map(([x, y]) => [-y, x])); // a quarter turn clockwise; y runs down

// A shape and its quarter turns, until they come back round to the start.
function turnsOf(cells) {
  const out = [tidy(cells)];
  for (;;) {
    const t = quarter(out[out.length - 1]);
    if (key(t) === key(out[0])) return out;
    out.push(t);
  }
}
const nameOf = cells => turnsOf(cells).map(key).sort()[0]; // the same for every turn of a shape

// Grows every shape of n squares from the shapes of n - 1 by adding one square.
function shapes(n) {
  let found = new Map([['0,0', [[0, 0]]]]);
  for (let size = 1; size < n; size++) {
    const grown = new Map();
    for (const cells of found.values()) for (const [x, y] of cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (cells.some(c => c[0] === x + dx && c[1] === y + dy)) continue;
      const bigger = [...cells, [x + dx, y + dy]];
      grown.set(nameOf(bigger), bigger);
    }
    found = grown;
  }
  return [...found.keys()].sort().map(k => found.get(k));
}

// One way up for a piece: its cells, its size, how far down each of its
// columns reaches, and each of its rows as bits.
function turn(cells) {
  const w = Math.max(...cells.map(c => c[0])) + 1, h = Math.max(...cells.map(c => c[1])) + 1;
  const under = new Array(w).fill(0), rows = new Array(h).fill(0);
  for (const [x, y] of cells) { under[x] = Math.max(under[x], y + 1); rows[y] |= 1 << x; }
  return { cells, w, h, under, rows };
}

// The pieces of the given sizes. Each is dealt lying flat (turns[0]), and
// turns[k] is that after k quarter turns clockwise.
export function pieceSet(sizes) {
  return sizes.flatMap(shapes).map((cells, id) => {
    const all = turnsOf(cells).map(turn);
    const flat = all.reduce((a, b) => (b.w > a.w ? b : a));
    return { id, size: cells.length, turns: turnsOf(flat.cells).map(turn) };
  });
}
