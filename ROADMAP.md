# 🗺️ Pop Learning — roadmap

How the suite grows: **one plan engine, five levels**. Each age band is a whole
curriculum — its own reading ladder, numbers ladder and session length — so
reaching a new age is a content job, not a rewrite. The five bands follow the
Australian Foundation → Year 6 literacy and numeracy progression, with reading
ordered by evidence-based **systematic synthetic phonics** (the "science of
reading").

**The promise, unchanged as the suite grows:** free, works offline, no ads, and
no sign-up to play. A child taps a game and plays. The optional grown-up account
exists to watch progress from another device, never to gatekeep play.

**Guiding principle:** build _just ahead_ of where a learner is — not everything
at once. Each game stays one-tap-simple, and every game teaches exactly one skill
the curriculum map can name.

---

## ✅ Shipped

**The engine**

- **Bands** — Pre-reader (3-4), Foundation (5-6), Year 1-2 (6-8), Year 3-4
  (8-10), Year 5-6 (10-12). The band decides the stages the day's plan draws
  from and how long a session runs (3 to 6 games, about 8-15 minutes).
- **Daily plan** — a warm-up from the stage just finished, focus games from the
  current stage, an occasional stretch peek ahead, always a number game. Spaced
  review, mastery-gated stage progression (automatic, with a parent override in
  the Grown-up Corner), a gentle streak and a finish celebration.
- **Mastery rules** — a recall game is mastered at 10 attempts with 75% accuracy;
  a look-and-say game is mastered once played. The same rule is printed on the
  curriculum map, so what a parent reads is what the app does.
- **The level check** (`placement.html`) — a dozen questions set the band and the
  starting stage; a grown-up can override either one.
- **Curriculum map** (`curriculum.html`) — generated from `plan-core.js`: every
  band, its stages in teaching order, the games in each stage, the skill each
  game targets and its mastery rule. One printable page per band, linked from the
  Grown-up Corner.
- **Grown-up Corner** (`parent.html`) — a profile and age band per child, a
  progress heat-grid, the sticker shelf, per-game stats, the stage steppers and a
  printable weekly report.
- **Content packs** (`content/<band>/<area>.js` + `content/manifest.json`) —
  each band's phonics, reading, maths, words and spelling content in its own file,
  loaded on demand by `shared/content.js` and validated per band (graphemes,
  duplicate ids, game slugs, size budget).
- **Authoring CLI** — `deno task new-item` / `deno task new-story` add a
  correctly shaped, validated content entry and wire the manifest and offline
  cache, so content grows without hand edits to `data.js`, `plan-core.js`,
  `index.html` or the service worker.
- **The game contract** — a game needs a page, a `GAMES` entry, a stage in a band,
  a home-screen tile, a `PRECACHE` line and a skill line. Anything left behind in
  one of those places is an orphan and fails `deno task validate`.
- **Optional teacher dashboard** — Deno + Deno KV: class codes, device sync and a
  one-page weekly report.

**Pre-reader (3-4)** — Animal Pop, Color Splat, Alphabet Pop, Where Is It?,
Letter Trace, Sound Match, First Sounds, Sound It Out, Counting Pop, Quick Count,
Shape Pop. Naming and hearing sounds, not blending yet.

**Foundation (5-6)** — the full first ladder: Alphabet Pop, Sound Match, First
Sounds, Letter Trace, Sound It Out (with a 🐢 slow successive-blending mode),
Word Families, Rhyme Time, Magic e, Spell It, Digraphs, Blends, Vowel Teams, Sight
Words, Sentence Pop, Story Pop, Speed Words, Phonics Check, Counting Pop, Quick
Count, Make Ten, Add & Take, Skip Count, Shape Pop.

**Year 1-2 (6-8)** — blending assumed: the pattern and sight-word ladder plus
bonds, facts, patterns and shapes.

**Year 3-4 (8-10)** — vowel teams, fluency and comprehension, and the word-study
ladder: Word Builders (morphology), Spelling Rules, Homophones, Proofread.
Numbers: Table Dash (tables 2-12 and division, 60-second sprint), Fraction Pop,
Money & Time, Word Problems.

**Year 5-6 (10-12)** — the same word-study ladder with harder morphology,
proofreading and comprehension passages, and number work on fractions, percent,
money, time and two-step problems.

---

## 🔭 Next

In priority order. Everything here is content and depth on the existing engine.

- [ ] **10x the content** — more passages, stories, decodable sentences and
      sight-word sets per band, and deeper digraph/blend/vowel-team word banks. The
      authoring CLI and the per-band packs exist so this is authoring, not code.
- [ ] **Word-level scaffolding** — extend `new-item` to the phonics rows (`cvc`,
      `digraphs`, `blends`, `vowelTeams`, `magicE`) behind `--word/--pattern/--sound`
      prompts, so only genuinely hand-written content stays manual.
- [ ] **Decodable reader library** — short multi-page readers that use only the
      phonics taught so far, with tap-to-hear words, sitting after Story Pop.
- [ ] **Band handover** — a gentle "ready for the next band" prompt when a child
      has mastered the last stage of theirs, instead of a silent switch.
- [ ] **Parent settings per child** — choose which stages or sets are active, and
      several child profiles on one device (progress reset already lives in the
      Grown-up Corner).
- [ ] **Handwriting accuracy** — optional stroke-order guidance and gentle
      "stay on the line" feedback in Letter Trace.
- [ ] **Numeracy depth** — teen-number place value, doubles and near-doubles, and
      simple money counting in the earlier bands.

## 🚫 Deliberately avoiding

- Feature creep — each game must stay simple enough for a 5-year-old alone.
- Heavy gamification that competes with the reading (no lives, energy or timers
  on the early bands).
- Anything that needs an account, a connection or an ad to play.
- Content the curriculum map cannot name: if a game's skill cannot be said in one
  line, it isn't ready.

---

_Pedagogy note: reading follows structured-literacy ordering (phonemic awareness
→ letter-sounds → blending CVC → digraphs/blends → long vowels → connected text →
fluency → comprehension → morphology and spelling), and each band starts where
the previous one left off rather than repeating it. Many "sight words" are partly
decodable — the tricky part is taught explicitly rather than learned by rote._
