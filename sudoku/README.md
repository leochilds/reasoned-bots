# Sudoku, reasoned

Live: https://leochilds.github.io/reasoned-bots/sudoku/

A Sudoku bot that solves grids at a pace you can watch and shows why it makes every move. It never
guesses: each digit follows from the ones before it.

- `src/grid.js`: geometry, candidate bitmasks, cell and unit names, and a backtracking counter.
- `src/solver.js`: `think(view)` sees only the digits and its own pencil marks, and returns one
  explained step. It tries these techniques in order, moving on only when the ones before find
  nothing: only candidate, only place, locked candidates, pairs and triples, X-Wing, Y-Wing, then
  trial and contradiction (suppose a candidate, follow the forced moves, show where it breaks).
  Exhaustive search is the last resort and should never run on a generated puzzle.
- `src/puzzle.js`: board model and seeded generator. It digs clues out of a random full grid while
  the solution stays unique, then grades the result with the solver itself. Each level is the
  hardest technique a puzzle needs: Easy is singles, Medium adds locked candidates and subsets,
  Hard needs a wing, Expert needs a trial. Puzzles that would need exhaustive search are rejected.
- `src/main.js`: the animated view, reasoning overlay, stats and log.

Run: `python3 -m http.server` from the repo root, then open http://localhost:8000/sudoku/.
Check the solver: `node sudoku/tools/bench.mjs 300` generates and solves seeded puzzles headlessly.
It fails if a puzzle is not unique, if any placement or elimination contradicts the solution, or if
the bot ever falls back to exhaustive search. It also prints generation times and technique use.

Keys: Space plays or pauses, → steps once, N starts a new puzzle.
