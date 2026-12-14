import assert from "node:assert/strict";
import "../shared/placement.js"; // sets globalThis.PopPlacement
import "../shared/plan-core.js"; // sets globalThis.PopPlanCore
const P = globalThis.PopPlacement;
const C = globalThis.PopPlanCore;

/** Answer every question, then report what the walk produced. `decide` sees the
    band the question was asked at, which is how a simulated learner is modelled. */
function run(
  decide: (band: string, bandIndex: number, item: { id: string; answer: number }) => boolean,
  track = "reading",
  banks = P.DEFAULT_BANKS,
) {
  const history: Array<{ band: string; id: string; correct: boolean }> = [];
  for (let i = 0; i < 200; i++) {
    const q = P.next(banks, track, history);
    if (!q) break;
    history.push({ band: q.band, id: q.item.id, correct: decide(q.band, q.bandIndex, q.item) });
  }
  return { history, result: P.result(banks, track, history) };
}

/** A learner whose ceiling is `ceiling`: they answer everything at that band or
    below correctly, and guess wrong above it. */
const knowsUpTo = (ceiling: number) => (_band: string, index: number) => index <= ceiling;

/* ---------------- the banks ---------------- */

Deno.test("default banks cover every band of every track", () => {
  assert.deepEqual(P.BAND_ORDER, C.BAND_KEYS); // one ladder, one vocabulary
  const ids = new Set<string>();
  for (const track of P.TRACKS) {
    for (const band of P.BAND_ORDER) {
      const items = P.DEFAULT_BANKS[track][band];
      assert.ok(items && items.length >= 2, `${track}/${band} needs items`);
      for (const item of items) {
        assert.ok(!ids.has(item.id), `duplicate item id ${item.id}`);
        ids.add(item.id);
        assert.ok(item.ask && item.ask.length > 4, `${item.id} needs a prompt`);
        assert.equal(item.options.length, 3, `${item.id} should offer 3 options`);
        assert.ok(item.answer >= 0 && item.answer < 3, `${item.id} answer out of range`);
        assert.equal(new Set(item.options).size, 3, `${item.id} options must be distinct`);
      }
    }
  }
});

/* ---------------- the four acceptance cases ---------------- */

Deno.test("a strong Year 5 learner lands on y56", () => {
  const { history, result } = run(() => true);
  assert.equal(result.band, "y56");
  assert.equal(result.verdict, "top");
  assert.equal(result.done, true);
  assert.equal(result.asked, 6); // y12 pass, y34 pass, y56 pass
  assert.equal(history.length, 6);
  assert.ok(result.stage >= 0 && result.stage <= 1);
  assert.match(result.reason, /easily/);
});

Deno.test("a just-starting learner lands at the bottom (pre)", () => {
  const { result } = run(() => false);
  assert.equal(result.band, "pre");
  assert.equal(result.verdict, "floor");
  assert.equal(result.asked, 6); // y12 fail, found fail, pre fail
  assert.equal(result.stage, 0);
});

Deno.test("a learner who only has Foundation settles on found, not a loop", () => {
  const { result } = run(knowsUpTo(1));
  assert.equal(result.band, "found");
  assert.equal(result.verdict, "failed-twice"); // failed y12 twice: place below it
  assert.ok(result.asked <= P.MAX_ITEMS);
});

Deno.test("a learner who clears Year 3-4 but not Year 5-6 lands on y34", () => {
  const { result } = run(knowsUpTo(3));
  assert.equal(result.band, "y34");
  // failed y56, dropped back to y34, cleared it again -> y34 confirmed
  assert.equal(result.verdict, "passed-twice");
  assert.ok(result.asked <= P.MAX_ITEMS);
});

Deno.test("a random responder never loops and never passes 12 items", () => {
  // a small deterministic PRNG: reproducible runs, no mocking needed
  for (let seed = 1; seed <= 40; seed++) {
    let s = seed * 2654435761 % 4294967296;
    const rand = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
    for (const track of P.TRACKS) {
      const { history, result } = run(() => rand() < 0.5, track);
      assert.ok(history.length <= P.MAX_ITEMS, `seed ${seed} ${track}: ${history.length} items`);
      assert.equal(result.done, true, `seed ${seed} ${track}: should always finish`);
      assert.ok(P.indexOfBand(result.band) >= 0);
      assert.ok(history.length > 0);
    }
  }
});

Deno.test("the same responses give the same level twice over", () => {
  const decide = knowsUpTo(2); // a Year 1-2 reader: oscillates once, then settles
  const a = run(decide);
  const b = run(decide);
  assert.deepEqual(a.history, b.history);
  assert.deepEqual(a.result, b.result);
  // …and a stored history replays to the same level on its own
  assert.deepEqual(P.result(P.DEFAULT_BANKS, "reading", a.history), a.result);
});

/* ---------------- the mechanism ---------------- */

Deno.test("the walk starts in the middle band and steps one band per verdict", () => {
  const banks = P.DEFAULT_BANKS;
  const first = P.next(banks, "reading", []);
  assert.equal(first.band, "y12");
  assert.equal(first.asked, 0);
  assert.equal(first.cap, 12);
  assert.equal(first.item.id, "y12-r1");

  const oneRight = [{ band: "y12", id: "y12-r1", correct: true }];
  assert.equal(P.walk(oneRight).band, 1 + 1, "one right is not yet a verdict");
  const twoRight = oneRight.concat([{ band: "y12", id: "y12-r2", correct: true }]);
  assert.equal(P.walk(twoRight).band, 3); // stepped up to y34
  assert.equal(P.next(banks, "reading", twoRight).band, "y34");

  const twoWrong = [
    { band: "y12", id: "y12-r1", correct: false },
    { band: "y12", id: "y12-r2", correct: false },
  ];
  assert.equal(P.walk(twoWrong).band, 1); // stepped down to found
  assert.equal(P.next(banks, "reading", twoWrong).band, "found");
});

Deno.test("questions inside a band are asked in order, then cycle", () => {
  const banks = P.DEFAULT_BANKS;
  const history: Array<{ band: string; id: string; correct: boolean }> = [];
  const seen: string[] = [];
  // alternate right/wrong so no verdict ever lands and the band never moves
  for (let i = 0; i < 4; i++) {
    const q = P.next(banks, "reading", history);
    seen.push(q.item.id);
    history.push({ band: q.band, id: q.item.id, correct: i % 2 === 0 });
  }
  assert.deepEqual(seen, ["y12-r1", "y12-r2", "y12-r3", "y12-r4"]);
  // …and a fifth question at y12 would come round to the first item again
  assert.equal(P.next(banks, "reading", history).item.id, "y12-r1");
});

Deno.test("next() stops at the cap even when no verdict has landed", () => {
  const history: Array<{ band: string; id: string; correct: boolean }> = [];
  let asked = 0;
  for (;;) {
    const q = P.next(P.DEFAULT_BANKS, "numbers", history);
    if (!q) break;
    asked++;
    assert.equal(q.asked, asked - 1);
    history.push({ band: q.band, id: q.item.id, correct: asked % 2 === 1 });
    assert.ok(asked <= P.MAX_ITEMS, "the screener must not run past 12 items");
  }
  assert.equal(asked, P.MAX_ITEMS);
  assert.equal(P.result(P.DEFAULT_BANKS, "numbers", history).verdict, "limit");
});

Deno.test("results are open, not done, while the walk is still running", () => {
  const open = P.result(P.DEFAULT_BANKS, "reading", [{ band: "y12", id: "y12-r1", correct: true }]);
  assert.equal(open.done, false);
  assert.equal(open.verdict, "open");
  assert.equal(open.band, "y12");
  assert.equal(open.stage, 0);
});

Deno.test("a junk history never throws and never escapes the bands", () => {
  const messy: any[] = [
    null,
    { band: "y12", id: "x", correct: true },
    { band: "nonsense", id: "y", correct: false },
    { band: "y12" },
    { band: "y34", id: "z", correct: true },
  ];
  const st = P.walk(messy);
  assert.ok(st.asked >= 3);
  const out = P.result(P.DEFAULT_BANKS, "reading", messy);
  assert.ok(P.indexOfBand(out.band) >= 0);
  assert.ok(out.stage >= 0 && out.stage <= 1);
});

Deno.test("an incomplete bank degrades instead of dead-ending", () => {
  const banks = { reading: { y34: P.DEFAULT_BANKS.reading.y34 } };
  const q = P.next(banks, "reading", []); // starts at y12, which is missing
  assert.equal(q.itemBand, "y34");
  const none = P.next({}, "reading", []);
  assert.equal(none, null);
  assert.equal(P.result({}, "reading", []).done, false);
});

Deno.test("skipping a track just means fewer questions", () => {
  // the numbers bank is complete on its own; nothing reads the reading history
  const { result } = run(knowsUpTo(2), "numbers");
  assert.equal(result.track, "numbers");
  assert.equal(result.band, "y12");
  assert.ok(result.asked <= P.MAX_ITEMS);
});

/* ---------------- one profile level from two tracks ---------------- */

Deno.test("pool() puts the band between the two tracks and carries the gap in stages", () => {
  const ladders = { reading: { y12: 5, y34: 5, y56: 4 }, numbers: { y12: 3, y34: 6, y56: 6 } };
  const pooled = P.pool([
    { track: "reading", band: "y34", stage: 0 },
    { track: "numbers", band: "y12", stage: 1 },
  ], ladders);
  assert.ok(pooled);
  assert.equal(pooled.band, "y12"); // floor(mean(3, 2))
  assert.equal(pooled.stages.reading, 1); // one band ahead -> one stage up
  assert.equal(pooled.stages.numbers, 1);
});

Deno.test("pool() clamps stage pins to the real ladder length", () => {
  const ladders = { reading: { y12: 4 }, numbers: { y12: 2 } };
  const pooled = P.pool([
    { track: "reading", band: "y56", stage: 1 },
    { track: "numbers", band: "pre", stage: 0 },
  ], ladders);
  assert.equal(pooled.band, "y12");
  assert.equal(pooled.stages.reading, 3); // 1 + 2, clamped to the top stage (4 stages)
  assert.equal(pooled.stages.numbers, 0); // 0 - 2, floored at the first stage
});

Deno.test("pool() handles one track, and no tracks", () => {
  const one = P.pool([{ track: "numbers", band: "y56", stage: 1 }], { numbers: { y56: 6 } });
  assert.equal(one.band, "y56");
  assert.equal(one.stages.numbers, 1);
  assert.equal(one.stages.reading, undefined);
  assert.equal(P.pool([]), null);
  assert.equal(P.pool([{ track: "spelling", band: "y56", stage: 1 }]), null);
});

/* ---------------- the sentence a parent reads ---------------- */

Deno.test("explanations name the band and read like English", () => {
  const strong = run(() => true).result;
  assert.match(strong.reason, /You read the Year 5-6 words easily/);
  const weak = run(() => false).result;
  assert.match(weak.reason, /sounds and letters/);
  const numbers = run(() => true, "numbers").result;
  assert.match(numbers.reason, /number work/);
  const settled = run(knowsUpTo(1)).result;
  assert.match(settled.reason, /Foundation/);
  for (const r of [strong, weak, numbers, settled]) assert.ok(r.reason.endsWith("."));
});
