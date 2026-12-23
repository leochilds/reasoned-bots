# Cube, reasoned

Live: https://leochilds.github.io/reasoned-bots/cube/

A bot that shuffles a 3×3×3 twist cube and solves it at a pace you can watch, explaining every step.
A 3D view shows each turn; a flat view shows all six faces at once.

- `src/cube.js`: the model. 54 stickers, with every turn a permutation derived from the geometry,
  so the model and both views cannot disagree. Also the seeded shuffle.
- `src/solver.js`: `think(cube)` returns one explained step: the moves, the piece being placed and
  why. It solves layer by layer, as a person learns to, and never searches for a solution: bottom
  cross, bottom corners, middle layer, top cross, top face, top corners, top edges. Each step is a
  case it recognises, and the only look-ahead is how far to turn the top to line a piece up.
- `src/main.js`: the 3D view (CSS transforms, no library), the flat net, stage progress and log.
  The page is for watching; the cube is not interactive.

Run: `python3 -m http.server` from the repo root, then open http://localhost:8000/cube/.
Check the solver: `node cube/tools/bench.mjs 3000` shuffles and solves seeded cubes headlessly. It
fails if the turns are inconsistent, if any step undoes an earlier stage, or if a cube is left
unsolved. It prints move counts per stage (about 115 moves a cube).

Keys: Space plays or pauses, → steps once, N starts a new cube.

Faces are U(p), D(own), F(ront), B(ack), L(eft), R(ight). A letter turns that face clockwise as
seen from outside, `'` means anticlockwise and `2` a half turn.
