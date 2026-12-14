// @ts-check
/* ===========================================================
   Pop Learning — pure "grown-up view" logic.

   Everything the class table, a student's summary and the printable weekly
   report show is derived here, from the same numbers the offline PWA holds:
   the progress map, the activity map (date -> game -> taps), the streak and
   the per-day seconds ("time"). No DOM, no storage, no clock: `today` and
   every other input is a parameter, so the unit tests can pin a date and the
   server, the report and the class page can never disagree about a child.

   Loads after shared/plan-core.js and mirrors its mastery bar
   (MASTER_SEEN / MASTER_ACC); shared/plan-core.js owns the games, the bands
   and the stage ladders, this file only reads them.
   =========================================================== */
(function () {
  "use strict";

  /** plan-core sets globalThis.PopPlanCore; read it lazily so this file can be
      loaded in any order before first use.
      @returns {any} */
  function core() {
    var C = /** @type {any} */ (globalThis).PopPlanCore;
    if (!C) throw new Error("Pop Learning: shared/plan-core.js must load before shared/teacher-core.js");
    return C;
  }

  var WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  // 1970-01-05 was a Monday: every week start is an exact number of weeks from it.
  var ANCHOR_MONDAY = "1970-01-05";
  var REPORT_MASTERY_LIMIT = 12; // names listed on the report before "and N more"
  var PRACTISE_LIMIT = 3; // "three practise next items" — the card's number

  /** @param {any} v @returns {boolean} a plain object (not null, not an array) */
  function isMap(v) {
    return !!v && typeof v === "object" && !Array.isArray(v);
  }

  /** @param {any} v @param {number} n @returns {number} */
  function num(v, n) {
    var x = Number(v);
    return isFinite(x) ? x : n;
  }

  /* ---------- dates (string in, string out — plan-core does the maths) ---------- */

  /** The Monday of the week containing `today`.
      @param {string} today @returns {string} */
  function weekStart(today) {
    var C = core();
    var n = C.daysBetween(ANCHOR_MONDAY, today);
    var offset = ((n % 7) + 7) % 7;
    return C.shift(today, -offset);
  }

  /** Mon–Sun of the week containing `today`.
      @param {string} today @returns {string[]} */
  function weekDays(today) {
    var C = core();
    var start = weekStart(today);
    /** @type {string[]} */
    var out = [];
    for (var i = 0; i < 7; i++) out.push(C.shift(start, i));
    return out;
  }

  /* ---------- activity + minutes ---------- */

  /** Seconds recorded for one day. @param {any} time @param {string} date */
  function secondsOn(time, date) {
    return isMap(time) ? Math.max(0, num(time[date], 0)) : 0;
  }

  /** Whole minutes played on one day. @param {any} time @param {string} date */
  function minutesOn(time, date) {
    return Math.round(secondsOn(time, date) / 60);
  }

  /** Whole minutes across a set of days. @param {any} time @param {string[]} days */
  function minutesIn(time, days) {
    var secs = 0;
    days.forEach(function (d) {
      secs += secondsOn(time, d);
    });
    return Math.round(secs / 60);
  }

  /** How many different games were touched on a day. @param {any} activity @param {string} date */
  function gamesOn(activity, date) {
    if (!isMap(activity) || !isMap(activity[date])) return 0;
    var n = 0;
    for (var g in activity[date]) {
      if (Object.prototype.hasOwnProperty.call(activity[date], g) && num(activity[date][g], 0) > 0) n++;
    }
    return n;
  }

  /** The last date with any recorded activity, or null. @param {any} activity @returns {string|null} */
  function lastActive(activity) {
    if (!isMap(activity)) return null;
    var best = null;
    for (var d in activity) {
      if (!Object.prototype.hasOwnProperty.call(activity, d)) continue;
      if (gamesOn(activity, d) < 1) continue;
      if (!best || d > best) best = d;
    }
    return best;
  }

  /** Mon–Sun grid for the week containing `today`.
      @param {any} activity @param {any} time @param {string} today */
  function weekGrid(activity, time, today) {
    var days = weekDays(today);
    return days.map(function (d, i) {
      var games = gamesOn(activity, d);
      return { date: d, label: WEEKDAYS[i], games: games, minutes: minutesOn(time, d), played: games > 0 };
    });
  }

  /* ---------- skills ---------- */

  /** Every game in the plan catalogue, keyed both ways: progress records under
      the game's `gid`, activity records under the page slug.
      @returns {{bySlug: any, byGid: any}} */
  function gameIndex() {
    var C = core();
    /** @type {any} */
    var bySlug = {};
    /** @type {any} */
    var byGid = {};
    for (var slug in C.GAMES) {
      if (!Object.prototype.hasOwnProperty.call(C.GAMES, slug)) continue;
      var g = C.GAMES[slug];
      bySlug[slug] = g;
      if (g.gid) byGid[g.gid] = { slug: slug, name: g.name, kind: g.kind };
    }
    return { bySlug: bySlug, byGid: byGid };
  }

  /** @param {any} game @returns {{seen:number,right:number}} */
  function totals(game) {
    var seen = 0, right = 0;
    if (!isMap(game)) return { seen: 0, right: 0 };
    for (var k in game) {
      if (!Object.prototype.hasOwnProperty.call(game, k)) continue;
      seen += Math.max(0, num(game[k] && game[k].seen, 0));
      right += Math.max(0, num(game[k] && game[k].right, 0));
    }
    return { seen: seen, right: right };
  }

  /** One row per game: how it stands for this child.
      @param {any} progress @param {any} activity @param {string} today */
  function skills(progress, activity, today) {
    var C = core();
    var rows = [];
    Object.keys(C.GAMES).forEach(function (slug) {
      var g = C.GAMES[slug];
      var t = g.gid ? totals(progress && progress[g.gid]) : { seen: 0, right: 0 };
      var played = C.daysPlayed(activity || {}, slug) > 0;
      var tried = t.seen > 0 || played;
      rows.push({
        slug: slug,
        name: g.name,
        kind: g.kind,
        seen: t.seen,
        right: t.right,
        acc: t.seen ? t.right / t.seen : 0,
        tried: tried,
        mastered: C.gameMastered(slug, progress || {}, activity || {}, today),
      });
    });
    return rows;
  }

  /** Items to practise next: the shakiest things this child has actually tried,
      weakest first. Only items below the plan's own mastery bar qualify — a
      skill the child already answers correctly is not "next", so when nothing
      is shaky the list is honestly short (or empty) rather than padded.
      The cap is the card's three.
      @param {any} progress @param {number} [limit] @returns {any[]} */
  function practiseNext(progress, limit) {
    var C = core();
    var max = num(limit, PRACTISE_LIMIT);
    var idx = gameIndex();
    /** @type {any[]} */
    var shaky = [];
    for (var gid in idx.byGid) {
      if (!Object.prototype.hasOwnProperty.call(idx.byGid, gid)) continue;
      var game = progress && progress[gid];
      var meta = idx.byGid[gid];
      for (var key in game) {
        if (!Object.prototype.hasOwnProperty.call(game, key)) continue;
        var seen = Math.max(0, num(game[key] && game[key].seen, 0));
        if (!seen) continue;
        var right = Math.max(0, num(game[key] && game[key].right, 0));
        var acc = right / seen;
        if (acc >= C.MASTER_ACC) continue;
        shaky.push({ gid: gid, game: meta.name, text: key, seen: seen, right: right, acc: acc });
      }
    }
    return shaky.sort(function (a, b) {
      return a.acc - b.acc || b.seen - a.seen || (a.text < b.text ? -1 : a.text > b.text ? 1 : 0);
    }).slice(0, max);
  }

  /** @param {string|null} date @param {string} today @returns {string} plain English */
  function lastActiveLabel(date, today) {
    var C = core();
    if (!date) return "never";
    var days = C.daysBetween(date, today);
    if (days <= 0) return "today";
    if (days === 1) return "yesterday";
    if (days < 7) return days + " days ago";
    return date;
  }

  /** Everything the class table, a child's summary and the weekly report need.
      `input` is the child's stored data plus the day it is being read on.
      @param {{progress?:any, activity?:any, streak?:any, time?:any, level?:any, overrides?:any, today:string}} input
      @returns {any} */
  function summary(input) {
    var C = core();
    var it = input || /** @type {any} */ ({});
    var progress = isMap(it.progress) ? it.progress : {};
    var activity = isMap(it.activity) ? it.activity : {};
    var streak = it.streak && typeof it.streak === "object" ? it.streak : null;
    var time = isMap(it.time) ? it.time : {};
    var overrides = isMap(it.overrides) ? it.overrides : {};
    var today = String(it.today || "");
    var band = C.bandKey(it.level);
    var stageToday = today || "1970-01-05";

    var rows = skills(progress, activity, today);
    var mastered = rows.filter(function (r) {
      return r.mastered;
    });
    var learning = rows.filter(function (r) {
      return r.tried && !r.mastered;
    });
    var days = weekDays(stageToday);
    var grid = weekGrid(activity, time, stageToday);
    var active = lastActive(activity);

    return {
      band: C.bandInfo(band),
      reading: C.stageInfoFor("reading", progress, activity, overrides, stageToday, band),
      numbers: C.stageInfoFor("numbers", progress, activity, overrides, stageToday, band),
      streak: C.streakValue(streak, stageToday),
      week: { start: days[0], end: days[6], days: grid },
      minutesWeek: minutesIn(time, days),
      minutesToday: minutesOn(time, stageToday),
      daysActiveWeek: grid.filter(function (d) {
        return d.played;
      }).length,
      lastActive: active,
      lastActiveLabel: lastActiveLabel(active, stageToday),
      skills: {
        mastered: mastered,
        learning: learning,
        tried: rows.filter(function (r) {
          return r.tried;
        }),
      },
      masteredCount: mastered.length,
      learningCount: learning.length,
      practise: practiseNext(progress),
    };
  }

  /** The plain-text block a grown-up copies into an email to the teacher.
      No addresses, no sending — the card asks for a paste-out, nothing more.
      @param {any} sum @param {string} studentName @returns {string} */
  function reportText(sum, studentName) {
    var name = String(studentName || "My child");
    var lines = [];
    lines.push("Pop Learning — weekly report for " + name);
    lines.push("Week " + sum.week.start + " to " + sum.week.end);
    lines.push("");
    lines.push("Band: " + sum.band.label + " (" + sum.band.ages + ")");
    lines.push("Reading stage: " + (sum.reading.name || "—") + " of " + sum.reading.count);
    lines.push("Number stage: " + (sum.numbers.name || "—") + " of " + sum.numbers.count);
    lines.push("Day streak: " + sum.streak);
    lines.push(
      "Practice this week: " + sum.minutesWeek + " minutes over " + sum.daysActiveWeek +
        (sum.daysActiveWeek === 1 ? " day" : " days"),
    );
    lines.push("Last active: " + sum.lastActiveLabel);
    lines.push("");
    lines.push(
      "Secure skills (" + sum.masteredCount + "): " +
        (sum.skills.mastered.length
          ? sum.skills.mastered.map(function (/** @type {any} */ r) {
            return r.name;
          }).join(", ")
          : "none yet"),
    );
    lines.push(
      "Still learning (" + sum.learningCount + "): " +
        (sum.skills.learning.length
          ? sum.skills.learning.map(function (/** @type {any} */ r) {
            return r.name;
          }).join(", ")
          : "none"),
    );
    lines.push("");
    lines.push("Please practise next:");
    if (!sum.practise.length) {
      lines.push("- Nothing shaky on record — a new game or a harder level will find more.");
    } else {
      sum.practise.forEach(function (/** @type {any} */ p) {
        lines.push("- " + p.text + " (" + p.game + ", " + p.right + " of " + p.seen + " right)");
      });
    }
    lines.push("");
    lines.push("This is a practice snapshot, not a test score.");
    return lines.join("\n");
  }

  var api = {
    WEEKDAYS: WEEKDAYS,
    PRACTISE_LIMIT: PRACTISE_LIMIT,
    REPORT_MASTERY_LIMIT: REPORT_MASTERY_LIMIT,
    isMap: isMap,
    weekStart: weekStart,
    weekDays: weekDays,
    secondsOn: secondsOn,
    minutesOn: minutesOn,
    minutesIn: minutesIn,
    gamesOn: gamesOn,
    lastActive: lastActive,
    lastActiveLabel: lastActiveLabel,
    weekGrid: weekGrid,
    gameIndex: gameIndex,
    totals: totals,
    skills: skills,
    practiseNext: practiseNext,
    summary: summary,
    reportText: reportText,
  };

  /** @type {any} */ (globalThis).PopTeacherCore = api;
  // @ts-ignore - CommonJS export for Deno/Node tests (module is undefined in the browser)
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
