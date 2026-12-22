# Minesweeper, reasoned

Live: https://leochilds.github.io/minesweeper-bot/minesweeper/

A Minesweeper bot that solves boards at a pace you can watch and shows why it makes every move.

Vanilla HTML/CSS/JS with ES modules, no build step and no dependencies.

- `src/game.js`: board model and seeded mine placement. The first click always opens a region.
- `src/solver.js`: `think(view)` sees only what a player sees and returns one explained step.
  It tries these techniques in order: single count, overlapping pair, full frontier enumeration
  (exact probabilities, weighted by the global mine count), then the lowest-risk guess.
- `src/main.js`: the animated view, reasoning overlay, stats and log.

Run: `python3 -m http.server` from the repo root, then open http://localhost:8000/minesweeper/.
Check the solver: `node minesweeper/tools/bench.mjs 500` plays seeded games headlessly. It fails if any
"certain" move is ever wrong, and prints win rates.

Keys: Space plays or pauses, → steps once, N starts a new board.
