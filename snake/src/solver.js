import { DIRS } from './game.js';
import { DX, DY, corner, trace } from './loop.js';

// The loop is a walk around a tree of 2×2 blocks (see loop.js), and a snake
// that follows it can never crash. Wherever its body lies, the snake has
// fixed part of that tree: a join where it crossed between two blocks, and no
// join where it turned a corner instead. The rest of the tree is free, so the
// bot regrows it whenever that brings the food closer.
//
// At each cell there are two ways on: cross into the next block, or turn the
// corner. A choice is safe if the joins the body fixes, with the new one, can
// still be grown into a tree: no ring of joins, and no block cut off. Then a
// loop through every cell still exists with the body lying along it.
//
// mind is what the bot carries between moves: the loop it is following, how
// long it has been after the current food, and how close it has come. It
// leaves the loop only for a cell nearer the food; and once it has spent as
// many moves on one food as the board has cells, only for a cell nearer than
// any it has stood on, so it cannot wander for ever.
//
// Returns the move, why, the four options and the planned route.
export function think(game, mind, { shortcuts = true } = {}) {
  const { w, h, n, body, used, food } = game, bw = w / 2, bh = h / 2, nb = bw * bh;
  const head = game.head, old = mind.loop;
  if (mind.food !== food) { mind.food = food; mind.best = Infinity; mind.since = 0; }
  mind.since++;
  const block = c => (Math.floor(c / w) >> 1) * bw + ((c % w) >> 1);
  const cornerOf = c => corner(c % w, Math.floor(c / w));
  const beside = (b, d) => {
    const x = b % bw + DX[d], y = Math.floor(b / bw) + DY[d];
    return x < 0 || y < 0 || x >= bw || y >= bh ? -1 : y * bw + x;
  };

  // The step from cell c to cell `to` fixes one join, present or absent.
  const note = (fix, c, to) => {
    const k = cornerOf(c), b = block(c), o = beside(b, k);
    if (o < 0) return;
    const set = game.next(c, k) === to ? fix.must : fix.never;
    set[b] |= 1 << k;
    set[o] |= 1 << ((k + 2) % 4);
  };
  // What the body fixes, from its i-th cell on.
  const fixed = i => {
    const fix = { must: new Uint8Array(nb), never: new Uint8Array(nb) };
    for (; i < body.length - 1; i++) note(fix, body[i], body[i + 1]);
    return fix;
  };
  // Grows a tree that has every `must` join and no `never` join, keeping what
  // it can of the old tree. Says why if there is none.
  const grow = ({ must, never }) => {
    const root = Int32Array.from({ length: nb }, (_, i) => i), link = new Uint8Array(nb);
    const find = b => { while (root[b] !== b) b = root[b] = root[root[b]]; return b; };
    let joins = 0;
    const join = (b, d) => {
      const o = beside(b, d), rb = find(b), ro = find(o);
      if (rb === ro) return false;
      root[rb] = ro;
      link[b] |= 1 << d;
      link[o] |= 1 << ((d + 2) % 4);
      joins++;
      return true;
    };
    for (let b = 0; b < nb; b++) for (let d = 1; d < 3; d++) if ((must[b] >> d) & 1 && !join(b, d)) return 'ring';
    for (const keep of [old.link, null]) {
      for (let b = 0; b < nb; b++) for (let d = 1; d < 3; d++) {
        if (beside(b, d) >= 0 && !((never[b] >> d) & 1) && (!keep || (keep[b] >> d) & 1)) join(b, d);
      }
    }
    return joins === nb - 1 ? link : 'split';
  };

  // Moves to the food from every empty cell, by crossing and turning only,
  // around the body as it lies now.
  const now = fixed(0), group = Int32Array.from({ length: nb }, (_, i) => i);
  const find = b => { while (group[b] !== b) b = group[b] = group[group[b]]; return b; };
  for (let b = 0; b < nb; b++) for (let d = 1; d < 3; d++) if ((now.must[b] >> d) & 1) group[find(b)] = find(beside(b, d));
  const ways = c => {
    const k = cornerOf(c), b = block(c), o = beside(b, k), out = [];
    const joined = (now.must[b] >> k) & 1;
    if (o >= 0 && !((now.never[b] >> k) & 1) && (joined || find(b) !== find(o))) out.push(game.next(c, k));
    if (!joined) out.push(game.next(c, (k + 1) % 4));
    return out;
  };
  const from = Array.from({ length: n }, () => []);
  for (let c = 0; c < n; c++) if (!used[c] || c === head) for (const to of ways(c)) if (!used[to]) from[to].push(c);
  const far = new Float64Array(n).fill(Infinity), queue = [food];
  far[food] = 0;
  for (let i = 0; i < queue.length; i++) for (const c of from[queue[i]]) if (far[c] === Infinity) { far[c] = far[queue[i]] + 1; queue.push(c); }

  const k = cornerOf(head), at = old.order[head], onLoop = old.cells[(at + 1) % n];
  const options = [0, 1, 2, 3].map(dir => {
    const cell = game.next(head, dir);
    if (cell < 0) return { dir, state: 'wall' };
    if (used[cell] && cell !== body[0]) return { dir, state: 'body' };
    if (dir !== k && dir !== (k + 1) % 4) return { dir, state: 'lane' };
    const fix = fixed(cell === food ? 0 : 1); // the tail moves on unless the snake eats
    note(fix, head, cell);
    const link = grow(fix);
    if (typeof link === 'string') return { dir, state: link };
    return { dir, cell, state: 'ok', link, far: far[cell], cross: dir === k };
  });
  const stay = options.find(o => o.cell === onLoop), other = options.find(o => o.state === 'ok' && o !== stay);
  const df = (old.order[food] - at + n) % n;
  const leave = shortcuts && other && other.far < stay.far && (mind.since <= n || other.far < mind.best);
  const pick = leave ? other : stay;
  if (leave) mind.loop = trace(w, h, pick.link);
  mind.best = Math.min(mind.best, pick.far);

  const route = [pick.cell];
  for (let c = pick.cell; far[c] > 0 && far[c] < Infinity;) {
    c = ways(c).find(to => far[to] === far[c] - 1);
    route.push(c);
  }
  const after = (mind.loop.order[food] - mind.loop.order[head] + n) % n;
  const kind = pick.cell === food ? 'eat' : leave ? 'cut' : 'loop';
  const st = { dir: pick.dir, kind, df, after, moves: pick.far + 1, cross: pick.cross, options, route, other };
  st.text = explain(st, shortcuts);
  st.eq = kind === 'cut'
    ? `Old loop: ${df} moves · new loop: ${after} · planned route: ${st.moves}`
    : `By the loop: ${df} ${df === 1 ? 'move' : 'moves'}` + (st.moves < df ? ` · planned route: ${st.moves}` : '');
  return st;
}

const WHY = {
  ring: 'would join blocks my body already links, closing the tree into a ring and splitting the loop in two',
  split: 'would wall off part of the board, which the loop could then never reach',
};

function explain({ dir, kind, df, after, moves, cross, options, other }, shortcuts) {
  const way = DIRS[dir], step = cross ? `crossing ${way} into the next block` : `turning ${way} inside this block`;
  if (kind === 'cut') {
    return `The food is ${df} steps ahead by the loop. By ${step} and regrowing the loop from there, it is ${after}`
      + (moves < after ? `, and I plan to cut that to ${moves}` : '')
      + '. This is safe: the blocks still join up as one tree, so a loop through every cell still runs from my head round to my tail.';
  }
  let text = kind === 'eat' ? `The food is the next cell ${way}, on the loop.` : `The food is ${df} steps ahead by the loop, and I follow it ${way}.`;
  for (const o of options) {
    const name = DIRS[o.dir][0].toUpperCase() + DIRS[o.dir].slice(1);
    if (WHY[o.state]) text += ` ${name} ${WHY[o.state]}.`;
  }
  if (kind === 'eat') return text;
  if (other && !shortcuts) text += ` ${DIRS[other.dir][0].toUpperCase() + DIRS[other.dir].slice(1)} would mean regrowing the loop, and shortcuts are switched off.`;
  else if (other && other.far === Infinity) text += ` ${DIRS[other.dir][0].toUpperCase() + DIRS[other.dir].slice(1)} is safe, but I can see no way through to the food from there.`;
  else if (other) text += ` ${DIRS[other.dir][0].toUpperCase() + DIRS[other.dir].slice(1)} is safe too, but no nearer the food.`;
  return text;
}

// What the bot knows about the position, for the panel and the bench.
export function read(game, loop) {
  const { n, body } = game, at = loop.order[game.head];
  const pos = c => (loop.order[c] - at + n) % n;
  let onLoop = true; // the body lies along the loop, cell after cell
  for (let i = 1; i < body.length; i++) if ((loop.order[body[i]] - loop.order[body[i - 1]] + n) % n !== 1) onLoop = false;
  return { length: body.length, toFood: pos(game.food), toTail: pos(body[0]), onLoop };
}
