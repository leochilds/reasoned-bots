# Merge, reasoned

Live: https://leochilds.github.io/reasoned-bots/merge/

A bot that plays a slide-and-merge tile game on a 4×4 grid, aiming for the 2048 tile, and shows
what it weighs before every move. It can stop at 2048 or play on until no move is left.

No strategy is known that plays this game perfectly, because a random tile follows every move. The
bot looks ahead instead (expectimax): for each move it imagines every tile that could appear,
weighted by how likely it is, then its own best reply, four moves deep. Where it stops looking it
judges the position by a strong player's rules of thumb: keep cells free, keep merges available,
keep rows and columns in order, and keep big tiles together.

In the bench it reached 2048 in 100 of 100 seeded games. Played to defeat, ten games ended with a
largest tile of 16384 (five games), 8192 (four) or 4096 (one).

- `src/game.js`: the grid, sliding and merging, and seeded new tiles.
- `src/solver.js`: `think(cells)` returns the chosen move, every move's score, and a plain-English
  account of what the move does. The search runs on a packed copy of the grid where sliding or
  scoring a row is a table lookup, which is what makes four moves of look-ahead take about 2 ms.
- `src/main.js`: the animated board, the comparison of the four moves, the bot's reading of the
  position, the record and the log.

Run: `python3 -m http.server` from the repo root, then open http://localhost:8000/merge/.
Check the solver: `node merge/tools/bench.mjs 100` plays seeded games to 2048, and
`node merge/tools/bench.mjs 10 defeat` plays them until no move is left (slow: about 10,000 moves a
game). It fails if the packed search ever disagrees with the game's own rules or the bot picks a
move that cannot be made, and prints how far the games got.

Keys: Space plays or pauses, → steps once, N starts a new game.
