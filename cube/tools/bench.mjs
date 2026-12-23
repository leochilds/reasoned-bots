// Shuffles and solves many seeded cubes headlessly with every method. Fails
// if the model's turns are not consistent, if a step ever undoes an earlier
// stage, if a cube is left unsolved, or if the advanced method's case tables
// are incomplete or it ever has to fall back to beginner steps. Reports move
// counts and where the moves go.
//   node cube/tools/bench.mjs [cubes=2000]
import { Cube, FACES, SIDES, shuffle, inverse } from '../src/cube.js';
import { METHODS } from '../src/methods.js';
import { CASES } from '../src/advanced.js';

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

// The advanced tables: all 57 orientation and 21 permutation cases present,
// and each permutation moves the pieces its name says it does.
if (CASES.oll.length !== 57) throw new Error(`only ${CASES.oll.length} of 57 orientation cases are usable`);
if (CASES.pll.length !== 21) throw new Error(`only ${CASES.pll.length} of 21 permutation cases are usable`);
const MOVED = { A: '3,0', E: '4,0', F: '2,2', G: '3,3', H: '0,4', J: '2,2', N: '2,2', R: '2,2', T: '2,2', U: '0,3', V: '2,2', Y: '2,2', Z: '0,4' }; // corners, edges out of place
for (const { name, moves } of CASES.pll) {
  const c = new Cube().apply(moves), home = new Cube();
  const out = n => SIDES.map((f, k) => (n === 3 ? ['U', f, SIDES[(k + 1) % 4]] : ['U', f])).filter(p => c.find(...p).slots.join() !== home.find(...p).slots.join()).length;
  const seen = []; // a turn of the top changes which pieces count as home, so try all four
  for (let j = 0; j < 4; j++, c.move('U')) seen.push(`${out(3)},${out(2)}`);
  if (!seen.includes(MOVED[name[0]])) throw new Error(`permutation ${name} moves ${seen.join(' / ')} corners,edges; expected ${MOVED[name[0]]}`);
}

const games = +process.argv[2] || 2000;
for (const [id, method] of Object.entries(METHODS)) {
  const order = method.stages.map(s => s.id);
  const spent = Object.fromEntries(order.map(x => [x, 0]));
  let moves = 0, steps = 0, worst = 0, best = Infinity, ms = 0;
  for (let s = 1; s <= games; s++) {
    const fail = msg => { throw new Error(`${id} seed ${s}: ${msg}`); };
    const cube = new Cube().apply(shuffle(s * 7919));
    let n = 0, stage = 0;
    for (let k = 0; ; k++) {
      if (k > 80) fail('did not finish in 80 steps');
      const t0 = performance.now();
      const st = method.think(cube);
      ms += performance.now() - t0;
      if (!st) break;
      if (!st.moves.length) fail(`${st.stage} returned no moves`);
      if (order.indexOf(st.stage) < stage) fail(`${st.stage} had to be redone after ${order[stage]}`);
      if ((st.stage === 'oll' || st.stage === 'pll') && !st.caseName && st.moves.length > 1) fail(`${st.stage} did not recognise its case`);
      stage = order.indexOf(st.stage);
      cube.apply(st.moves);
      n += st.moves.length; spent[st.stage] += st.moves.length; steps++;
    }
    if (!cube.solved()) fail('not solved');
    moves += n; worst = Math.max(worst, n); best = Math.min(best, n);
  }
  console.log(`${id.padEnd(9)} ${games} solved  moves avg ${(moves / games).toFixed(1)} best ${best} worst ${worst}  steps avg ${(steps / games).toFixed(1)}  think avg ${(ms / steps).toFixed(3)}ms`);
  console.log(`          ${order.map(x => `${x} ${(spent[x] / games).toFixed(1)}`).join('  ')}`);
}
