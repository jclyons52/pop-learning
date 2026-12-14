// @ts-check
/* ===========================================================
   Pop Learning — pure profile logic
   No DOM, no storage: every function takes the data it needs, so
   the unit tests can exercise it directly. shared/pop.js wraps
   this file with localStorage and exposes Pop.profile.

   One device, several learners: everything that belongs to a
   learner is stored under `pop.<id>.<part>`. App-wide settings
   (sound, theme) keep their own global keys.
   =========================================================== */

/** @typedef {{ id:string, name:string, avatar:string, band:number, level:string }} Profile */
/** @typedef {{ part:string, key:string, value:string }} LegacyWrite */
/** @typedef {{ profile:Profile|null, writes:LegacyWrite[] }} Bootstrap */

(function () {
  "use strict";

  // Per-learner storage parts. `plan` is the cached daily plan: it is built from
  // one learner's progress, so it must not be shared between children either.
  // `best` holds personal records per game (Table Dash's sprint best), which
  // belong to the child who set them, not to the device. `placement` is the
  // level screener's last result: the band and stage pins it wrote, plus the
  // sentence that explains them. `time` is seconds of visible practice per day
  // (date -> seconds): the dashboard reports it as minutes, which a tap count
  // in `activity` cannot honestly stand in for.
  var PARTS = [
    "progress",
    "activity",
    "streak",
    "overrides",
    "voice",
    "studentId",
    "plan",
    "best",
    "placement",
    "time",
  ];

  // Keys the single-learner version wrote. Still read as a fallback for one
  // release so a device mid-upgrade loses nothing.
  /** @type {Record<string,string>} */
  var LEGACY_KEYS = {
    progress: "pop-progress",
    activity: "pop-activity",
    streak: "pop-streak",
    overrides: "pop-stage",
    voice: "pop-voice",
    studentId: "pop-student-id",
    plan: "pop-plan",
  };

  var NAME_KEY = "pop-profile-name"; // legacy single-learner display name
  var DEFAULT_NAME = "Player 1";
  var MAX_NAME = 24;
  var ID_RE = /^[a-z][a-z0-9]{0,9}$/;

  /** Avatars a grown-up can pick from. */
  var AVATARS = ["🦉", "🐨", "🦊", "🐸", "🐙", "🦄", "🐯", "🐼", "🐰", "🦋", "🐢", "🐝"];

  /** Rough where-to-start bands: band 1 pins blending, band 2 pins first reading. */
  /** @type {Array<{label:string, hint:string, reading:number}>} */
  var BANDS = [
    { label: "Just starting", hint: "sounds & letters", reading: 0 },
    { label: "Early reader", hint: "blending words", reading: 1 },
    { label: "Confident", hint: "reading sentences", reading: 2 },
  ];

  /* Two different ideas, both per child:
     `band`  — the where-to-start hint above, which seeds a reading-stage pin.
     `level` — the age band the daily plan is built from (`BANDS` in
               plan-core.js: pre / found / y12 / y34 / y56). Stored as a plain
               token here because plan-core owns the band vocabulary and falls
               back safely on anything it doesn't recognise; this file only
               guards the shape, so it stays loadable before plan-core.js. */
  var DEFAULT_LEVEL = "found";
  var LEVEL_RE = /^[a-z][a-z0-9]{0,7}$/;

  /** @param {any} id @returns {boolean} */
  function isValidId(id) {
    return typeof id === "string" && ID_RE.test(id);
  }

  /** The localStorage key holding one learner's data.
      @param {string} id @param {string} part @returns {string} */
  function profileKey(id, part) {
    if (!isValidId(id)) throw new Error("Pop profile: bad id " + JSON.stringify(id));
    if (PARTS.indexOf(part) < 0) throw new Error("Pop profile: unknown part " + JSON.stringify(part));
    return "pop." + id + "." + part;
  }

  /** Inverse of profileKey — null when the key isn't per-learner data.
      @param {string} key @returns {{id:string, part:string}|null} */
  function partOf(key) {
    var m = /^pop\.([a-z][a-z0-9]{0,9})\.([A-Za-z]+)$/.exec(String(key || ""));
    if (!m || PARTS.indexOf(m[2]) < 0) return null;
    return { id: m[1], part: m[2] };
  }

  /** @param {string} part @returns {string|null} */
  function legacyKey(part) {
    return Object.prototype.hasOwnProperty.call(LEGACY_KEYS, part) ? LEGACY_KEYS[part] : null;
  }

  /** @param {any} name @returns {string} trimmed, single-spaced, ≤24 chars — "" when empty */
  function cleanName(name) {
    if (name == null) return "";
    return String(name).replace(/\s+/g, " ").trim().slice(0, MAX_NAME).trim();
  }

  /** @param {any} avatar @returns {string} */
  function cleanAvatar(avatar) {
    var s = typeof avatar === "string" ? avatar.trim() : "";
    return s && s.length <= 16 ? s : AVATARS[0];
  }

  /** @param {any} band @returns {number} 0..BANDS.length-1 */
  function cleanBand(band) {
    var n = Math.round(Number(band));
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(BANDS.length - 1, n));
  }

  /** @param {any} level @returns {string} a band token, or the default */
  function cleanLevel(level) {
    var s = typeof level === "string" ? level.trim().toLowerCase() : "";
    return LEVEL_RE.test(s) ? s : DEFAULT_LEVEL;
  }

  /** Fill in defaults for one stored profile. Null when it can't be used.
      @param {any} p @returns {Profile|null} */
  function normalise(p) {
    if (!p || typeof p !== "object") return null;
    var id = String(p.id == null ? "" : p.id);
    if (!isValidId(id)) return null;
    return {
      id: id,
      name: cleanName(p.name) || "Player " + id.slice(1),
      avatar: cleanAvatar(p.avatar),
      band: cleanBand(p.band),
      level: cleanLevel(p.level),
    };
  }

  /** @param {string} id @param {any} name @param {any} avatar @param {any} band @param {any} [level] @returns {Profile} */
  function newProfile(id, name, avatar, band, level) {
    return {
      id: id,
      name: cleanName(name) || "Player " + String(id).replace(/^p/, ""),
      avatar: cleanAvatar(avatar),
      band: cleanBand(band),
      level: cleanLevel(level),
    };
  }

  /** Parse the stored profile list, dropping anything unusable or duplicated.
      @param {any} raw JSON string or array @returns {Profile[]} */
  function parseList(raw) {
    var arr = raw;
    if (typeof raw === "string") {
      try {
        arr = JSON.parse(raw);
      } catch (e) {
        return [];
      }
    }
    if (!arr || typeof arr !== "object" || typeof arr.length !== "number") return [];
    /** @type {Profile[]} */
    var out = [];
    /** @type {Record<string,boolean>} */
    var seen = {};
    for (var i = 0; i < arr.length; i++) {
      var p = normalise(arr[i]);
      if (!p || seen[p.id]) continue;
      seen[p.id] = true;
      out.push(p);
    }
    return out;
  }

  /** Next free id: p1, p2, … (highest existing + 1). An id can be reused once
      its profile is deleted, but remove() drops every key that profile owned,
      so a reused id always starts empty.
      @param {Profile[]} profiles @returns {string} */
  function nextId(profiles) {
    var max = 0;
    (profiles || []).forEach(function (p) {
      var m = /^p(\d+)$/.exec(String((p && p.id) || ""));
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return "p" + (max + 1);
  }

  /** Where this child should start reading, as a plan override. Band 0 needs no
      pin — it's the same stage the automatic ladder starts on.
      @param {Profile} profile @returns {Record<string, number>|null} */
  function startOverrides(profile) {
    var band = cleanBand(profile && profile.band);
    if (band <= 0) return null;
    return { reading: BANDS[band].reading };
  }

  /** Only the profile that adopted the pre-profile data may read the legacy
      keys — otherwise a new child would inherit the first child's history.
      @param {string|null} adoptedId @param {string} currentId @returns {boolean} */
  function canReadLegacy(adoptedId, currentId) {
    return adoptedId != null && adoptedId === currentId;
  }

  /** First run on a device that already played the single-learner version:
      adopt that data into profile p1 so nothing is lost. When profiles already
      exist there is nothing to migrate.
      @param {Profile[]|null} profiles @param {any} legacy raw stored values
      @returns {Bootstrap} */
  function bootstrap(profiles, legacy) {
    if (profiles && profiles.length) return { profile: null, writes: [] };
    var snap = legacy || {};
    /** @type {Profile} */
    var profile = {
      id: "p1",
      name: cleanName(snap.name) || DEFAULT_NAME,
      avatar: cleanAvatar(snap.avatar),
      band: cleanBand(snap.band),
      level: cleanLevel(snap.level),
    };
    /** @type {LegacyWrite[]} */
    var writes = [];
    PARTS.forEach(function (part) {
      var value = snap[part];
      if (value == null || value === "") return;
      writes.push({ part: part, key: profileKey("p1", part), value: String(value) });
    });
    return { profile: profile, writes: writes };
  }

  var api = {
    PARTS: PARTS,
    LEGACY_KEYS: LEGACY_KEYS,
    NAME_KEY: NAME_KEY,
    DEFAULT_NAME: DEFAULT_NAME,
    AVATARS: AVATARS,
    BANDS: BANDS,
    DEFAULT_LEVEL: DEFAULT_LEVEL,
    isValidId: isValidId,
    profileKey: profileKey,
    partOf: partOf,
    legacyKey: legacyKey,
    cleanName: cleanName,
    cleanAvatar: cleanAvatar,
    cleanBand: cleanBand,
    cleanLevel: cleanLevel,
    normalise: normalise,
    newProfile: newProfile,
    parseList: parseList,
    nextId: nextId,
    startOverrides: startOverrides,
    canReadLegacy: canReadLegacy,
    bootstrap: bootstrap,
  };

  /** @type {any} */ (globalThis).PopProfileCore = api;
  // @ts-ignore - CommonJS export for Node tests (module is undefined in the browser)
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
