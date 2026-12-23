// The sequences a speed-solver memorises for the last layer, in standard
// notation, and expand(), which rewrites that notation as plain face turns.
//
// Standard notation picks the cube up: x, y and z turn the whole cube, lower
// case letters turn two layers at once, and M turns the middle slice. This
// cube's centres never move, so expand() keeps track of how the cube would be
// held and turns the outer faces instead, which leaves the same position.

import { tidy } from './cube.js';

const WIDE = { r: ['L', 'x', 1], l: ['R', 'x', 3], u: ['D', 'y', 1], d: ['U', 'y', 3], f: ['B', 'z', 1], b: ['F', 'z', 3] };

export function expand(alg) {
  let cur = { U: 'U', D: 'D', F: 'F', B: 'B', L: 'L', R: 'R' }; // which real face each named position holds
  const out = [];
  const hold = (axis, n) => {
    for (; n > 0; n--) {
      const c = cur;
      cur = axis === 'x' ? { ...c, U: c.F, B: c.U, D: c.B, F: c.D }
        : axis === 'y' ? { ...c, F: c.R, R: c.B, B: c.L, L: c.F }
          : { ...c, R: c.U, D: c.R, L: c.D, U: c.L };
    }
  };
  const turn = (f, n) => out.push(cur[f] + ['', '', '2', "'"][n]);
  for (const tok of alg.trim().split(/\s+/)) {
    const m = tok[0], n = tok.includes('2') ? 2 : tok.endsWith("'") ? 3 : 1;
    if ('xyz'.includes(m)) hold(m, n);
    else if (m === 'M') { turn('R', n); turn('L', 4 - n); hold('x', (4 - n) % 4); } // M = R L' x'
    else if (WIDE[m]) { const [f, axis, k] = WIDE[m]; turn(f, n); hold(axis, (k * n) % 4); }
    else turn(m, n);
  }
  return tidy(out);
}

// Orientation cases, by their usual numbers. Each turns every last-layer
// piece yellow side up from one particular pattern.
export const OLL = {
  1: "R U2 R2 F R F' U2 R' F R F'",
  2: "F R U R' U' F' f R U R' U' f'",
  3: "f R U R' U' f' U' F R U R' U' F'",
  4: "f R U R' U' f' U F R U R' U' F'",
  5: "r' U2 R U R' U r",
  6: "r U2 R' U' R U' r'",
  7: "r U R' U R U2 r'",
  8: "r' U' R U' R' U2 r",
  9: "R U R' U' R' F R2 U R' U' F'",
  10: "R U R' U R' F R F' R U2 R'",
  11: "r U R' U R' F R F' R U2 r'",
  12: "F R U R' U' F' U F R U R' U' F'",
  13: "F U R U' R2 F' R U R U' R'",
  14: "R' F R U R' F' R F U' F'",
  15: "r' U' r R' U' R U r' U r",
  16: "r U r' R U R' U' r U' r'",
  17: "R U R' U R' F R F' U2 R' F R F'",
  18: "r U R' U R U2 r2 U' R U' R' U2 r",
  19: "r' R U R U R' U' M' R' F R F'",
  20: "r U R' U' M2 U R U' R' U' M'",
  21: "R U2 R' U' R U R' U' R U' R'",
  22: "R U2 R2 U' R2 U' R2 U2 R",
  23: "R2 D' R U2 R' D R U2 R",
  24: "r U R' U' r' F R F'",
  25: "F' r U R' U' r' F R",
  26: "R U2 R' U' R U' R'",
  27: "R U R' U R U2 R'",
  28: "r U R' U' r' R U R U' R'",
  29: "R U R' U' R U' R' F' U' F R U R'",
  30: "F R' F R2 U' R' U' R U R' F2",
  31: "R' U' F U R U' R' F' R",
  32: "L U F' U' L' U L F L'",
  33: "R U R' U' R' F R F'",
  34: "R U R2 U' R' F R U R U' F'",
  35: "R U2 R2 F R F' R U2 R'",
  36: "L' U' L U' L' U L U L F' L' F",
  37: "F R' F' R U R U' R'",
  38: "R U R' U R U' R' U' R' F R F'",
  39: "L F' L' U' L U F U' L'",
  40: "R' F R U R' U' F' U R",
  41: "R U R' U R U2 R' F R U R' U' F'",
  42: "R' U' R U' R' U2 R F R U R' U' F'",
  43: "F' U' L' U L F",
  44: "F U R U' R' F'",
  45: "F R U R' U' F'",
  46: "R' U' R' F R F' U R",
  47: "F' L' U' L U L' U' L U F",
  48: "F R U R' U' R U R' U' F'",
  49: "r U' r2 U r2 U r2 U' r",
  50: "r' U r2 U' r2 U' r2 U r'",
  51: "f R U R' U' R U R' U' f'",
  52: "R U R' U R U' B U' B' R'",
  53: "r' U2 R U R' U' R U R' U r",
  54: "r U2 R' U' R U R' U' R U' r'",
  55: "R' F R U R U' R2 F' R2 U' R' U R U R'",
  56: "r' U' r U' R' U R U' R' U R r' U r",
  57: "R U R' U' M' U R U' r'",
};

// Permutation cases, by their usual letter names. Each moves the last-layer
// pieces round without turning any of them over.
export const PLL = {
  Aa: "x R' U R' D2 R U' R' D2 R2 x'",
  Ab: "x R2 D2 R U R' D2 R U' R x'",
  E: "x' R U' R' D R U R' D' R U R' D R U' R' D' x",
  F: "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R",
  Ga: "R2 U R' U R' U' R U' R2 U' D R' U R D'",
  Gb: "R' U' R U D' R2 U R' U R U' R U' R2 D",
  Gc: "R2 U' R U' R U R' U R2 U D' R U' R' D",
  Gd: "R U R' U' D R2 U' R U' R' U R' U R2 D'",
  H: "M2 U M2 U2 M2 U M2",
  Ja: "R' U L' U2 R U' R' U2 R L",
  Jb: "R U R' F' R U R' U' R' F R2 U' R'",
  Na: "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'",
  Nb: "R' U R U' R' F' U' F R U R' F R' F' R U' R",
  Ra: "R U' R' U' R U R D R' U' R D' R' U2 R'",
  Rb: "R2 F R U R U' R' F' R U2 R' U2 R",
  T: "R U R' U' R' F R2 U' R' U' R U R' F'",
  Ua: "R U' R U R U R U' R' U' R2",
  Ub: "R2 U R U R' U' R' U' R' U R'",
  V: "R' U R' U' y R' F' R2 U' R' U R' F R F",
  Y: "F R U' R' U' R U R' F' R U R' U' R' F R F'",
  Z: "M' U M2 U M2 U M' U2 M2",
};
