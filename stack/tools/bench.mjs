// Plays seeded games headlessly, each until the well tops out or a number of
// pieces has been placed. Fails if the solver's packed drop ever disagrees
// with the game's own, a full row is left standing, the cells do not add up,
// or the bot gives up while a place remains. Reports rows cleared, with the
// next piece in view and without.
//   node stack/tools/bench.mjs [games=20] [pieces=5000] [set=fours] [height=20]
import { deal, SETS } from '../src/game.js';
import { think, read } from '../src/solver.js';

const games = +process.argv[2] || 20, cap = +process.argv[3] || 5000, set = process.argv[4] || 'fours', h = +process.argv[5] || 20;
if (!SETS[set]) throw new Error(`no such set: ${set}`);

function play(ahead) {
  let lines = 0, pieces = 0, lost = 0, holes = 0, ms = 0;
  for (let s = 1; s <= games; s++) {
    const seed = s * 7919, game = deal(set, seed, 10, h);
    let size = 0;
    const t0 = performance.now();
    while (!game.over && game.placed < cap) {
      const st = think(game, { ahead });
      if (!st) throw new Error(`seed ${seed}: no place found for piece ${game.placed + 1}, but one exists`);
      if (game.rest(st.turn, st.x) !== st.y) throw new Error(`seed ${seed}: piece ${game.placed + 1} lands in row ${game.rest(st.turn, st.x)}, the solver said ${st.y}`);
      size += game.piece.size;
      const res = game.place(st.k, st.x);
      if (res.rows.length !== st.own.lines) throw new Error(`seed ${seed}: piece ${game.placed} cleared ${res.rows.length} rows, the solver said ${st.own.lines}`);
      let filled = 0;
      for (let r = 0; r < h; r++) {
        const n = game.cells.subarray(r * 10, r * 10 + 10).reduce((a, v) => a + !!v, 0);
        if (n === 10) throw new Error(`seed ${seed}: a full row left standing after piece ${game.placed}`);
        filled += n;
      }
      if (filled !== size - 10 * game.lines) throw new Error(`seed ${seed}: cells do not add up after piece ${game.placed}`);
      if (game.placed % 16 === 0) holes += read(game).holes;
    }
    if (game.over && think(game, { ahead })) throw new Error(`seed ${seed}: game over with a place left`);
    ms += performance.now() - t0;
    lines += game.lines; pieces += game.placed; lost += game.over;
  }
  return { lines: Math.round(lines / games), pieces: Math.round(pieces / games), lost, holes: holes / (pieces / 16), perMove: ms / pieces };
}

console.log(`${set}, well 10×${h}, ${games} games of up to ${cap} pieces`);
for (const [name, ahead] of [['next piece in view', true], ['this piece only   ', false]]) {
  const r = play(ahead);
  console.log(`${name}: avg ${r.lines} rows from ${r.pieces} pieces, ${r.lost} of ${games} topped out, ${r.holes.toFixed(1)} holes on average, ${r.perMove.toFixed(3)} ms a piece`);
}
