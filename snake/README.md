# Snake, reasoned

Live: https://leochilds.github.io/reasoned-bots/snake/

A bot that plays a grow-as-you-eat snake game until the snake fills the whole board, and explains
each move. It never crashes.

Before the game starts the bot draws a loop that visits every cell once. A snake that only follows
the loop cannot hit itself, but it is slow: about a quarter of the board's cells, squared, in
moves. So the bot takes shortcuts, under one rule: its body must always lie along the loop in
order, tail first. Then the stretch of loop between head and tail is empty, and the head may jump
forward to any cell of it and still have open loop ahead. Among those jumps it plans the fewest
moves to the food.

A shortcut leaves empty cells behind, shut inside the body's stretch of loop, and food that lands
there has to wait for the tail to pull clear. Once the board is half full that costs more than
shortcuts save, so the bot keeps to the loop from then on.

In the bench every seeded board was filled: 8×8 in 637 moves on average (990 by the loop alone),
14×10 in 2,849 (4,807) and 20×14 in 10,710 (19,448).

- `src/loop.js`: the loop, made by growing a random tree over 2×2 blocks of cells and walking
  around it.
- `src/game.js`: the board, the snake, seeded food, and `deal(w, h, seed)` for a replayable game.
- `src/solver.js`: `think(game, loop)` returns the move, the reason in plain English, what rules
  out each other direction, and the planned route.
- `src/main.js`: the canvas board, the four options, the bot's reading of the position, the record
  and the food-by-food log.

Run: `python3 -m http.server` from the repo root, then open http://localhost:8000/snake/.
Check the solver: `node snake/tools/bench.mjs 50 14 10` plays 50 seeded games on a 14×10 board,
with shortcuts and without. It fails if the loop misses a cell, the snake crashes, or its body
ever stops lying along the loop in order.

Keys: Space plays or pauses, → steps once, N starts a new game.
