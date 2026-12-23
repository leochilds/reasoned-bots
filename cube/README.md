# Cube, reasoned

Live: https://leochilds.github.io/reasoned-bots/cube/

A bot that shuffles a 3×3×3 twist cube and solves it at a pace you can watch, explaining every step.
A 3D view shows each turn; a flat view shows all six faces at once. The page is for watching; the
cube is not interactive.

It knows two methods and never searches for a solution with either: every step is a case it
recognises. Switching method replays the same shuffle, so the two can be compared.

- **Beginner** (about 115 moves): layer by layer, one piece at a time. Bottom cross, bottom corners,
  middle layer, then the top in four stages.
- **Advanced** (about 65 moves): CFOP, the speed-solver's method. Cross, then the first two layers
  as corner-and-edge pairs, then the whole top in two sequences: one of 57 to turn it all yellow
  and one of 21 to move the pieces home.

What the views show: the pieces being placed are outlined in both views, with a dashed outline
where a pair belongs. For the top layer the panel draws the pattern the bot recognised, or arrows
for where the sequence sends each piece.

- `src/cube.js`: the model. 54 stickers, with every turn a permutation derived from the geometry,
  so the model and both views cannot disagree. Also the seeded shuffle.
- `src/beginner.js`: the beginner method. `think(cube)` returns one explained step: the moves, the
  piece being placed and why.
- `src/advanced.js`: the advanced method. The pair table is generated at load, working outwards
  from the solved pair; the last-layer tables are built from the published sequences in
  `src/algs.js`, each checked before it is used.
- `src/algs.js`: the 57 orientation and 21 permutation sequences in standard notation, and
  `expand()`, which rewrites whole-cube turns, double-layer turns and slice turns as face turns.
- `src/methods.js`: the registry of methods.
- `src/main.js`: the 3D view (CSS transforms, no library), the flat net, diagrams, progress and log.

Run: `python3 -m http.server` from the repo root, then open http://localhost:8000/cube/.
Check the solvers: `node cube/tools/bench.mjs 3000` shuffles and solves seeded cubes headlessly with
both methods. It fails if the turns are inconsistent, if any step undoes an earlier stage, if a cube
is left unsolved, if any of the 78 last-layer cases is unusable or misnamed, or if the advanced
method ever fails to recognise its case. It prints move counts per stage.

Keys: Space plays or pauses, → steps once, N starts a new cube.

Faces are U(p), D(own), F(ront), B(ack), L(eft), R(ight). A letter turns that face clockwise as
seen from outside, `'` means anticlockwise and `2` a half turn.
