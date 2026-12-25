# Snake, reasoned

Live: https://leochilds.github.io/reasoned-bots/snake/

A bot that plays a grow-as-you-eat snake game until the snake fills the whole board, and explains
each move. It never crashes.

The bot follows a loop that visits every cell once. A snake that only follows such a loop cannot
hit itself, but it is slow: about a quarter of the board's cells, squared, in moves. So the bot
changes the loop as it goes.

The loop is a walk around a tree that joins 2×2 blocks of cells: clockwise round each block,
crossing to the next block wherever the tree joins the two. At any cell the snake therefore has
two ways on, cross or turn the corner. Its body fixes part of the tree (a join wherever it
crossed, no join wherever it turned) and the rest is free. A move is safe if what the body fixes,
with the new move, can still be grown into a tree: no ring of joins, no block cut off. The bot
takes the safe move nearest the food and regrows the loop to match.

In the bench every seeded board was filled: 8×8 in 545 moves on average (990 by a fixed loop
alone), 14×10 in 2,096 (4,807) and 20×14 in 7,167 (19,448).

- `src/loop.js`: grows a random tree over the blocks and walks around it to make the loop.
- `src/game.js`: the board, the snake, seeded food, and `deal(w, h, seed)` for a replayable game.
- `src/solver.js`: `think(game, mind)` returns the move, the reason in plain English, what rules
  out each other direction, and the planned route. `mind` holds the loop the bot is following.
- `src/main.js`: the canvas board, the four options, the bot's reading of the position, the record
  and the food-by-food log.

Run: `python3 -m http.server` from the repo root, then open http://localhost:8000/snake/.
Check the solver: `node snake/tools/bench.mjs 50 14 10` plays 50 seeded games on a 14×10 board,
with shortcuts and without. It fails if any loop misses a cell, the snake crashes, or its body
ever stops lying along the loop.

Keys: Space plays or pauses, → steps once, N starts a new game.
