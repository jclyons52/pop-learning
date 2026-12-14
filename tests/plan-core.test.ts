import assert from "node:assert/strict";
import "../shared/plan-core.js"; // sets globalThis.PopPlanCore
const C = globalThis.PopPlanCore;

const TODAY = "2024-03-15";
const YDAY = C.shift(TODAY, -1);

/* a progress map where a recall game's gid is mastered */
function mastered(gid) {
  const o = {};
  o[gid] = {};
  "ABCDEFGHIJKL".split("").forEach((k) => {
    o[gid][k] = { seen: 3, right: 3 };
  }); // 36 seen, acc 1
  return o[gid];
}
/* activity object with a slug played on a given day */
function playedOn(map, slug, day) {
  map[day] = map[day] || {};
  map[day][slug] = 4;
  return map;
}

Deno.test("date helpers handle month boundaries", () => {
  assert.equal(C.shift("2024-01-31", 1), "2024-02-01");
  assert.equal(C.shift("2024-03-01", -1), "2024-02-29"); // leap year
  assert.equal(C.shift("2024-12-31", 1), "2025-01-01");
  assert.equal(C.daysBetween("2024-03-01", "2024-03-15"), 14);
  assert.equal(C.daysBetween("2024-02-28", "2024-03-01"), 2); // leap
});

Deno.test("rngFrom is deterministic for a given seed", () => {
  const a = C.rngFrom("seed"), b = C.rngFrom("seed");
  const seqA = [a(), a(), a()], seqB = [b(), b(), b()];
  assert.deepEqual(seqA, seqB);
  const c = C.rngFrom("other");
  assert.notDeepEqual([c(), c(), c()], seqA);
  seqA.forEach((n) => assert.ok(n >= 0 && n < 1));
});

Deno.test("statsFor sums attempts and accuracy", () => {
  const p = { g: { A: { seen: 2, right: 1 }, B: { seen: 2, right: 2 } } };
  assert.deepEqual(C.statsFor(p, "g"), { seen: 4, right: 3, acc: 0.75 });
  assert.deepEqual(C.statsFor(p, null), { seen: 0, right: 0, acc: 0 });
});

Deno.test("isDone needs enough interactions today", () => {
  assert.equal(C.isDone({ [TODAY]: { "sound-match": C.DONE_HITS } }, "sound-match", TODAY), true);
  assert.equal(C.isDone({ [TODAY]: { "sound-match": 1 } }, "sound-match", TODAY), false);
  assert.equal(C.isDone({}, "sound-match", TODAY), false);
});

Deno.test("gameMastered: recall needs accuracy + attempts; flash needs a play", () => {
  assert.equal(C.gameMastered("sound-match", { "sound-match": mastered("sound-match") }, {}, TODAY), true);
  assert.equal(
    C.gameMastered("sound-match", { "sound-match": { A: { seen: 9, right: 9 } } }, {}, TODAY),
    false,
  );
  assert.equal(
    C.gameMastered("sound-match", { "sound-match": { A: { seen: 20, right: 10 } } }, {}, TODAY),
    false,
  );
  assert.equal(C.gameMastered("alphabet-pop", {}, playedOn({}, "alphabet-pop", YDAY), TODAY), true);
  assert.equal(C.gameMastered("alphabet-pop", {}, {}, TODAY), false);
});

Deno.test("stageIndex starts at 0 and advances when a stage is complete", () => {
  assert.equal(C.stageIndex("reading", {}, {}, {}, TODAY), 0);
  const progress = { "sound-match": mastered("sound-match"), "first-sounds": mastered("first-sounds") };
  const activity = {};
  playedOn(activity, "alphabet-pop", YDAY);
  playedOn(activity, "letter-trace", YDAY);
  assert.equal(C.stageIndex("reading", progress, activity, {}, TODAY), 1);
});

Deno.test("parent override pins the stage", () => {
  assert.equal(C.stageIndex("reading", {}, {}, { reading: 3 }, TODAY), 3);
  assert.equal(C.stageIndex("reading", {}, {}, { reading: 99 }, TODAY), C.READING.length - 1);
  assert.equal(C.stageIndex("numbers", {}, {}, { numbers: 2 }, TODAY), 2);
});

Deno.test("buildPlan returns 4 unique, valid steps with the right shape", () => {
  const plan = C.buildPlan({ progress: {}, activity: {}, overrides: {}, today: TODAY });
  assert.equal(plan.steps.length, C.STEPS_PER_DAY);
  const slugs = plan.steps.map((s) => s[0]);
  assert.equal(new Set(slugs).size, slugs.length, "no duplicate games");
  slugs.forEach((s) => assert.ok(C.GAMES[s], s + " is a real game"));
  assert.equal(plan.steps[0][1], "warmup");
  assert.equal(plan.steps[plan.steps.length - 1][1], "numbers");
  const numSlugs = C.NUMBERS.flatMap((s) => s.games);
  assert.ok(numSlugs.includes(slugs[slugs.length - 1]));
});

Deno.test("buildPlan is deterministic for the same day + state", () => {
  const st = { progress: {}, activity: {}, overrides: {}, today: TODAY };
  assert.deepEqual(C.buildPlan(st).steps, C.buildPlan(st).steps);
  assert.equal(
    C.buildPlan({ progress: {}, activity: {}, overrides: {}, today: "2024-07-09" }).steps.length,
    4,
  );
});

Deno.test("decoratePlan marks played steps done", () => {
  const plan = C.buildPlan({ progress: {}, activity: {}, overrides: {}, today: TODAY });
  const playedSlug = plan.steps[1][0];
  const view = C.decoratePlan(plan, { [TODAY]: { [playedSlug]: 5 } }, TODAY);
  assert.equal(view.length, 4);
  assert.equal(view[1].done, true);
  assert.equal(view[0].done, false);
  assert.equal(view[1].href, "apps/" + playedSlug + ".html");
  assert.ok(view[0].roleLabel && view[0].roleIcon);
});

Deno.test("streak grows on consecutive finishes and resets after a gap", () => {
  const s = C.bumpStreak({ last: null, count: 0 }, TODAY);
  assert.deepEqual(s, { state: { last: TODAY, count: 1 }, bumped: true });
  assert.equal(C.bumpStreak(s.state, TODAY).bumped, false);
  assert.equal(C.bumpStreak(s.state, C.shift(TODAY, 1)).state.count, 2);
  assert.equal(C.bumpStreak({ last: C.shift(TODAY, -3), count: 5 }, TODAY).state.count, 1);
});

Deno.test("streakValue hides a broken streak", () => {
  assert.equal(C.streakValue({ last: TODAY, count: 4 }, TODAY), 4);
  assert.equal(C.streakValue({ last: YDAY, count: 4 }, TODAY), 4);
  assert.equal(C.streakValue({ last: C.shift(TODAY, -2), count: 4 }, TODAY), 0);
  assert.equal(C.streakValue(null, TODAY), 0);
});

Deno.test("stageInfoFor reports auto vs overridden", () => {
  const auto = C.stageInfoFor("reading", {}, {}, {}, TODAY);
  assert.equal(auto.auto, true);
  assert.equal(auto.index, 0);
  assert.equal(auto.names.length, C.READING.length);
  const set = C.stageInfoFor("reading", {}, {}, { reading: 2 }, TODAY);
  assert.equal(set.auto, false);
  assert.equal(set.index, 2);
});

/* ======================= age bands ======================= */

const DAYS = [TODAY, "2024-07-09", "2025-01-31"];

/** Master every game in a stage: recall games via progress, the rest via a play. */
function masterStage(stage, progress, activity) {
  stage.games.forEach((slug) => {
    const g = C.GAMES[slug];
    if (g.kind === "recall") progress[g.gid] = mastered(g.gid);
    else playedOn(activity, slug, YDAY);
  });
}

function bandSlugs(band) {
  return new Set(
    C.BANDS[band].reading.concat(C.BANDS[band].numbers).flatMap((s) => s.games),
  );
}

/** Every game the plan engine may legitimately offer for a band. */
function poolFor(band) {
  const b = C.BANDS[band];
  const seen = new Set();
  b.reading.concat(b.numbers).forEach((s) => s.games.forEach((g) => seen.add(g)));
  return seen;
}

Deno.test("every band is well formed: label, ages, steps, reading + numbers", () => {
  assert.deepEqual(C.BAND_KEYS, ["pre", "found", "y12", "y34", "y56"]);
  assert.deepEqual(Object.keys(C.BANDS).sort(), C.BAND_KEYS.slice().sort());
  const steps: number[] = C.BAND_KEYS.map((k) => C.BANDS[k].steps);
  assert.deepEqual(steps, [3, 4, 4, 5, 6]);
  C.BAND_KEYS.forEach((k) => {
    const b = C.BANDS[k];
    assert.equal(b.key, k, k + " key matches its slot");
    assert.ok(b.label && b.ages, k + " needs a label and an age range");
    assert.ok(b.reading.length > 0 && b.numbers.length > 0, k + " needs both tracks");
    b.reading.concat(b.numbers).forEach((stage) => {
      assert.ok(stage.name && stage.games.length > 0, k + ": empty stage");
      stage.games.forEach((slug) => assert.ok(C.GAMES[slug], k + " lists unknown game " + slug));
      const uniq = new Set(stage.games);
      assert.equal(uniq.size, stage.games.length, k + "/" + stage.name + " repeats a game");
    });
  });
  // the Foundation band is the curriculum that shipped, untouched
  assert.equal(C.BANDS.found.reading, C.READING);
  assert.equal(C.BANDS.found.numbers, C.NUMBERS);
  assert.equal(C.BANDS.found.steps, C.STEPS_PER_DAY);
});

Deno.test("bandKey resolves anything to a real band", () => {
  C.BAND_KEYS.forEach((k) => assert.equal(C.bandKey(k), k));
  assert.equal(C.bandKey(undefined), C.DEFAULT_BAND);
  assert.equal(C.bandKey(null), C.DEFAULT_BAND);
  assert.equal(C.bandKey(""), C.DEFAULT_BAND);
  assert.equal(C.bandKey("Year 3"), C.DEFAULT_BAND);
  assert.equal(C.bandKey(7), C.DEFAULT_BAND);
  assert.equal(C.bandKey("toString"), C.DEFAULT_BAND); // prototype keys are not bands
  assert.equal(C.trackStages("nope", "reading").length, C.READING.length);
});

Deno.test("stepsFor and bandInfo come from the band", () => {
  C.BAND_KEYS.forEach((k) => assert.equal(C.stepsFor(k), C.BANDS[k].steps));
  assert.equal(C.stepsFor("nope"), C.STEPS_PER_DAY);
  const info = C.bandInfo("y56");
  assert.deepEqual(info, { key: "y56", label: "Year 5-6", ages: "10-12", steps: 6, minutes: 15 });
  assert.equal(C.bandList().length, C.BAND_KEYS.length);
});

Deno.test("stageIndex and stageComplete work in every band", () => {
  C.BAND_KEYS.forEach((k) => {
    const reading = C.trackStages(k, "reading");
    const progress: Record<string, unknown> = {};
    const activity: Record<string, unknown> = {};
    assert.equal(C.stageIndex("reading", {}, {}, {}, TODAY, k), 0, k + " starts at stage 0");
    assert.equal(C.stageComplete(reading[0], {}, {}, TODAY), false);
    masterStage(reading[0], progress, activity);
    assert.equal(C.stageComplete(reading[0], progress, activity, TODAY), true, k + " stage 0 completes");
    const next = reading.length > 1 ? 1 : 0;
    assert.equal(C.stageIndex("reading", progress, activity, {}, TODAY, k), next, k + " advances");
    // a pin is clamped to this band's own ladder
    assert.equal(C.stageIndex("reading", {}, {}, { reading: 99 }, TODAY, k), reading.length - 1);
    assert.equal(C.stageIndex("numbers", {}, {}, {}, TODAY, k), 0);
  });
});

Deno.test("buildPlan gives each band its own session length and games", () => {
  C.BAND_KEYS.forEach((k) => {
    const band = C.BANDS[k], pool = poolFor(k);
    DAYS.forEach((day) => {
      const plan = C.buildPlan({ progress: {}, activity: {}, overrides: {}, today: day, band: k });
      const slugs = plan.steps.map((s) => s[0]);
      assert.equal(plan.date, day);
      assert.equal(slugs.length, band.steps, k + " on " + day + " should have " + band.steps + " steps");
      assert.equal(new Set(slugs).size, slugs.length, k + ": duplicate game on " + day);
      slugs.forEach((s) => {
        assert.ok(C.GAMES[s], k + " picked unknown game " + s);
        assert.ok(pool.has(s), k + " picked " + s + ", which is not in the band's stages");
      });
      assert.equal(plan.steps[0][1], "warmup");
      assert.equal(plan.steps[plan.steps.length - 1][1], "numbers");
    });
  });
});

Deno.test("pre and y56 plans are the right size and entirely unique", () => {
  const pre = C.buildPlan({ progress: {}, activity: {}, overrides: {}, today: TODAY, band: "pre" });
  assert.equal(pre.steps.length, 3);
  assert.equal(new Set(pre.steps.map((s) => s[0])).size, 3);
  const y56 = C.buildPlan({ progress: {}, activity: {}, overrides: {}, today: TODAY, band: "y56" });
  assert.equal(y56.steps.length, 6);
  assert.equal(new Set(y56.steps.map((s) => s[0])).size, 6);
  // and the two bands really are different curricula
  assert.notDeepEqual(pre.steps.map((s) => s[0]), y56.steps.map((s) => s[0]));
  assert.equal(bandSlugs("pre").size > 3, true);
});

Deno.test("buildPlan is deterministic per band per day", () => {
  C.BAND_KEYS.forEach((k) => {
    const st = { progress: {}, activity: {}, overrides: {}, today: TODAY, band: k };
    assert.deepEqual(C.buildPlan(st).steps, C.buildPlan(st).steps, k + " is stable");
    assert.deepEqual(
      C.buildPlan({ ...st, band: k + "suffix" }).steps, // unknown key falls back to the default band
      C.buildPlan({ progress: {}, activity: {}, overrides: {}, today: TODAY }).steps,
    );
  });
  // no band == the default band
  const plain = C.buildPlan({ progress: {}, activity: {}, overrides: {}, today: TODAY });
  assert.deepEqual(
    plain.steps,
    C.buildPlan({ ...{ progress: {}, activity: {}, overrides: {}, today: TODAY }, band: "found" }).steps,
  );
});

Deno.test("pin overrides apply within the band", () => {
  const stages = C.trackStages("pre", "reading");
  const pinned = C.buildPlan({
    progress: {},
    activity: {},
    overrides: { reading: stages.length - 1 },
    today: TODAY,
    band: "pre",
  });
  const last = new Set(stages[stages.length - 1].games);
  assert.ok(last.has(pinned.steps[1][0]), "focus comes from the pinned stage");
  const info = C.stageInfoFor("reading", {}, {}, { reading: 1 }, TODAY, "pre");
  assert.equal(info.index, 1);
  assert.equal(info.name, stages[1].name);
  assert.equal(info.band, "pre");
  assert.equal(info.bandLabel, C.BANDS.pre.label);
  assert.equal(info.count, stages.length);
});

Deno.test("a band with no games yet falls back to the nearest band that has some", () => {
  const key = "zzempty";
  C.BANDS[key] = { key, label: "Empty", ages: "?", steps: 4, reading: [], numbers: [] };
  try {
    assert.equal(C.bandKey(key), key, "a known key is kept");
    assert.equal(C.trackStages(key, "reading").length > 0, true);
    assert.equal(C.trackStages(key, "numbers").length > 0, true);
    const plan = C.buildPlan({ progress: {}, activity: {}, overrides: {}, today: TODAY, band: key });
    assert.equal(plan.steps.length, 4, "still a full session");
    const slugs = plan.steps.map((s) => s[0]);
    assert.equal(new Set(slugs).size, slugs.length);
    slugs.forEach((s) => assert.ok(C.GAMES[s], s + " is a real game"));
    // a band with no session length at all still gets one
    C.BANDS[key].steps = 0;
    assert.equal(C.stepsFor(key), C.STEPS_PER_DAY);
  } finally {
    delete C.BANDS[key];
  }
});
