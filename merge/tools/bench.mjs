// Plays seeded games headlessly. Fails if the search's packed slide ever
// disagrees with the game's own, or if the bot picks a move that cannot be
// made. Reports how often it reaches 2048, how far it gets, and how long it
// takes to decide.
//   node merge/tools/bench.mjs [games=20] [stop=2048|defeat]
import { Game, DIRS, GOAL, slide } from '../src/game.js';
import { think, pushCells, SETTINGS } from '../src/solver.js';

const games = +process.argv[2] || 20, toDefeat = process.argv[3] === 'defeat';
if (process.argv[4]) SETTINGS.maxDepth = +process.argv[4];
if (process.argv[5]) SETTINGS.minChance = +process.argv[5];
let won = 0, turns = 0, ms = 0, worst = 0, score = 0;
const tops = {};
for (let s = 1; s <= games; s++) {
  const g = new Game(s * 7919);
  let reached = false;
  while (!g.stuck && (toDefeat || !reached)) {
    for (let d = 0; d < 4; d++) {
      if (pushCells(g.cells, d).join() !== [...slide(g.cells, d).cells].join()) throw new Error(`seed ${s}: packed slide ${DIRS[d]} disagrees with the game`);
    }
    const t0 = performance.now();
    const st = think(g.cells);
    const dt = performance.now() - t0;
    ms += dt; worst = Math.max(worst, dt);
    if (!g.move(st.dir)) throw new Error(`seed ${s}: chose ${DIRS[st.dir]}, which cannot be made`);
    reached ||= g.max >= GOAL;
  }
  won += reached; turns += g.turns; score += g.score;
  tops[1 << g.max] = (tops[1 << g.max] || 0) + 1;
}
console.log(`depth ${SETTINGS.maxDepth} cutoff ${SETTINGS.minChance}: ${games} games ${toDefeat ? 'to defeat' : 'to 2048'}  reached 2048 ${(100 * won / games).toFixed(0)}%  avg score ${Math.round(score / games)}  avg turns ${Math.round(turns / games)}  think avg ${(ms / turns).toFixed(2)}ms worst ${worst.toFixed(0)}ms`);
console.log('largest tile:', JSON.stringify(tops));
