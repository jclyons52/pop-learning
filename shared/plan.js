/* ===========================================================
   Pop Learning — daily plan (browser wrapper)
   Reads localStorage + Pop.progress, delegates all logic to
   PopPlanCore (shared/plan-core.js), writes results back.
   Loads after pop.js and plan-core.js. Exposes Pop.plan.
   =========================================================== */
(function (global) {
  "use strict";
  var Pop = /** @type {any} */ (global.Pop || (global.Pop = {}));
  var Core = global.PopPlanCore;
  if (!Core) return; // plan-core.js must load first

  function pad(n) {
    return n < 10 ? "0" + n : "" + n;
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  /* Per-learner data lives under pop.<id>.<part>; Pop.profile owns that mapping
     (and the pre-profile key fallback for one release). The LEGACY map is only
     used if this file is ever loaded without pop.js. */
  var LEGACY = {
    activity: "pop-activity",
    overrides: "pop-stage",
    streak: "pop-streak",
    plan: "pop-plan",
  };
  function raw(part) {
    if (Pop.profile && Pop.profile.read) return Pop.profile.read(part);
    try {
      return localStorage.getItem(LEGACY[part]);
    } catch (e) {
      return null;
    }
  }
  function put(part, val) {
    var str = JSON.stringify(val);
    if (Pop.profile && Pop.profile.write) return Pop.profile.write(part, str);
    try {
      localStorage.setItem(LEGACY[part], str);
    } catch (e) {}
  }
  function load(part, def) {
    try {
      return JSON.parse(raw(part) || "null") || def;
    } catch (e) {
      return def;
    }
  }

  function progress() {
    return (Pop.progress && Pop.progress.all()) || {};
  }
  function activity() {
    return load("activity", {});
  }
  function overrides() {
    return load("overrides", {});
  }
  /* The age band lives on the profile (one curriculum per child), so it follows
     whoever is selected. A device with no profile falls back to the default band. */
  function band() {
    var p = Pop.profile && Pop.profile.current ? Pop.profile.current() : null;
    return Core.bandKey(p && p.level);
  }

  function state() {
    return {
      progress: progress(),
      activity: activity(),
      overrides: overrides(),
      today: today(),
      band: band(),
    };
  }

  /* The cached plan is per learner, per day, per band: a child whose band was
     changed (here or in another tab) must not keep yesterday's curriculum. The
     cache carries the band it was built for; the plan itself is returned in the
     documented { date, steps } shape. */
  function rawPlan() {
    var p = load("plan", null), b = band();
    if (!p || p.date !== today() || p.band !== b || !p.steps || !p.steps.length) {
      p = Core.buildPlan(state());
      put("plan", { date: p.date, steps: p.steps, band: b });
    }
    return p;
  }

  function todayPlan() {
    return Core.decoratePlan(rawPlan(), activity(), today());
  }
  function completion() {
    var steps = todayPlan(), done = 0;
    steps.forEach(function (s) {
      if (s.done) done++;
    });
    return { done: done, total: steps.length };
  }
  function isDone(slug) {
    return Core.isDone(activity(), slug, today());
  }
  function streak() {
    return Core.streakValue(load("streak", null), today());
  }

  function checkComplete() {
    var c = completion(), t = today();
    if (c.total > 0 && c.done >= c.total) {
      var res = Core.bumpStreak(load("streak", null), t);
      if (res.bumped) {
        put("streak", res.state);
        return { justCompleted: true, streak: res.state.count };
      }
      return { justCompleted: false, streak: res.state.count, alreadyDone: true };
    }
    return { justCompleted: false, streak: streak() };
  }

  function stageInfo() {
    var s = state(), b = band();
    return {
      reading: Core.stageInfoFor("reading", s.progress, s.activity, s.overrides, s.today, b),
      numbers: Core.stageInfoFor("numbers", s.progress, s.activity, s.overrides, s.today, b),
    };
  }
  /* ---------- level placement (the screener's result) ----------
     shared/placement.js works out where a child reads and counts; this is the
     only place that writes that answer down, because it touches the profile's
     band (plan-core vocabulary) and its stage pins (the same overrides the
     grown-up steppers use). `placement` records what was decided, so the
     Grown-up Corner can show it later instead of asking the child again. */
  function ladders() {
    var out = { reading: {}, numbers: {} };
    Core.BAND_KEYS.forEach(function (k) {
      out.reading[k] = Core.trackStages(k, "reading").length;
      out.numbers[k] = Core.trackStages(k, "numbers").length;
    });
    return out;
  }
  /** The last placement result for this learner, or null. */
  function placement() {
    var p = load("placement", null);
    return p && typeof p === "object" ? p : null;
  }
  /** Write a screener result: band, a stage pin per track, and the words that
      explain it. A result that starts a track at its first stage is left
      unpinned — auto already starts there and will pace the child forward,
      whereas a pin would freeze them at that stage forever.
      @param {any[]} results track results from PopPlacement.result
      @returns {any} the record written (also the shape placement() returns) */
  function applyPlacement(results) {
    var P = /** @type {any} */ (global.PopPlacement);
    if (!P || !results || !results.length) return null;
    var pooled = P.pool(results, ladders());
    if (!pooled) return null;
    setBand(pooled.band); // clears the old pins and the cached plan too
    var rec = { at: today(), band: pooled.band, bandLabel: Core.bandInfo(pooled.band).label, tracks: {} };
    results.forEach(function (r) {
      if (!r || !r.track) return;
      var stage = pooled.stages[r.track];
      if (stage == null) return;
      rec.tracks[r.track] = {
        band: r.band,
        bandLabel: r.bandLabel,
        stage: stage,
        verdict: r.verdict,
        asked: r.asked,
        reason: r.reason,
      };
      if (stage > 0) {
        var o = overrides();
        o[r.track] = stage;
        put("overrides", o);
      }
    });
    put("placement", rec);
    put("plan", {});
    return rec;
  }
  /** Forget the placement and hand pacing back to the app. */
  function clearPlacement() {
    if (Pop.profile && Pop.profile.drop) Pop.profile.drop("placement");
    setStage("reading", null);
    setStage("numbers", null);
    return null;
  }
  /* The band and its session length, for the plan card and the grown-up picker. */
  function bandInfo() {
    return Core.bandInfo(band());
  }
  function bands() {
    return Core.bandList().map(function (b) {
      return Core.bandInfo(b.key);
    });
  }
  function setStage(track, idxOrNull) {
    var o = overrides();
    if (idxOrNull == null) delete o[track];
    else o[track] = idxOrNull;
    put("overrides", o);
    put("plan", {}); // force a fresh plan next read
  }
  /* Changing band swaps the whole ladder, so stage numbers no longer line up:
     the pins are dropped and the new band starts pacing itself. */
  function setBand(key) {
    var k = Core.bandKey(key);
    if (Pop.profile && Pop.profile.update) {
      var cur = Pop.profile.current ? Pop.profile.current() : null;
      if (cur) Pop.profile.update(cur.id, { level: k });
    }
    put("overrides", {});
    put("plan", {});
    // the look follows the band unless a grown-up pinned one, so re-apply it
    if (Pop.theme && Pop.theme.apply) Pop.theme.apply();
    return k;
  }

  Pop.plan = {
    today: todayPlan,
    completion: completion,
    isDone: isDone,
    streak: streak,
    checkComplete: checkComplete,
    stageInfo: stageInfo,
    setStage: setStage,
    band: band,
    bandInfo: bandInfo,
    bands: bands,
    setBand: setBand,
    placement: placement,
    applyPlacement: applyPlacement,
    clearPlacement: clearPlacement,
    stepsPerDay: function () {
      return Core.stepsFor(band());
    },
  };
})(window);
