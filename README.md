# Fitness Studio

A class studio on your own database, installed into [Adminium](https://adminium.dev): yoga, pilates, reformer, barre, dance,
martial arts and boutique gyms, with one or several locations. One studio, one app: the timetable members book from, and the
screens the team works in.

The sample is **Hafenlicht Studio**, a made-up studio in Hamburg with two locations.

## What it does

- **For members** (the studio's own pages): the timetable by location, booking by membership, class pack, intro offer or
  single price, picking a spot on the reformer, a waiting list that books by itself, a pass with a QR code, their membership
  and packs, pausing, cancelling and withdrawing online, their data and their account. Eight languages, light and dark.
- **For parents and guardians**: children in the same account, booked, paid and signed for by them. A child has no sign-in; a
  teenager can have one that books and never buys.
- **For the team**: today at a glance, the roster and check-in, walk-ins, substitutes, the weekly timetable per room, members
  and their notes, prices, instructors and what each class pays them, reports, settings and a guided set-up. A check-in tablet
  for the door.

Every person reads only what is theirs: a manager and the front desk their location, an instructor their own classes, a
guardian their own children. Adminium holds the rules when a row is saved. A page can't get round them.

## What it needs

- Adminium **0.4.14** or later, on SQLite, PostgreSQL or MySQL.
- E-mail set up in Adminium, for sign-in codes, bookings and receipts.
- **Public pages allowed**, so members can open the timetable: set `ADMINIUM_PUBLIC_API_ORIGINS=self` in Adminium's
  environment and restart it, then switch on the public API on the app's page. Without it the members' pages can't start.
- **The database's currency set before the sample is added**, under the connection's settings: the made-up memberships are in
  that currency, and with none set they are left uncounted.
- Nothing else. The add-ons below are offered at install:

| Add-on | What it adds | Without it |
|---|---|---|
| **Offers & gift cards** | Class packs, intro offers, gift cards. | Memberships and single classes only. |
| **Earnings** | Statements for freelance instructors, one line a class. Add each of them there as a payee with a code, and choose it under Instructors › Pay. | What a class pays is worked out and shown; paying is up to you. |
| **Forms** | Optional health questions, read by you and by whoever teaches a member's next class. | Nobody is asked about their health. |
| **Holiday calendars** | Public holidays to copy into closed days. | Closed days are typed in. |
| **Invoices** | Invoices and credit notes. | Adminium's own receipts. |
| **Stripe**, **PayPal** | Paying online: cards, direct debit, PayPal. | The desk records transfers and receipts of your own till. |

Your team signs in with Adminium's own accounts. Invite each person under **People** with their role; once they have signed
in and set up their second factor, say where they work under **Settings › Locations, rooms and classes**, and link an
instructor's sign-in on their sheet and a tablet's under **Settings › Tablets by the door**.

The app records no cash. A till is a till's work: type the number of its receipt.

## Your own duties

The app brings the cancel button, the 14 days to withdraw, the receipts and drafts of the legal texts. The texts themselves,
the amount of a flat fee, the till and more stay yours. Studio › Points to check in Adminium lists what a lawyer or a
tax adviser in your country looks at, and what we chose: [what stays the studio's own duty](docs/studio-duties.md)
([deutsch](docs/studio-duties.de.md)). Nothing here is legal advice.

## E-mails and texts

The studio writes to members about their classes, their membership and their money, in the language they read in, and to
guardians about their children's classes. Reminders can be turned off. Texts go only to people who ticked the box, through
your own Twilio or Telnyx account. Every template can be changed in Adminium › Email templates. What is sent, to whom and
when is written down in `src/manifest/outbox.ts`; the words are in `src/manifest/mail-words/`.

## Your own words

Every word of the pages can be changed in Adminium › Translations, in each of the eight languages. A page shows it at the next reload, and an
update of the app keeps it. A few words are fixed there: the buttons whose text the law gives, and the sentences a receipt or a
consent repeats as they were shown.

## Updating

### Updating to 0.1.4

0.1.4 needs Adminium **0.4.14** or later, as 0.1.3 did. It updates a studio in place, changes no table and keeps every row.
A member's page that is still open shows what is new after a reload.

- **Studios that take no payments online:** a member who owed a flat fee for a late cancel, or for a debit their bank returned,
  had a **Pay** button on their Membership page. It could not work, and said "That didn't work. Nothing was changed. Try again."
  The button is gone. The page says "Please ask the studio how to pay.", as the e-mail about it does.
- **Studios that take payments online:** the **Pay** button stays as it was.
- **Every studio with a flat fee:** before a member books or cancels, and in the help, the page says that they may be asked for
  the fee. It no longer promises a pay link. The amount and the rules are the same.
- **If you changed one of these sentences** yourself in Adminium › Translations, yours stays. Read it once more.
- **The team's screens** are as they were.

## Looks

Three looks come with it, Tempo, Soft and Poster, with your own colour and logo. A studio can also wear a skin package of its
own: `public/skin-contract.json` says what it may draw, and `skins/harbour` is a small example. Adminium's guide:
[your own skin](https://adminium.dev/guides/shop-skins/).

## Work on it

```bash
npm install
npm run dev
```

Open the address Vite prints. It runs the sample studio in the page and keeps nothing. The member side is at `/?as=lena`. The
staff side is at `/?side=staff&as=katrin` (the owner), `jonas` (a manager), `mia` (the front desk), `anna` (an instructor) or
`kiosk-o` (the tablet by the door). `&now=2026-10-15T17:05` sets the clock, `&look=soft` the look, and `&waits` shows the staff
pages on an Adminium that has none of the open doors yet.

| Script | What it does |
|---|---|
| `npm run dev` | The sample studio, for working on a screen. |
| `npm run build` | Write `manifest.json`, check the types, build the sample to `dist/`. |
| `npm run build:surface` | Build the two sides Adminium serves, to `dist-surface/`. |
| `npm run build:demo` | Build the sample for the demo card on adminium.dev, to `dist/`, and check its size. |
| `npm run manifest` | Write `manifest.json` from `src/manifest/`. |
| `npm run words` | File each word in the part of the side that says it, and write `translations/index.json`. |
| `npm run sample` | Write the sample to `seeds/` and `db/`. |
| `npm test` | Run the tests. Those that need a built Adminium are skipped without one. |
| `npm run contract` | Install the app on a built Adminium and drive it as each role. |
| `npm run visual` | Photograph the pages, compare them, and check them with axe. |

A test fails while a written file is behind its source.

The contract needs an Adminium checkout with its server and dashboard built. SQLite always runs; PostgreSQL and MySQL run when
their addresses are set:

```bash
ADMINIUM_REPO=/path/to/adminium TEST_POSTGRES_URL=postgres://… TEST_MYSQL_URL=mysql://… npm run contract
```

`MAIL_OUT=/some/folder` also writes every e-mail it sent there, in English and German, to be read.

## What is where

| Path | What |
|---|---|
| `manifest.json` | What Adminium installs. Written, never edited by hand. |
| `src/manifest/` | The tables and their rules, roles, pages, public doors, e-mails and texts. |
| `src/screens/` | The member's pages and the team's. |
| `src/data/`, `src/staff/` | How each side reads and writes: live, or the sample in the page. |
| `src/skin/`, `skins/`, `skin-contracts/` | A studio's own skin: what it may draw, an example, and every released contract. |
| `src/legal/` | Drafts of the legal texts, and the points to check (`points.json`, in the manifest for Adminium's own page). No lawyer or tax adviser has read them. |
| `translations/` | Every word, in eight languages, in the shape Adminium reads: `customer`, `staff`, `shared` and `manifest`. `src/demo/words/` holds the demo's own. |
| `seeds/`, `db/` | The sample, and the same tables and rows as PostgreSQL files. |
| `src/contract/`, `e2e/visual/` | The app on a real Adminium, and in a real browser. |
| `docs/` | What stays the studio's own duty. |

## Licence

[MIT](LICENSE) © 2026 Mohamed Sofi.

## Building on this app with a coding agent

The Adminium skills teach Claude Code, Codex and other agents to build and change an app: `npx skills add Adminiumjs/skills`.
