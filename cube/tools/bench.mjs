// Shuffles and solves many seeded cubes headlessly. Fails if the model's
// turns are not consistent, if a step ever undoes an earlier stage, or if a
// cube is not solved. Reports move counts and where the moves go.
//   node cube/tools/bench.mjs [cubes=2000]
import { Cube, FACES, shuffle, inverse } from '../src/cube.js';
import { think, STAGES } from '../src/solver.js';

// Sanity of the model: every turn has order 4 and is undone by its inverse.
for (const f of FACES) {
  const c = new Cube();
  if (c.move(f).solved()) throw new Error(`${f} does nothing`);
  if (!c.move(inverse(f)).solved()) throw new Error(`${f}' does not undo ${f}`);
  if (!c.apply([f, f, f, f]).solved()) throw new Error(`${f} four times is not the identity`);
  if (!c.apply([f + '2', f + '2']).solved()) throw new Error(`${f}2 twice is not the identity`);
}
// R U R' U' repeated six times returns a solved cube to solved.
if (!new Cube().apply("R U R' U' ".repeat(6).trim().split(' ')).solved()) throw new Error('turns do not compose correctly');

const games = +process.argv[2] || 2000;
const order = STAGES.map(s => s.id);
const spent = Object.fromEntries(order.map(id => [id, 0]));
let moves = 0, steps = 0, worst = 0, best = Infinity, ms = 0;
for (let s = 1; s <= games; s++) {
  const fail = msg => { throw new Error(`seed ${s}: ${msg}`); };
  const cube = new Cube().apply(shuffle(s * 7919));
  let n = 0, stage = 0;
  for (let k = 0; ; k++) {
    if (k > 80) fail('did not finish in 80 steps');
    const t0 = performance.now();
    const st = think(cube);
    ms += performance.now() - t0;
    if (!st) break;
    if (!st.moves.length) fail(`${st.stage} returned no moves`);
    if (order.indexOf(st.stage) < stage) fail(`${st.stage} had to be redone after ${order[stage]}`);
    stage = order.indexOf(st.stage);
    cube.apply(st.moves);
    n += st.moves.length; spent[st.stage] += st.moves.length; steps++;
  }
  if (!cube.solved()) fail('not solved');
  moves += n; worst = Math.max(worst, n); best = Math.min(best, n);
}
console.log(`${games} cubes solved  moves avg ${(moves / games).toFixed(1)} best ${best} worst ${worst}  steps avg ${(steps / games).toFixed(1)}  think avg ${(ms / steps).toFixed(3)}ms`);
console.log(order.map(id => `${id} ${(spent[id] / games).toFixed(1)}`).join('  '));
