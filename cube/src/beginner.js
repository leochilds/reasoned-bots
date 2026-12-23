// The beginner method. think() looks at the cube and returns ONE step: the moves, the
// piece it is working on, and a plain-English reason. It never searches for a
// solution. It solves layer by layer, the way a person learns to, and every
// step is a case it recognises:
//   1. cross      — the four bottom edges
//   2. corners    — the four bottom corners
//   3. middle     — the four middle-layer edges
//   4. topcross   — turn the top edges yellow side up
//   5. topface    — turn the top corners yellow side up
//   6. topcorners — move the top corners to their places
//   7. topedges   — move the top edges to their places
// The only look-ahead is counting how far to turn the top to line a piece up.
//
// Sequences are written for a cube held with some side face in front; tr()
// rewrites them for whichever face that is, so the cube itself never has to
// be picked up and turned round.

import { SIDES, inverse, tidy } from './cube.js';

export const STAGES = [
  { id: 'cross', label: 'Bottom cross' },
  { id: 'corners', label: 'Bottom corners' },
  { id: 'middle', label: 'Middle layer' },
  { id: 'topcross', label: 'Top cross' },
  { id: 'topface', label: 'Top face' },
  { id: 'topcorners', label: 'Top corners' },
  { id: 'topedges', label: 'Top edges' },
];

export const COLOUR = { U: 'yellow', D: 'cream', F: 'teal', R: 'coral', B: 'blue', L: 'violet' };

export const side = k => SIDES[((k % 4) + 4) % 4];
export const tr = (alg, k) => alg.split(' ').map(m => (SIDES.includes(m[0]) ? side(SIDES.indexOf(m[0]) + k) + m.slice(1) : m));
export const sim = (cube, moves) => cube.clone().apply(moves);
// The turn of the top, if any, after which `ok` holds.
export const spin = (cube, ok) => [[], ['U'], ['U2'], ["U'"]].find(u => ok(sim(cube, u)));
// The front face that puts side faces a and b at front and right.
export const frameOf = (a, b) => [0, 1, 2, 3].find(k => [a, b].includes(side(k)) && [a, b].includes(side(k + 1)));

export const cap = s => s[0].toUpperCase() + s.slice(1);
export const face = f => (f === 'U' ? 'the top' : f === 'D' ? 'the bottom' : `the ${COLOUR[f]} face`);
export const piece = (...cs) => `the ${cs.map(c => COLOUR[c]).join('–')} ${cs.length === 2 ? 'edge' : 'corner'}`;
export const number = ['none', 'one', 'two', 'three', 'all four'];

const ORDER = [['cross', cross], ['corners', corners], ['middle', middle], ['topcross', topCross], ['topface', topFace], ['topcorners', topCorners], ['topedges', topEdges]];

export function think(cube) {
  for (const [id, stage] of ORDER) {
    const st = stage(cube);
    if (st) return { ...st, stage: id, moves: tidy(st.moves) };
  }
  return null;
}

// 1. Bottom cross: each cream edge goes under the side face of its other colour.
export function cross(cube) {
  for (const X of SIDES) {
    const { at } = cube.find('D', X), d = at.D, o = at[X];
    if (d === 'D' && o === X) continue;
    const step = { piece: ['D', X] };
    const who = `${cap(piece('D', X))} belongs at the bottom of ${face(X)}.`;
    const drop = `a half turn of ${face(X)} swings it down into place`;
    if (d === 'U') {
      const u = spin(cube, c => c.find('D', X).at[X] === X);
      return {
        ...step, moves: [...u, X + '2'],
        text: `${who} It is in the top layer with cream facing up${u.length ? `. The top turns to bring it over ${face(X)}, then ${drop}.` : `, right above its place, so ${drop}.`}`,
      };
    }
    if (o === 'U') {
      const u = spin(cube, c => c.find('D', X).at.D === X);
      return {
        ...step, moves: [...u, ...tr("U' R' F R", SIDES.indexOf(X))],
        text: `${who} It is in the top layer, but with cream facing sideways, so a half turn would put it in upside down. ${u.length ? `The top brings it over ${face(X)}, then it` : 'It'} steps aside, tips into the middle layer, and ${face(X)} turns it down the right way round.`,
      };
    }
    if (d === 'D') {
      const u = spin(sim(cube, [o + '2']), c => c.find('D', X).at[X] === X);
      return {
        ...step, moves: [o + '2', ...u, X + '2'],
        text: `${who} It is in the bottom layer, cream side down, but under ${face(o)}. A half turn of ${face(o)} lifts it to the top, the top carries it round to ${face(X)}, and ${drop}.`,
      };
    }
    if (o === 'D') {
      return {
        ...step, moves: [d],
        text: `${who} It is in the bottom layer with cream facing sideways on ${face(d)}. One turn of that face moves it into the middle layer, where it can be picked up.`,
      };
    }
    if (o === X) {
      const t = [X, X + "'"].find(m => sim(cube, [m]).find('D', X).at.D === 'D');
      return {
        ...step, moves: [t],
        text: `${who} It is in the middle layer with its ${COLOUR[X]} side already on ${face(X)}. One turn of that face swings it down into place.`,
      };
    }
    const t = [o, o + "'"].find(m => sim(cube, [m]).find('D', X).at.D === 'U');
    const u = spin(sim(cube, [t]), c => c.find('D', X).at[X] === X);
    return {
      ...step, moves: [t, ...u, inverse(t), X + '2'],
      text: `${who} It is in the middle layer between ${face(d)} and ${face(o)}. A turn of ${face(o)} lifts it to the top with cream facing up, the top carries it over ${face(X)}, ${face(o)} turns back so the rest of the cross is undisturbed, and ${drop}.`,
    };
  }
}

// 2. Bottom corners: each goes below the top-layer spot above its slot.
function corners(cube) {
  for (let k = 0; k < 4; k++) {
    const f = side(k), r = side(k + 1);
    const { at } = cube.find('D', f, r);
    if (at.D === 'D' && at[f] === f) continue;
    const step = { piece: ['D', f, r] };
    const who = `${cap(piece('D', f, r))} belongs in the bottom layer where ${COLOUR[f]} meets ${COLOUR[r]}.`;
    const where = Object.values(at);
    if (where.includes('U')) {
      const u = spin(cube, c => [f, r].every(s => Object.values(c.find('D', f, r).at).includes(s)));
      const d = sim(cube, u).find('D', f, r).at.D;
      const alg = d === r ? "R U R'" : d === f ? "F' U' F" : "R U2 R' U' R U R'";
      return {
        ...step, moves: [...u, ...tr(alg, k)],
        text: `${who} It is in the top layer${u.length ? ', so the top turns to bring it directly above its slot' : ', directly above its slot'}. Its cream sticker ${d === 'U'
          ? 'faces up, the awkward case: it has to be turned over on the way, which takes seven moves'
          : `faces sideways on ${face(d)}, so three moves carry it down while the cross piece below moves out of the way and back`}.`,
      };
    }
    const [a, b] = where.filter(x => x !== 'D');
    const own = [a, b].includes(f) && [a, b].includes(r);
    return {
      ...step, moves: tr("R U R'", frameOf(a, b)),
      text: `${who} It is ${own ? 'already in its slot but twisted' : `in the bottom layer in the wrong slot, between ${COLOUR[a]} and ${COLOUR[b]}`}. Three moves lift it out to the top layer, from where it can be put in properly.`,
    };
  }
}

// 3. Middle layer: an edge in the top layer is matched to a centre, then
// sent down to the left or right.
function middle(cube) {
  for (let k = 0; k < 4; k++) {
    const f = side(k), r = side(k + 1);
    const { at } = cube.find(f, r);
    if (at[f] === f && at[r] === r) continue;
    const step = { piece: [f, r] };
    const who = `${cap(piece(f, r))} belongs in the middle layer between ${face(f)} and ${face(r)}.`;
    if (at[f] === 'U' || at[r] === 'U') {
      const cs = at[f] === 'U' ? r : f, ct = cs === f ? r : f; // the colour facing sideways, and the one facing up
      const u = spin(cube, c => c.find(f, r).at[cs] === cs);
      const right = ct === r && cs === f;
      return {
        ...step, moves: [...u, ...tr(right ? "U R U' R' U' F' U F" : "U' L' U L U F U' F'", SIDES.indexOf(cs))],
        text: `${who} It is in the top layer with ${COLOUR[cs]} facing sideways${u.length ? `, so the top turns until that sticker sits on ${face(cs)}` : `, already on ${face(cs)}`}. Its other colour is ${COLOUR[ct]}, which is to the ${right ? 'right' : 'left'}, so eight moves take it down to the ${right ? 'right' : 'left'} without breaking the bottom layer.`,
      };
    }
    const own = [at[f], at[r]].includes(f) && [at[f], at[r]].includes(r);
    return {
      ...step, moves: tr("U R U' R' U' F' U F", frameOf(at[f], at[r])),
      text: `${who} It is ${own ? 'in its slot but flipped' : `in the middle layer in the wrong slot, between ${face(at[f])} and ${face(at[r])}`}. Putting any top-layer edge into that slot pushes this one out to the top, where it can be placed properly.`,
    };
  }
}

// 4. Top cross: get all four top edges yellow side up.
export function topCross(cube) {
  const up = SIDES.filter(s => cube.look('U', ['U', s]) === 'U');
  if (up.length === 4) return;
  const has = s => up.includes(s);
  if (!up.length) {
    return {
      moves: tr("F R U R' U' F'", 0),
      text: `The bottom two layers are done. On top, none of the four edges shows yellow. Six moves flip two of them, which makes an L shape to work from.`,
    };
  }
  if (has(up[0]) && has(side(SIDES.indexOf(up[0]) + 2))) {
    const k = [0, 1].find(j => has(side(j + 1)));
    return {
      moves: tr("F R U R' U' F'", k),
      text: `Two top edges show yellow and they are opposite each other, making a line through the centre. Holding the line left to right, six moves flip the other two edges and complete the yellow cross.`,
    };
  }
  const k = [0, 1, 2, 3].find(j => has(side(j + 2)) && has(side(j + 3)));
  return {
    moves: tr("F U R U' R' F'", k),
    text: `Two top edges show yellow and they are next to each other, making an L with the centre. Holding the L in the back-left corner, six moves flip the other two edges and complete the yellow cross.`,
  };
}

// 5. Top face: twist the top corners until they all show yellow. One
// seven-move sequence twists three corners and leaves the cross alone; the
// only decision is which way to hold the cube.
export function topFace(cube) {
  const corner = k => ['U', side(k), side(k + 3)]; // the front-left corner when side(k) is in front
  const up = [0, 1, 2, 3].filter(k => cube.look('U', corner(k)) === 'U');
  if (up.length === 4) return;
  const facing = up.length === 1 ? 'U' : up.length ? 0 : 3; // which sticker of the front-left corner must be yellow
  const k = [0, 1, 2, 3].find(j => cube.look(facing === 'U' ? 'U' : side(j + facing), corner(j)) === 'U') ?? 0;
  const hold = up.length === 1
    ? 'Held with that corner at the front left, the sequence twists the other three, each the same way'
    : up.length
      ? 'Held so the front-left corner has yellow facing the front, the sequence leaves exactly one corner yellow side up'
      : 'Held so the front-left corner has yellow facing left, the sequence leaves exactly one corner yellow side up';
  return {
    moves: tr("R U R' U R U2 R'", k),
    text: `The yellow cross is made. ${cap(number[up.length])} of the four top corners ${up.length === 1 ? 'shows' : 'show'} yellow on top. ${hold}.`,
  };
}

// 6. Top corners: a side whose two top corners match is already right
// relative to itself, so cycle the other three corners around it.
export function topCorners(cube) {
  const pair = s => cube.look(s, ['U', s, side(SIDES.indexOf(s) + 1)]) === cube.look(s, ['U', s, side(SIDES.indexOf(s) + 3)]);
  const matched = SIDES.filter(pair);
  if (matched.length === 4) {
    const u = spin(cube, c => c.look('F', ['U', 'F', 'R']) === 'F');
    if (!u.length) return;
    return { moves: u, text: `All four top corners are in the right order. The top turns until each one sits between its own two colours.` };
  }
  const k = matched.length ? SIDES.indexOf(matched[0]) + 2 : 0;
  return {
    moves: tr("R' F R' B2 R F' R' B2 R2", k),
    text: matched.length
      ? `The whole top is yellow, so only positions are left. The two top corners on ${face(matched[0])} show the same colour there, so that pair is correct relative to each other. Holding that pair at the back, nine moves cycle three corners round, which leaves all four in order.`
      : `The whole top is yellow, so only positions are left. No side has two matching top corners, which means two corners are swapped diagonally. Nine moves cycle three corners and leave one side with a matching pair.`,
  };
}

// 7. Top edges: a finished side stays at the back while the other three
// edges cycle one way or the other.
export function topEdges(cube) {
  const done = SIDES.filter(s => cube.look(s, ['U', s]) === s);
  if (done.length === 4) return;
  const k = done.length ? SIDES.indexOf(done[0]) + 2 : 0;
  const cw = tr("F2 U L R' F2 L' R U F2", k), ccw = tr("F2 U' L R' F2 L' R U' F2", k);
  if (!done.length) {
    return {
      moves: cw,
      text: `The corners are home, and all four top edges are in the wrong place. Nine moves cycle three of them, which leaves one side finished.`,
    };
  }
  const anti = sim(cube, ccw).solved();
  return {
    moves: anti ? ccw : cw,
    text: `The corners are home and ${face(done[0])} is finished. The other three top edges each need to move one place ${anti ? 'anticlockwise' : 'clockwise'}. Holding the finished side at the back, nine moves cycle them round and the cube is solved.`,
  };
}
