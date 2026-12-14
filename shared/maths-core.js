// @ts-check
/* ===========================================================
   Pop Learning — pure maths generators (Year 3-6 numeracy)
   No DOM, no storage, no clock, no Math.random at module
   scope: every generator takes an `rng` function, which is
   what makes 200 generations per game testable and a bug
   reproducible. Loaded in the browser (sets PopMathsCore) and
   imported by tests/maths-core.test.ts.

   The four games that use it:
     tablesFact()         apps/table-dash.html
     fractionQuestion()   apps/fraction-pop.html
     moneyTimeQuestion()  apps/money-time.html
     wordProblem()        apps/word-problems.html

   Every question carries `key` — a human-readable per-item id
   ("7 × 8 = 56") — which is what Pop.progress records, so the
   Grown-up Corner can name the facts that are not yet secure.
   =========================================================== */

/**
  @typedef {{ n:number, d:number }} Frac
  @typedef {{ parts:number, shaded:number }} Strip
  @typedef {{ stops:string[], rows:Array<{label:string, times:string[]}> }} Timetable
  @typedef {{ seen:number, right:number }} ItemStat
  @typedef {Object} Question
  @property {string} key      stable per-item id recorded through Pop.progress
  @property {string} expr     the statement the answer satisfies ("7 × 8 = 56");
                              the unit tests prove the arithmetic on this
  @property {string} kind     generator variant, e.g. "mult"
  @property {string} prompt   what the card asks
  @property {string[]} options the choices, answer included exactly once
  @property {string} answer   the right choice, as displayed
  @property {string[]} explain worked steps shown when the answer is missed
  @property {number} [answerValue] numeric answer, for the range test
  @property {number} [min]
  @property {number} [max]
  @property {Strip} [visual]  one strip model for the prompt
  @property {Strip[]} [strips] one strip per option, parallel to `options`
  @property {string[]} [family] the multiplication fact family
  @property {Timetable} [timetable]
*/
(function () {
  "use strict";

  /** The multiplication tables this suite teaches. */
  var TABLES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

  /** Denominators a Year 3-6 child meets first, small enough for a strip model. */
  var FRACTION_DENOMS = [2, 3, 4, 5, 6, 8, 10, 12];

  /** Exact fraction/decimal/percent triples. Every entry is exact (no rounding),
      which is what keeps a decimal distractor from accidentally being right. */
  var CONVERSIONS = [
    { n: 1, d: 2, dec: "0.5", pct: "50%" },
    { n: 1, d: 4, dec: "0.25", pct: "25%" },
    { n: 3, d: 4, dec: "0.75", pct: "75%" },
    { n: 1, d: 5, dec: "0.2", pct: "20%" },
    { n: 2, d: 5, dec: "0.4", pct: "40%" },
    { n: 3, d: 5, dec: "0.6", pct: "60%" },
    { n: 4, d: 5, dec: "0.8", pct: "80%" },
    { n: 1, d: 8, dec: "0.125", pct: "12.5%" },
    { n: 3, d: 8, dec: "0.375", pct: "37.5%" },
    { n: 1, d: 10, dec: "0.1", pct: "10%" },
    { n: 3, d: 10, dec: "0.3", pct: "30%" },
    { n: 7, d: 10, dec: "0.7", pct: "70%" },
    { n: 1, d: 20, dec: "0.05", pct: "5%" },
  ];

  /** Names for word problems — short, familiar, no two the same. */
  var NAMES = ["Mia", "Jack", "Ava", "Noah", "Isla", "Leo", "Ruby", "Sam", "Zara", "Tom"];

  /** Stops a timetable can name. */
  var STOPS = ["School", "Library", "Pool", "Shops", "Park", "Station"];

  /** The answer window each generator promises. The tests hold it to this, so a
      question can never ask something outside the year level it belongs to. */
  var RANGES = {
    tables: { mult: [2, 144], div: [1, 12] },
    change: [5, 1995], // cents of change from a $20 note
    elapsed: [0, 1439], // the answer time, minutes past midnight
    clock: [0, 1439], // the answer time, minutes past midnight
    timetable: [10, 60], // trip length in minutes
    wordProblem: [1, 200], // the numeric answer, whatever its unit
  };

  /* ---------- tiny pure helpers ---------- */

  /**
   * @param {()=>number} rng @param {number} lo @param {number} hi
   * @returns {number} an integer in [lo, hi]
   */
  function intBetween(rng, lo, hi) {
    return lo + Math.floor(rng() * (hi - lo + 1));
  }

  /** @param {()=>number} rng @param {any[]} arr @returns {any} */
  function pickOne(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  /** @param {()=>number} rng @param {any[]} arr @returns {any[]} a shuffled copy */
  function shuffled(rng, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  /** @param {number} n @returns {string} two digits */
  function pad2(n) {
    return n < 10 ? "0" + n : "" + n;
  }

  /** @param {number} cents @returns {string} "$7.50" */
  function money(cents) {
    var c = Math.round(cents);
    var dollars = Math.floor(c / 100);
    return "$" + dollars + "." + pad2(c - dollars * 100);
  }

  /** @param {number} mins @returns {string} 24-hour "21:15" */
  function clock24(mins) {
    var m = ((Math.round(mins) % 1440) + 1440) % 1440;
    return pad2(Math.floor(m / 60)) + ":" + pad2(m % 60);
  }

  /** @param {number} mins @returns {string} 12-hour "9:15 pm" */
  function clock12(mins) {
    var m = ((Math.round(mins) % 1440) + 1440) % 1440;
    var h = Math.floor(m / 60);
    var h12 = h % 12;
    if (h12 === 0) h12 = 12;
    return h12 + ":" + pad2(m % 60) + " " + (h < 12 ? "am" : "pm");
  }

  /**
   * The rule for one 12 <-> 24-hour conversion, as a sentence that stays TRUE at
   * noon and midnight. Those two hours are why this is a function rather than an
   * inline `h - 12`: 12 pm is hour 12 on both clock faces, and 12 am is hour 00,
   * so "add 12" and "take 12 away" are both wrong at the boundary.
   * @param {number} hour24 0-23 @param {boolean} to24 true = 12-hour -> 24-hour
   * @returns {string}
   */
  function clockRule(hour24, to24) {
    var h = ((Math.round(hour24) % 24) + 24) % 24;
    if (to24) {
      if (h === 0) return "Midnight reads 12 am on a 12-hour clock, and 00 on a 24-hour clock.";
      if (h === 12) return "Noon is the same hour on both: 12 pm is 12, never 24.";
      if (h < 12) return "Before noon the hour stays the same.";
      return "After noon, add 12 to the hour: 12 + " + (h - 12) + " = " + h + ".";
    }
    if (h === 0) return "After midnight the 12-hour clock reads 12 am.";
    if (h === 12) return "Noon is the same hour on both: 12 is 12 pm.";
    if (h < 12) return "Before noon the hour stays the same, and it is am.";
    return "Take 12 away from the hour: " + h + " − 12 = " + (h - 12) + ", and it is pm.";
  }

  /** @param {Frac} f @returns {number} */
  function fracValue(f) {
    return f.n / f.d;
  }
  /** @param {Frac} f @returns {string} "3/4" */
  function fracText(f) {
    return f.n + "/" + f.d;
  }

  /**
   * The four choices for a question: the answer plus three decoys, all distinct
   * as displayed, in a random order. When a generator can't supply three (it
   * should never happen; the tests hold every generator to four) the question
   * still renders with what it has rather than throwing at a child's tap.
   * @param {()=>number} rng @param {string} answer @param {string[]} cands
   * @returns {string[]}
   */
  function optionSet(rng, answer, cands) {
    var seen = /** @type {Record<string,boolean>} */ ({});
    seen[answer] = true;
    var pool = [];
    for (var i = 0; i < cands.length; i++) {
      var c = String(cands[i]);
      if (seen[c]) continue;
      seen[c] = true;
      pool.push(c);
    }
    return shuffled(rng, [answer].concat(shuffled(rng, pool).slice(0, 3)));
  }

  /**
   * Fraction choices, deduped by VALUE rather than text: 2/4 and 1/2 are the
   * same fraction, and offering both would be a duplicated distractor.
   * @param {()=>number} rng @param {Frac} answer @param {Frac[]} cands
   * @returns {string[]}
   */
  function fracOptions(rng, answer, cands) {
    var values = [fracValue(answer)];
    var out = [];
    var pool = shuffled(rng, cands);
    for (var i = 0; i < pool.length && out.length < 3; i++) {
      var v = fracValue(pool[i]);
      var dup = false;
      for (var j = 0; j < values.length; j++) {
        if (Math.abs(values[j] - v) < 1e-9) dup = true;
      }
      if (dup) continue;
      values.push(v);
      out.push(fracText(pool[i]));
    }
    return shuffled(rng, [fracText(answer)].concat(out));
  }

  /* ---------- Table Dash: multiplication + division facts ---------- */

  /**
   * The fact family for one factor pair: 3 × 4 = 12 · 4 × 3 = 12 ·
   * 12 ÷ 4 = 3 · 12 ÷ 3 = 4. Shown when a fact is missed, so the relationship
   * is the correction rather than the bare answer.
   * @param {number} a @param {number} b @returns {string[]}
   */
  function factFamily(a, b) {
    var p = a * b;
    return [
      a + " × " + b + " = " + p,
      b + " × " + a + " = " + p,
      p + " ÷ " + a + " = " + b,
      p + " ÷ " + b + " = " + a,
    ];
  }

  /**
   * One Table Dash question: a multiplication fact (2-12 × 1-12) or its exact
   * division pair. Division is exact by construction — the divisor is a factor
   * of the dividend — so 7 ÷ 0 and 12 ÷ 5 can never be asked.
   * @param {()=>number} rng @param {number} [onlyTable] practise just this table
   * @returns {Question}
   */
  function tablesFact(rng, onlyTable) {
    var table = onlyTable && TABLES.indexOf(onlyTable) >= 0 ? onlyTable : pickOne(rng, TABLES);
    var other = intBetween(rng, 1, 12);
    var product = table * other;

    if (rng() < 0.5) {
      // multiplication: table × other = product
      var multCands = [];
      [table, other, 1, 2, 10].forEach(function (step) {
        multCands.push(product + step);
        multCands.push(product - step);
      });
      // digit-swap decoy (48 -> 84) — the mistake a child actually makes.
      // Only for two non-zero digits: swapping 90 would give "09", not 9.
      var digits = String(product);
      if (digits.length === 2 && digits.charAt(0) !== "0" && digits.charAt(1) !== "0") {
        multCands.push(Number(digits.charAt(1) + digits.charAt(0)));
      }
      multCands = multCands.filter(function (v) {
        return v >= 1 && v <= 144;
      });
      return {
        key: table + " × " + other + " = " + product,
        expr: table + " × " + other + " = " + product,
        kind: "mult",
        prompt: table + " × " + other + " = ?",
        options: optionSet(rng, String(product), multCands.map(String)),
        answer: String(product),
        answerValue: product,
        min: RANGES.tables.mult[0],
        max: RANGES.tables.mult[1],
        family: factFamily(table, other),
        explain: [table + " × " + other + " = " + product, "and " + other + " × " + table + " = " + product],
      };
    }

    // division: product ÷ table = other (exact; table is 2-12, never zero)
    var divCands = [other + 1, other - 1, other + 2, other - 2, other + 3, other - 3, other + 10];
    divCands = divCands.filter(function (v) {
      return v >= 1 && v <= 12;
    });
    return {
      key: product + " ÷ " + table + " = " + other,
      expr: product + " ÷ " + table + " = " + other,
      kind: "div",
      prompt: product + " ÷ " + table + " = ?",
      options: optionSet(rng, String(other), divCands.map(String)),
      answer: String(other),
      answerValue: other,
      min: RANGES.tables.div[0],
      max: RANGES.tables.div[1],
      family: factFamily(table, other),
      explain: [
        product + " ÷ " + table + " = " + other,
        "because " + table + " × " + other + " = " + product,
      ],
    };
  }

  /**
   * Per-table mastery for Table Dash's strip. Keys are fact text ("7 × 8 = 56",
   * "56 ÷ 8 = 7"), so each factor of a fact counts towards both tables it
   * belongs to — practising 7 × 8 moves the 8s as well as the 7s.
   * @param {Record<string, ItemStat>} items  one learner's `progress.tables`
   * @param {number[]} [tables] @returns {Array<{table:number, seen:number, right:number, acc:number}>}
   */
  function tablesMastery(items, tables) {
    var list = tables || TABLES;
    var out = [];
    var i, j;
    for (i = 0; i < list.length; i++) out.push({ table: list[i], seen: 0, right: 0, acc: 0 });
    for (var key in items) {
      if (!Object.prototype.hasOwnProperty.call(items, key)) continue;
      var m = /^(\d+) ([×÷]) (\d+) = (\d+)$/.exec(key);
      if (!m) continue;
      // multiplication: the two factors are "a × b". division: "c ÷ b = a",
      // so the factors are the divisor and the quotient — never the dividend.
      var factors = m[2] === "÷" ? [Number(m[4]), Number(m[3])] : [Number(m[1]), Number(m[3])];
      var stat = items[key];
      for (j = 0; j < out.length; j++) {
        if (factors.indexOf(out[j].table) < 0) continue;
        out[j].seen += stat.seen || 0;
        out[j].right += stat.right || 0;
      }
    }
    for (i = 0; i < out.length; i++) out[i].acc = out[i].seen ? out[i].right / out[i].seen : 0;
    return out;
  }

  /* ---------- Fraction Pop ---------- */

  /**
   * One Fraction Pop question. Four kinds:
   *   equivalent  which fraction is the same as 1/2?
   *   compare     four fractions, exactly one is the largest
   *   add         same-denominator addition that stays less than one whole
   *   convert     fraction <-> decimal <-> percent
   * @param {()=>number} rng @returns {Question}
   */
  function fractionQuestion(rng) {
    var kind = pickOne(rng, ["equivalent", "compare", "add", "convert"]);

    if (kind === "equivalent") {
      var ed = pickOne(rng, [2, 3, 4, 5, 8, 10]);
      var en = intBetween(rng, 1, ed - 1);
      var k = intBetween(rng, 2, 4);
      var right = { n: en * k, d: ed * k };
      var ecands = [
        { n: en + k, d: ed + k }, // adding the same number top and bottom
        { n: en + 1, d: ed + 1 },
        { n: right.n, d: right.d + 1 },
        { n: right.n + 1, d: right.d },
        { n: right.n - 1, d: right.d },
        { n: right.n + k, d: right.d },
        { n: right.n, d: right.d + k },
      ].filter(function (f) {
        return fracValue(f) <= 1; // a strip model that bleeds past one whole teaches nothing
      });
      return {
        key: fracText({ n: en, d: ed }) + " = " + fracText(right),
        expr: fracText({ n: en, d: ed }) + " = " + fracText(right),
        kind: "equivalent",
        prompt: "Which fraction is the same as " + fracText({ n: en, d: ed }) + "?",
        options: fracOptions(rng, right, ecands),
        answer: fracText(right),
        visual: { parts: ed, shaded: en },
        explain: [
          "Multiply the top and the bottom by " + k + ":",
          en + " × " + k + " = " + right.n + " and " + ed + " × " + k + " = " + right.d + ".",
        ],
      };
    }

    if (kind === "compare") {
      // four fractions with different denominators AND different values, so
      // exactly one of them is the largest
      var frs = [];
      var tries = 0;
      while (frs.length < 4 && tries < 200) {
        tries++;
        var cd = pickOne(rng, FRACTION_DENOMS);
        var cf = { n: intBetween(rng, 1, cd - 1), d: cd };
        var clash = false;
        for (var i = 0; i < frs.length; i++) {
          if (frs[i].d === cf.d || Math.abs(fracValue(frs[i]) - fracValue(cf)) < 1e-9) clash = true;
        }
        if (!clash) frs.push(cf);
      }
      if (frs.length < 4) frs = [{ n: 1, d: 2 }, { n: 2, d: 3 }, { n: 3, d: 4 }, { n: 5, d: 8 }];

      var biggest = 0;
      var second = -1;
      for (var fi = 1; fi < frs.length; fi++) {
        if (fracValue(frs[fi]) > fracValue(frs[biggest])) biggest = fi;
      }
      for (var fj = 0; fj < frs.length; fj++) {
        if (fj === biggest) continue;
        if (second < 0 || fracValue(frs[fj]) > fracValue(frs[second])) second = fj;
      }
      var order = shuffled(rng, [0, 1, 2, 3]);
      var top = frs[biggest], runnerUp = frs[second];
      return {
        key: "compare: largest of four fractions",
        expr: "largest of " + frs.map(fracText).sort().join(", ") + " = " + fracText(top),
        kind: "compare",
        prompt: "Which fraction is the largest?",
        options: order.map(function (idx) {
          return fracText(frs[idx]);
        }),
        strips: order.map(function (idx) {
          return { parts: frs[idx].d, shaded: frs[idx].n };
        }),
        answer: fracText(top),
        explain: [
          fracText(top) + " is bigger than " + fracText(runnerUp) + ".",
          "Cross-multiply: " + top.n + " × " + runnerUp.d + " = " + top.n * runnerUp.d + " and " +
          runnerUp.n + " × " + top.d + " = " + runnerUp.n * top.d + ".",
        ],
      };
    }

    if (kind === "add") {
      var ad = pickOne(rng, [3, 4, 5, 6, 8, 10, 12]);
      var a1 = intBetween(rng, 1, ad - 2); // leave room for a second part
      var a2 = intBetween(rng, 1, ad - 1 - a1); // sum stays less than one whole
      var sum = { n: a1 + a2, d: ad };
      var acands = [
        { n: a1 + a2, d: ad * 2 }, // added the denominators too
        { n: a1 + a2 + 1, d: ad },
        { n: a1 + a2 - 1, d: ad },
        { n: a1 * a2, d: ad },
        { n: a1 + a2, d: ad + 1 },
      ].filter(function (f) {
        return fracValue(f) <= 1;
      });
      return {
        key: fracText({ n: a1, d: ad }) + " + " + fracText({ n: a2, d: ad }) + " = " + fracText(sum),
        expr: fracText({ n: a1, d: ad }) + " + " + fracText({ n: a2, d: ad }) + " = " + fracText(sum),
        kind: "add",
        prompt: fracText({ n: a1, d: ad }) + " + " + fracText({ n: a2, d: ad }) + " = ?",
        options: fracOptions(rng, sum, acands),
        answer: fracText(sum),
        visual: { parts: ad, shaded: sum.n },
        explain: [
          "Same denominator, so add the tops: " + a1 + " + " + a2 + " = " + sum.n + ".",
          "Keep the bottom: " + fracText(sum) + " of the whole.",
        ],
      };
    }

    // convert: fraction <-> decimal <-> percent, always exact
    var c = pickOne(rng, CONVERSIONS);
    var dir = pickOne(rng, ["toDecimal", "toPercent", "fromDecimal", "fromPercent"]);
    var frac = { n: c.n, d: c.d };
    var others = CONVERSIONS.filter(function (o) {
      return o.n !== c.n || o.d !== c.d;
    });
    if (dir === "toDecimal" || dir === "toPercent") {
      var wantDec = dir === "toDecimal";
      var answerText = wantDec ? c.dec : c.pct;
      var convCands = others.map(function (o) {
        return wantDec ? o.dec : o.pct;
      });
      return {
        key: fracText(frac) + " = " + c.dec + " = " + c.pct,
        expr: fracText(frac) + " = " + c.dec + " = " + c.pct,
        kind: wantDec ? "toDecimal" : "toPercent",
        prompt: wantDec
          ? "Which decimal is the same as " + fracText(frac) + "?"
          : "Which percent is the same as " + fracText(frac) + "?",
        options: optionSet(rng, answerText, convCands),
        answer: answerText,
        visual: { parts: c.d, shaded: c.n },
        explain: [
          fracText(frac) + " means " + c.n + " ÷ " + c.d + " = " + c.dec + ".",
          c.dec + " = " + c.pct + ".",
        ],
      };
    }
    var given = dir === "fromDecimal" ? c.dec : c.pct;
    return {
      key: fracText(frac) + " = " + c.dec + " = " + c.pct,
      expr: fracText(frac) + " = " + c.dec + " = " + c.pct,
      kind: dir,
      prompt: "Which fraction is the same as " + given + "?",
      options: optionSet(
        rng,
        fracText(frac),
        others.map(function (o) {
          return fracText({ n: o.n, d: o.d });
        }),
      ),
      answer: fracText(frac),
      explain: [given + " = " + fracText(frac) + ".", fracText(frac) + " = " + c.dec + " = " + c.pct + "."],
    };
  }

  /* ---------- Money & Time ---------- */

  /**
   * One Money & Time question. Four kinds:
   *   change      change from a $20 note (Australian coins and notes)
   *   elapsed     what time does something end / how long did it take
   *   clock       12-hour <-> 24-hour conversion
   *   timetable   read a four-bus, three-stop timetable
   * @param {()=>number} rng @returns {Question}
   */
  function moneyTimeQuestion(rng) {
    var kind = pickOne(rng, ["change", "elapsed", "clock", "timetable"]);

    if (kind === "change") {
      var price = 5 * intBetween(rng, 21, 399); // $1.05 .. $19.95, 5c steps
      var change = 2000 - price;
      var cents = [
        change + 5,
        change - 5,
        change + 10,
        change - 10,
        change + 50,
        change - 50,
        change + 100,
        change - 100,
        price,
        1000 - price,
      ].filter(function (v) {
        return v >= 5 && v <= 1995;
      });
      return {
        key: "change from $20",
        expr: "$20 − " + money(price) + " = " + money(change),
        kind: "change",
        prompt: "You pay for something that costs " + money(price) + " with a $20 note. How much change?",
        options: optionSet(rng, money(change), cents.map(money)),
        answer: money(change),
        answerValue: change,
        min: RANGES.change[0],
        max: RANGES.change[1],
        explain: [
          "$20.00 − " + money(price) + " = " + money(change) + ".",
          "Count up from " + money(price) + ".",
        ],
      };
    }

    if (kind === "elapsed") {
      var start = 5 * intBetween(rng, 84, 228); // 7:00 am .. 7:00 pm
      var dur = 5 * intBetween(rng, 2, 26); // 10 .. 130 minutes
      var end = start + dur;
      var endCands = [end + 5, end - 5, end + 10, end - 10, end + 15, end - 15, end + 60, end - 60]
        .filter(function (v) {
          return v >= 0 && v <= 1439;
        })
        .map(clock12);
      return {
        key: "elapsed time",
        expr: clock12(start) + " + " + dur + " min = " + clock12(end),
        kind: "elapsed",
        prompt: "Something starts at " + clock12(start) + " and takes " + dur +
          " minutes. What time does it finish?",
        options: optionSet(rng, clock12(end), endCands),
        answer: clock12(end),
        answerValue: end,
        min: RANGES.elapsed[0],
        max: RANGES.elapsed[1],
        explain: [
          dur + " minutes after " + clock12(start) + " is " + clock12(end) + ".",
          "Add the hours, then the minutes that are left over.",
        ],
      };
    }

    if (kind === "clock") {
      var mins = 5 * intBetween(rng, 0, 287); // 00:00 .. 23:55
      var to24 = rng() < 0.5;
      var around = [mins + 60, mins - 60, mins + 720, mins - 720, mins + 30, mins - 30];
      var clockCands = around.map(to24 ? clock24 : clock12);
      var hour24 = Math.floor(mins / 60);
      return {
        key: to24 ? "12-hour to 24-hour clock" : "24-hour to 12-hour clock",
        expr: clock12(mins) + " = " + clock24(mins),
        kind: "clock",
        prompt: to24
          ? "Which is " + clock12(mins) + " on a 24-hour clock?"
          : "Which is " + clock24(mins) + " on a 12-hour clock?",
        options: optionSet(rng, to24 ? clock24(mins) : clock12(mins), clockCands),
        answer: to24 ? clock24(mins) : clock12(mins),
        answerValue: mins,
        min: RANGES.clock[0],
        max: RANGES.clock[1],
        explain: [clockRule(hour24, to24), clock12(mins) + " = " + clock24(mins) + "."],
      };
    }

    // timetable: four buses, three stops, 5-minute grid
    var stops = shuffled(rng, STOPS).slice(0, 3);
    var gap1 = 5 * intBetween(rng, 1, 3);
    var gap2 = 5 * intBetween(rng, 1, 3);
    var stopOffsets = [0, gap1, gap1 + gap2];
    var first = 5 * intBetween(rng, 84, 132); // first bus out at 7:00 .. 11:00
    var starts = shuffled(rng, [0, 5, 10, 15, 20, 25]).slice(0, 4).sort(function (a, b) {
      return a - b;
    });
    // The names are shuffled, so "which bus gets there first" cannot be learned
    // as "always Bus A": rows[0] is the earliest departure under a random name.
    var labels = shuffled(rng, ["Bus A", "Bus B", "Bus C", "Bus D"]);
    var rows = starts.map(function (off, r) {
      return {
        label: labels[r],
        times: stopOffsets.map(function (so) {
          return clock12(first + off + so);
        }),
      };
    });
    var timetable = { stops: stops, rows: rows };
    var tripCands = [gap1 + gap2 + 5, gap1 + gap2 - 5, gap1 + gap2 + 10, gap1 + gap2 - 10, gap1, gap2]
      .filter(function (v) {
        return v >= 5 && v <= 60 && v !== gap1 + gap2;
      })
      .map(function (v) {
        return v + " min";
      });
    var variant = pickOne(rng, ["trip", "earliest", "when"]);
    if (variant === "earliest") {
      // starts are ascending, so the first row always reaches every stop first
      return {
        key: "timetable: first bus to arrive",
        expr: "first bus at " + stops[2] + " = " + rows[0].times[2],
        kind: "timetable",
        prompt: "Which bus reaches " + stops[2] + " first?",
        options: shuffled(rng, labels.slice()),
        answer: labels[0],
        timetable: timetable,
        explain: [
          stops[2] + " times: " + rows.map(function (r) {
            return r.label + " " + r.times[2];
          }).join(", ") + ".",
          labels[0] + " gets there first, at " + rows[0].times[2] + ".",
        ],
      };
    }
    if (variant === "when") {
      var pick = intBetween(rng, 0, 3);
      var stopIdx = intBetween(rng, 1, 2);
      var at = first + starts[pick] + stopOffsets[stopIdx];
      var whenCands2 = [at + 5, at - 5, at + 10, at - 10, at + 15, at - 15].map(clock12);
      return {
        key: "timetable: read a bus time",
        expr: labels[pick] + " at " + stops[stopIdx] + " = " + clock12(at),
        kind: "timetable",
        prompt: "When does " + labels[pick] + " reach " + stops[stopIdx] + "?",
        options: optionSet(rng, clock12(at), whenCands2),
        answer: clock12(at),
        answerValue: at,
        min: RANGES.elapsed[0],
        max: RANGES.elapsed[1],
        timetable: timetable,
        explain: [
          "Read along the " + labels[pick] + " row to the " + stops[stopIdx] + " column.",
          clock12(at) + ".",
        ],
      };
    }
    return {
      key: "timetable: trip time",
      expr: stops[0] + " to " + stops[2] + " = " + (gap1 + gap2) + " min",
      kind: "timetable",
      prompt: "How long does a bus take from " + stops[0] + " to " + stops[2] + "?",
      options: optionSet(rng, gap1 + gap2 + " min", tripCands),
      answer: gap1 + gap2 + " min",
      answerValue: gap1 + gap2,
      min: RANGES.timetable[0],
      max: RANGES.timetable[1],
      timetable: timetable,
      explain: [
        "Subtract the times on any one row: " + rows[0].times[0] + " to " + rows[0].times[2] + ".",
        "That is " + (gap1 + gap2) + " minutes.",
      ],
    };
  }

  /* ---------- Word Problems ---------- */

  /**
   * One two-step word problem. Three templates, each genuinely two operations:
   *   groups   multiply, then subtract (grouping)
   *   money    multiply, then subtract (change from a note)
   *   measure  divide, then subtract (a piece of a cut length)
   * The answer is always positive and inside RANGES.wordProblem.
   * @param {()=>number} rng @returns {Question}
   */
  function wordProblem(rng) {
    var kind = pickOne(rng, ["groups", "money", "measure"]);
    var name = pickOne(rng, NAMES);

    if (kind === "groups") {
      var per = intBetween(rng, 3, 12);
      var groups = intBetween(rng, 3, 8);
      var total = per * groups;
      var given = intBetween(rng, 1, total - 1);
      var left = total - given;
      var unit = "stickers";
      var leftCands = [left + per, left - per, left + groups, left - groups, total, left + 1, left - 1]
        .filter(function (v) {
          return v >= 1 && v <= 200;
        })
        .map(function (v) {
          return v + " " + unit;
        });
      return {
        key: "word problem: groups",
        expr: groups + " × " + per + " − " + given,
        kind: "groups",
        prompt: name + " fills " + groups + " bags with " + per + " " + unit + " in each bag, then gives " +
          given + " " + unit + " away. How many " + unit + " are left?",
        options: optionSet(rng, left + " " + unit, leftCands),
        answer: left + " " + unit,
        answerValue: left,
        min: RANGES.wordProblem[0],
        max: RANGES.wordProblem[1],
        explain: [
          groups + " bags × " + per + " " + unit + " = " + total + " " + unit + ".",
          total + " − " + given + " given away = " + left + " " + unit + ".",
        ],
      };
    }

    if (kind === "money") {
      // pay with a $20 or a $50 note, always more than the tickets cost
      var each = 3, count = 2, cost = 6, paid = 20, attempts = 0;
      do {
        each = intBetween(rng, 3, 10);
        count = intBetween(rng, 2, 5);
        cost = each * count;
        paid = cost < 20 ? pickOne(rng, [20, 50]) : 50;
        attempts++;
      } while (cost >= paid && attempts < 60);
      if (cost >= paid) {
        each = 3;
        count = 2;
        cost = 6;
        paid = 20;
      }
      var change = paid - cost;
      var moneyCands = [
        change + each,
        change - each,
        change + count,
        change - count,
        cost,
        change + 1,
        change - 1,
      ]
        .filter(function (v) {
          return v >= 1 && v <= 50;
        })
        .map(money);
      return {
        key: "word problem: money",
        expr: "$" + paid + " − " + count + " × $" + each,
        kind: "money",
        prompt: "Tickets cost $" + each + " each. " + name + " buys " + count + " tickets and pays with a $" +
          paid + " note. How much change?",
        options: optionSet(rng, money(change), moneyCands),
        answer: money(change),
        answerValue: change,
        min: RANGES.wordProblem[0],
        max: RANGES.wordProblem[1],
        explain: [
          count + " tickets × $" + each + " = " + money(cost) + ".",
          "$" + paid + " − " + money(cost) + " = " + money(change) + ".",
        ],
      };
    }

    var piece = 5 * intBetween(rng, 2, 12); // 10 .. 60 cm per piece
    var pieces = intBetween(rng, 3, 8);
    var length = piece * pieces;
    var used = 5 * intBetween(rng, 1, Math.floor(piece / 5) - 1); // at least 5 cm left
    var rest = piece - used;
    var cmCands = [rest + 5, rest - 5, rest + 10, rest - 10, piece, used, rest + 1, rest - 1]
      .filter(function (v) {
        return v >= 1 && v <= 120;
      })
      .map(function (v) {
        return v + " cm";
      });
    return {
      key: "word problem: measurement",
      expr: length + " ÷ " + pieces + " − " + used + " cm",
      kind: "measure",
      prompt: "A ribbon is " + length + " cm long. " + name + " cuts it into " + pieces +
        " equal pieces, then uses " + used + " cm of one piece. How long is the rest of that piece?",
      options: optionSet(rng, rest + " cm", cmCands),
      answer: rest + " cm",
      answerValue: rest,
      min: RANGES.wordProblem[0],
      max: RANGES.wordProblem[1],
      explain: [
        length + " cm ÷ " + pieces + " pieces = " + piece + " cm each.",
        piece + " cm − " + used + " cm used = " + rest + " cm left.",
      ],
    };
  }

  var api = {
    TABLES: TABLES,
    FRACTION_DENOMS: FRACTION_DENOMS,
    CONVERSIONS: CONVERSIONS,
    RANGES: RANGES,
    money: money,
    clock12: clock12,
    clock24: clock24,
    clockRule: clockRule,
    fracText: fracText,
    fracValue: fracValue,
    factFamily: factFamily,
    tablesFact: tablesFact,
    tablesMastery: tablesMastery,
    fractionQuestion: fractionQuestion,
    moneyTimeQuestion: moneyTimeQuestion,
    wordProblem: wordProblem,
  };

  /** @type {any} */ (globalThis).PopMathsCore = api;
  // @ts-ignore - CommonJS export for the Deno tests (module is undefined in the browser)
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
