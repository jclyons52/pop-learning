// The grown-up view's maths: week windows, minutes, mastery and the three
// "practise next" items. Pure functions, so every case pins a date.
import assert from "node:assert/strict";
import "../shared/plan-core.js"; // sets globalThis.PopPlanCore
import "../shared/teacher-core.js"; // sets globalThis.PopTeacherCore
const C = globalThis.PopPlanCore;
const T = globalThis.PopTeacherCore;

// 2026-12-16 is a Wednesday; its week runs Mon 2026-12-14 .. Sun 2026-12-20.
const TODAY = "2026-12-16";
const MON = "2026-12-14";

Deno.test("week window starts on Monday and runs seven days", () => {
  assert.equal(T.weekStart(TODAY), MON);
  assert.equal(T.weekStart(MON), MON); // a Monday is its own week start
  assert.equal(T.weekStart("2026-12-20"), MON); // Sunday belongs to the same week
  assert.equal(T.weekStart("2026-12-21"), "2026-12-21"); // next Monday starts a new one
  const days = T.weekDays(TODAY);
  assert.equal(days.length, 7);
  assert.equal(days[0], MON);
  assert.equal(days[6], "2026-12-20");
});

Deno.test("minutes come from recorded seconds, and only for the window", () => {
  const time = { [MON]: 600, "2026-12-15": 90, "2026-12-06": 3600 }; // 10 min, 1.5 min, last week
  assert.equal(T.minutesOn(time, MON), 10);
  assert.equal(T.minutesOn(time, "2026-12-15"), 2); // rounded from 90 s
  assert.equal(T.minutesOn(time, "2026-12-18"), 0); // never played
  assert.equal(T.minutesIn(time, T.weekDays(TODAY)), 12); // the 1 h from last week is out
});

Deno.test("gamesOn counts touched games, and lastActive ignores empty days", () => {
  const activity = {
    "2026-12-15": { "spell-it": 3, "table-dash": 1 },
    "2026-12-16": { "spell-it": 1 },
    "2026-12-17": {}, // a day key with nothing played is not "active"
  };
  assert.equal(T.gamesOn(activity, "2026-12-15"), 2);
  assert.equal(T.gamesOn(activity, "2026-12-17"), 0);
  assert.equal(T.lastActive(activity), "2026-12-16");
  assert.equal(T.lastActive({}), null);
  assert.equal(T.lastActiveLabel("2026-12-16", TODAY), "today");
  assert.equal(T.lastActiveLabel("2026-12-15", TODAY), "yesterday");
  assert.equal(T.lastActiveLabel("2026-12-12", TODAY), "4 days ago");
  assert.equal(T.lastActiveLabel(null, TODAY), "never");
});

Deno.test("the week grid is Mon–Sun with minutes and games per day", () => {
  const grid = T.weekGrid(
    { "2026-12-14": { "spell-it": 4 }, "2026-12-16": { "tables": 2, "fraction": 1 } },
    { "2026-12-14": 300, "2026-12-16": 120 },
    TODAY,
  );
  assert.deepEqual(grid.map((d: { label: string }) => d.label), [
    "Mon",
    "Tue",
    "Wed",
    "Thu",
    "Fri",
    "Sat",
    "Sun",
  ]);
  assert.deepEqual(grid[0], {
    date: "2026-12-14",
    label: "Mon",
    games: 1,
    minutes: 5,
    played: true,
  });
  assert.equal(grid[1].played, false);
  assert.equal(grid[2].games, 2);
  assert.equal(grid[2].minutes, 2);
});

Deno.test("mastery uses the plan's own bar: 10 tries at 75%+", () => {
  // nine right out of ten is secure; nine out of thirteen is not
  const progress = {
    spell: {},
    tables: {},
  };
  for (let i = 0; i < 10; i++) progress.spell["cat" + i] = { seen: 1, right: i < 9 ? 1 : 0 };
  for (let i = 0; i < 13; i++) progress.tables["7 × 8 = 56"] = { seen: 13, right: 9 };
  const rows = T.skills(progress, {}, TODAY);
  const bySlug = Object.fromEntries(rows.map((r: { slug: string }) => [r.slug, r]));
  assert.equal(bySlug["spell-it"].mastered, true);
  assert.equal(bySlug["spell-it"].seen, 10);
  assert.equal(bySlug["table-dash"].mastered, false);
  assert.equal(bySlug["table-dash"].tried, true);
  // flash games with no gid are mastered by playing them at all
  const played = T.skills({}, { "2026-12-15": { "animal-pop": 2 } }, TODAY);
  const flash = played.find((r: { slug: string }) => r.slug === "animal-pop");
  assert.equal(flash.mastered, true);
  assert.equal(flash.tried, true);
});

Deno.test("practise next: three items, weakest first, secure items left out", () => {
  const progress = {
    tables: {
      "7 × 8 = 56": { seen: 4, right: 1 }, // 25%
      "6 × 9 = 54": { seen: 4, right: 4 }, // 100% — secure, not "next"
      "12 × 3 = 36": { seen: 2, right: 1 }, // 50%
    },
    fraction: {
      "1/2 + 1/4": { seen: 3, right: 0 }, // 0%
      "2/3 of 9": { seen: 1, right: 0 }, // 0% on one try — still first
    },
  };
  const next = T.practiseNext(progress);
  assert.equal(next.length, 3);
  assert.deepEqual(next.map((i: { text: string }) => i.text), ["1/2 + 1/4", "2/3 of 9", "7 × 8 = 56"]);
  assert.equal(next[0].game, "Fraction Pop");
  assert.equal(next[2].right, 1);
  assert.equal(next[2].seen, 4);
  // a game with no items records nothing to practise
  assert.deepEqual(T.practiseNext({}), []);
  // nothing shaky means an honestly empty list, not three padded rows
  assert.deepEqual(T.practiseNext({ tables: { "6 × 9 = 54": { seen: 4, right: 4 } } }), []);
});

Deno.test("summary ties the pieces together for one child", () => {
  const progress: any = { spell: {} };
  for (let i = 0; i < 10; i++) progress.spell["word" + i] = { seen: 1, right: 1 };
  progress.tables = { "7 × 8 = 56": { seen: 4, right: 1 }, "6 × 9 = 54": { seen: 4, right: 4 } };
  const sum = T.summary({
    progress,
    activity: { "2026-12-14": { "spell-it": 5 }, "2026-12-16": { tables: 3 } },
    streak: { last: TODAY, count: 3 },
    time: { "2026-12-14": 600, "2026-12-16": 300 },
    level: "y34",
    overrides: {},
    today: TODAY,
  });
  assert.equal(sum.band.key, "y34");
  assert.equal(sum.streak, 3);
  assert.equal(sum.minutesWeek, 15);
  assert.equal(sum.minutesToday, 5);
  assert.equal(sum.daysActiveWeek, 2);
  assert.equal(sum.lastActive, "2026-12-16");
  assert.ok(sum.reading.name.length > 0 && sum.numbers.name.length > 0);
  assert.equal(sum.masteredCount, 1); // Spell It
  assert.equal(sum.learningCount, 1); // Table Dash: 5 of 8 right
  assert.equal(sum.practise.length, 1); // only "7 × 8 = 56" is below the bar
  assert.equal(sum.practise[0].text, "7 × 8 = 56");
});

Deno.test("summary survives a child who has done nothing yet", () => {
  const sum = T.summary({ today: TODAY });
  assert.equal(sum.streak, 0);
  assert.equal(sum.minutesWeek, 0);
  assert.equal(sum.daysActiveWeek, 0);
  assert.equal(sum.lastActiveLabel, "never");
  assert.equal(sum.masteredCount, 0);
  assert.deepEqual(sum.practise, []);
  assert.equal(sum.band.key, C.DEFAULT_BAND); // no level sent yet
});

Deno.test("the teacher text is plain, complete and never an email", () => {
  const sum = T.summary({
    progress: { tables: { "7 × 8 = 56": { seen: 4, right: 1 } } },
    activity: { [MON]: { tables: 6 } },
    time: { [MON]: 900 },
    level: "y34",
    today: TODAY,
  });
  const text = T.reportText(sum, "Ruby");
  assert.match(text, /^Pop Learning — weekly report for Ruby/);
  assert.match(text, /Week 2026-12-14 to 2026-12-20/);
  assert.match(text, /Practice this week: 15 minutes over 1 day/);
  assert.match(text, /7 × 8 = 56 \(Table Dash, 1 of 4 right\)/);
  assert.match(text, /This is a practice snapshot, not a test score\./);
  assert.doesNotMatch(text, /@/); // no address is implied anywhere
});
