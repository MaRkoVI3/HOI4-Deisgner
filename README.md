# General Staff — Hearts of Iron IV designer

Design HOI4 divisions, tanks, planes and ships, research land doctrines, and
simulate land, air and naval battles. It's self-hosted and built to run on a Raspberry Pi 5.

- **Divisions**: 5 support slots plus a 5×5 battalion grid, 4 equipment years,
  7 templates, live stats, an advisor, terrain frontage fit, and export to an HOI4 `division_template`.
- **Tanks / Planes / Ships**: chassis, airframe or hull plus module slots with
  year and size limits, weight or displacement budgets, presets and full stat panels.
- **Doctrines**: 4 land doctrines with tiered research. The bonuses apply everywhere.
- **Battle**: seeded simulators with odds over 100 runs, a battle report and a log.
  - Land: hour by hour with the game's tactics, terrain and defines, plus generals
    (skills and land traits from the game), troop experience and supply.
  - Air: wings of your plane designs fight in 4-hour engagements for air superiority.
  - Naval: task forces of your ship designs with screens, capital ships, carriers and submarines.
- **Save / Share / Export / Compare** on every designer.
- **Accounts**: email and password, plus optional Google sign-in. Signed-in users keep
  designs and doctrine on the server. Guests save in their browser, and those designs
  move into the account when they sign in.

## Quick start

```bash
npm start          # http://localhost:3000
npm test           # stat engine + API tests
```

Requires Node.js 22.13+ and has **no dependencies**: there's no `npm install` and no build step.

For the Raspberry Pi (Docker, updates, backups, HTTPS, Google sign-in), see
**[docs/RASPBERRY-PI.md](docs/RASPBERRY-PI.md)**.

## How it's put together

```
public/                 front end (plain ES modules, no build)
  index.html
  css/app.css
  js/app.js             boot + header
  js/router.js          page routing (History API)
  js/store.js           user, doctrine, saved designs (server or localStorage)
  js/components.js      doctrine bar, sidebar, toolbar, export dialog
  js/ui.js              DOM helpers, picker, stat panels, toasts
  js/data/*.js          game data: battalions, modules, doctrines, presets
  js/calc/*.js          stat engines + battle simulator (pure functions)
  js/pages/*.js         one module per page
server/                 Node HTTP server (no framework)
  index.js              entry point, .env loading
  app.js                routes: /api/* + static files
  auth.js               scrypt passwords, sessions, Google OAuth
  db.js                 SQLite schema (node:sqlite)
scripts/backup.mjs      online database backup
test/                   node:test suites
```

### API

| Method | Path | |
| --- | --- | --- |
| GET | `/api/config` | `{ google, signups }` |
| GET | `/api/auth/me` | current user or `null` |
| POST | `/api/auth/register` | `{ email, password, name? }` |
| POST | `/api/auth/login` | `{ email, password }` |
| POST | `/api/auth/logout` | |
| GET | `/api/auth/google` | starts Google sign-in |
| GET/POST | `/api/designs` | list / create `{ kind, name, data }` |
| PUT/DELETE | `/api/designs/:id` | update / delete |
| GET/PUT | `/api/doctrine` | `{ doctrine }` |
| POST | `/api/share` | `{ kind, data }` → `{ id }` |
| GET | `/api/share/:id` | `{ kind, data }` |

`kind` is one of `division`, `tank`, `plane`, `ship`.

## Accuracy note

This version was rebuilt from the live Lovable site. Module names, costs, weights,
years, presets, doctrine bonuses and the frontage fit match the original. The
formulas behind the combat stats were reconstructed from what the site showed. The presets
land on or near the original numbers (for example, Panzer IV G, Bf 109E and
Fletcher DD match exactly), but other combinations can differ slightly. All the
numbers are in `public/js/data/` and `public/js/calc/` if you want to tune them.

The battle simulators are approximate combat, not patch-perfect predictions.
