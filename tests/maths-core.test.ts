// Pure-generator tests for the Year 3-6 maths games. 200 generations per game
// (and per question kind where a game has several), seeded so a failure is
// reproducible: rngFrom(seed) is deterministic, so a broken draw can be replayed.
// What this holds the generators to:
//   • answers inside the range the module promises (Maths.RANGES)
//   • exactly four options, no duplicates — by display text AND by value, so
//     "2/4" can never sit next to "1/2"
//   • the right answer present exactly once
//   • division is always exact and never by zero
//   • the arithmetic in the answer matches the arithmetic in the question
//   • no DOM, storage, clock or Math.random in the module (purity)
import assert from "node:assert/strict";
import "../shared/plan-core.js"; // sets globalThis.PopPlanCore (rngFrom)
import "../shared/maths-core.js";
const C = globalThis.PopPlanCore;
const M = globalThis.PopMathsCore;

const N = 200;

/* ---------------- helpers ---------------- */

/** Minutes past midnight from "9:15 pm" or "21:15". */
function toMins(text: string): number {
  const m = /^(\d{1,2}):(\d\d)(?: (am|pm))?$/.exec(text);
  assert.ok(m, `not a clock time: "${text}"`);
  let h = Number(m![1]);
  const mins = Number(m![2]);
  if (m![3]) {
    assert.ok(h >= 1 && h <= 12, `12-hour clock hour out of range: "${text}"`);
    h = h % 12;
    if (m![3] === "pm") h += 12;
  }
  assert.ok(h >= 0 && h < 24, `hour out of range: "${text}"`);
  assert.ok(mins >= 0 && mins < 60, `minutes out of range: "${text}"`);
  return h * 60 + mins;
}

/** The value a choice stands for: a fraction, a percentage, a decimal, money,
    a clock time or a number with one of the units the games use. NaN when the
    choice is a label ("Bus A"), which is the signal not to compare values. */
function valueOf(option: string): number {
  if (/^\d{1,2}:\d\d(?: (?:am|pm))?$/.test(option)) return toMins(option);
  const frac = /^(\d+)\/(\d+)$/.exec(option);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  const pct = /^([\d.]+)%$/.exec(option);
  if (pct) return Number(pct[1]) / 100;
  const cash = /^\$(\d+)\.(\d\d)$/.exec(option);
  if (cash) return Number(cash[1]) * 100 + Number(cash[2]);
  const unit = /^(-?\d+) ?(?:stickers|cm|min)$/.exec(option);
  if (unit) return Number(unit[1]);
  const num = Number(option);
  return Number.isNaN(num) ? NaN : num;
}

/** The rules every question has to satisfy, whatever game it came from. */
function check(q: any, where: string) {
  assert.equal(typeof q.key, "string", where + ": key");
  assert.ok(q.key.length > 0, where + ": empty key");
  assert.equal(typeof q.expr, "string", where + ": expr");
  assert.ok(q.expr.length > 0, where + ": empty expr");
  assert.equal(typeof q.prompt, "string", where + ": prompt");
  assert.ok(q.prompt.length > 0, where + ": empty prompt");
  assert.ok(Array.isArray(q.options), where + ": options");
  assert.equal(q.options.length, 4, where + ": wants four options, got " + q.options.length);
  q.options.forEach((o: string) => assert.equal(typeof o, "string", where + ": option type"));
  assert.equal(new Set(q.options).size, 4, where + ": duplicate option text in " + q.options.join(" | "));
  assert.equal(
    q.options.filter((o: string) => o === q.answer).length,
    1,
    where + ": answer must appear once",
  );
  assert.ok(Array.isArray(q.explain) && q.explain.length > 0, where + ": explain");
  q.explain.forEach((e: string) =>
    assert.ok(typeof e === "string" && e.length > 0, where + ": empty explain step")
  );
  const values = q.options.map(valueOf);
  if (values.every((v) => Number.isFinite(v))) {
    // two choices that mean the same number are a duplicated distractor
    assert.equal(new Set(values.map((v) => v.toFixed(6))).size, 4, where + ": duplicate option value");
  }
}

/* ---------------- Table Dash ---------------- */

Deno.test("tablesFact: 200 facts, in-range answers, plausible decoys", () => {
  const rng = C.rngFrom("tables-200");
  const kinds = { mult: 0, div: 0 };
  for (let i = 0; i < N; i++) {
    const q = M.tablesFact(rng);
    check(q, "tables#" + i);
    kinds[q.kind as "mult" | "div"]++;
    assert.equal(typeof q.answerValue, "number");
    assert.ok(
      q.answerValue! >= q.min! && q.answerValue! <= q.max!,
      `answer ${q.answerValue} outside ${q.min}-${q.max}`,
    );
    assert.ok(q.family && q.family.length === 4, "fact family should carry four facts");

    if (q.kind === "mult") {
      const m = /^(\d+) × (\d+) = (\d+)$/.exec(q.expr);
      assert.ok(m, `bad mult key "${q.expr}"`);
      const [a, b, p] = [Number(m![1]), Number(m![2]), Number(m![3])];
      assert.ok(a >= 2 && a <= 12, "table out of 2-12: " + a);
      assert.ok(b >= 1 && b <= 12, "other factor out of 1-12: " + b);
      assert.equal(a * b, p, "key arithmetic");
      assert.equal(Number(q.answer), p, "answer should be the product");
      // decoys near the product: a near miss or a swapped digit, not a random number
      const pStr = String(p);
      const swapped = pStr.length === 2 && pStr[0] !== "0" && pStr[1] !== "0"
        ? Number(pStr[1] + pStr[0])
        : null;
      q.options.map(Number).forEach((n) => {
        assert.ok(Number.isInteger(n) && n >= 1 && n <= 144, "mult option out of 1-144: " + n);
        assert.ok(Math.abs(n - p) <= 60 || n === swapped, `decoy ${n} is not plausible for ${p}`);
      });
    } else {
      // division: exact, and never by zero
      const m = /^(\d+) ÷ (\d+) = (\d+)$/.exec(q.expr);
      assert.ok(m, `bad div key "${q.expr}"`);
      const [dividend, divisor, quotient] = [Number(m![1]), Number(m![2]), Number(m![3])];
      assert.ok(divisor !== 0, "division by zero in " + q.expr);
      assert.ok(divisor >= 2 && divisor <= 12, "divisor out of 2-12: " + divisor);
      assert.equal(dividend % divisor, 0, `not exact: ${q.expr}`);
      assert.equal(dividend / divisor, quotient, "key arithmetic");
      assert.equal(Number(q.answer), quotient, "answer should be the quotient");
      assert.ok(quotient >= 1 && quotient <= 12, "quotient out of 1-12: " + quotient);
      q.options.map(Number).forEach((n) => {
        assert.ok(Number.isInteger(n) && n >= 1 && n <= 144, "div option out of range: " + n);
        assert.ok(Math.abs(n - quotient) <= 11, `decoy ${n} is not plausible for ${quotient}`);
      });
    }
  }
  assert.ok(kinds.mult > 40 && kinds.div > 40, "both operations should appear: " + JSON.stringify(kinds));
});

Deno.test("tablesFact: a focused table only asks that table", () => {
  const rng = C.rngFrom("tables-focus");
  for (let i = 0; i < 60; i++) {
    const q = M.tablesFact(rng, 7);
    const factors = q.expr.match(/\d+/g)!.map(Number);
    assert.ok(factors.includes(7), "7 should be a factor of " + q.expr);
  }
});

Deno.test("tablesMastery: both factors of a fact move their own table", () => {
  const items = {
    "7 × 8 = 56": { seen: 4, right: 3 },
    "56 ÷ 8 = 7": { seen: 2, right: 1 },
    "3 × 4 = 12": { seen: 1, right: 1 },
    nonsense: { seen: 9, right: 9 },
  };
  const rows = M.tablesMastery(items);
  const by = Object.fromEntries(rows.map((r: any) => [r.table, r]));
  assert.equal(rows.length, 11);
  assert.deepEqual([by[7].seen, by[7].right], [6, 4]); // 7 × 8 and 56 ÷ 8
  assert.deepEqual([by[8].seen, by[8].right], [6, 4]); // 8 is a factor of both too
  assert.deepEqual([by[3].seen, by[3].right], [1, 1]);
  assert.equal(by[7].acc, 4 / 6);
  assert.equal(by[2].seen, 0);
  assert.equal(by[2].acc, 0);
});

/* ---------------- Fraction Pop ---------------- */

Deno.test("fractionQuestion: 200 questions, four distinct values, right answer once", () => {
  const rng = C.rngFrom("fractions-200");
  const kinds: Record<string, number> = { equivalent: 0, compare: 0, add: 0, convert: 0 };
  for (let i = 0; i < N; i++) {
    const q = M.fractionQuestion(rng);
    check(q, "fraction#" + i + " (" + q.kind + ")");
    const family = ["equivalent", "compare", "add", "toDecimal", "toPercent", "fromDecimal", "fromPercent"];
    if (q.kind === "compare") kinds.compare++;
    else if (q.kind === "equivalent") kinds.equivalent++;
    else if (q.kind === "add") kinds.add++;
    else {
      assert.ok(family.includes(q.kind), "unknown fraction kind " + q.kind);
      kinds.convert++;
    }
    // every choice is a proper fraction / decimal / percent of one whole or less
    q.options.map(valueOf).forEach((v: number) => {
      assert.ok(v > 0 && v <= 1.0000001, `fraction option out of (0,1]: ${v}`);
    });

    if (q.kind === "compare") {
      const values = q.options.map(valueOf);
      const max = Math.max(...values);
      assert.equal(
        valueOf(q.answer),
        max,
        "the answer must be the largest fraction in " + q.options.join(" | "),
      );
      assert.equal(values.filter((v) => v === max).length, 1, "the largest must be unique");
      assert.ok(Array.isArray(q.strips) && q.strips.length === 4, "compare needs one strip per option");
      q.strips.forEach((s: any) => assert.ok(s.parts >= 2 && s.shaded >= 1 && s.shaded < s.parts));
    }

    if (q.kind === "add") {
      assert.ok(valueOf(q.answer) < 1, "a same-denominator sum here stays less than one whole");
      assert.ok(q.visual && q.visual.parts === Number(q.answer.split("/")[1]));
      assert.equal(q.visual.shaded, Number(q.answer.split("/")[0]));
    }

    if (q.kind === "equivalent") {
      assert.ok(q.visual && q.visual.shaded < q.visual.parts, "equivalence shows a proper fraction strip");
      const answer = q.answer.split("/").map(Number);
      // the key is "base = answer", and both sides are the same value
      const [base, shown] = q.expr.split(" = ");
      assert.equal(valueOf(base), valueOf(shown), "equivalent key arithmetic");
      assert.equal(shown, q.answer);
      assert.ok(answer[1] > answer[0], "a proper fraction");
    }

    if (
      q.kind === "toDecimal" || q.kind === "toPercent" || q.kind === "fromDecimal" || q.kind === "fromPercent"
    ) {
      const m = /^(\d+\/\d+) = ([\d.]+) = ([\d.]+)%$/.exec(q.expr);
      assert.ok(m, `bad conversion key "${q.expr}"`);
      assert.equal(valueOf(m![1]).toFixed(6), Number(m![2]).toFixed(6), "fraction and decimal must be equal");
      assert.equal(Number(m![2]) * 100, Number(m![3]), "decimal and percent must be equal");
      if (q.kind === "toDecimal") assert.equal(q.answer, m![2]);
      if (q.kind === "toPercent") assert.equal(q.answer, m![3] + "%");
      if (q.kind === "fromDecimal") assert.equal(q.answer, m![1]);
      if (q.kind === "fromPercent") assert.equal(q.answer, m![1]);
    }
  }
  Object.keys(kinds).forEach((k) => assert.ok(kinds[k] > 10, "kind " + k + " barely appeared: " + kinds[k]));
});

/* ---------------- Money & Time ---------------- */

Deno.test("moneyTimeQuestion: 200 questions across change, elapsed, clock and timetable", () => {
  const rng = C.rngFrom("money-time-200");
  const kinds: Record<string, number> = { change: 0, elapsed: 0, clock: 0, timetable: 0 };
  for (let i = 0; i < N; i++) {
    const q = M.moneyTimeQuestion(rng);
    check(q, "money#" + i + " (" + q.kind + ")");
    assert.ok(kinds[q.kind] !== undefined, "unknown money/time kind " + q.kind);
    kinds[q.kind]++;

    if (q.kind === "change") {
      const change = q.answerValue!;
      assert.ok(
        change >= M.RANGES.change[0] && change <= M.RANGES.change[1],
        "change out of range: " + change,
      );
      assert.match(q.answer, /^\$\d+\.\d\d$/, "change should be money: " + q.answer);
      assert.match(q.expr, /^\$20 − \$\d+\.\d\d = \$\d+\.\d\d$/);
      const [price, change2] = q.expr.replace("$20 − ", "").split(" = ").map(valueOf);
      assert.equal(2000 - price, change2, "change arithmetic");
      assert.equal(change2, change);
      q.options.map(valueOf).forEach((c) =>
        assert.ok(c >= 5 && c <= 1995, "money option out of range: " + c)
      );
    }

    if (q.kind === "elapsed") {
      const end = q.answerValue!;
      assert.ok(end >= 0 && end <= 1439);
      assert.equal(toMins(q.answer), end, "answer text should be the answer time");
      const m = /^(.+ am|.+ pm) \+ (\d+) min = (.+ am|.+ pm)$/.exec(q.expr);
      assert.ok(m, `bad elapsed key "${q.expr}"`);
      assert.equal(toMins(m![1]) + Number(m![2]), toMins(m![3]), "elapsed arithmetic");
      assert.equal(toMins(m![3]), end);
      assert.ok(Number(m![2]) >= 10 && Number(m![2]) <= 130, "duration out of range");
    }

    if (q.kind === "clock") {
      const mins = q.answerValue!;
      assert.ok(mins >= 0 && mins <= 1439);
      assert.equal(toMins(q.answer), mins);
      if (q.kind === "clock" && /^\d\d:\d\d$/.test(q.answer)) {
        assert.equal(q.answer, M.clock24(mins));
      } else {
        assert.match(q.answer, /^\d{1,2}:\d\d (am|pm)$/);
        assert.equal(q.answer, M.clock12(mins));
      }
      assert.match(q.expr, /^\d{1,2}:\d\d (am|pm) = \d\d:\d\d$/);
      q.options.forEach((o: string) =>
        assert.ok(Number.isFinite(toMins(o)), "clock option should be a time: " + o)
      );
    }

    if (q.kind === "timetable") {
      const t = q.timetable;
      assert.ok(t, "a timetable question must carry its timetable");
      assert.equal(t!.stops.length, 3);
      assert.equal(t!.rows.length, 4);
      const labels = new Set<string>();
      t!.rows.forEach((row: any) => {
        assert.equal(row.times.length, 3);
        labels.add(row.label);
        const mins = row.times.map(toMins);
        assert.ok(
          mins[0] < mins[1] && mins[1] < mins[2],
          "a bus must arrive later at each stop: " + row.times.join(" "),
        );
      });
      assert.equal(labels.size, 4, "four different buses, so 'which is first' is a real choice");

      if (/min$/.test(q.answer)) {
        const trip = q.answerValue!;
        assert.ok(
          trip >= M.RANGES.timetable[0] && trip <= M.RANGES.timetable[1],
          "trip length out of range: " + trip,
        );
        t!.rows.forEach((row: any) => {
          assert.equal(toMins(row.times[2]) - toMins(row.times[0]), trip, "every row takes the same time");
        });
      } else if (/^Bus [A-D]$/.test(q.answer)) {
        const lastStop = t!.rows.map((row: any) => ({ label: row.label, at: toMins(row.times[2]) }));
        const earliest = lastStop.reduce((a: any, b: any) => (b.at < a.at ? b : a));
        assert.equal(earliest.label, q.answer, "the answer must be the first bus to arrive");
        assert.equal(lastStop.filter((r: any) => r.at === earliest.at).length, 1, "no tie for first");
      } else {
        assert.ok(q.answerValue! >= 0 && q.answerValue! <= 1439);
        assert.equal(toMins(q.answer), q.answerValue!);
        const [label, stop] = /^When does (Bus [A-D]) reach (.+)\?$/.exec(q.prompt)!.slice(1);
        const row = t!.rows.find((r: any) => r.label === label);
        assert.ok(row, "the key names a bus that is in the timetable");
        assert.equal(
          toMins(row.times[t!.stops.indexOf(stop)]),
          q.answerValue,
          "the answer is that bus's time",
        );
      }
    }
  }
  Object.keys(kinds).forEach((k) => assert.ok(kinds[k] > 10, "kind " + k + " barely appeared: " + kinds[k]));
});

/* ---------------- Word Problems ---------------- */

Deno.test("wordProblem: 200 problems, answer in range, arithmetic in the key is right", () => {
  const rng = C.rngFrom("word-problems-200");
  const kinds: Record<string, number> = { groups: 0, money: 0, measure: 0 };
  for (let i = 0; i < N; i++) {
    const q = M.wordProblem(rng);
    check(q, "word#" + i + " (" + q.kind + ")");
    assert.ok(kinds[q.kind] !== undefined, "unknown word-problem kind " + q.kind);
    kinds[q.kind]++;
    const answer = q.answerValue!;
    assert.ok(
      answer >= M.RANGES.wordProblem[0] && answer <= M.RANGES.wordProblem[1],
      "answer out of range: " + answer,
    );
    assert.ok(q.explain.length >= 2, "a worked explanation needs its two steps");

    if (q.kind === "groups") {
      const m = /^(\d+) × (\d+) − (\d+)$/.exec(q.expr);
      assert.ok(m, `bad groups key "${q.expr}"`);
      const [groups, per, given] = [Number(m![1]), Number(m![2]), Number(m![3])];
      assert.equal(groups * per - given, answer, "multiply then subtract");
      assert.ok(given < groups * per, "you cannot give away more than you have");
      assert.equal(q.answer, answer + " stickers");
    }

    if (q.kind === "money") {
      const m = /^\$(\d+) − (\d+) × \$(\d+)$/.exec(q.expr);
      assert.ok(m, `bad money key "${q.expr}"`);
      const [paid, count, each] = [Number(m![1]), Number(m![2]), Number(m![3])];
      assert.equal(paid - count * each, answer, "multiply then subtract (change)");
      assert.ok(paid > count * each, "the note must cover the tickets");
      assert.equal(q.answer, M.money(answer));
    }

    if (q.kind === "measure") {
      const m = /^(\d+) ÷ (\d+) − (\d+) cm$/.exec(q.expr);
      assert.ok(m, `bad measure key "${q.expr}"`);
      const [length, pieces, used] = [Number(m![1]), Number(m![2]), Number(m![3])];
      assert.equal(length % pieces, 0, "the ribbon must cut into equal whole centimetres");
      assert.equal(length / pieces - used, answer, "divide then subtract");
      assert.ok(used < length / pieces, "you cannot use more than one piece");
      assert.equal(q.answer, answer + " cm");
    }
  }
  Object.keys(kinds).forEach((k) => assert.ok(kinds[k] > 10, "kind " + k + " barely appeared: " + kinds[k]));
});

/* ---------------- progress keys must be repeatable ---------------- */
// A progress key is the item a grown-up is told about, so a key that can never
// come round again ("largest of 1/2, 1/3, 5/6, 7/8") would sit in the "not yet
// secure" list forever after one miss. Drillable facts get a fact key; the
// question kinds with an unbounded draw get a skill key, and every one of those
// must recur inside 200 questions.

Deno.test("money/time and word-problem keys are skill names that recur", () => {
  const rng = C.rngFrom("keys");
  const money = new Set<string>();
  const word = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const m = M.moneyTimeQuestion(rng);
    const w = M.wordProblem(rng);
    money.add(m.key);
    word.add(w.key);
    // a skill key names the skill and stays short; a key that grew with the
    // draw would show up in the cardinality checks below
    assert.ok(m.key.length <= 40, "money/time key too long to be a skill name: " + m.key);
    assert.ok(w.key.length <= 40, "word-problem key too long to be a skill name: " + w.key);
  }
  assert.ok(
    money.size <= 8,
    "money/time should have a handful of skills, got " + money.size + ": " + [...money],
  );
  assert.equal(word.size, 3, "three word-problem templates: " + [...word]);
  // and they all actually come round
  assert.ok(money.size >= 5, "every money/time skill should appear in 200 questions: " + [...money]);
});

Deno.test("tables and fraction fact keys recur in a 200-question run", () => {
  const rng = C.rngFrom("keys-facts");
  const facts = new Set<string>();
  const fr = new Set<string>();
  for (let i = 0; i < 200; i++) {
    facts.add(M.tablesFact(rng).key);
    fr.add(M.fractionQuestion(rng).key);
  }
  // 144 facts exist, so 200 draws must repeat plenty of them
  assert.ok(facts.size >= 40 && facts.size <= 200, "table facts drawn: " + facts.size);
  assert.ok(fr.size >= 10 && fr.size <= 120, "fraction facts drawn: " + fr.size);
});

Deno.test("timetable: which bus is first is not always the same bus", () => {
  // A hard-coded answer would let a child learn "first = Bus A" without reading
  // the timetable, and would poison that skill's mastery signal.
  const rng = C.rngFrom("first-bus");
  const picks = new Set<string>();
  for (let i = 0; i < 80; i++) {
    const q = M.moneyTimeQuestion(rng);
    if (q.kind !== "timetable" || !/^Bus /.test(q.answer)) continue;
    picks.add(q.answer);
    const t = q.timetable;
    const lastStop = t.rows.map((row: any) => ({ label: row.label, at: toMins(row.times[2]) }));
    const earliest = lastStop.reduce((a: any, b: any) => (b.at < a.at ? b : a));
    assert.equal(earliest.label, q.answer);
  }
  assert.ok(picks.size >= 2, "the first bus should vary between draws, always got one of: " + [...picks]);
});

/* ---------------- the 12 <-> 24-hour rule, hour by hour ---------------- */

Deno.test("clockRule is true and complete at every hour, including noon and midnight", () => {
  const FALSE_MATHS = /(\d+) ([+−]) (\d+) = (\d+)/g;
  for (let h = 0; h < 24; h++) {
    [true, false].forEach((to24) => {
      const rule = M.clockRule(h, to24) as string;
      assert.ok(rule.length > 10, "hour " + h + ": rule too short");
      // every equation it states must be arithmetically right
      let m;
      FALSE_MATHS.lastIndex = 0;
      while ((m = FALSE_MATHS.exec(rule))) {
        const lhs = Number(m![1]) + (m![2] === "+" ? 1 : -1) * Number(m![3]);
        assert.equal(lhs, Number(m![4]), "false arithmetic in the rule for hour " + h + ": " + rule);
      }
      if (to24) {
        if (h === 0) assert.match(rule, /Midnight/);
        else if (h === 12) assert.match(rule, /Noon/);
        else if (h < 12) assert.match(rule, /stays the same/);
        else assert.ok(rule.includes("= " + h), "hour " + h + ": rule should name " + h + ": " + rule);
      } else {
        if (h === 0) assert.match(rule, /12 am/);
        else if (h === 12) assert.match(rule, /12 pm/);
        else if (h < 12) assert.match(rule, /am/);
        else {assert.ok(
            rule.includes("= " + (h - 12)),
            "hour " + h + ": rule should name " + (h - 12) + ": " + rule,
          );}
      }
    });
  }
});

/* ---------------- purity + determinism ---------------- */

Deno.test("maths-core stays pure: no DOM, storage, clock or Math.random", () => {
  const src = Deno.readTextFileSync(new URL("../shared/maths-core.js", import.meta.url))
    .replace(/\/\*[\s\S]*?\*\//g, "") // comments mention these words on purpose
    .replace(/\/\/.*$/gm, "");
  ["Date.now", "new Date()", "localStorage", "sessionStorage", "document", "window", "Math.random"]
    .forEach((banned) =>
      assert.ok(!src.includes(banned), `shared/maths-core.js must stay pure but uses "${banned}"`)
    );
});

Deno.test("the same seed replays the same question", () => {
  const gens: Record<string, (rng: () => number) => any> = {
    tablesFact: M.tablesFact,
    fractionQuestion: M.fractionQuestion,
    moneyTimeQuestion: M.moneyTimeQuestion,
    wordProblem: M.wordProblem,
  };
  Object.keys(gens).forEach((name) => {
    for (let i = 0; i < 20; i++) {
      const a = gens[name](C.rngFrom(name + i));
      const b = gens[name](C.rngFrom(name + i));
      assert.deepEqual(a, b, name + " is not deterministic for one rng");
    }
  });
});
