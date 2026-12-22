# Bots, reasoned

Live: https://leochilds.github.io/minesweeper-bot/

A collection of small projects, each one a visualisation of a bot automating a puzzle or
simulation at a pace you can watch, showing why it does what it does.

Vanilla HTML/CSS/JS with ES modules, no build step and no dependencies.

| Project | What it does |
| --- | --- |
| [minesweeper/](minesweeper/) | Solves Minesweeper boards and explains every move. |

Run: `python3 -m http.server` from the repo root, then open http://localhost:8000.

## Layout

Each project is a self-contained directory at the repo root, served as-is by GitHub Pages:

```
<project>/
  index.html   the page
  style.css
  src/         ES modules; keep the logic separate from the view so it runs under Node
  tools/       headless checks, run with node
  README.md
```

The root `package.json` only marks `.js` files as ES modules for Node. Projects share nothing
else; anything two projects both need gets extracted when the second one needs it, not before.

## Adding a project

1. Create `<project>/` with the layout above, using relative paths only.
2. Add a card to the root `index.html` and a row to the table above.
