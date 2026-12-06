# AGENTS.md

Static HTML5 canvas Asteroids clone. No build system, dependencies, bundler, tests, or CI — the repo is just `index.html`, `game.js`, and `favicon.svg`.

## Run / verify

- Open `index.html` directly in a browser, or run `npx serve .` and visit `http://localhost:3000`.
- There are no install, build, lint, or test commands. Verify changes manually in the browser.

## Wiring

- `index.html` loads `game.js` as a classic (non-module) script. No imports/exports; all code shares one global scope in `game.js`.
- Canvas is fixed at 800×600. `W`/`H` at the top of `game.js` and the `<canvas width height>` in `index.html` must change together.
- One loop in `game.js`: `requestAnimationFrame` with `dt` clamped to 0.05s. States are `playing` → `dead` (2s respawn) → `gameover`; Space restarts only from `gameover`.

## Conventions

- User-facing text (HUD, overlays, README) is Spanish. Keep new strings Spanish (e.g. `NIVEL`, `PUNTAJE`).
- Asteroid `size` is `3`=large, `2`=medium, `1`=small. `RADII`, `SPEEDS`, and `POINTS` are indexed by size; index `0` is unused.
- Input is keyed by `e.code`. Use `keys[...]` for held actions and `pressed(...)` for one-shot actions (it consumes the press).
- The playfield is toroidal: positions wrap via `wrap(v, max)`. Apply it to x/y in any new moving entity.

## Gotcha

- README describes power-ups and a "shooting star" asteroid, but `game.js` does not implement them. Treat `game.js` as the source of truth.
