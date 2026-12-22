// Plays many seeded games headlessly. Asserts every "certain" deduction is
// true, and reports win rate and technique use per level.
//   node tools/bench.mjs [games=300]
import { Game, LEVELS } from '../src/game.js';
import { think } from '../src/solver.js';

const games = +process.argv[2] || 300;
for (const [lvl, cfg] of Object.entries(LEVELS)) {
  let won = 0, steps = 0, ms = 0, worst = 0;
  const tally = {};
  for (let s = 1; s <= games; s++) {
    const g = new Game(cfg, s * 7919);
    let last = -1;
    while (!g.over) {
      const t0 = performance.now();
      const st = think(g.view(), last);
      const dt = performance.now() - t0;
      ms += dt; worst = Math.max(worst, dt); steps++;
      tally[st.kind] = (tally[st.kind] || 0) + 1;
      for (const m of st.mines) {
        if (!g.mine[m]) throw new Error(`${lvl} seed ${s}: ${st.kind} flagged a safe cell`);
        g.flag(m);
      }
      for (const c of st.safe) {
        const r = g.reveal(c);
        if (r.hit && st.kind !== 'guess') throw new Error(`${lvl} seed ${s}: ${st.kind} called a mine safe`);
        if (r.hit) break;
      }
      last = st.safe[0] ?? st.mines[0];
    }
    won += g.won;
  }
  console.log(`${lvl.padEnd(12)} win ${(100 * won / games).toFixed(1)}%  steps/game ${(steps / games).toFixed(0)}  avg ${(ms / steps).toFixed(2)}ms  worst ${worst.toFixed(0)}ms  ${JSON.stringify(tally)}`);
}
