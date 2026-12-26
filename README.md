# Bots, reasoned

Live: https://leochilds.github.io/reasoned-bots/

A collection of small projects, each one a visualisation of a bot automating a puzzle or
simulation at a pace you can watch, showing why it does what it does.

Vanilla HTML/CSS/JS with ES modules, no build step and no dependencies.

| Project | What it does |
| --- | --- |
| [minesweeper/](minesweeper/) | Solves Minesweeper boards and explains every move. |
| [sudoku/](sudoku/) | Solves Sudoku grids by deduction alone, one explained step at a time. |
| [cube/](cube/) | Shuffles a 3×3×3 twist cube in 3D and solves it by a beginner or an advanced method. |
| [merge/](merge/) | Plays a slide-and-merge tile game to 2048 and beyond by looking ahead. |
| [snake/](snake/) | Grows a snake until it fills the board, taking only shortcuts it can prove safe. |
| [stack/](stack/) | Turns and steers falling pieces into a well to complete rows, weighing every place each can still reach. |

Run: `python3 -m http.server` from the repo root, then open http://localhost:8000.

## Layout

Each project is a self-contained directory at the repo root, served as-is by GitHub Pages:

```
<project>/
  index.html   the page
  style.css    board styles; the rest comes from ../shared/base.css
  src/         ES modules; keep the logic separate from the view so it runs under Node
  tools/       headless checks, run with node
  README.md
```

`shared/` holds what more than one project uses: `base.css` (palette, page layout, controls, the
reasoning overlay and the side panel) and `rng.js` (a seeded random generator, so any board can be
replayed). A project's own `style.css` only styles its board. Code moves into `shared/` when a
second project needs it, not before.

The root `package.json` only marks `.js` files as ES modules for Node.

## Adding a project

1. Create `<project>/` with the layout above, using relative paths only.
2. Add a card to the root `index.html` and a row to the table above.
