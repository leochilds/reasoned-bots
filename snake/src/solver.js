import { DIRS } from './game.js';

// The rule that keeps the snake alive: its body always lies along the loop in
// order, tail first. Then the stretch of loop from the head round to the tail
// is empty, and the head can jump forward to any cell of that stretch: the
// body is still in order afterwards, so the loop ahead is still open.
//
// Among such jumps the bot takes the fewest moves to the food. If the food is
// not on the open stretch (it sits in a gap the body skipped over), the head
// closes up behind the tail and waits for the tail to pull clear.
//
// Every jump leaves empty cells shut inside the body's stretch of loop, and
// food that lands there is slow to reach. Early on that is cheap; once the
// board is half full it costs more than the jumps save (the bench shows it),
// so from then on the bot keeps to the loop.
//
// Returns the move, why, the four options and the planned route.
export function think(game, loop, { shortcuts = true } = {}) {
  const { n, body, food, used } = game, { cells, order } = loop;
  const head = game.head, at = order[head];
  const pos = c => (order[c] - at + n) % n; // steps ahead of the head, along the loop
  const dt = pos(body[0]), df = pos(food), ahead = df < dt;
  const cuts = shortcuts && body.length * 2 < n;
  const limit = ahead ? df : Math.max(dt - 1, 1); // where on the loop the route ends

  // Fewest moves from each cell of the stretch to its end, only ever moving forward.
  const dist = new Int32Array(limit + 1), via = new Int32Array(limit + 1);
  for (let p = limit - 1; p >= 1; p--) {
    dist[p] = dist[p + 1] + 1;
    via[p] = p + 1;
    if (!cuts) continue;
    const c = cells[(at + p) % n];
    for (let d = 0; d < 4; d++) {
      const b = game.next(c, d), q = b < 0 ? 0 : pos(b);
      if (q > p && q <= limit && dist[q] + 1 < dist[p]) { dist[p] = dist[q] + 1; via[p] = q; }
    }
  }

  const facing = [0, 1, 2, 3].find(d => game.next(body[body.length - 2], d) === head);
  let pick = null;
  const options = [0, 1, 2, 3].map(dir => {
    const cell = game.next(head, dir);
    if (cell < 0) return { dir, state: 'wall' };
    const q = pos(cell);
    if (q <= limit && (cuts || q === 1)) {
      const o = { dir, cell, q, state: 'ok', moves: dist[q] + 1 };
      if (!pick || o.moves < pick.moves || (o.moves === pick.moves && (dir === facing || (pick.dir !== facing && q < pick.q)))) pick = o;
      return o;
    }
    if (used[cell]) return { dir, state: 'body' };
    return { dir, state: q <= limit ? (shortcuts ? 'late' : 'off') : ahead && q < dt ? 'past' : 'behind' };
  });

  const route = [];
  for (let p = pick.q; ; p = via[p]) { route.push(cells[(at + p) % n]); if (p === limit) break; }

  const kind = !ahead ? 'chase' : pick.cell === food ? 'eat' : pick.q > 1 ? 'cut' : 'loop';
  const st = { dir: pick.dir, kind, ahead, df, dt, q: pick.q, moves: pick.moves, options, route };
  st.text = explain(st, n);
  st.eq = ahead
    ? `By the loop: ${df} ${df === 1 ? 'move' : 'moves'} · by this route: ${pick.moves} · tail ${dt} steps ahead`
    : `Food ${df} steps round the loop · tail ${dt} ${dt === 1 ? 'step' : 'steps'} ahead`;
  return st;
}

function explain({ dir, kind, df, dt, q, moves, options }, n) {
  const way = DIRS[dir], skipped = `${q - 1} ${q === 2 ? 'step' : 'steps'}`;
  if (kind === 'eat') {
    return `The food is the next cell ${way}.` + (q > 1 ? ` Taking it skips ${skipped} of the loop, all empty.` : '');
  }
  if (kind === 'cut') {
    return `The food is ${df} steps ahead round the loop. Turning ${way} skips ${skipped} of it, and the route from here takes ${moves} moves. `
      + `The cut is safe: every cell it skips is empty, and I rejoin the loop still short of my tail, ${dt} steps ahead.`;
  }
  if (kind === 'chase') {
    const where = `The food is ${n - df} steps behind me on the loop, in a gap my body stretches across. I cannot turn back, so I go round. `;
    if (dt === 1) return where + 'My tail is the next cell of the loop, and I follow it as it moves on.';
    return where + (q > 1
      ? `Turning ${way} skips ${skipped} and closes up behind my tail.`
      : 'I follow the loop until my tail has pulled clear of the food.');
  }
  if (moves < df) return `The food is ${df} steps ahead round the loop. I stay on the loop for this step; a cut further on brings the route down to ${moves} moves.`;
  const no = [];
  for (const o of options) {
    const name = DIRS[o.dir][0].toUpperCase() + DIRS[o.dir].slice(1);
    if (o.state === 'behind') no.push(`${name} is empty, but it lies on the stretch of loop my body is spread along, and going there could box me in.`);
    if (o.state === 'past') no.push(`${name} would rejoin the loop beyond the food.`);
    if (o.state === 'late') no.push(`${name} would be a shortcut, but the board is over half full: the empty cells a shortcut strands now cost more moves than it saves.`);
    if (o.state === 'off') no.push(`${name} would be a shortcut, and shortcuts are switched off.`);
    if (o.state === 'ok' && o.dir !== dir) no.push(`${name} is safe but no quicker.`);
  }
  return `The food is ${df} ${df === 1 ? 'step' : 'steps'} ahead round the loop, and no turn here gets there sooner. ` + no.join(' ');
}

// What the bot knows about the position, for the panel and the bench.
export function read(game, loop) {
  const { n, body } = game, at = loop.order[game.head];
  const pos = c => (loop.order[c] - at + n) % n;
  const open = pos(body[0]) - 1; // empty cells on the loop between head and tail
  let ordered = true;
  for (let i = 1, last = -1; i < body.length; i++) {
    const p = (pos(body[i]) - pos(body[0]) + n) % n; // steps past the tail
    if (p <= last) ordered = false;
    last = p;
  }
  return { length: body.length, open, gaps: n - body.length - open, toFood: pos(game.food), ordered };
}
