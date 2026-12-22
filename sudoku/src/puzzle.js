// Puzzle model and seeded generator. Holds the truth (the solution); the
// solver never sees it, only the digits and pencil marks returned by view().

import { rng } from '../../shared/rng.js';
import { PEERS, bit, candidates, solutions } from './grid.js';
import { think, TIER } from './solver.js';

// A level is the hardest tier of technique the puzzle needs (see TIER):
// 0 singles only, 1 locked candidates and subsets, 2 wings, 3 trial and
// contradiction. About 1 in 20 dug puzzles is a pure wing puzzle, hence the retries.
// `clues` is where digging stops; 0 digs until no more clue can go.
export const LEVELS = {
  easy: { tier: 0, clues: 36 },
  medium: { tier: 1, clues: 0 },
  hard: { tier: 2, clues: 0 },
  expert: { tier: 3, clues: 0 },
};

const ATTEMPTS = 400;

// What a player has in front of them: digits, and pencil marks kept in step
// with the digits. Eliminations beyond that are the solver's to make.
export class Board {
  constructor(given) {
    this.cells = Uint8Array.from(given);
    this.cand = candidates(this.cells);
    this.left = this.cells.reduce((n, v) => n + !v, 0);
  }

  place(i, d) {
    this.cells[i] = d;
    this.cand[i] = 0;
    for (const p of PEERS[i]) this.cand[p] &= ~bit(d);
    this.left--;
  }

  drop(i, d) { this.cand[i] &= ~bit(d); }

  apply(step) {
    for (const { i, d } of step.elim) this.drop(i, d);
    for (const { i, d } of step.place) this.place(i, d);
  }

  view() { return { cells: this.cells, cand: this.cand }; }
}

// A full random grid with clues dug out in random order, keeping a clue
// whenever removing it would allow a second solution.
function dig(seed, minClues) {
  const rand = rng(seed);
  const solution = solutions(new Uint8Array(81), 1, rand).grid;
  const given = solution.slice();
  const order = [...Array(81).keys()];
  for (let i = 80; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  let clues = 81;
  for (const i of order) {
    if (clues <= minClues) break;
    const d = given[i];
    given[i] = 0;
    if (solutions(given, 2).count === 1) clues--;
    else given[i] = d;
  }
  return { given, solution, clues };
}

// The hardest tier the bot needs to finish a puzzle.
export function grade(given) {
  const b = new Board(given);
  let tier = 0, last = -1;
  while (b.left) {
    const st = think(b.view(), last);
    tier = Math.max(tier, TIER[st.kind]);
    b.apply(st);
    last = st.place[0]?.i ?? last;
  }
  return tier;
}

export class Puzzle extends Board {
  // Digs puzzles from the seed until one grades at the level asked for, so a
  // seed always gives the same puzzle. Anything needing exhaustive search
  // (tier 4) is never accepted.
  constructor({ tier, clues }, seed) {
    let pick = null;
    for (let k = 0; k < ATTEMPTS; k++) {
      const p = dig((seed + Math.imul(k, 0x9e3779b1)) >>> 0, clues);
      p.tier = grade(p.given);
      if (p.tier < 4 && (!pick || Math.abs(p.tier - tier) < Math.abs(pick.tier - tier))) pick = p;
      if (p.tier === tier) break;
    }
    super(pick.given);
    Object.assign(this, pick, { seed });
  }

  get over() { return !this.left; }
}
