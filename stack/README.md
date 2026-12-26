# Stack, reasoned

Live: https://leochilds.github.io/reasoned-bots/stack/

A bot that plays a falling-block game: pieces drop into a well ten cells wide, a row that fills up
is cleared, and the game ends when the next piece has nowhere to go. The bot explains where it puts
each piece.

For every piece it tries each column and each way up, and judges the stack that would be left by
four things: rows completed, holes (empty cells with a block above them), how jagged the top is,
and how high the stack stands. With the next piece in view it also finds the best place the next
piece could then take, and judges the stack after both. It only drops pieces straight down. It
does not slide them under overhangs.

There are three sets of pieces: every shape of four squares (7 pieces), every shape of one to five
squares (29), and the five-square shapes alone (18). The bot plays the same way with each.

In the bench, with four-square pieces, 19 of 20 games were still going after 10,000 pieces, with
about 3,900 rows cleared. Without sight of the next piece every game ended, after 508 rows on
average. With one to five squares a game lasted 391 rows on average (50 without the next piece),
and with fives alone 43 (19).

- `src/pieces.js`: builds every piece of a given size, and each way up it can be turned.
- `src/game.js`: the well, the drop, row clearing, seeded pieces, and `deal(set, seed)` for a
  replayable game.
- `src/solver.js`: `think(game)` returns the place, the reason in plain English, every place
  ranked, and the plan for the next piece. `read(game)` gives the holes, steps and height.
- `src/main.js`: the canvas well, the ranked places, the bot's reading of the stack, the record
  and the log of rows cleared.

Run: `python3 -m http.server` from the repo root, then open http://localhost:8000/stack/.
Check the solver: `node stack/tools/bench.mjs 20 10000 fours` plays 20 seeded games of up to
10,000 pieces, with the next piece in view and without. The sets are `fours`, `mixed` and `fives`.
It fails if the solver's drop disagrees with the game's, a full row is left standing, the cells do
not add up, or the bot gives up while a place remains.

Keys: Space plays or pauses, → steps once, N starts a new game.
