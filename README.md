# 🌟 Pop Learning

Reading and number games for children from 3 to 12 — five age bands on one plan
engine, free for anyone to use.

**▶️ Play it: https://jclyons52.github.io/pop-learning/**

**Free. Works offline. No ads. No sign-up to play.** Everything runs in the
browser and can be **installed as an app** on a phone, tablet or computer — no
app store, no account needed. An optional free grown-up account exists only to
watch progress from another device; the games never ask a child for anything.

Its first job was reading for a child in prep. Its second job is a platform: the
same engine runs Year 5-6 comprehension and fractions, so a family can grow with
it and a teacher can hand it to a class.

## One plan engine, five levels

Every child's profile carries an **age band**, and the band _is_ the curriculum:

| Band                 | Ages  | Session | Reading                                        | Numbers                                            |
| -------------------- | ----- | ------- | ---------------------------------------------- | -------------------------------------------------- |
| Pre-reader (`pre`)   | 3-4   | 3 games | naming, colours, letters as pictures           | counting, shapes                                   |
| Foundation (`found`) | 5-6   | 4 games | sounds → blending → patterns → first reading   | counting, bonds, add & take                        |
| Year 1-2 (`y12`)     | 6-8   | 4 games | blending, sight words, vowel patterns, fluency | bonds & facts, patterns, shapes                    |
| Year 3-4 (`y34`)     | 8-10  | 5 games | vowel teams, fluency, word study, spelling     | tables, fractions, money & time, two-step problems |
| Year 5-6 (`y56`)     | 10-12 | 6 games | morphology, proofreading, comprehension        | fractions & percent, money & time, word problems   |

The band decides which **stages** the day's plan draws from and how long the
session runs (3 to 6 games, roughly 8-15 minutes). Within a band the plan opens
on the child's current stage, adds a **warm-up** from the stage just finished and
sometimes a **stretch** peek at the next one, and always ends on a number game.
Stages advance automatically once every game in the stage is mastered; a grown-up
can step the stage by hand in the Grown-up Corner. A band whose content has not
shipped falls back to the nearest band that has some, so nobody ever gets an
empty plan. See `BANDS` in [`shared/plan-core.js`](shared/plan-core.js).

## The games

34 games, each teaching one skill. The full list per band, in teaching order,
with the mastery rule for each game, is the **curriculum map**
([`curriculum.html`](curriculum.html), linked from the Grown-up Corner, one
printable page per band).

- **Letters & Sounds** — Alphabet Pop, Sound Match, First Sounds, Letter Trace
- **Blending & Word Building** — Sound It Out, Word Families, Rhyme Time, Magic e, Spell It
- **Phonics Patterns** — Digraphs, Blends, Vowel Teams
- **Reading** — Sight Words, Sentence Pop, Story Pop, Speed Words, Phonics Check
- **Word Study** (Year 3+) — Word Builders, Spelling Rules, Homophones, Proofread
- **Numbers** — Counting Pop, Quick Count, Make Ten, Add & Take, Skip Count, Shape Pop
- **Numbers, Years 3-6** — Table Dash (tables 2-12 + division, with a 60-second
  sprint), Fraction Pop (equivalence, comparing, fraction ⇄ decimal ⇄ percent),
  Money & Time (change from $20, elapsed time, 12/24-hour, timetables) and Word
  Problems (two-step, with the working shown)

Reading follows evidence-based **systematic synthetic phonics** (phonemic
awareness → letter-sounds → blending → patterns → connected text → fluency →
comprehension and morphology), with a parallel numeracy track. See
[`ROADMAP.md`](ROADMAP.md) for what is next.

All games speak with the device's built-in voice (Australian/British English
preferred where available) and use big, chunky, kid-friendly buttons.

## A guided daily plan

The home screen opens with **Today's Plan** — a short, adaptive session chosen to
match where the child is at, built from the band's stages plus **spaced review**
and **mastery-gated progression**. It quietly advances as they are ready, builds
a gentle **streak**, and celebrates when the day's plan is done. _Little and
often_ is what makes reading stick.

Grown-ups get a **Grown-up Corner** (`parent.html`): profiles and age band per
child, a progress heat-grid, the sticker shelf, per-game stats, the reading and
numbers stage steppers, a printable weekly report, and the curriculum map.

## Install it as an app

- **iPhone / iPad (Safari):** open the site, tap **Share**, then **Add to Home Screen**.
- **Android / Chrome / Desktop:** open the site and tap **Install as an app** (or
  the install icon in the address bar).

Once installed it opens full-screen like a normal app and works without internet.

## How it's built

The core app is plain HTML, CSS and JavaScript — no build step, no runtime
dependencies, no registry installs. The optional teacher dashboard runs on a
small Deno (Hono) server backed by Deno KV.

```
index.html              hub / launcher + Today's Plan
parent.html             Grown-up Corner (progress, stickers, band + stage controls)
placement.html          the level check (sets a band and a starting stage)
curriculum.html         GENERATED curriculum map — one printable page per band
server.tsx              optional Hono server (login, teacher dashboard, device sync)
apps/                   one self-contained page per game
shared/pop.css          shared design system (the "crayon box" look)
shared/pop.js           speech, sparkle, PWA wiring, progress + activity tracking
shared/qrcode.js        vendored QR generator (MIT, offline)
shared/share.js         share / QR-code modal (Pop.showShareQR)
shared/data.js          bundled content (GENERATED from content/found/*; Pop.data shim)
shared/content.js       loads a band/area content pack on demand (PopContent)
shared/plan-core.js     the curriculum: bands, stages, games, skills, mastery (pure)
shared/plan.js          the daily-plan engine's browser wrapper
content/manifest.json   band -> area -> pack file + games, graphemes, sight words
content/<band>/<area>.js  one content pack per age band and area
sounds/                 recorded phoneme clips + manifest (RECORDING.md)
manifest.webmanifest    install metadata
service-worker.js       offline caching (bump VERSION when files change)
icons/                  app icons (+ make_icons.py that generates them)
tests/                  unit tests (deno test)
scripts/                dev CLI tools (validate, curriculum, new-item, packs, stamp)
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

## The curriculum map

```bash
deno task curriculum     # writes curriculum.html from shared/plan-core.js
```

One page per band: the stages in teaching order, the games in each stage, the
skill each game targets (from `SKILLS` in `shared/plan-core.js`) and the rule that
counts as mastery — 10 attempts at 75% or better for a recall game, played once
for a look-and-say game. It is generated, never hand-edited: `deno task validate`
re-renders it and fails if the page on disk disagrees with the plan, so a change
to a band and the page a parent reads are one commit.

## Content packs

Content is per age band and area, so a band's stories, word lists and maths sets
load and validate on their own instead of shipping in one file to every page:

- `content/<band>/<area>.js` — a data-only file that registers one
  `band/area` entry on `window.PopContentPacks` (bands `pre`, `found`, `y12`,
  `y34`, `y56`; areas `phonics`, `reading`, `maths`, `words`, `spelling`).
- `content/manifest.json` — band -> area -> pack file -> the game slugs it
  serves, plus the band's `graphemes` (what has been taught by the end of that
  band) and `sightWords` (heart words allowed before they are decodable).
- `shared/content.js` — `PopContent.load(band, area)` (a promise, cached in
  memory, falls back to `Pop.data` so a game never hangs) and
  `PopContent.loadBand(band)`.
- `shared/data.js` — **generated** from `content/found/*` by `deno task packs`,
  so the games that read `Pop.data` at startup keep working unchanged.
- `service-worker.js` — precaches every pack (offline-first) but only the
  selected band's packs are executed.

### Adding content without touching code

```bash
deno task new-item  --band y34 --game story-pop --slug the-lighthouse
deno task new-story --band y34 --slug the-lighthouse --title "The Lighthouse"
```

`new-item` works out which pack and which item shape the game needs, appends a
correctly shaped placeholder (every rule in `scripts/packs.ts` already satisfied),
writes the `content/manifest.json` entry and the service-worker `PRECACHE` line
if the pack does not exist yet, re-stamps the offline cache, and then re-validates
the whole tree — restoring every file it touched if anything fails. Write the real
text into the item it drops and you are done: no hand edits to `data.js`,
`plan-core.js`, `index.html` or the service worker.

Word-level phonics rows (`cvc`, `digraphs`, `blends`, `vowelTeams`, `magicE`) and
spelling items are still hand-written: they need a real word, a pattern and a
spoken sound, which no scaffold can invent. Add them to the pack, then run
`deno task all`.

## The game contract

A game only exists when it is wired into all five places, and `deno task validate`
checks all of them, per game, with a message naming the slug:

1. `apps/<slug>.html` — the page
2. `GAMES` in `shared/plan-core.js` — the catalogue the plan thinks in
3. a stage in at least one band's `reading`/`numbers` ladder — where it is played
4. a category tile in `index.html` — how a child finds it without the daily plan
5. a line in the service-worker `PRECACHE` — so it opens offline

Plus one line of `SKILLS`, so the curriculum map can say what it teaches. The
reverse is checked too: a tile, a page, a skill line or a catalogue entry that no
band stage uses is an **orphan** and fails the build. That is what stops the suite
rotting as content grows.

## Tests & checks

The app ships with **no build step and no runtime dependencies**, and the dev
checks install **nothing from any package registry**. Everything runs through
[Deno](https://deno.com) — its own bundled formatter, type-checker and test
runner (the validators use `node:` built-ins, which Deno provides). No `npm`.

```bash
deno task fmt        # format (deno fmt);  fmt:check verifies in CI
deno task syntax     # every inline + shared + content script parses
deno task validate   # content packs, the game contract, the curriculum map, SW hash
deno task curriculum # regenerate curriculum.html from plan-core
deno task test       # unit tests: plan logic, packs, contract, server API
deno task check      # type-check the JSDoc-typed core + server + tools (deno check)
deno task all        # all of the above (what CI runs)
```

`shared/plan-core.js` is **pure logic** (no DOM/storage) so it's unit-testable;
`shared/plan.js` is the thin browser wrapper around it. After editing any
precached file, run **`deno task stamp`** to refresh the service-worker asset
hash (the offline cache name includes it, so caches bust automatically — and
`validate` fails if you forget). CI runs everything on push
(`.github/workflows/ci.yml`).

## Regenerating the icons

The icons are produced by a small standalone script (Python standard library only):

```bash
python3 icons/make_icons.py
```

## Licence

Code is [MIT licensed](LICENSE) — free to use, adapt and share. Any recorded
voice clips added under `sounds/` are the author's own and shared under the same
terms unless noted otherwise. Made with ❤️.
