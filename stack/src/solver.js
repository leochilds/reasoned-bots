// The bot. A piece falls a row with every turn or step, so first the bot
// works out which columns and ways up it can still get the piece to before
// the stack is in the way. It judges the stack each of those places would
// leave by four things a player watches:
//   - rows completed, which are the point of the game
//   - holes: empty cells with a block above them, which cannot be filled
//     until the rows over them are cleared
//   - steps: how much the top of the stack rises and falls from one column to
//     the next. A level top takes any piece, a jagged one takes few
//   - height: the columns' heights added up. A low stack has time to recover
// With the next piece in view it goes one further: for each place it finds
// the best place the next piece could then take, and judges the stack after
// both. think() returns the place with the best outlook, the moves that take
// the piece there, every place ranked, and a plain-English account of the
// choice.
//
// The search works on a packed copy of the well, one row to a number and one
// bit to a cell, so that a row is tested or a hole counted in one step.

import { nudge } from './game.js';

// The weights are Lee Yiyuan's, found by a genetic search for this kind of player.
export const WEIGHTS = { lines: 0.760666, holes: -0.35663, steps: -0.184483, height: -0.510066 };

const ONES = new Uint8Array(65536); // how many bits are set
for (let i = 1; i < 65536; i++) ONES[i] = ONES[i >> 1] + (i & 1);

let holes, steps, height, tallest; // what the last measure() found
function measure(rows, w, h, tops) {
  let seen = 0;
  holes = height = tallest = 0;
  tops.fill(0);
  for (let y = 0; y < h; y++) {
    const r = rows[y];
    if (!r && !seen) continue;
    holes += ONES[seen & ~r];
    let fresh = r & ~seen;
    if (!fresh) continue;
    tallest ||= h - y;
    for (let x = 0; fresh; x++, fresh >>= 1) if (fresh & 1) { tops[x] = h - y; height += h - y; }
    seen |= r;
  }
  steps = 0;
  for (let x = 1; x < w; x++) steps += Math.abs(tops[x] - tops[x - 1]);
}
const worth = lines => WEIGHTS.lines * lines + WEIGHTS.holes * holes + WEIGHTS.steps * steps + WEIGHTS.height * height;

const hits = (rows, h, turn, x, y) => {
  if (y + turn.h > h) return true;
  for (let dy = 0; dy < turn.h; dy++) if (rows[y + dy] & turn.rows[dy] << x) return true;
  return false;
};

// Every place the piece can be got to: it enters at the top, each turn or
// step costs it a row of height, and once lined up it is dropped. Places are
// found fewest moves first. Each has `from` and `move`, which lead back to
// the start.
const STEPS = ['left', 'right'], MOVES = ['turn', 'left', 'right'];
function reach(rows, w, h, piece) {
  const first = piece.turns[0], x0 = (w - first.w) >> 1;
  if (hits(rows, h, first, x0, 0)) return [];
  const seen = new Uint8Array(piece.turns.length * w), list = [{ k: 0, x: x0, y: 0, turn: first, from: null, move: null, fixed: false }];
  seen[x0] = 1;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (!s.fixed) for (const move of piece.turns.length > 1 ? MOVES : STEPS) {
      const { k, x } = nudge(piece, w, s.k, s.x, move), turn = piece.turns[k];
      if (x < 0 || x + turn.w > w || seen[k * w + x] || hits(rows, h, turn, x, s.y)) continue;
      seen[k * w + x] = 1;
      const fixed = hits(rows, h, turn, x, s.y + 1); // it lands as it arrives
      list.push({ k, x, y: fixed ? s.y : s.y + 1, turn, from: s, move, fixed });
    }
  }
  for (const s of list) { // drop it from where it has got to
    s.top = s.y;
    while (!hits(rows, h, s.turn, s.x, s.y + 1)) s.y++;
  }
  return list;
}
function path(c) {
  const moves = c.fixed ? [] : ['drop'];
  for (let s = c; s.from; s = s.from) moves.unshift(s.move);
  return moves;
}

// Writes `from` with the piece added and full rows removed into `to`. Returns the rows removed.
function lay(from, to, h, full, turn, x, y) {
  let lines = 0, t = h - 1;
  for (let f = h - 1; f >= 0; f--) {
    const dy = f - y, r = dy >= 0 && dy < turn.h ? from[f] | turn.rows[dy] << x : from[f];
    if (r === full) lines++; else to[t--] = r;
  }
  while (t >= 0) to[t--] = 0;
  return lines;
}
function pack({ w, h, cells }) {
  const rows = new Uint16Array(h);
  for (let i = 0; i < w * h; i++) if (cells[i]) rows[Math.floor(i / w)] |= 1 << i % w;
  return rows;
}

// What a player would notice about the stack.
export function read(game) {
  measure(pack(game), game.w, game.h, new Int8Array(game.w));
  return { holes, steps, height, tallest };
}

// ---- the decision ------------------------------------------------------
const many = (n, word) => `${n === 1 ? 'a' : n} ${word}${n === 1 ? '' : 's'}`;
const TURNED = ['as it came', 'after a quarter turn', 'after a half turn', 'after three quarter turns'];
export const where = ({ turn, x }) => (turn.w === 1 ? `column ${x + 1}` : `columns ${x + 1} to ${x + turn.w}`);
const how = (piece, c) => (piece.turns.length === 1 ? '' : `, ${TURNED[c.k]}`);

// Why a beats b, by whichever of the four things counts most between them.
function edge(a, b) {
  const gap = { lines: 'would complete fewer rows', holes: 'would leave more holes', steps: 'would leave the top more jagged', height: 'would leave the stack higher' };
  let top = null, most = 1e-9;
  for (const f in gap) {
    const d = WEIGHTS[f] * (a.end[f] - b.end[f]);
    if (d > most) { most = d; top = f; }
  }
  return top && gap[top];
}

export function think(game, { ahead = true } = {}) {
  const { w, h, piece, next } = game, full = (1 << w) - 1;
  const base = pack(game), r1 = new Uint16Array(h), r2 = new Uint16Array(h), tops = new Int8Array(w);
  measure(base, w, h, tops);
  const before = { holes, steps, height, tallest };
  const ranked = [];
  let weighed = 0;

  for (const c of reach(base, w, h, piece)) {
    const lines = lay(base, r1, h, full, c.turn, c.x, c.y);
    measure(r1, w, h, tops);
    weighed++;
    // own: the stack once this piece is down. end: the stack the score is for.
    c.own = c.end = { lines, holes, steps, height, tallest };
    c.alone = c.score = worth(lines);
    c.then = null;
    if (ahead) {
      let best = -Infinity;
      for (const n of reach(r1, w, h, next)) {
        const lines2 = lay(r1, r2, h, full, n.turn, n.x, n.y);
        measure(r2, w, h, tops);
        weighed++;
        const s = worth(lines + lines2);
        if (s <= best) continue;
        best = s;
        c.then = n;
        n.lines = lines2;
        c.end = { lines: lines + lines2, holes, steps, height, tallest };
      }
      c.score = c.then ? best : c.alone - 1000; // no room for the next piece to enter: a last resort
    }
    ranked.push(c);
  }
  if (!ranked.length) return null;
  ranked.sort((a, b) => b.score - a.score || b.alone - a.alone);

  const c = ranked[0], second = ranked[1];
  const greedy = ranked.reduce((a, b) => (b.alone > a.alone ? b : a));
  const swayed = ahead && greedy.alone > c.alone;
  const dug = c.own.holes - before.holes;
  const kind = c.own.lines ? 'clear' : swayed ? 'setup' : dug > 0 ? 'hole' : 'fit';

  // Say what the place does, in terms a player would use.
  let text = `The piece goes in ${where(c)}${how(piece, c)}.`;
  if (c.own.lines) text += ` It completes ${many(c.own.lines, 'row')}${dug > 0 ? `, though it leaves ${many(dug, 'new hole')}` : dug < 0 ? ` and opens up ${many(-dug, 'hole')}` : ''}.`;
  else if (dug > 0) text += ` It covers ${many(dug, 'empty cell')}, which cannot be filled until the rows above ${dug === 1 ? 'it' : 'them'} are cleared. Every other place is worse.`;
  else text += ' It covers no empty cell.';
  const rough = c.own.steps - before.steps;
  if (!c.own.lines && rough) text += ` The top of the stack is ${rough < 0 ? 'more level' : 'more jagged'} for it.`;
  if (c.then) text += ` The next piece can then go in ${where(c.then)}${c.then.lines ? `, completing ${many(c.then.lines, 'row')}` : ''}.`;
  else if (ahead) text += ' Nothing it can reach leaves room for the next piece to enter.';
  if (swayed) text += ` Taken alone, the place in ${where(greedy)} looks better, but it leaves the next piece a worse one.`;
  else if (!second) text += ' It is the only place the piece can reach.';
  else {
    const why = second.score < c.score - 1e-9 && edge(c, second);
    text += ` The runner-up, ${where(second)}${how(piece, second)}, ${why ? `${why}${c.then && second.then ? ' once the next piece is down' : ''}` : 'would do just as well'}.`;
  }

  return {
    k: c.k, x: c.x, y: c.y, turn: c.turn, path: path(c), kind, text, ranked, weighed, before, own: c.own, then: c.then,
    eq: `holes ${before.holes} → ${c.own.holes}  ·  steps ${before.steps} → ${c.own.steps}  ·  tallest ${before.tallest} → ${c.own.tallest}`,
  };
}
