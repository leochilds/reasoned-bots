# Stack, reasoned

Live: https://leochilds.github.io/reasoned-bots/stack/

A bot that plays a falling-block game: pieces fall into a well ten cells wide, a row that fills up
is cleared, and the game ends when the next piece has no room to enter. The bot plays as a player
would, one move at a time, and explains where it is taking each piece.

A piece enters at the top, lying flat in the middle. Each move is a quarter turn, a step left or
right, or a drop, and after a turn or a step the piece falls one row. So the higher the stack, the
fewer places a piece can still be got to.

For every piece the bot works out which places it can reach, and judges the stack each would leave
by four things: rows completed, holes (empty cells with a block above them), how jagged the top
is, and how high the stack stands. With the next piece in view it also finds the best place the
next piece could then reach, and judges the stack after both. Once a piece is lined up it is
dropped. The bot does not wait to slide it under an overhang lower down.

There are three sets of pieces: every shape of four squares (7 pieces), every shape of one to five
squares (29), and the five-square shapes alone (18). The bot plays the same way with each.

In the bench, with four-square pieces, 18 of 20 games were still going after 10,000 pieces, with
about 3,700 rows cleared. Without sight of the next piece every game ended, after 213 rows on
average. With one to five squares a game lasted 147 rows on average (30 without the next
piece), and with fives alone 28 (14).

- `src/pieces.js`: builds every piece of a given size, and each way up it can be turned.
- `src/game.js`: the well, the falling piece and its moves, row clearing, seeded pieces, and
  `deal(set, seed)` for a replayable game.
- `src/solver.js`: `think(game)` returns the place, the moves that reach it, the reason in plain
  English, every place ranked, and the plan for the next piece. `read(game)` gives the holes, steps and height.
- `src/main.js`: the canvas well, the ranked places, the bot's reading of the stack, the record
  and the log of rows cleared.

Run: `python3 -m http.server` from the repo root, then open http://localhost:8000/stack/.
Check the solver: `node stack/tools/bench.mjs 20 10000 fours` plays 20 seeded games of up to
10,000 pieces, with the next piece in view and without. The sets are `fours`, `mixed` and `fives`.
Every piece is played move by move through the game. It fails if a move is refused, a piece lands
anywhere but where the solver said, a full row is left standing, or the cells do not add up.

Keys: Space plays or pauses, → steps once, N starts a new game.
