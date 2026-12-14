// @ts-check
/* ===========================================================
   Pop Learning — pure level-placement logic (the level screener)
   No DOM, no storage, no clock: the answer history is the whole
   state, so the same responses always give the same level. That
   is what makes it unit-testable and safe to re-run.
   Loaded in the browser (sets window.PopPlacement) and imported
   by the Deno tests (module.exports).

   The rule (see ROADMAP "find my level"):
     • start at the middle band (y12)
     • two consecutive correct   -> step up a band
     • two consecutive incorrect -> step down a band
     • stop when a band has been passed twice, failed twice, when
       a step would leave the band ladder, or after 12 items
   A band verdict is worth two items, so a decisive child is placed
   in 4-6 taps and a muddled one never runs past 12.
   =========================================================== */

/** @typedef {{ id:string, ask:string, options:string[], answer:number }} Item */
/** @typedef {Record<string, Item[]>} BandBank  band key -> ordered items */
/** @typedef {Record<string, BandBank>} Banks   track -> BandBank */
/** @typedef {{ band:string, id:string, correct:boolean }} Response */
/** @typedef {{ band:string, bandIndex:number, itemBand:string, item:Item, asked:number, cap:number }} Question */
/** @typedef {{ kind:string, band:number }} Stop */
/** @typedef {Object} Walk
 * @property {number} band
 * @property {number} streak
 * @property {number} asked
 * @property {Record<string, number>} at
 * @property {Record<string, number>} passes
 * @property {Record<string, number>} fails
 * @property {Stop|null} done
 * @property {string} lastKind  "pass" | "fail" | ""
 * @property {number} lastBand
 */
/** @typedef {{ track:string, band:string, bandIndex:number, bandLabel:string, stage:number, done:boolean, verdict:string, asked:number, reason:string }} Placement */
/** @typedef {{ reading?:Record<string,number>, numbers?:Record<string,number> }} Ladders */

(function () {
  "use strict";

  /** Easiest first. Must mirror plan-core's BAND_KEYS (scripts/validate.ts checks). */
  var BAND_ORDER = ["pre", "found", "y12", "y34", "y56"];
  /** Display names, so a result can explain itself without plan-core. */
  var LABELS = {
    pre: "Pre-reader",
    found: "Foundation",
    y12: "Year 1-2",
    y34: "Year 3-4",
    y56: "Year 5-6",
  };
  var START_INDEX = 2; // the middle band — 12 items is enough to reach either end
  var MAX_ITEMS = 12; // per track: the hard bound the tests hold us to
  var MOVE_AFTER = 2; // consecutive answers for a band verdict
  var TOP_INDEX = BAND_ORDER.length - 1;
  var TRACKS = ["reading", "numbers"];

  /* ---------- the item banks ----------
     Three options each, one right answer, nothing to type: a preschooler and a
     Year 6 reader answer in the same way. Items are never shuffled — the order
     is the difficulty order inside a band, and the k-th question at a band is
     simply the k-th item, which keeps a re-run identical to the first run.
     `answer` is an index into `options`. */
  /** @type {Banks} */
  var DEFAULT_BANKS = {
    reading: {
      pre: [
        { id: "pre-r1", ask: "Tap the letter that says /s/.", options: ["S", "M", "T"], answer: 0 },
        { id: "pre-r2", ask: "Tap the letter that says /m/.", options: ["N", "M", "S"], answer: 1 },
        { id: "pre-r3", ask: "Which letter does 'ball' start with?", options: ["b", "d", "p"], answer: 0 },
        { id: "pre-r4", ask: "Tap the letter that comes after C.", options: ["D", "B", "E"], answer: 0 },
      ],
      found: [
        { id: "found-r1", ask: "Tap the word: cat", options: ["cat", "cot", "cut"], answer: 0 },
        { id: "found-r2", ask: "Tap the word: ship", options: ["shop", "ship", "chip"], answer: 1 },
        { id: "found-r3", ask: "Tap the word: went", options: ["want", "wet", "went"], answer: 2 },
        { id: "found-r4", ask: "Tap the word: jump", options: ["jump", "jam", "dump"], answer: 0 },
      ],
      y12: [
        { id: "y12-r1", ask: "Tap the word: rain", options: ["rain", "ran", "ruin"], answer: 0 },
        { id: "y12-r2", ask: "Tap the word: because", options: ["because", "became", "before"], answer: 0 },
        { id: "y12-r3", ask: "Tap the word: night", options: ["night", "nit", "knight"], answer: 0 },
        { id: "y12-r4", ask: "Tap the word: playing", options: ["played", "playing", "playful"], answer: 1 },
      ],
      y34: [
        { id: "y34-r1", ask: "Tap the word: thought", options: ["thought", "though", "through"], answer: 0 },
        { id: "y34-r2", ask: "Tap the word: measure", options: ["measure", "mature", "mixture"], answer: 0 },
        {
          id: "y34-r3",
          ask: "Tap the word: dangerous",
          options: ["generous", "dangerous", "curious"],
          answer: 1,
        },
        {
          id: "y34-r4",
          ask: "Tap the word: beautiful",
          options: ["beautiful", "carefully", "brilliant"],
          answer: 0,
        },
      ],
      y56: [
        {
          id: "y56-r1",
          ask: "Tap the word: necessary",
          options: ["necessary", "neccessary", "nesessary"],
          answer: 0,
        },
        {
          id: "y56-r2",
          ask: "Tap the word: environment",
          options: ["enviroment", "environment", "environmant"],
          answer: 1,
        },
        {
          id: "y56-r3",
          ask: "Which word means 'very tired'?",
          options: ["exhausted", "excited", "expensive"],
          answer: 0,
        },
        {
          id: "y56-r4",
          ask: "Which word means the opposite of 'scarce'?",
          options: ["rare", "plentiful", "narrow"],
          answer: 1,
        },
      ],
    },
    numbers: {
      pre: [
        { id: "pre-n1", ask: "How many? 🐟🐟🐟", options: ["2", "3", "4"], answer: 1 },
        { id: "pre-n2", ask: "Tap the number that comes after 6.", options: ["5", "7", "9"], answer: 1 },
        { id: "pre-n3", ask: "Which is more: 5 or 2?", options: ["5", "2", "they're the same"], answer: 0 },
        { id: "pre-n4", ask: "How many? 🍎🍎🍎🍎", options: ["3", "4", "5"], answer: 1 },
      ],
      found: [
        { id: "found-n1", ask: "3 + 2 = ?", options: ["4", "5", "6"], answer: 1 },
        { id: "found-n2", ask: "10 − 4 = ?", options: ["6", "5", "7"], answer: 0 },
        { id: "found-n3", ask: "5 + 5 = ?", options: ["9", "10", "11"], answer: 1 },
        {
          id: "found-n4",
          ask: "Which number is bigger: 17 or 12?",
          options: ["12", "17", "17 and 12 are the same"],
          answer: 1,
        },
      ],
      y12: [
        { id: "y12-n1", ask: "8 + 7 = ?", options: ["14", "15", "16"], answer: 1 },
        { id: "y12-n2", ask: "13 − 6 = ?", options: ["6", "7", "8"], answer: 1 },
        { id: "y12-n3", ask: "What is 4 × 3?", options: ["7", "12", "15"], answer: 1 },
        { id: "y12-n4", ask: "Half of 18 is…", options: ["8", "9", "10"], answer: 1 },
      ],
      y34: [
        { id: "y34-n1", ask: "6 × 7 = ?", options: ["42", "36", "48"], answer: 0 },
        { id: "y34-n2", ask: "36 ÷ 6 = ?", options: ["5", "6", "7"], answer: 1 },
        { id: "y34-n3", ask: "What is a quarter of 20?", options: ["4", "5", "8"], answer: 1 },
        { id: "y34-n4", ask: "How many minutes in 1½ hours?", options: ["80", "90", "100"], answer: 1 },
      ],
      y56: [
        { id: "y56-n1", ask: "What is three quarters of 40?", options: ["30", "25", "35"], answer: 0 },
        {
          id: "y56-n2",
          ask: "Which fraction is the same as 0.25?",
          options: ["1/4", "1/2", "1/5"],
          answer: 0,
        },
        { id: "y56-n3", ask: "What is 15% of 60?", options: ["6", "9", "12"], answer: 1 },
        { id: "y56-n4", ask: "7 × 8 = ?", options: ["54", "56", "64"], answer: 1 },
      ],
    },
  };

  /* ---------- band plumbing ---------- */
  /** @param {any} band @returns {number} index, or -1 */
  function indexOfBand(band) {
    return BAND_ORDER.indexOf(typeof band === "string" ? band : "");
  }
  /** The ordered items for one track at (or nearest to) a band. A bank that is
      missing a band walks outward rather than handing back nothing, so an
      incomplete bank degrades to a shorter screener instead of a dead page.
      @param {Banks} banks @param {string} track @param {number} bandIndex
      @returns {{index:number, items:Item[]}|null} */
  function itemsFor(banks, track, bandIndex) {
    var bank = banks && banks[track];
    if (!bank) return null;
    var at = Math.max(0, Math.min(TOP_INDEX, bandIndex));
    for (var d = 0; d <= TOP_INDEX; d++) {
      var down = at - d, up = at + d;
      if (down >= 0 && bank[BAND_ORDER[down]] && bank[BAND_ORDER[down]].length) {
        return { index: down, items: bank[BAND_ORDER[down]] };
      }
      if (d && up <= TOP_INDEX && bank[BAND_ORDER[up]] && bank[BAND_ORDER[up]].length) {
        return { index: up, items: bank[BAND_ORDER[up]] };
      }
    }
    return null;
  }

  /* ---------- replay the responses ---------- */
  /** Walk a response history and report where it leaves the learner, plus why
      the walk ended (if it did). Pure: same history in, same state out.
      @param {Response[]} history @returns {Walk} */
  function walk(history) {
    /** @type {Walk} */
    var st = {
      band: START_INDEX,
      streak: 0,
      asked: 0,
      at: {},
      passes: {},
      fails: {},
      done: null,
      lastKind: "",
      lastBand: -1,
    };
    var list = history && history.length ? history : [];
    for (var i = 0; i < list.length; i++) {
      var h = list[i];
      if (!h) continue;
      var said = indexOfBand(h.band);
      if (said >= 0 && said !== st.band) {
        st.band = said; // a history from somewhere else (imported, re-seeded) wins
        st.streak = 0;
      }
      var key = BAND_ORDER[st.band];
      st.at[key] = (st.at[key] || 0) + 1;
      st.asked++;

      st.streak = h.correct ? (st.streak > 0 ? st.streak + 1 : 1) : (st.streak < 0 ? st.streak - 1 : -1);

      if (st.streak >= MOVE_AFTER) {
        st.passes[key] = (st.passes[key] || 0) + 1;
        st.lastKind = "pass";
        st.lastBand = st.band;
        st.streak = 0;
        if (st.passes[key] >= 2) {
          st.done = { kind: "passed-twice", band: st.band };
          break;
        }
        if (st.band >= TOP_INDEX) {
          st.done = { kind: "top", band: st.band };
          break;
        }
        st.band++;
      } else if (st.streak <= -MOVE_AFTER) {
        st.fails[key] = (st.fails[key] || 0) + 1;
        st.lastKind = "fail";
        st.lastBand = st.band;
        st.streak = 0;
        if (st.fails[key] >= 2) {
          st.done = { kind: "failed-twice", band: st.band };
          break;
        }
        if (st.band <= 0) {
          st.done = { kind: "floor", band: st.band };
          break;
        }
        st.band--;
      }

      if (st.asked >= MAX_ITEMS) {
        st.done = { kind: "limit", band: st.band };
        break;
      }
    }
    return st;
  }

  /** Where the walk actually leaves the learner.
      A failed-twice band is one they have shown twice they can't do, so they
      start the band below it; everything else starts where they stopped.
      @param {Walk} st @returns {number} */
  function placedBand(st) {
    if (st.done && st.done.kind === "failed-twice") return Math.max(0, st.done.band - 1);
    return st.done ? st.done.band : st.band;
  }
  /** Start one stage into the band when the child clearly cleared it; start at
      its first stage otherwise. The caller clamps against the real ladder
      length, which only plan-core knows.
      @param {Walk} st @param {number} band @returns {number} */
  function stageHint(st, band) {
    if (!st.done) return 0;
    var kind = st.done.kind;
    if (kind === "top" || kind === "passed-twice") return 1;
    if (kind === "limit") return st.lastKind === "pass" && st.lastBand === band ? 1 : 0;
    return 0;
  }

  /* ---------- plain-English explanation ---------- */
  /** One sentence a parent reads, not a test report: what the child showed and
      where that means they start.
      @param {string} track @param {string} band @param {string} verdict @returns {string} */
  function explain(track, band, verdict) {
    var label = LABELS[band] || band;
    var reading = track !== "numbers";
    if (verdict === "top" || verdict === "passed-twice") {
      return reading
        ? "You read the " + label + " words easily, so let's start there."
        : "You were quick with the " + label + " number work, so let's start there.";
    }
    if (verdict === "limit") {
      return reading
        ? "You handled the " + label + " words, so let's start there."
        : "You handled the " + label + " number work, so let's start there.";
    }
    if (verdict === "floor") {
      return reading
        ? "Let's start with sounds and letters, and build up from there."
        : "Let's start with counting, and build up from there.";
    }
    // failed-twice
    return reading
      ? "The words above were a stretch, so let's start with " + label + " and build up."
      : "The number work above was a stretch, so let's start with " + label + " and build up.";
  }

  /* ---------- the three calls the screener makes ---------- */
  /** The next item to ask, or null when this track is finished (a band verdict
      landed, the 12-item cap was hit, or the bank has no items at all).
      @param {Banks} banks @param {string} track @param {Response[]} history
      @returns {Question|null} */
  function next(banks, track, history) {
    if (TRACKS.indexOf(track) < 0) return null;
    var st = walk(history || []);
    if (st.done || st.asked >= MAX_ITEMS) return null;
    var pool = itemsFor(banks, track, st.band);
    if (!pool || !pool.items.length) return null;
    var key = BAND_ORDER[st.band];
    // k-th question at this band -> k-th item, cycling only if a band is
    // visited more than its bank is deep (never with the shipped banks).
    var index = (st.at[key] || 0) % pool.items.length;
    return {
      band: key,
      bandIndex: st.band,
      itemBand: BAND_ORDER[pool.index],
      item: pool.items[index],
      asked: st.asked,
      cap: MAX_ITEMS,
    };
  }

  /** Where this track ended up. Safe to call at any point: `done` is false while
      the walk is still open, and band/stage are then the current best guess.
      @param {Banks} banks @param {string} track @param {Response[]} history
      @returns {Placement} */
  function result(banks, track, history) {
    var st = walk(history || []);
    var index = placedBand(st);
    var band = BAND_ORDER[index];
    var verdict = st.done ? st.done.kind : "open";
    return {
      track: track,
      band: band,
      bandIndex: index,
      bandLabel: LABELS[band] || band,
      stage: stageHint(st, index),
      done: !!st.done,
      verdict: verdict,
      asked: st.asked,
      reason: explain(track, band, verdict),
    };
  }

  /** Pool the two tracks into one profile level. A profile has a single band (one
      curriculum), so the band sits between the two results — the mean, rounded
      down, never more than one band from either — and each track's stage pin
      carries the difference: one band ahead is one stage up its ladder.
      @param {Placement[]} results @param {Ladders} [ladders] band -> stage count
      @returns {{band:string, stages:Record<string, number>}|null} */
  function pool(results, ladders) {
    /** @type {Placement[]} */
    var valid = [];
    (results || []).forEach(function (r) {
      if (r && TRACKS.indexOf(r.track) > -1 && indexOfBand(r.band) > -1) valid.push(r);
    });
    if (!valid.length) return null;
    var total = 0;
    valid.forEach(function (r) {
      total += indexOfBand(r.band);
    });
    var chosen = Math.floor(total / valid.length);
    /** @type {Record<string, number>} */
    var stages = {};
    valid.forEach(function (r) {
      var ladder = (ladders && ladders[r.track] && ladders[r.track][BAND_ORDER[chosen]]) || 1;
      var count = Math.max(1, Math.round(Number(ladder) || 1));
      var stage = (r.stage || 0) + (indexOfBand(r.band) - chosen);
      stages[r.track] = Math.max(0, Math.min(count - 1, stage));
    });
    return { band: BAND_ORDER[chosen], stages: stages };
  }

  var api = {
    BAND_ORDER: BAND_ORDER,
    LABELS: LABELS,
    TRACKS: TRACKS,
    START_INDEX: START_INDEX,
    MAX_ITEMS: MAX_ITEMS,
    MOVE_AFTER: MOVE_AFTER,
    DEFAULT_BANKS: DEFAULT_BANKS,
    indexOfBand: indexOfBand,
    itemsFor: itemsFor,
    walk: walk,
    next: next,
    result: result,
    pool: pool,
    explain: explain,
  };

  /** @type {any} */ (globalThis).PopPlacement = api;
  // @ts-ignore - CommonJS export for the Deno tests (module is undefined in the browser)
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
