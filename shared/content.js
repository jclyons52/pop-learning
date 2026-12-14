// @ts-check
/* ===========================================================
   Pop Learning — per-band content packs
   Every band/area pair is its own file under content/, named by
   content/manifest.json. This module loads one on demand, caches it in
   memory, and falls back to the bundled `Pop.data` so a game never hangs
   because a pack is missing or the network died.

   The packs are precached by service-worker.js, so "lazy" here means
   "executed only for the band in use" — the bytes are already local.
   Existing games still read the synchronous Pop.data shim (shared/data.js,
   generated from the found packs); PopContent is the band-aware path.
   =========================================================== */
(function (global) {
  "use strict";

  /** area -> the keys a pack in that area may define. Kept in step with
      scripts/packs.ts (AREA_KEYS) by `deno task validate`. */
  var PACK_KEYS = {
    phonics: [
      "letters",
      "sounds",
      "cvc",
      "families",
      "digraphs",
      "blends",
      "magicE",
      "vowelTeams",
      "phonicsCheck",
    ],
    reading: ["sightSets", "sentences", "stories", "passages"],
    maths: ["numberWords", "countObjects", "shapes"],
    words: ["animals", "colors", "firstWords"],
    spelling: ["morphology", "spellRules", "homophones", "proofread"],
  };
  var BANDS = ["pre", "found", "y12", "y34", "y56"];
  var DEFAULT_BAND = "found";
  var TIMEOUT_MS = 6000;

  /* Where content/ lives, resolved from this script's own URL, so it works
     from the hub (index.html) and from apps/*.html alike. */
  var BASE = (function () {
    var s = /** @type {any} */ (document.currentScript);
    if (!s) {
      var all = document.getElementsByTagName("script");
      for (var i = all.length - 1; i >= 0; i--) {
        if (/content\.js(\?|$)/.test(all[i].src)) {
          s = all[i];
          break;
        }
      }
    }
    var src = (s && s.src) || "";
    return src.replace(/shared\/content\.js.*$/, "");
  })();

  /** @type {Record<string, any>} loaded packs, by "band/area" */
  var cache = {};
  /** @type {Record<string, Promise<any>|undefined>} in-flight loads, so a burst of games shares one request */
  var inflight = {};
  /** @type {Promise<any>|null} */
  var manifestPromise = null;

  /** @param {any} band @returns {string} */
  function bandKey(band) {
    var k = typeof band === "string" ? band : "";
    return BANDS.indexOf(k) >= 0 ? k : DEFAULT_BAND;
  }

  /** The bundled copy of one area: the Pop.data shim (generated from the found
      packs), or the found pack itself when a page doesn't load the shim. This is
      what a game gets if its band's pack cannot be loaded — old content, but
      content. */
  function bundled(area) {
    var src = global.Pop && global.Pop.data;
    if (!src) {
      var reg = /** @type {any} */ (global).PopContentPacks;
      src = reg && reg["found/" + area];
    }
    if (!src) return {};
    var keys = PACK_KEYS[area];
    if (!keys) return src;
    var out = {};
    for (var i = 0; i < keys.length; i++) {
      if (Object.prototype.hasOwnProperty.call(src, keys[i])) out[keys[i]] = src[keys[i]];
    }
    return out;
  }

  /** @param {string} band @param {string} area @returns {string} */
  function packUrl(band, area) {
    return BASE + "content/" + band + "/" + area + ".js";
  }

  /** Load one band's area content. Resolves with an object of content keys and
      never rejects: a missing or broken pack falls back to the bundled data.
      @param {string} band @param {string} area @returns {Promise<any>} */
  function load(band, area) {
    var b = bandKey(band), key = b + "/" + area;
    if (cache[key]) return Promise.resolve(cache[key]);
    var running = inflight[key];
    if (running) return running;

    var p = new Promise(function (resolve) {
      var settled = false;
      /** @type {any} */
      var timer = 0;
      /** @param {any} data @param {string} [why] */
      function finish(data, why) {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        var got = data || bundled(area);
        cache[key] = got;
        if (why) {
          if (global.console) {
            console.warn("[pop] content pack " + key + " " + why + " — using bundled content");
          }
        }
        resolve(got);
      }

      var reg = /** @type {any} */ (global).PopContentPacks;
      if (reg && reg[key]) {
        finish(reg[key]);
        return;
      }
      if (typeof document === "undefined") {
        finish(null, "cannot be loaded without a document");
        return;
      }
      timer = setTimeout(function () {
        finish(null, "timed out");
      }, TIMEOUT_MS);
      var el = document.createElement("script");
      el.src = packUrl(b, area);
      el.async = true;
      el.onload = function () {
        var packs = /** @type {any} */ (global).PopContentPacks;
        finish(packs && packs[key] ? packs[key] : null, "did not register any content");
      };
      el.onerror = function () {
        finish(null, "failed to load");
      };
      (document.head || document.body).appendChild(el);
    });

    inflight[key] = p;
    return p;
  }

  /** The manifest (band -> area -> file -> games). Cached, resolves null when it
      cannot be read — callers treat that as "no band areas to warm".
      @returns {Promise<any>} */
  function manifest() {
    if (manifestPromise) return manifestPromise;
    manifestPromise = new Promise(function (resolve) {
      if (typeof fetch !== "function") {
        resolve(null);
        return;
      }
      fetch(BASE + "content/manifest.json").then(function (res) {
        return res.ok ? res.json() : null;
      }).then(function (json) {
        resolve(json || null);
      }).catch(function () {
        resolve(null);
      });
    });
    return manifestPromise;
  }

  /** Warm every pack a band serves, so a game opened offline has its band's
      content already executed. Resolves with { area: data }; never rejects.
      @param {string} band @returns {Promise<Record<string, any>>} */
  function loadBand(band) {
    var b = bandKey(band);
    return manifest().then(function (m) {
      var areas = m && m.bands && m.bands[b] && m.bands[b].areas ? Object.keys(m.bands[b].areas) : [];
      if (!areas.length) return {};
      return Promise.all(areas.map(function (a) {
        return load(b, a);
      })).then(function (list /** @type {any[]} */) {
        /** @type {Record<string, any>} */
        var out = {};
        for (var i = 0; i < areas.length; i++) out[areas[i]] = list[i];
        return out;
      });
    }).catch(function () {
      return {};
    });
  }

  /** Drop the in-memory cache (tests, and a grown-up switching band). */
  function reset() {
    cache = {};
    inflight = {};
    manifestPromise = null;
  }

  /** The band a game page should ask for: whoever is selected, else the default. */
  function currentBand() {
    var p = global.Pop && global.Pop.profile && global.Pop.profile.current
      ? global.Pop.profile.current()
      : null;
    return bandKey(p && p.level);
  }

  var api = {
    PACK_KEYS: PACK_KEYS,
    BANDS: BANDS,
    DEFAULT_BAND: DEFAULT_BAND,
    base: BASE,
    load: load,
    loadBand: loadBand,
    manifest: manifest,
    bundled: bundled,
    currentBand: currentBand,
    reset: reset,
  };

  global.PopContent = api;
})(window);
