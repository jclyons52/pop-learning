# 🌟 Pop Learning

A little suite of bright, tappable learning games for kids who are just starting to read — built for my daughter in prep, and free for anyone to use.

**▶️ Play it: https://jclyons52.github.io/pop-learning/**

Everything runs in the browser, works **offline**, and can be **installed as an app** on a phone, tablet, or computer (no app store, no ads, no sign-up to play — an optional free account lets grown-ups track progress).

## A guided daily plan

The home screen opens with **Today's Plan** — a short, adaptive ~10-minute
session (a warm-up, two focus games, and a number game) chosen to match where
your child is at. It uses **spaced review** and **mastery-gated stages**, so it
quietly advances as they're ready, builds a gentle **streak**, and celebrates
when the day's plan is done. _Little and often_ is what makes reading stick.

Grown-ups can see how it's going — and nudge the level — in the
**Grown-up Corner** (progress heat-grid, sticker shelf, per-game stats, and the
age-band + reading/numbers stage controls).

## Age bands

One plan engine, five curricula. Each child's profile carries an **age band** —
Pre-reader (3-4), Foundation (5-6), Year 1-2 (6-8), Year 3-4 (8-10) or Year 5-6
(10-12) — and the band decides which reading and numbers stages the day's plan
is drawn from and how long the session runs (3 to 6 steps, roughly 8–15
minutes). A band whose content hasn't shipped yet falls back to the nearest band
that has some, so nobody ever gets an empty plan. See `BANDS` in
[`shared/plan-core.js`](shared/plan-core.js).

## The games

34 games, grouped by skill on the home screen:

- **Letters & Sounds** — Alphabet Pop, Sound Match, First Sounds, Letter Trace
- **Blending & Word Building** — Sound It Out, Word Families, Rhyme Time, Magic e, Spell It
- **Phonics Patterns** — Digraphs, Blends, Vowel Teams
- **Reading** — Sight Words, Sentence Pop, Story Pop, Speed Words, Phonics Check
- **Numbers** — Counting Pop, Quick Count, Make Ten, Add & Take, Skip Count, Shape Pop, and for
  Years 3–6: Table Dash (times tables 2–12 + division, with a 60-second sprint), Fraction Pop
  (equivalence, comparing, adding, fraction ⇄ decimal ⇄ percent), Money & Time (change from $20,
  elapsed time, 12/24-hour, timetables) and Word Problems (two-step, with the working shown)

They follow evidence-based **systematic synthetic phonics** ordering (phonemic
awareness → letter-sounds → blending → patterns → connected text → fluency), with
a parallel early-numeracy track. See [`ROADMAP.md`](ROADMAP.md) for the plan.

All games speak using the device's built-in voice (it prefers an Australian/British English voice when one is available) and use big, chunky, kid-friendly buttons.

## Install it as an app

- **iPhone / iPad (Safari):** open the site, tap the **Share** button, then **Add to Home Screen**.
- **Android / Chrome / Desktop:** open the site and tap **Install as an app** (or use the browser's install icon in the address bar).

Once installed it opens full-screen like a normal app and works without internet.

## How it's built

The core app is plain HTML, CSS, and JavaScript — no build step, no runtime
dependencies. The optional teacher dashboard runs on a small Deno (Hono) server
backed by Deno KV.

```
index.html              hub / launcher + Today's Plan
parent.html             Grown-up Corner (progress, stickers, stage controls)
server.tsx              optional Hono server (login, teacher dashboard, device sync)
apps/                   one self-contained page per game
shared/pop.css          shared design system (the "crayon box" look)
shared/pop.js           speech, sparkle, PWA wiring, progress + activity tracking
shared/qrcode.js        vendored QR generator (MIT, offline)
shared/share.js         share / QR-code modal (Pop.showShareQR)
shared/data.js          bundled content (GENERATED from content/found/*; Pop.data shim)
shared/content.js       loads a band/area content pack on demand (PopContent)
shared/plan.js          the daily-plan engine (curriculum, mastery, streak)
content/manifest.json   band -> area -> pack file + games, graphemes, sight words
content/<band>/<area>.js  one content pack per age band and area
sounds/                 recorded phoneme clips + manifest (RECORDING.md)
manifest.webmanifest    install metadata
service-worker.js       offline caching (bump VERSION when files change)
icons/                  app icons (+ make_icons.py that generates them)
tests/                  unit tests (deno test)
scripts/                dev CLI tools (validate, stamp, syntax, split-audio)
```

## Running locally

The **core app is fully static** — to just play the games you need nothing more
than a static file server (a service worker won't register from `file://`):

```bash
python3 -m http.server 8000
# then open http://localhost:8000/
```

For the **teacher/parent dashboard** (sign up, login, student device-sync of
progress) there's an optional Deno server backed by [Deno KV](https://deno.com/kv).
To run it:

```bash
deno task dev
# then open http://localhost:8000/signup
```

Create an account from the sign-up page (`/signup`), then add students from the
dashboard. The server also serves the static app, so use it on whatever port
you want the whole thing on.

Teaching a class? `/dashboard/class` issues one 6-character **class code** for
the account. A child enters it once on their device and is added to the class
list under their own profile name — no typing by the teacher.

### How progress sync works

- On a device, background progress is stored in `localStorage` (fully offline).
- One tablet, several children: each **device profile** keeps its own
  `pop.<profileId>.studentId`, so the second child's play never overwrites the
  first child's mirror. Linking (`/api/link`) is per profile.
- A linked device pushes its current profile's own numbers to `POST /api/sync`
  — progress, the activity map, seconds played, streak, age band and stage
  pins — in one request, so the class table and the weekly report always read
  one child's data. `/api/progress` (progress only) is still served for a
  device on an older cached service worker.
- Sync is best-effort and re-triggers when the device comes back online, so the
  app keeps working with no connection.
- The dashboard is read-only for parents — progress lives on the device and is
  mirrored server-side for the teacher view. `/dashboard/student/:id/report`
  prints one A4 page (band and stage, secure skills, three things to practise
  next, streak, minutes, the week's grid) and offers a copy-out block to paste
  into a message to a teacher; nothing is emailed.

## Tests & checks

The app ships with **no build step and no runtime dependencies**, and the dev
checks install **nothing from any package registry**. Everything runs through
[Deno](https://deno.com) — its own bundled formatter, type-checker and test
runner (the validators use `node:` built-ins, which Deno provides). No `npm`.

```bash
deno task fmt        # format (deno fmt);  fmt:check verifies in CI
deno task syntax     # every inline + shared + content script parses
deno task validate   # content packs, game-data integrity, plan/cache contract, SW hash
deno task test       # unit tests for the plan logic, the packs, the server API
deno task check      # type-check the JSDoc-typed core + server (deno check)
deno task all        # all of the above (what CI runs)
```

`shared/plan-core.js` is **pure logic** (no DOM/storage) so it's unit-testable;
`shared/plan.js` is the thin browser wrapper around it. After editing any
precached file, run **`deno task stamp`** to refresh the service-worker asset
hash (the offline cache name includes it, so caches bust automatically — and
`validate` fails if you forget). CI runs everything on push
(`.github/workflows/ci.yml`).

## Content packs

Content is per age band and area, so a band's stories, word lists and maths sets
load and validate on their own instead of shipping in one file to every page:

- `content/<band>/<area>.js` — a data-only file that registers one
  `band/area` entry on `window.PopContentPacks` (`found`, `y12`, `y34`, `y56`,
  `pre`; areas `phonics`, `reading`, `maths`, `words`).
- `content/manifest.json` — band -> area -> pack file -> the game slugs it
  serves, plus the band's `graphemes` (what has been taught by the end of that
  band) and `sightWords` (heart words allowed before they are decodable).
- `shared/content.js` — `PopContent.load(band, area)` (a promise, cached in
  memory, falls back to `Pop.data` so a game never hangs) and
  `PopContent.loadBand(band)`.
- `shared/data.js` — **generated** from `content/found/*` by `deno task packs`,
  so the 27 games that read `Pop.data` at startup keep working unchanged.
- `service-worker.js` — precaches every pack (offline-first) but only the
  selected band's packs are executed.

Editing content: change the pack, then run `deno task packs` (rewrites
`shared/data.js`) and `deno task stamp`. `deno task validate` enforces the rest:
every manifest entry exists, no duplicate ids in a pack, every game slug is in
`plan-core` GAMES, text only uses graphemes taught by that band (or its sight
words), <= 40 KB per pack and <= 350 KB of packs in total.

## Regenerating the icons

The icons are produced by a small standalone script (Python standard library only):

```bash
python3 icons/make_icons.py
```

## Licence

Code is [MIT licensed](LICENSE) — free to use, adapt and share. Any recorded
voice clips added under `sounds/` are the author's own and shared under the same
terms unless noted otherwise. Made with ❤️.
