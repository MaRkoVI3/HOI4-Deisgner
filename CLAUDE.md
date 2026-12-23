# Notes for Claude Code

General Staff is a HOI4 designer: a no-build front end in `public/` and a
zero-dependency Node server in `server/` with SQLite via `node:sqlite`.
It's deployed with Docker on a Raspberry Pi 5 (see `docs/RASPBERRY-PI.md`).
GitHub Actions (`.github/workflows/`) runs the tests and a Docker smoke test on every
push, and publishes an amd64+arm64 image to ghcr.io. Keep `npm test` green.
`docker-compose.public.yml` and `deploy/` put nginx, HTTPS and DuckDNS in front of it;
the Pi installs every new `main` image by itself, so a push to `main` goes live.

## Commands
- `npm start`: serve on :3000 (`PORT`, `DATA_DIR` env vars)
- `npm run dev`: same, restarts on server file changes
- `npm test`: `node --test` over `test/*.test.js`. `test/pages.test.js` mounts every page in
  the small fake DOM in `test/helpers/fakedom.js` and clicks through it.
- `npm run import:hoi4 -- "<game folder>"`: regenerate `public/js/data/hoi4/` from an
  installed HOI4 (or set `HOI4_PATH`). The output is generated: never edit it by hand;
  read it through `public/js/data/game.js`. The parser is `scripts/pdx/parse.mjs`.
  Besides units, equipment, modules and doctrines it writes `combat.js`: combat tactics,
  terrain and the NMilitary defines that `calc/battle.js` simulates with, the land
  leader skills and traits (`calc/leader.js`), and the NAir and NNavy defines that
  `calc/airbattle.js` and `calc/navalbattle.js` use.
- `npm run import:icons -- "<game folder>"`: extract icons (.dds → PNG) to
  `public/assets/hoi4/` and write `public/js/data/hoi4/icons.js`. Run after import:hoi4.
  It also extracts the interface textures in `public/assets/hoi4/ui/` (metal frames,
  buttons, bars) that the HOI4 theme at the end of `public/css/app.css` uses.
  Pages get icons through `gameIcon()` in `public/js/gameicons.js`, which also maps
  the designers' own ids to game ids.

## Ground rules
- Keep it dependency-free unless there's a strong reason: the Pi deploy has no
  `npm install` step. If you add a package, update the Dockerfile too.
- The front end is plain ES modules loaded directly by the browser. There's no
  bundler, so import paths must include `.js`.
- Game data lives in `public/js/data/`. Stat formulas live in `public/js/calc/`
  as pure functions, which are shared by the pages and the tests. Change data or formulas
  there, then run `npm test`. Formulas follow the game: `calc/designer.js` for
  tanks/planes/ships (frames, slots, module rules, upgrades), `calc/division.js` for
  battalions built from their equipment. `test/calc.test.js` and `test/designer.test.js`
  pin values derived from the game files (7/2 Infantry, Panzer IV G, presets, frontage fit).
- Pages (`public/js/pages/*.js`) export `mount(root)` and return a cleanup function.
  DOM is built with `h()` from `public/js/ui.js`.
- Saved design shape: division `{ name, year, support[5], grid[5][5], equipment? }` with
  game sub-unit ids, `equipment` mapping a chassis archetype to a tank design;
  tank/plane/ship `{ name, year, frame, modules: { slotId: moduleId|null }, upgrades }`
  with game equipment/module ids. Old saved designs must keep loading: `normalize()` in
  each page drops unknown ids, and `public/js/data/legacy.js` maps the old site ids.
- Doctrine state (stored as an opaque blob by the server): `{ v: 2, grand: { folder: id },
  sub: { track: id|null }, mastery: { subId: n } }`. `normalizeDoctrine()` in
  `calc/doctrine.js` also converts the old `{ active, research }` shape.
- The server enforces same-origin for writes (Origin check + JSON content type),
  hashes session tokens, and uses scrypt for passwords. Keep those properties.
- Content-Security-Policy is set in `server/app.js`. Inline scripts are blocked,
  so don't add `<script>` blocks or `on*=` attributes to HTML.
