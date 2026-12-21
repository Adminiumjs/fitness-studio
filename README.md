# Fitness Studio

A class studio app for [Adminium](https://adminium.dev): yoga, pilates, barre, dance, martial arts and boutique gyms, with
one or several locations. A weekly timetable, bookings by membership, pack or drop-in, a waiting list, check-in at the
door, and pay for instructors, all on your own database.

**In development.** The tables, their rules, the staff roles by location and the sample studio are here. The member and
staff screens are not, and there is no release yet.

## What is in the repo

| Path | What |
|---|---|
| `manifest.json` | What Adminium installs. Written from `src/manifest/` by `npm run manifest:draft`; never edited by hand. |
| `src/manifest/` | The tables and their rules, the roles, the dashboard pages. |
| `src/manifest/pending.ts` | What waits for an Adminium release that can run it, and why. |
| `seeds/fitness-studio.sample.json` | The sample: Hafenlicht Studio, a made-up studio in Hamburg with two locations. |
| `db/` | The same tables and rows as PostgreSQL files, written by `npm run sample`. |
| `src/contract/` | The app installed on a built Adminium, on SQLite, PostgreSQL and MySQL. |

## Work on it

```bash
npm install
npm test
npm run build
```

After a change in `src/manifest/` or `src/data/`, run `npm run manifest:draft` and `npm run sample`; a test fails while
the written files are behind.

The contract needs an Adminium checkout with its server and dashboard built:

```bash
ADMINIUM_REPO=/path/to/adminium npm run contract
```

## Licence

MIT
