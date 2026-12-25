// Plays seeded games headlessly until the snake fills the board. Fails if the
// loop misses a cell, the snake ever crashes, or its body stops lying along
// the loop cell after cell. Reports moves taken, with and without shortcuts.
//   node snake/tools/bench.mjs [games=50] [width=14] [height=10]
import { deal } from '../src/game.js';
import { think, read } from '../src/solver.js';

const games = +process.argv[2] || 50, w = +process.argv[3] || 14, h = +process.argv[4] || 10;

function checkLoop({ cells, order }, seed) {
  const n = w * h;
  for (let i = 0; i < n; i++) {
    const a = cells[i], b = cells[(i + 1) % n];
    if (order[a] !== i) throw new Error(`seed ${seed}: the loop visits a cell twice`);
    if (Math.abs(a % w - b % w) + Math.abs(Math.floor(a / w) - Math.floor(b / w)) !== 1) throw new Error(`seed ${seed}: loop steps ${i} and ${i + 1} are not neighbours`);
  }
}

function play(shortcuts) {
  let moves = 0, worst = 0, ms = 0;
  for (let s = 1; s <= games; s++) {
    const seed = s * 7919, { game, loop } = deal(w, h, seed), mind = { loop };
    checkLoop(loop, seed);
    const t0 = performance.now();
    while (!game.won) {
      const was = mind.loop, st = think(game, mind, { shortcuts });
      if (mind.loop !== was) checkLoop(mind.loop, seed);
      game.step(st.dir);
      if (game.dead) throw new Error(`seed ${seed}: crashed on move ${game.moves + 1}`);
      if (!read(game, mind.loop).onLoop) throw new Error(`seed ${seed}: body off the loop after move ${game.moves}`);
      if (game.moves > w * h * w * h) throw new Error(`seed ${seed}: not finishing`);
    }
    ms += performance.now() - t0;
    moves += game.moves;
    worst = Math.max(worst, game.moves);
  }
  return { avg: Math.round(moves / games), worst, perMove: ms / moves };
}

const cut = play(true), plain = play(false);
console.log(`${w}×${h}, ${games} games, every board filled`);
console.log(`with shortcuts: avg ${cut.avg} moves, worst ${cut.worst}, ${cut.perMove.toFixed(3)} ms a move`);
console.log(`loop only:      avg ${plain.avg} moves, worst ${plain.worst}`);
console.log(`shortcuts save ${(100 - 100 * cut.avg / plain.avg).toFixed(0)}% of the moves`);
