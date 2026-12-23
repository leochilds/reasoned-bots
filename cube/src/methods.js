// The ways the bot knows to solve a cube. Each has its stages, in order, and
// a think(cube) that returns the next explained step, or null when solved.
import * as beginner from './beginner.js';
import * as advanced from './advanced.js';

export const METHODS = {
  beginner: { label: 'Beginner', about: 'layer by layer, one piece at a time', stages: beginner.STAGES, think: beginner.think },
  advanced: { label: 'Advanced', about: 'CFOP: pieces in pairs, then the whole top in two sequences', stages: advanced.STAGES, think: advanced.think },
};
