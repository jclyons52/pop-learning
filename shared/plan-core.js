// @ts-check
/* ===========================================================
   Pop Learning — pure planning logic
   No DOM, no storage, no Date.now: every function takes the
   state it needs. This is what the unit tests exercise.
   Loaded in the browser (sets window.PopPlanCore) and required
   by Node tests (module.exports).
   =========================================================== */

/** @typedef {{ seen:number, right:number }} ItemStat */
/** @typedef {Record<string, Record<string, ItemStat>>} ProgressMap */
/** @typedef {Record<string, Record<string, number>>} ActivityMap  date -> slug -> hits */
/** @typedef {Record<string, number|null|undefined>} Overrides */
/** @typedef {{ name:string, games:string[] }} Stage */
/** @typedef {'recall'|'flash'|'build'} GameKind */
/** @typedef {{ name:string, gid:(string|null), kind:GameKind }} Game */
/** @typedef {{ last:(string|null), count:number }} StreakState */
/** @typedef {{ date:string, steps:Array<[string,string]> }} Plan */
/** @typedef {{ progress:ProgressMap, activity:ActivityMap, overrides:Overrides, today:string, band?:string, rng?:(()=>number) }} PlanState */
/** @typedef {{ key:string, label:string, ages:string, steps:number, reading:Stage[], numbers:Stage[] }} Band */

(function () {
  "use strict";

  var STEPS_PER_DAY = 4; // the `found` band's session length; other bands set their own
  var DONE_HITS = 3; // interactions in a game today = "played it"
  var MASTER_SEEN = 10; // recall game: attempts before mastery counts
  var MASTER_ACC = 0.75; // recall game: accuracy for mastery

  /** @type {Record<string, Game>} */
  var GAMES = {
    "animal-pop": { name: "Animal Pop", gid: null, kind: "flash" },
    "color-pop": { name: "Color Splat", gid: null, kind: "flash" },
    "where-is-it": { name: "Where Is It?", gid: "where-is-it", kind: "recall" },
    "alphabet-pop": { name: "Alphabet Pop", gid: null, kind: "flash" },
    "sound-match": { name: "Sound Match", gid: "sound-match", kind: "recall" },
    "first-sounds": { name: "First Sounds", gid: "first-sounds", kind: "recall" },
    "letter-trace": { name: "Letter Trace", gid: "trace", kind: "build" },
    "sound-it-out": { name: "Sound It Out", gid: null, kind: "flash" },
    "spell-it": { name: "Spell It", gid: "spell", kind: "recall" },
    "word-families": { name: "Word Families", gid: null, kind: "flash" },
    "rhyme-time": { name: "Rhyme Time", gid: "rhyme", kind: "recall" },
    "magic-e": { name: "Magic e", gid: null, kind: "flash" },
    "sentence-pop": { name: "Sentence Pop", gid: null, kind: "flash" },
    "sight-words": { name: "Sight Words", gid: null, kind: "flash" },
    "digraphs": { name: "Digraphs", gid: null, kind: "flash" },
    "blends": { name: "Blends", gid: null, kind: "flash" },
    "vowel-teams": { name: "Vowel Teams", gid: null, kind: "flash" },
    "story-pop": { name: "Story Pop", gid: "story", kind: "recall" },
    "speed-words": { name: "Speed Words", gid: "speed", kind: "recall" },
    "phonics-check": { name: "Phonics Check", gid: "phonics-check", kind: "recall" },
    "word-builders": { name: "Word Builders", gid: "wordbuild", kind: "recall" },
    "spelling-rules": { name: "Spelling Rules", gid: "spellrule", kind: "recall" },
    "homophones": { name: "Homophones", gid: "homophone", kind: "recall" },
    "proofread": { name: "Proofread", gid: "proofread", kind: "recall" },
    "counting-pop": { name: "Counting Pop", gid: null, kind: "flash" },
    "quick-count": { name: "Quick Count", gid: "subitise", kind: "recall" },
    "make-ten": { name: "Make Ten", gid: "bonds", kind: "recall" },
    "add-take": { name: "Add & Take", gid: "addtake", kind: "recall" },
    "skip-count": { name: "Skip Count", gid: "skip", kind: "recall" },
    "shapes": { name: "Shape Pop", gid: "shapes", kind: "recall" },
    // Year 3-6 numeracy: fact fluency, fractions, money/time and two-step problems
    "table-dash": { name: "Table Dash", gid: "tables", kind: "recall" },
    "fraction-pop": { name: "Fraction Pop", gid: "fraction", kind: "recall" },
    "money-time": { name: "Money & Time", gid: "money", kind: "recall" },
    "word-problems": { name: "Word Problems", gid: "wordproblems", kind: "recall" },
  };

  /** What each game teaches, in one line. This is the left column of the
      curriculum map (`deno task curriculum`) and the answer to "what is this
      game for?" everywhere else. Every slug in GAMES must have one — the
      validator fails an orphan skill line either way round.
      @type {Record<string,string>} */
  var SKILLS = {
    // --- naming and first words
    "animal-pop": "Vocabulary: naming animals from pictures",
    "color-pop": "Vocabulary: colour names, heard and shown",
    "where-is-it": "Vocabulary: choosing the picture that matches a word",
    // --- letters, sounds and phonemic awareness
    "alphabet-pop": "Letter names and sounds, A to Z",
    "sound-match": "Hearing a sound and finding its letter",
    "first-sounds": "Phonemic awareness: the first sound in a word",
    "letter-trace": "Letter formation, traced by finger or stylus",
    // --- blending and building words
    "sound-it-out": "Blending sounds into a word",
    "spell-it": "Encoding: building a word from the sounds you hear",
    "word-families": "Onset and rime: swapping the first sound",
    "rhyme-time": "Rhyme: hearing which words end the same way",
    "magic-e": "Silent e: short vowel to long vowel (cap to cape)",
    // --- phonics patterns
    "digraphs": "Two letters, one sound: sh, ch, th, ck, ng, qu",
    "blends": "Adjacent consonants: bl, cl, st, tr, fr",
    "vowel-teams": "Two vowels, one sound: ai, ee, ea, oa, oo, igh",
    "phonics-check": "Decoding real and made-up words (screening-check style)",
    // --- connected text and comprehension
    "sentence-pop": "Reading connected text, word by word",
    "sight-words": "High-frequency words read at sight",
    "story-pop": "Comprehension: literal, inference and main-idea questions",
    "speed-words": "Fluency: how many words in a minute",
    // --- word study above the phonics code
    "word-builders": "Morphology: prefixes, roots and suffixes",
    "spelling-rules": "Spelling rules: doubling, silent e, plurals, -able/-ible",
    "homophones": "Homophones: choosing the word that fits the meaning",
    "proofread": "Editing: finding and fixing one error in a sentence",
    // --- early numeracy
    "counting-pop": "Counting objects 1 to 20",
    "quick-count": "Subitising: how many without counting",
    "make-ten": "Number bonds that make ten",
    "add-take": "Addition and subtraction within 10 or 20",
    "skip-count": "Skip counting by 2s, 5s and 10s",
    "shapes": "Shape recognition: circle, square, triangle, rectangle, star, heart",
    // --- numeracy, Years 3-6
    "table-dash": "Times tables 2 to 12 and their division facts",
    "fraction-pop": "Fractions: equivalence, comparison, decimals and percent",
    "money-time": "Money and time: change, elapsed time, 24-hour, timetables",
    "word-problems": "Two-step word problems, with the working shown",
  };

  /* ---------- age bands ----------
     One engine, five levels. A band is a whole curriculum for one age: its own
     reading ladder, numbers ladder and session length. `plan.js` reads the
     selected band off the profile; everything else (stages, warm-up/stretch
     picks, how many steps) falls out of the band below. */

  /** @type {Stage[]} */
  var READING = [
    { name: "Sounds & Letters", games: ["alphabet-pop", "sound-match", "first-sounds", "letter-trace"] },
    { name: "Blending Words", games: ["sound-it-out", "spell-it", "word-families", "rhyme-time"] },
    { name: "First Reading", games: ["sentence-pop", "sight-words"] },
    { name: "Letter Patterns", games: ["digraphs", "blends", "magic-e", "vowel-teams"] },
    { name: "Reading & Fluency", games: ["story-pop", "speed-words", "phonics-check"] },
  ];
  /** @type {Stage[]} */
  var NUMBERS = [
    { name: "Counting", games: ["counting-pop", "quick-count"] },
    { name: "Adding & Bonds", games: ["make-ten", "add-take"] },
    { name: "Patterns & Shapes", games: ["skip-count", "shapes"] },
  ];

  /** @type {Record<string, Band>} */
  var BANDS = {
    // 3-4: naming, colours, letters as pictures, counting by rote. No blending.
    pre: {
      key: "pre",
      label: "Pre-reader",
      ages: "3-4",
      steps: 3,
      reading: [
        { name: "Naming & Colours", games: ["animal-pop", "color-pop", "alphabet-pop"] },
        { name: "Letters & Sounds", games: ["where-is-it", "letter-trace", "sound-match"] },
        { name: "First Sounds", games: ["first-sounds", "sound-it-out"] },
      ],
      numbers: [
        { name: "Counting", games: ["counting-pop", "quick-count"] },
        { name: "Shapes", games: ["shapes"] },
      ],
    },
    // 5-6: the original Foundation curriculum, unchanged.
    found: {
      key: "found",
      label: "Foundation",
      ages: "5-6",
      steps: STEPS_PER_DAY,
      reading: READING,
      numbers: NUMBERS,
    },
    // 6-8: blending is assumed; the work is patterns, sight words and fluency.
    y12: {
      key: "y12",
      label: "Year 1-2",
      ages: "6-8",
      steps: 4,
      reading: [
        { name: "Blending Words", games: ["sound-it-out", "spell-it", "word-families", "rhyme-time"] },
        { name: "First Reading", games: ["sentence-pop", "sight-words"] },
        { name: "Letter Patterns", games: ["digraphs", "blends", "magic-e"] },
        { name: "Reading & Fluency", games: ["story-pop", "speed-words", "phonics-check"] },
      ],
      numbers: [
        { name: "Bonds & Facts", games: ["make-ten", "add-take", "counting-pop"] },
        { name: "Patterns & Shapes", games: ["skip-count", "quick-count", "shapes"] },
      ],
    },
    // 8-10: spelling patterns, vowel teams, comprehension, number facts.
    y34: {
      key: "y34",
      label: "Year 3-4",
      ages: "8-10",
      steps: 5,
      reading: [
        { name: "Letter Patterns", games: ["digraphs", "blends", "magic-e"] },
        { name: "Vowel Teams", games: ["vowel-teams", "magic-e", "digraphs"] },
        { name: "Fluency & Meaning", games: ["speed-words", "story-pop", "sight-words"] },
        { name: "Spelling & Check", games: ["spell-it", "phonics-check"] },
        // Year 3-6 spelling lives in morphology, rules, homophones and proofreading
        { name: "Word Study", games: ["word-builders", "spelling-rules", "homophones", "proofread"] },
      ],
      numbers: [
        { name: "Add & Take", games: ["add-take", "make-ten"] },
        { name: "Times Tables", games: ["table-dash", "skip-count"] },
        { name: "Fractions & Percent", games: ["fraction-pop", "table-dash"] },
        { name: "Money & Time", games: ["money-time", "quick-count"] },
        { name: "Word Problems", games: ["word-problems", "money-time"] },
        { name: "Shape & Space", games: ["shapes"] },
      ],
    },
    // 10-12: morphology/spelling, fluency, checking your own reading.
    y56: {
      key: "y56",
      label: "Year 5-6",
      ages: "10-12",
      steps: 6,
      reading: [
        { name: "Vowel Teams", games: ["vowel-teams", "digraphs", "blends"] },
        { name: "Fluency", games: ["speed-words", "story-pop", "sight-words"] },
        { name: "Spelling & Check", games: ["spell-it", "phonics-check", "word-families"] },
        { name: "Word Study", games: ["word-builders", "spelling-rules", "homophones", "proofread"] },
      ],
      numbers: [
        { name: "Number Facts", games: ["add-take", "make-ten", "skip-count"] },
        { name: "Times Tables", games: ["table-dash", "skip-count"] },
        { name: "Fractions & Percent", games: ["fraction-pop", "table-dash"] },
        { name: "Money & Time", games: ["money-time", "word-problems"] },
        { name: "Word Problems", games: ["word-problems", "fraction-pop"] },
        { name: "Quantities & Shape", games: ["quick-count", "shapes"] },
      ],
    },
  };

  /** Band order, easiest first. Also the "nearest band" search order. */
  var BAND_KEYS = ["pre", "found", "y12", "y34", "y56"];
  var DEFAULT_BAND = "found"; // a device that has never picked a band, and the safe fallback

  /** @type {Record<string,{label:string,icon:string}>} */
  var ROLES = {
    warmup: { label: "Warm-up", icon: "⭐" },
    focus: { label: "Focus", icon: "🎯" },
    stretch: { label: "Stretch", icon: "🚀" },
    numbers: { label: "Numbers", icon: "🔢" },
  };

  /* ---------- band lookups ---------- */
  /** Any stored value to a band key that exists in BANDS. Unknown/missing
      input lands on the default band rather than throwing.
      @param {any} band @returns {string} */
  function bandKey(band) {
    var k = typeof band === "string" ? band : "";
    return Object.prototype.hasOwnProperty.call(BANDS, k) ? k : DEFAULT_BAND;
  }
  /** @param {string} band @returns {Band} */
  function bandAt(band) {
    return BANDS[bandKey(band)];
  }
  /** Every band, easiest first, for pickers and tests.
      @returns {Band[]} */
  function bandList() {
    return BAND_KEYS.map(function (k) {
      return BANDS[k];
    });
  }
  /** One band as data the UI can show: key, label, age range, session length.
      @param {string} band @returns {{key:string,label:string,ages:string,steps:number,minutes:number}} */
  function bandInfo(band) {
    var b = bandAt(band);
    return {
      key: b.key,
      label: b.label,
      ages: b.ages,
      steps: stepsFor(b.key),
      minutes: Math.round(stepsFor(b.key) * 2.5),
    };
  }
  /** The stages for one track in one band, falling back to the nearest band that
      actually has games there — an older child must never get an empty plan just
      because their band's content hasn't shipped yet.
      @param {string} band @param {('reading'|'numbers')} track @returns {Stage[]} */
  function trackStages(band, track) {
    var key = bandKey(band);
    /** @param {string} k @returns {Stage[]|null} */
    function take(k) {
      var b = BANDS[k];
      return b && b[track] && b[track].length ? b[track] : null;
    }
    var own = take(key);
    if (own) return own;
    var at = BAND_KEYS.indexOf(key), best = null, bestD = Infinity;
    for (var i = 0; i < BAND_KEYS.length; i++) {
      var stages = take(BAND_KEYS[i]);
      if (!stages) continue;
      var d = Math.abs(i - at);
      if (d < bestD) {
        bestD = d;
        best = stages;
      }
    }
    return best || [];
  }
  /** How many steps make a session in this band.
      @param {string} band @returns {number} */
  function stepsFor(band) {
    var n = Math.round(Number(bandAt(band).steps));
    return n >= 1 ? n : STEPS_PER_DAY;
  }

  /* ---------- date helpers (string in, string out) ---------- */
  /** @param {number} n */
  function pad(n) {
    return n < 10 ? "0" + n : "" + n;
  }
  /** @param {Date} d */
  function fmt(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  /** @param {string} dateStr @param {number} days @returns {string} */
  function shift(dateStr, days) {
    var d = new Date(dateStr + "T00:00:00");
    d.setDate(d.getDate() + days);
    return fmt(d);
  }
  /** @param {string} a @param {string} b @returns {number} */
  function daysBetween(a, b) {
    return Math.round((Date.parse(b + "T00:00:00") - Date.parse(a + "T00:00:00")) / 86400000);
  }

  /* ---------- progress + activity reads (pure) ---------- */
  /** @param {ProgressMap} progress @param {string|null} gid @returns {{seen:number,right:number,acc:number}} */
  function statsFor(progress, gid) {
    if (!gid) return { seen: 0, right: 0, acc: 0 };
    var g = progress[gid] || {}, seen = 0, right = 0;
    for (var k in g) {
      seen += g[k].seen || 0;
      right += g[k].right || 0;
    }
    return { seen: seen, right: right, acc: seen ? right / seen : 0 };
  }
  /** @param {ActivityMap} activity @param {string} slug @returns {string|null} */
  function lastPlayed(activity, slug) {
    var best = null;
    for (var d in activity) if (activity[d][slug] && (!best || d > best)) best = d;
    return best;
  }
  /** @param {ActivityMap} activity @param {string} slug @param {string} today */
  function daysSince(activity, slug, today) {
    var lp = lastPlayed(activity, slug);
    return lp ? daysBetween(lp, today) : 999;
  }
  /** @param {ActivityMap} activity @param {string} slug */
  function daysPlayed(activity, slug) {
    var n = 0;
    for (var d in activity) if (activity[d][slug]) n++;
    return n;
  }
  /** @param {ActivityMap} activity @param {string} slug @param {string} today */
  function isDone(activity, slug, today) {
    var a = activity[today] || {};
    return (a[slug] || 0) >= DONE_HITS;
  }

  /* ---------- mastery + stage ---------- */
  /** @param {string} slug @param {ProgressMap} progress @param {ActivityMap} activity @param {string} today */
  function gameMastered(slug, progress, activity, today) {
    var g = GAMES[slug];
    if (!g) return false;
    if (g.kind === "recall") {
      var s = statsFor(progress, g.gid);
      return s.seen >= MASTER_SEEN && s.acc >= MASTER_ACC;
    }
    return daysPlayed(activity, slug) >= 1;
  }
  /** @param {Stage} stage @param {ProgressMap} progress @param {ActivityMap} activity @param {string} today */
  function stageComplete(stage, progress, activity, today) {
    for (var i = 0; i < stage.games.length; i++) {
      if (!gameMastered(stage.games[i], progress, activity, today)) return false;
    }
    return true;
  }
  /** Where this learner is on one track. `band` defaults to the default band, so
      existing callers keep working.
      @param {('reading'|'numbers')} track @param {ProgressMap} progress @param {ActivityMap} activity @param {Overrides} overrides @param {string} today @param {string} [band] @returns {number} */
  function stageIndex(track, progress, activity, overrides, today, band) {
    var stages = trackStages(band == null ? DEFAULT_BAND : band, track);
    if (!stages.length) return 0;
    var ov = overrides ? overrides[track] : null;
    if (ov != null && isFinite(Number(ov))) {
      return Math.max(0, Math.min(Math.round(Number(ov)), stages.length - 1));
    }
    for (var i = 0; i < stages.length; i++) {
      if (!stageComplete(stages[i], progress, activity, today)) return i;
    }
    return stages.length - 1;
  }

  /* ---------- deterministic RNG + spaced-review selection ---------- */
  /** @param {string} seed @returns {()=>number} */
  function rngFrom(seed) {
    var h = 2166136261;
    for (var i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return function () {
      h += 0x6D2B79F5;
      var t = h;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /** @param {string} slug @param {ProgressMap} progress @param {ActivityMap} activity @param {string} today @param {()=>number} rng */
  function dueScore(slug, progress, activity, today, rng) {
    var g = GAMES[slug], shaky = 0.4;
    if (g && g.kind === "recall") {
      var s = statsFor(progress, g.gid);
      shaky = s.seen ? (1 - s.acc) : 0.5;
    }
    return daysSince(activity, slug, today) + shaky * 2 + rng() * 0.6;
  }
  /** @param {string[]} pool @param {Record<string,boolean>} used @param {ProgressMap} progress @param {ActivityMap} activity @param {string} today @param {()=>number} rng @returns {string|null} */
  function pickDue(pool, used, progress, activity, today, rng) {
    var best = null, bestScore = -1;
    for (var i = 0; i < pool.length; i++) {
      var slug = pool[i];
      if (used[slug] || !GAMES[slug]) continue;
      var sc = dueScore(slug, progress, activity, today, rng);
      if (sc > bestScore) {
        bestScore = sc;
        best = slug;
      }
    }
    return best;
  }

  /* ---------- build the day's plan ---------- */
  /** The whole session for one learner on one day. `state.band` picks the
      curriculum and the session length; it defaults to the `found` band.
      @param {PlanState} state @returns {Plan} */
  function buildPlan(state) {
    var progress = state.progress,
      activity = state.activity,
      overrides = state.overrides,
      today = state.today;
    var band = bandKey(state.band);
    var rng = state.rng || rngFrom(today); // same day + same state = same plan
    var reading = trackStages(band, "reading"), numbers = trackStages(band, "numbers");
    var target = stepsFor(band);
    var ri = stageIndex("reading", progress, activity, overrides, today, band);
    var ni = stageIndex("numbers", progress, activity, overrides, today, band);
    var cur = reading[ri] || { name: "", games: [] };
    var prev = reading[ri - 1] || null, next = reading[ri + 1] || null;
    var num = numbers[ni] || { name: "", games: [] };
    /** @type {Record<string,boolean>} */
    var used = {};
    /** @type {Array<[string,string]>} */
    var steps = [];
    /** @param {string} role @param {string|null} slug @returns {boolean} */
    function add(role, slug) {
      if (!slug) return false;
      used[slug] = true;
      steps.push([slug, role]);
      return true;
    }

    // 1) warm-up: review the stage just finished, otherwise ease into today's
    add("warmup", pickDue(prev ? prev.games : cur.games, used, progress, activity, today, rng));
    // 2) focus: a recall game from today's stage (flash if it has none)
    var recall = cur.games.filter(function (s) {
      return GAMES[s] && GAMES[s].kind === "recall";
    });
    add("focus", pickDue(recall.length ? recall : cur.games, used, progress, activity, today, rng));
    // 3) middle of the session: mostly today's stage, sometimes a peek ahead
    while (steps.length < target - 1) {
      var filled = next && rng() < 0.34
        ? add("stretch", pickDue(next.games, used, progress, activity, today, rng))
        : add("focus", pickDue(cur.games, used, progress, activity, today, rng));
      if (!filled) break; // the stage ran dry — the band pool takes over below
    }
    // 4) the band's whole pool, for when a short stage can't fill a long session
    /** @type {string[]} */
    var all = [];
    /** @type {Record<string,boolean>} */
    var seen = {};
    reading.concat(numbers).forEach(function (stage) {
      stage.games.forEach(function (slug) {
        if (!seen[slug] && GAMES[slug]) {
          seen[slug] = true;
          all.push(slug);
        }
      });
    });
    /** @param {number} upto @returns {void} */
    function topUp(upto) {
      while (steps.length < upto) {
        var s = pickDue(all, used, progress, activity, today, rng);
        if (!s) return;
        add("focus", s);
      }
    }
    topUp(target - 1);
    // 5) always finish on numbers, then top up again if that track had nothing
    add("numbers", pickDue(num.games, used, progress, activity, today, rng));
    topUp(target);
    return { date: today, steps: steps };
  }

  /** @param {Plan} plan @param {ActivityMap} activity @param {string} today */
  function decoratePlan(plan, activity, today) {
    return plan.steps.map(function (p) {
      var slug = p[0], role = p[1], g = GAMES[slug];
      var r = ROLES[role] || { label: role, icon: "•" };
      return {
        slug: slug,
        name: g ? g.name : slug,
        href: "apps/" + slug + ".html",
        role: role,
        roleLabel: r.label,
        roleIcon: r.icon,
        done: isDone(activity, slug, today),
      };
    });
  }

  /* ---------- streak ---------- */
  /** @param {StreakState|null} streak @param {string} today @returns {number} */
  function streakValue(streak, today) {
    if (!streak || !streak.last) return 0;
    if (streak.last === today || streak.last === shift(today, -1)) return streak.count || 0;
    return 0; // a broken streak reads as 0 until the next finished plan
  }
  /** When the plan is finished, advance the streak (idempotent per day).
      @param {StreakState|null} streak @param {string} today @returns {{state:StreakState, bumped:boolean}} */
  function bumpStreak(streak, today) {
    /** @type {StreakState} */
    var s = { last: (streak && streak.last) || null, count: (streak && streak.count) || 0 };
    if (s.last === today) return { state: s, bumped: false };
    s.count = (s.last === shift(today, -1)) ? s.count + 1 : 1;
    s.last = today;
    return { state: s, bumped: true };
  }

  /** @param {('reading'|'numbers')} track @param {ProgressMap} progress @param {ActivityMap} activity @param {Overrides} overrides @param {string} today @param {string} [band] */
  function stageInfoFor(track, progress, activity, overrides, today, band) {
    var key = bandKey(band == null ? DEFAULT_BAND : band);
    var stages = trackStages(key, track);
    var idx = stageIndex(track, progress, activity, overrides, today, key);
    return {
      index: idx,
      name: stages[idx] ? stages[idx].name : "",
      auto: !overrides || overrides[track] == null,
      count: stages.length,
      names: stages.map(function (s) {
        return s.name;
      }),
      band: key,
      bandLabel: BANDS[key].label,
    };
  }

  var api = {
    STEPS_PER_DAY: STEPS_PER_DAY,
    DONE_HITS: DONE_HITS,
    MASTER_SEEN: MASTER_SEEN,
    MASTER_ACC: MASTER_ACC,
    GAMES: GAMES,
    SKILLS: SKILLS,
    READING: READING,
    NUMBERS: NUMBERS,
    BANDS: BANDS,
    BAND_KEYS: BAND_KEYS,
    DEFAULT_BAND: DEFAULT_BAND,
    ROLES: ROLES,
    bandKey: bandKey,
    bandAt: bandAt,
    bandList: bandList,
    bandInfo: bandInfo,
    trackStages: trackStages,
    stepsFor: stepsFor,
    shift: shift,
    daysBetween: daysBetween,
    statsFor: statsFor,
    lastPlayed: lastPlayed,
    daysSince: daysSince,
    daysPlayed: daysPlayed,
    isDone: isDone,
    gameMastered: gameMastered,
    stageComplete: stageComplete,
    stageIndex: stageIndex,
    rngFrom: rngFrom,
    dueScore: dueScore,
    pickDue: pickDue,
    buildPlan: buildPlan,
    decoratePlan: decoratePlan,
    streakValue: streakValue,
    bumpStreak: bumpStreak,
    stageInfoFor: stageInfoFor,
  };

  /** @type {any} */ (globalThis).PopPlanCore = api;
  // @ts-ignore - CommonJS export for Node tests (module is undefined in the browser)
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
