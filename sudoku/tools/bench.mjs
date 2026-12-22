// Generates and solves many seeded puzzles headlessly. Fails if a puzzle is
// not unique, if any placement or elimination contradicts the solution, or if
// the bot ever falls back to exhaustive search. Reports timings and technique
// use per level.
//   node sudoku/tools/bench.mjs [puzzles=200]
import { Puzzle, LEVELS } from '../src/puzzle.js';
import { think, TIER } from '../src/solver.js';
import { solutions } from '../src/grid.js';

const games = +process.argv[2] || 200;
for (const [lvl, cfg] of Object.entries(LEVELS)) {
  let steps = 0, clues = 0, gen = 0, genWorst = 0, ms = 0, worst = 0, onLevel = 0;
  const tally = {};
  for (let s = 1; s <= games; s++) {
    const fail = msg => { throw new Error(`${lvl} seed ${s}: ${msg}`); };
    let t0 = performance.now();
    const p = new Puzzle(cfg, s * 7919);
    let dt = performance.now() - t0;
    gen += dt; genWorst = Math.max(genWorst, dt);
    if (solutions(p.given, 2).count !== 1) fail('puzzle is not unique');
    clues += p.clues;
    let last = -1, tier = 0;
    while (!p.over) {
      t0 = performance.now();
      const st = think(p.view(), last);
      dt = performance.now() - t0;
      ms += dt; worst = Math.max(worst, dt); steps++;
      tally[st.kind] = (tally[st.kind] || 0) + 1;
      tier = Math.max(tier, TIER[st.kind]);
      if (st.kind === 'brute') fail('fell back to exhaustive search');
      if (!st.place.length && !st.elim.length) fail(`${st.kind} made no progress`);
      for (const { i, d } of st.place) if (p.solution[i] !== d) fail(`${st.kind} placed a wrong digit`);
      for (const { i, d } of st.elim) {
        if (p.solution[i] === d) fail(`${st.kind} removed the right digit`);
        if (!(p.cand[i] & (1 << (d - 1)))) fail(`${st.kind} removed a candidate that was not there`);
      }
      p.apply(st);
      last = st.place[0]?.i ?? last;
    }
    if (p.cells.some((v, i) => v !== p.solution[i])) fail('finished grid is wrong');
    onLevel += tier === cfg.tier;
  }
  console.log(`${lvl.padEnd(7)} on level ${(100 * onLevel / games).toFixed(0)}%  clues ${(clues / games).toFixed(1)}  steps ${(steps / games).toFixed(0)}  generate avg ${(gen / games).toFixed(0)}ms worst ${genWorst.toFixed(0)}ms  think avg ${(ms / steps).toFixed(2)}ms worst ${worst.toFixed(0)}ms  ${JSON.stringify(tally)}`);
}
