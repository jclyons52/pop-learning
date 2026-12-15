/* ===========================================================
   Pop Learning — shared core
   Speech, sparkles, helpers + PWA wiring used by every app.
   =========================================================== */
(function (global) {
  "use strict";

  // Resolve the repo root from this script's own URL (shared/ is one level down).
  var scriptURL = (document.currentScript && /** @type {HTMLScriptElement} */ (document.currentScript).src) ||
    "";
  var ROOT = scriptURL ? new URL("../", scriptURL) : new URL("./", location.href);

  /* ---------- tiny helpers ---------- */
  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, attrs) {
    var n = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (k === "text") n.textContent = attrs[k];
        else if (k === "html") n.innerHTML = attrs[k];
        else n.setAttribute(k, attrs[k]);
      }
    }
    return n;
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  /* crayon-box palette: [face, darker bottom edge] */
  var COLORS = [
    ["#FA5252", "#D23B3B"],
    ["#FF922B", "#DC6B0E"],
    ["#F0A500", "#C98700"],
    ["#37B24D", "#2B8A3E"],
    ["#12B886", "#0C8F6A"],
    ["#3B9DF0", "#1C7FD6"],
    ["#845EF7", "#6741D9"],
    ["#F368B0", "#D14B92"],
    ["#20A4F3", "#1184CF"],
    ["#FF6B6B", "#E04B4B"],
  ];
  function color(i) {
    return COLORS[((i % COLORS.length) + COLORS.length) % COLORS.length];
  }
  /** Darken a palette hex towards the ink, so white text on it clears 4.5:1.
      The crayon palette is chosen for how it looks behind a big glyph; the same
      colour behind 14px text is 2:1, which is unreadable for a lot of people.
      @param {string} hex e.g. "#FA5252" @param {number} [amount] 0..1, default 0.42
      @returns {string} */
  function shade(hex, amount) {
    var t = amount == null ? 0.42 : amount;
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex));
    if (!m) return String(hex);
    var n = parseInt(m[1], 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    // towards #1b1533: the ink at the bottom of the palette's shadow
    var tr = 27, tg = 21, tb = 51;
    var out = [r, g, b].map(function (c, i) {
      var target = [tr, tg, tb][i];
      return Math.round(c * (1 - t) + target * t);
    });
    return "#" + out.map(function (c) {
      return (c < 16 ? "0" : "") + c.toString(16);
    }).join("");
  }

  /* ---------- profiles: one learner per profile on a shared device ----------
     Everything that belongs to a learner is stored under pop.<id>.<part>
     (see shared/profile-core.js); app-wide settings keep their own keys.
     Pop.profile decides which learner every game records under. */
  var ProfileCore = /** @type {any} */ (global.PopProfileCore);
  if (!ProfileCore) {
    throw new Error("Pop Learning: shared/profile-core.js must load before shared/pop.js");
  }
  var PROFILES_KEY = "pop-profiles"; // the device's list of learners
  var CURRENT_KEY = "pop-profile"; // which of them is playing right now
  var ADOPTED_KEY = "pop-profile-adopted"; // profile that took over the old single-learner data

  function lsGet(k) {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  }
  function lsSet(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch (e) {}
  }
  function lsDel(k) {
    try {
      localStorage.removeItem(k);
    } catch (e) {}
  }
  /** @param {any[]} list @param {string|null} id */
  function findProfile(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* First run: adopt whatever the single-learner version left on this device
     into profile p1. The old keys stay readable as a fallback for one release
     (see readPart), so a half-migrated device still shows the right progress. */
  function bootstrapProfiles() {
    var list = ProfileCore.parseList(lsGet(PROFILES_KEY));
    if (list.length) {
      if (!findProfile(list, lsGet(CURRENT_KEY))) lsSet(CURRENT_KEY, list[0].id);
      return list;
    }
    var legacy = { name: lsGet(ProfileCore.NAME_KEY) || "" };
    ProfileCore.PARTS.forEach(function (part) {
      var k = ProfileCore.legacyKey(part);
      var v = k ? lsGet(k) : null;
      if (v != null && v !== "") legacy[part] = v;
    });
    var res = ProfileCore.bootstrap([], legacy);
    lsSet(PROFILES_KEY, JSON.stringify([res.profile]));
    lsSet(CURRENT_KEY, res.profile.id);
    lsSet(ADOPTED_KEY, res.profile.id);
    res.writes.forEach(function (w) {
      if (lsGet(w.key) == null) lsSet(w.key, w.value);
    });
    return [res.profile];
  }
  bootstrapProfiles();

  function currentProfile() {
    var list = bootstrapProfiles();
    var p = findProfile(list, lsGet(CURRENT_KEY)) || list[0];
    if (lsGet(CURRENT_KEY) !== p.id) lsSet(CURRENT_KEY, p.id);
    return p;
  }
  /** Read one part of the current learner's data. The pre-profile keys are still
      read as a fallback for one release, but only by the profile that adopted
      them — a child added later must never inherit them. @param {string} part */
  function readPart(part) {
    var id = currentProfile().id;
    var v = lsGet(ProfileCore.profileKey(id, part));
    if (v != null) return v;
    if (!ProfileCore.canReadLegacy(lsGet(ADOPTED_KEY), id)) return null;
    var legacy = ProfileCore.legacyKey(part);
    return legacy ? lsGet(legacy) : null;
  }
  /** @param {string} part @param {string} value */
  function writePart(part, value) {
    lsSet(ProfileCore.profileKey(currentProfile().id, part), value);
  }
  /** @param {string} part */
  function dropPart(part) {
    var id = currentProfile().id;
    lsDel(ProfileCore.profileKey(id, part));
    // The adopting profile would otherwise resurrect the pre-profile copy on the
    // next read, so a deliberate reset/delete takes that copy with it.
    if (ProfileCore.canReadLegacy(lsGet(ADOPTED_KEY), id)) {
      var legacy = ProfileCore.legacyKey(part);
      if (legacy) lsDel(legacy);
    }
  }

  var profileApi = {
    parts: ProfileCore.PARTS,
    avatars: ProfileCore.AVATARS,
    bands: ProfileCore.BANDS,
    list: function () {
      return bootstrapProfiles();
    },
    current: currentProfile,
    select: function (id) {
      var p = findProfile(bootstrapProfiles(), id);
      if (!p) return null;
      lsSet(CURRENT_KEY, p.id);
      applySavedVoice(); // each child can have their own voice
      applyTheme(); // …and their own look, from their band or an override
      // A shared tablet: switching child switches which student the dashboard
      // hears from, so hand the newly selected profile's own numbers over now
      // rather than waiting for their next answer.
      syncProgress();
      return p;
    },
    create: function (name, avatar, band, level) {
      var list = bootstrapProfiles();
      var p = ProfileCore.newProfile(ProfileCore.nextId(list), name, avatar, band, level);
      list.push(p);
      lsSet(PROFILES_KEY, JSON.stringify(list));
      var start = ProfileCore.startOverrides(p);
      if (start) lsSet(ProfileCore.profileKey(p.id, "overrides"), JSON.stringify(start));
      return p;
    },
    rename: function (id, name) {
      return profileApi.update(id, { name: name });
    },
    update: function (id, patch) {
      var list = bootstrapProfiles();
      var p = findProfile(list, id);
      if (!p) return null;
      var next = { id: p.id, name: p.name, avatar: p.avatar, band: p.band, level: p.level };
      if (patch && patch.name != null) {
        var name = ProfileCore.cleanName(patch.name);
        if (name) next.name = name;
      }
      if (patch && patch.avatar != null) next.avatar = ProfileCore.cleanAvatar(patch.avatar);
      if (patch && patch.band != null) next.band = ProfileCore.cleanBand(patch.band);
      if (patch && patch.level != null) next.level = ProfileCore.cleanLevel(patch.level);
      lsSet(
        PROFILES_KEY,
        JSON.stringify(
          list.map(function (x) {
            return x.id === id ? next : x;
          }),
        ),
      );
      return next;
    },
    /** Remove a learner and every key they own. Refuses to delete the last one. */
    remove: function (id) {
      var list = bootstrapProfiles();
      if (list.length < 2 || !findProfile(list, id)) return null;
      var rest = list.filter(function (x) {
        return x.id !== id;
      });
      lsSet(PROFILES_KEY, JSON.stringify(rest));
      ProfileCore.PARTS.forEach(function (part) {
        lsDel(ProfileCore.profileKey(id, part));
      });
      // Deleting the child who adopted the pre-profile data takes that data too,
      // so a later child can never inherit it.
      if (lsGet(ADOPTED_KEY) === id) {
        ProfileCore.PARTS.forEach(function (part) {
          var legacy = ProfileCore.legacyKey(part);
          if (legacy) lsDel(legacy);
        });
        lsDel(ADOPTED_KEY);
        lsDel(ProfileCore.NAME_KEY);
      }
      if (lsGet(CURRENT_KEY) === id) {
        lsSet(CURRENT_KEY, rest[0].id);
        applySavedVoice();
      }
      return rest[0];
    },
    read: readPart,
    write: writePart,
    drop: dropPart,
  };

  /* ---------- themes: the look follows the age band ----------
     One attribute on <html> decides the whole look (shared/pop.css):
       data-theme="crayon"  the chunky crayon box — the default, unchanged
       data-theme="studio"  Year 3 and up: tighter type, denser layout, flat
                            muted palette with one accent, no bounce/squash,
                            no toy emoji in chrome (game artwork keeps its
                            pictures), score/accuracy always on screen.
     Year 3-4 and Year 5-6 default to studio; every younger band stays crayon.
     A grown-up can override it per profile in the Grown-up Corner, so the
     override lives in one app-wide map (profile id -> theme) instead of as
     per-learner data — a device with no profiles still has a look. */
  var THEMES_KEY = "pop-themes";
  var THEMES = ["crayon", "studio"];
  /** @type {Record<string, boolean>} */
  var STUDIO_BANDS = { y34: true, y56: true };

  /** The look a band gets when nobody has overridden it.
      @param {any} band @returns {string} */
  function themeFor(band) {
    return STUDIO_BANDS[String(band || "")] === true ? "studio" : "crayon";
  }
  /** @param {any} theme @returns {string|null} */
  function cleanTheme(theme) {
    var t = String(theme);
    return THEMES.indexOf(t) > -1 ? t : null;
  }
  /** @returns {Record<string, string>} */
  function themeMap() {
    try {
      var m = JSON.parse(lsGet(THEMES_KEY) || "{}");
      return m && typeof m === "object" ? m : {};
    } catch (e) {
      return {};
    }
  }
  /** A grown-up's override for one profile, or null when the band decides.
      @param {string} id @returns {string|null} */
  function savedTheme(id) {
    return cleanTheme(themeMap()[id]);
  }
  /** @param {string} id @param {string|null} theme null clears the override */
  function storeTheme(id, theme) {
    var m = themeMap(), t = cleanTheme(theme);
    if (t) m[id] = t;
    else delete m[id];
    lsSet(THEMES_KEY, JSON.stringify(m));
  }
  /** The look the current learner should see. @returns {string} */
  function currentTheme() {
    var p = currentProfile();
    return savedTheme(p.id) || themeFor(p.level);
  }

  /* Chrome emoji get wrapped in <span class="pop-emoji"> so studio can drop
     them by CSS alone — no game page is edited to lose its 🔊 or 🏠. Game
     artwork (.card, .label, .objrow, .choice …) is deliberately left alone.

     Unicode property escapes need Safari 13.4 / Chrome 80, and the rest of this
     file is plain ES5 so older devices keep working. Both patterns are therefore
     built at runtime and fall back to a surrogate-range regex when the engine
     can't parse `\p{Extended_Pictographic}`. */
  var HAS_EMOJI = (function () {
    try {
      return new RegExp("\\p{Extended_Pictographic}", "u");
    } catch (e) {
      return /[\uD83C-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF]|[\u2B00-\u2BFF]/;
    }
  })();
  var EMOJI_RUN = (function () {
    try {
      return new RegExp("(?:\\p{Extended_Pictographic}|\\uFE0F|\\u200D)+", "gu");
    } catch (e) {
      return /(?:[\uD83C-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF]|[\u2B00-\u2BFF]|\uFE0F|\u200D)+/g;
    }
  })();
  var CHROME = ".controls, .topbar, .bottom, .tap-hint, .say";

  /** @param {Element|null|undefined} root */
  function wrapChromeEmoji(root) {
    if (!root || !document.createTreeWalker) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    /** @type {Text[]} */
    var texts = [];
    var n = walker.nextNode();
    while (n) {
      var t = /** @type {Text} */ (n);
      if (HAS_EMOJI.test(t.nodeValue || "")) texts.push(t);
      n = walker.nextNode();
    }
    texts.forEach(function (t) {
      var parent = t.parentNode;
      // already wrapped: re-wrapping our own span would nest forever
      if (
        !parent || (parent.nodeType === 1 && /** @type {Element} */ (parent).classList.contains("pop-emoji"))
      ) {
        return;
      }
      var frag = document.createDocumentFragment();
      var text = t.nodeValue || "", last = 0, m;
      EMOJI_RUN.lastIndex = 0;
      while ((m = EMOJI_RUN.exec(text))) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        // chrome emoji are decoration on a button that already has words or an
        // aria-label, so a screen reader should skip them
        frag.appendChild(el("span", { "class": "pop-emoji", "aria-hidden": "true", text: m[0] }));
        last = m.index + m[0].length;
      }
      if (!frag.childNodes.length) return;
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      parent.replaceChild(frag, t);
    });
  }
  /** Chrome containers currently on the page. @returns {Element[]} */
  function chromeHosts() {
    return Array.prototype.slice.call(document.querySelectorAll(CHROME));
  }
  /** Pages rewrite their own labels ("🔊 Sound" -> "🔇 Sound"), which throws the
      wrappers away, so re-wrap when chrome text changes while studio is on.
      Our own wrapping is idempotent, so this settles after one extra pass. */
  var chromeWatcher = null;
  function watchChrome() {
    if (chromeWatcher || !window.MutationObserver) return;
    chromeWatcher = new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var target = records[i].target;
        if (!target) continue;
        var node = target.nodeType === 1 ? /** @type {Element} */ (target) : target.parentElement;
        var host = node && typeof node.closest === "function" ? node.closest(CHROME) : null;
        if (host) wrapChromeEmoji(host);
      }
    });
    chromeWatcher.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  function unwatchChrome() {
    if (!chromeWatcher) return;
    chromeWatcher.disconnect();
    chromeWatcher = null;
  }

  /** Score and accuracy for the current learner, from the per-game progress
      record — the numbers studio keeps on screen.
      @returns {{score:number, seen:number, right:number, acc:number}} */
  function stats() {
    var p = loadProgress(), seen = 0, right = 0;
    for (var g in p) {
      for (var k in p[g]) {
        seen += p[g][k].seen || 0;
        right += p[g][k].right || 0;
      }
    }
    return { score: right, seen: seen, right: right, acc: seen ? right / seen : 0 };
  }

  /** The score/accuracy line studio shows in a game's footer. The hub has no
      .bottom, so it simply doesn't appear there. */
  function renderHud() {
    var bottom = document.querySelector(".bottom");
    var existing = document.getElementById("popHud");
    if (!bottom || currentTheme() !== "studio") {
      if (existing) existing.remove();
      return;
    }
    /** @type {HTMLElement|null} */
    var hud = existing;
    if (!hud) {
      hud = /** @type {HTMLElement} */ (el("div", { "class": "pop-hud", id: "popHud" }));
      bottom.appendChild(hud);
    }
    var s = stats();
    // "Correct" is this profile's all-time total, so it can't be confused with
    // the per-round "Score" several games show in the same footer.
    hud.textContent = "Correct " + s.score + " · Accuracy " + (s.seen ? Math.round(s.acc * 100) + "%" : "—");
  }

  /** @param {string} theme @returns {string} the browser-chrome tint for a look */
  function themeMetaColour(theme) {
    return theme === "studio" ? "#f4f4f2" : "#FA5252";
  }
  /** Keep the browser/status-bar tint in step with the look. The meta is created
      here rather than in wirePWA so a studio page never gets the crayon red:
      applyTheme runs first, and wirePWA's ensure() then finds it already there.
      (manifest.webmanifest still pins its own theme_color — that is a separate
      call for installed PWAs on platforms that read the manifest.) */
  function setThemeColour(theme) {
    if (!document.head) return;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      document.head.appendChild(el("meta", { name: "theme-color", content: themeMetaColour(theme) }));
      return;
    }
    meta.setAttribute("content", themeMetaColour(theme));
  }

  /** Put the current learner's look on the page. One attribute plus the few
      things CSS can't reach on its own. @returns {string} the theme in force */
  function applyTheme() {
    var theme = currentTheme();
    document.documentElement.setAttribute("data-theme", theme);
    setThemeColour(theme);
    // Chrome emoji are wrapped in both looks: studio hides them by CSS, and the
    // wrapper is aria-hidden either way, so a screen reader never reads
    // "speaker with three sound waves" off a Sound button.
    chromeHosts().forEach(wrapChromeEmoji);
    watchChrome();
    renderHud();
    return theme;
  }
  applyTheme();

  /* ---------- sound state (shared across apps) ---------- */
  var soundOn = true;
  try {
    soundOn = localStorage.getItem("pop-sound") !== "off";
  } catch (e) {}
  function setSound(on) {
    soundOn = !!on;
    try {
      localStorage.setItem("pop-sound", soundOn ? "on" : "off");
    } catch (e) {}
    if (!soundOn) cancel();
  }
  function getSound() {
    return soundOn;
  }

  /* Sound has two channels. The reading voice (TTS and the phoneme respellings)
     follows the mute toggle above and nothing else. Effect clips — the recorded
     audio in sounds/manifest.json — are a separate setting, and older bands
     start with them off: Pop.sound() just falls back to the voice instead of
     playing a clip. No effect clips ship yet, so today this is a default waiting
     for its audio rather than a change anyone can hear. */
  var FX_KEY = "pop-fx";
  var fxStored = lsGet(FX_KEY); // "on" | "off" | null (null = follow the theme)
  /** @returns {boolean} */
  function getEffects() {
    if (fxStored === "on") return true;
    if (fxStored === "off") return false;
    return currentTheme() !== "studio";
  }
  /** @param {boolean} on */
  function setEffects(on) {
    fxStored = on ? "on" : "off";
    lsSet(FX_KEY, fxStored);
  }

  /* ---------- progress store (per-game, per-item mastery) ----------
     Lightweight localStorage record so the Grown-up Corner can show exactly
     which letters/words/sounds are sticking. Stored per profile. Best-effort. */
  function loadProgress() {
    try {
      return JSON.parse(readPart("progress") || "{}");
    } catch (e) {
      return {};
    }
  }
  /** One of the current learner's JSON parts, or null when it is missing or
      unreadable. @param {string} part @returns {any} */
  function readJsonPart(part) {
    try {
      return JSON.parse(readPart(part) || "null");
    } catch (e) {
      return null;
    }
  }
  /** What the dashboard gets: this profile's own progress AND the numbers the
      grown-up pages read from (activity, streak, seconds played, band, stage
      pins). One request per change, so a shared tablet's second child can never
      push the first child's mirror over the top of their own record.
      @returns {any} */
  function syncBody(progress) {
    var prof = currentProfile();
    var streak = readJsonPart("streak");
    return {
      progress: progress || loadProgress(),
      activity: readJsonPart("activity") || {},
      time: readJsonPart("time") || {},
      overrides: readJsonPart("overrides") || {},
      streak: streak && typeof streak === "object" ? streak : null,
      level: prof ? prof.level : null,
    };
  }
  /** @param {any} [p] the progress map just written */
  function syncProgress(p) {
    if (!navigator.onLine) return;
    var studentId = readPart("studentId");
    if (!studentId) return; // Only sync if linked to a dashboard!

    fetch("/api/sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Student-ID": studentId,
      },
      body: JSON.stringify(syncBody(p)),
    }).catch(function () {});
  }

  // Re-sync when connectivity returns so offline play still reaches the
  // dashboard. Best-effort; fires once per reconnection.
  function armOnlineResync() {
    if (!("addEventListener" in window)) return;
    window.addEventListener("online", function () {
      syncProgress(loadProgress());
    });
  }
  armOnlineResync();

  function linkDevice(code, callback) {
    var prof = currentProfile();
    fetch("/api/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // A class code needs a name to put on the teacher's list; the profile's
      // own name is what the child is called on this device, so it is the
      // honest default. A four-letter personal code ignores it.
      body: JSON.stringify({ code: code, name: prof ? prof.name : "" }),
    })
      .then(function (res) {
        if (res.ok) return res.json();
        // Read the server's own words: "class is full" and "too many tries"
        // are things a grown-up can act on, and calling them all "invalid code"
        // sends them looking for the wrong problem.
        return res.json().then(
          function (data) {
            throw new Error((data && data.error) || "Invalid link code");
          },
          function () {
            throw new Error("Invalid link code");
          },
        );
      })
      .then(function (data) {
        writePart("studentId", data.studentId);
        syncProgress(loadProgress()); // Sync existing progress immediately
        if (callback) callback(null, data);
      })
      .catch(function (err) {
        if (callback) callback(err.message);
      });
  }

  function recordProgress(game, key, correct) {
    try {
      var p = loadProgress();
      p[game] = p[game] || {};
      var e = p[game][key] || { seen: 0, right: 0 };
      e.seen++;
      if (correct) e.right++;
      p[game][key] = e;
      writePart("progress", JSON.stringify(p));
      renderHud(); // studio keeps the score/accuracy line live
      syncProgress(p);
    } catch (e) {}
  }
  function totalCorrect(p) {
    p = p || loadProgress();
    var n = 0;
    for (var g in p) for (var k in p[g]) n += p[g][k].right || 0;
    return n;
  }
  function resetProgress() {
    dropPart("progress");
  }

  /* ---------- rewards: a sticker for every few correct answers ---------- */
  var STICKERS = [
    "🌟",
    "🦄",
    "🐶",
    "🍦",
    "🚀",
    "🌈",
    "🦖",
    "⚽",
    "🦋",
    "🍩",
    "🐳",
    "🎈",
    "🏆",
    "🐥",
    "🌻",
    "🦊",
    "🍓",
    "🎸",
    "🐢",
    "👑",
    "🍉",
    "🐬",
    "🌼",
    "🚂",
  ];
  var PER_STICKER = 5;
  function stickersEarned(p) {
    var total = totalCorrect(p);
    var max = STICKERS.length;
    var count = Math.min(Math.floor(total / PER_STICKER), max);
    return STICKERS.slice(0, count);
  }

  /* ---------- speech & voice selection ---------- */
  var voice = null;
  var savedVoiceName = readPart("voice"); // each child can keep their own voice

  // Re-read the saved voice after a profile switch.
  function applySavedVoice() {
    savedVoiceName = readPart("voice");
    pickVoice();
  }

  // Apple "novelty" voices we never want to default to.
  var SILLY =
    /^(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|junior|organ|pipe organ|ralph|fred|superstar|trinoids|whisper|wobble|zarvox|wishing well)/i;

  function scoreVoice(v) {
    var s = 0, n = v.name || "", lang = v.lang || "";
    if (/en[-_]AU/i.test(lang)) s += 50;
    else if (/en[-_]GB/i.test(lang)) s += 42;
    else if (/en[-_]NZ/i.test(lang)) s += 30;
    else if (/en[-_]IE/i.test(lang)) s += 24;
    else if (/^en/i.test(lang)) s += 12;
    if (/premium/i.test(n)) s += 60;
    if (/enhanced/i.test(n)) s += 52;
    if (/neural|natural/i.test(n)) s += 52;
    if (/siri/i.test(n)) s += 46;
    if (/google/i.test(n)) s += 40;
    if (/microsoft/i.test(n)) s += 22;
    if (SILLY.test(n)) s -= 200;
    return s;
  }

  function englishVoices() {
    if (!("speechSynthesis" in window)) return [];
    var vs = speechSynthesis.getVoices().filter(function (v) {
      return /^en/i.test(v.lang);
    });
    return vs.sort(function (a, b) {
      return scoreVoice(b) - scoreVoice(a);
    });
  }

  function pickVoice() {
    if (!("speechSynthesis" in window)) return;
    var vs = speechSynthesis.getVoices();
    var byName = savedVoiceName && vs.filter(function (v) {
      return v.name === savedVoiceName;
    })[0];
    voice = byName || englishVoices()[0] || vs[0] || null;
  }
  if ("speechSynthesis" in window) {
    pickVoice();
    speechSynthesis.onvoiceschanged = function () {
      pickVoice();
      if (voiceListEl) renderVoiceList();
    };
  }
  function setVoiceName(name) {
    savedVoiceName = name;
    writePart("voice", name);
    pickVoice();
  }
  function currentVoiceName() {
    return voice ? voice.name : null;
  }
  /** Bumped by every cancel(): a speaking sequence captures the generation it
      started in and refuses to continue once it has moved on. Without this an
      interrupted utterance still fires `end` on most engines, and the sequence
      would cheerfully speak its next line into the newly rendered page. */
  var seqGen = 0;
  function cancel() {
    seqGen++;
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }

  function utter(text, opts) {
    opts = opts || {};
    var u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.lang = voice ? voice.lang : "en-AU";
    u.rate = opts.rate || 0.85;
    u.pitch = opts.pitch == null ? 1.12 : opts.pitch;
    return u;
  }
  function speak(text, opts) {
    if (!soundOn || !("speechSynthesis" in window) || !text) return;
    cancel();
    speechSynthesis.speak(utter(text, opts));
  }
  /* ---------- phoneme audio: recorded clip if available, else TTS ---------- */
  // Clean phonics needs recorded clips (device TTS can't make pure phonemes).
  // sounds/manifest.json maps a respelling key -> clip filename; when a key is
  // present we play the clip, otherwise we fall back to the device voice.
  var soundClips = {};
  var clipAudio = null;
  (function loadClipManifest() {
    try {
      fetch(new URL("sounds/manifest.json", ROOT).href)
        .then(function (r) {
          return r.ok ? r.json() : {};
        })
        .then(function (map) {
          if (map && typeof map === "object") soundClips = map;
        })
        .catch(function () {});
    } catch (e) {}
  })();
  /* Speak a phoneme/letter-sound: a recorded clip when one exists, else the
     device voice reading the respelling ("buh"/"shh") lower and slower. */
  function sound(text) {
    if (!soundOn) return;
    // the clip channel is an effect: studio bands start with it off and hear
    // the voice instead (see getEffects)
    var key = String(text), file = getEffects() ? soundClips[key] : null;
    if (file) {
      cancel();
      if (!clipAudio) clipAudio = new Audio();
      clipAudio.src = new URL("sounds/" + file, ROOT).href;
      var p = clipAudio.play();
      if (p && p.catch) {
        p.catch(function () {
          speak(text, { rate: 0.72, pitch: 1.0 });
        });
      }
    } else {
      speak(text, { rate: 0.72, pitch: 1.0 });
    }
  }
  /* Play a sample of the current voice — bypasses the mute toggle so it
     can always be previewed from the voice picker. */
  function sampleVoice() {
    if (!("speechSynthesis" in window)) return;
    cancel();
    speechSynthesis.speak(utter("Hi! I'm your reading helper. The cat sat on the mat.", { rate: 0.9 }));
  }
  /* Speak a list of parts in order, with optional gaps — used for blending and
     for reading a passage sentence by sentence.
     parts: [{ text, rate, pitch, gap, onstart }]   (gap = ms pause after the part;
     onstart fires as a part begins, so a page can highlight the line being read)
     Any cancel() — or a later speakSeq — ends this sequence for good. */
  function speakSeq(parts) {
    if (!soundOn || !("speechSynthesis" in window) || !parts.length) return;
    cancel(); // stop whatever is speaking, then take a fresh generation
    var mine = ++seqGen;
    var i = 0;
    function next() {
      if (seqGen !== mine || i >= parts.length || !soundOn) return;
      var p = parts[i++];
      var u = utter(p.text, p);
      if (typeof p.onstart === "function") u.onstart = p.onstart;
      u.onend = function () {
        if (seqGen !== mine) return; // cancelled mid-part: do not chain on
        if (p.gap) setTimeout(next, p.gap);
        else next();
      };
      // guard: if onend never fires, keep things moving
      speechSynthesis.speak(u);
    }
    next();
  }

  /* ---------- sparkle confetti ---------- */
  function sparkle(target) {
    if (reducedMotion()) return;
    var r = (target || document.body).getBoundingClientRect();
    var icons = ["⭐", "✨", "🌟", "💫"];
    for (var i = 0; i < 6; i++) {
      var s = el("span", { "class": "spark", text: icons[i % icons.length] });
      s.style.left = (r.left + r.width * (0.2 + Math.random() * 0.6)) + "px";
      s.style.top = (r.top + r.height * 0.25) + "px";
      s.style.setProperty("--dx", (Math.random() * 120 - 60) + "px");
      s.style.setProperty("--rot", (Math.random() * 180 - 90) + "deg");
      document.body.appendChild(s);
      (function (node) {
        setTimeout(function () {
          node.remove();
        }, 950);
      })(s);
    }
  }

  /* ---------- keyboard helpers ----------
     One dispatcher for every game, opt-in through Pop.keys(map). A map is
     { prev, next, confirm, back, pick(n), up, down }; only the keys the game
     fills in do anything, so a page that has no "next" simply ignores →.
     A game never binds its own document keydown: two handlers on one page
     fight over Enter and Space, and only one of them can win. */
  var keyMaps = [];
  /** @param {any} t @returns {boolean} is the event aimed at a text field? */
  function typingTarget(t) {
    if (!t || t.nodeType !== 1) return false;
    var tag = String(/** @type {Element} */ (t).tagName).toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" ||
      /** @type {any} */ (t).isContentEditable === true;
  }
  /** A focused button or link already does the right thing on Enter/Space;
      the game's own confirm must not fire on top of it. @param {any} t */
  function isActivatable(t) {
    if (!t || t.nodeType !== 1) return false;
    var tag = String(/** @type {Element} */ (t).tagName).toUpperCase();
    return tag === "BUTTON" || tag === "A" || tag === "SUMMARY";
  }
  function dispatchKey(e) {
    if (!keyMaps.length) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // An open dialog owns the keyboard: Escape must close the voice picker,
    // not run map.back() and throw the child out of the round, and arrows /
    // Enter must not reach the card behind the backdrop.
    if (document.querySelector(".pop-modal-backdrop")) return;
    var map = keyMaps[keyMaps.length - 1];
    var typing = typingTarget(e.target);
    var key = e.key;
    // In a text field every key belongs to the field: typing "1" is a one,
    // not a request to pick option 1. Escape still leaves the round.
    if (typing) {
      if (key === "Escape" && map.back) {
        e.preventDefault();
        map.back();
      }
      return;
    }
    if (isActivatable(e.target) && (key === "Enter" || key === " ")) return; // let the button be pressed
    if (key === "ArrowLeft" && map.prev) {
      e.preventDefault();
      map.prev();
      return;
    }
    if (key === "ArrowRight" && map.next) {
      e.preventDefault();
      map.next();
      return;
    }
    if (key === "ArrowUp" && map.up) {
      e.preventDefault();
      map.up();
      return;
    }
    if (key === "ArrowDown" && map.down) {
      e.preventDefault();
      map.down();
      return;
    }
    if (/^[1-9]$/.test(key) && map.pick) {
      // 1-9 map to the answer buttons in the order they are drawn; a game with
      // fewer options ignores the keys past its last one.
      e.preventDefault();
      map.pick(Number(key) - 1);
      return;
    }
    if ((key === "Enter" || key === " ") && map.confirm) {
      e.preventDefault();
      map.confirm();
      return;
    }
    if (key === "Escape") {
      if (map.back) {
        e.preventDefault();
        map.back();
      } else {
        exitToHub();
      }
    }
  }
  if (document.addEventListener) document.addEventListener("keydown", dispatchKey, false);
  /** Opt a game in. Returns a function that takes it out again.
      @param {any} map @returns {function(): void} */
  function keys(map) {
    if (!map || typeof map !== "object") return function () {};
    keyMaps.push(map);
    return function off() {
      var i = keyMaps.indexOf(map);
      if (i > -1) keyMaps.splice(i, 1);
    };
  }
  /** "Escape to go back": the hub is the only place worth going back to. */
  function exitToHub() {
    location.href = new URL("index.html", ROOT).href;
  }

  /* ---------- accessibility: motion, announcements, the score ----------
     A screen reader and a switch user both need the same three things the
     sound gives everyone else: what happened, what the score is, and no
     decoration in the way. */
  /** @returns {boolean} the reader asked for no sparkle or bounce */
  function reducedMotion() {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (e) {
      return false;
    }
  }
  var liveEl = null;
  /** The one polite live region every announcement goes through.
      @returns {HTMLElement} */
  function liveRegion() {
    if (liveEl && document.body && document.body.contains(liveEl)) return liveEl;
    liveEl = /** @type {HTMLElement} */ (el("div", {
      "class": "pop-sr-only",
      id: "popLive",
      role: "status",
      "aria-live": "polite",
      "aria-atomic": "true",
    }));
    (document.body || document.documentElement).appendChild(liveEl);
    return liveEl;
  }
  /** Say something to a screen reader. Text is cleared first and written on
      the next tick so the same message twice ("Try again." twice in a row) is
      announced both times instead of being swallowed as "no change".
      @param {string} text */
  function announce(text) {
    if (!text) return;
    var box = liveRegion();
    box.textContent = "";
    setTimeout(function () {
      box.textContent = String(text);
    }, 60);
  }
  // The region exists from the first paint, empty: a live region added to the
  // DOM at the same moment as its text is not reliably announced.
  (function bootLive() {
    if (document.body) liveRegion();
    else {document.addEventListener("DOMContentLoaded", function () {
        liveRegion();
      });}
  })();
  /** Correct/incorrect feedback: one announcement that reads the same thing the
      voice says, followed by the round score so a deaf-blind reader can follow
      the game. @param {boolean} ok @param {string} text @param {number} [score] */
  function feedback(ok, text, score) {
    announce(
      (ok ? "Correct. " : "Not quite. ") + (text || "") + (score == null ? "" : " Score " + score + "."),
    );
  }
  /** The game's visible score line, if it has one. @returns {HTMLElement|null} */
  function scoreEl() {
    return document.getElementById("score") || document.querySelector(".score");
  }
  /** Write the visible "⭐ 4" so it also reads as "Score 4": the star is
      decoration, the words are for the screen reader, the number is both.
      @param {number} n */
  function setScore(n) {
    var host = scoreEl();
    if (!host) return;
    host.setAttribute("aria-live", "polite");
    host.setAttribute("aria-atomic", "true");
    host.textContent = "";
    host.appendChild(el("span", { "aria-hidden": "true", text: "⭐ " }));
    host.appendChild(el("span", { "class": "pop-sr-only", text: "Score " }));
    host.appendChild(document.createTextNode(String(n)));
  }
  /** Mark decoration as decoration, so a screen reader skips it.
      @param {Element|null} node */
  function decorative(node) {
    if (node) node.setAttribute("aria-hidden", "true");
  }
  /** Keep a card game readable. A card game swaps its content without moving
      focus, so a screen reader user pressing → would otherwise navigate in
      silence: whenever the card's own aria-label changes, say it.
      @param {Element|null} cardEl */
  function followCard(cardEl) {
    if (!cardEl || !window.MutationObserver) return;
    var last = cardEl.getAttribute("aria-label") || "";
    new MutationObserver(function () {
      var now = cardEl.getAttribute("aria-label") || "";
      if (now && now !== last) {
        last = now;
        announce(now);
      }
    }).observe(cardEl, { attributes: true, attributeFilter: ["aria-label"] });
  }
  /** Is this text node decoration? An ancestor inside the card marked
      aria-hidden (a count of emoji) or the in-card "say it again" chip is not
      part of what the card MEANS, so it must not reach the label.
      @param {Node} node @param {Element} stop @returns {boolean} */
  function decorativeText(node, stop) {
    var p = node.parentNode;
    while (p && p !== stop) {
      if (p.nodeType === 1) {
        var e = /** @type {Element} */ (p);
        if (e.getAttribute("aria-hidden") === "true") return true;
        if (e.classList && e.classList.contains("prompt-say")) return true;
      }
      p = p.parentNode;
    }
    return false;
  }
  /** Name a card from its own visible words plus an action hint, so the
      accessible name contains what is on screen (WCAG 2.5.3): a voice-control
      user saying "apple" hits the button that shows "apple". Setting a
      hand-written label here instead is how "Letter A, for apple" ends up
      failing to match the "A a apple" a child can see.
      @param {Element|null} cardEl @param {string} [hint] */
  function nameCard(cardEl, hint) {
    if (!cardEl) return;
    setTimeout(function () {
      // every text node, in the order it is drawn, joined the way it reads:
      // the raw textContent would glue "2", "4?" and "8" into "24?8".
      // Decoration is skipped (twenty apples are not the card's name).
      var parts = [];
      var walker = document.createTreeWalker(cardEl, NodeFilter.SHOW_TEXT, null);
      var n = walker.nextNode();
      while (n) {
        if (!decorativeText(n, cardEl)) {
          var t = (n.nodeValue || "").replace(/\s+/g, " ").trim();
          if (t) parts.push(t);
        }
        n = walker.nextNode();
      }
      var text = parts.join(" ");
      if (!text) return;
      cardEl.setAttribute("aria-label", text + (hint ? " " + hint : ""));
    }, 0);
  }

  /* ---------- typed answers ----------
     A child typing "There" or "there " or "they’re" means the same word. Every
     typed-answer game normalises through here so the acceptance rule is one
     rule, not five near-misses: case, outer and repeated spaces, curly
     apostrophes and typographic dashes are all folded to the ASCII form the
     content packs use. */
  var APOSTROPHES = /[\u2018\u2019\u02BC\u2032\u00B4`]/g;
  var DASHES = /[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g;
  /** @param {string|null|undefined} s @returns {string} */
  function normaliseWord(s) {
    return String(s == null ? "" : s)
      .replace(APOSTROPHES, "'")
      .replace(DASHES, "-")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }
  /** True when a typed answer means the expected word. @param {string} typed
      @param {string} expected @returns {boolean} */
  function sameWord(typed, expected) {
    return normaliseWord(typed) === normaliseWord(expected);
  }

  /* ---------- the two shared pieces of a typed-answer round ----------
     Five word-study games need the same field, the same Check button, the same
     Enter-to-submit and the same "wrong, try again" state. They are built here
     rather than five times over, so the acceptance rule and the keyboard
     behaviour cannot drift apart between games. */

  /** Build a typed-answer row. opts: { label, placeholder, button, onSubmit }
      @param {any} opts @returns {any} */
  function typedAnswer(opts) {
    opts = opts || {};
    var row = /** @type {HTMLElement} */ (el("div", { "class": "pop-typed" }));
    var input = /** @type {HTMLInputElement} */ (el("input", {
      "class": "pop-typed-input",
      id: "popTypedInput",
      type: "text",
      autocomplete: "off",
      autocapitalize: "off",
      autocorrect: "off",
      spellcheck: "false",
      enterkeyhint: "done",
      "aria-label": opts.label || "Type your answer, then press Enter",
      placeholder: opts.placeholder || "type it",
    }));
    var check = /** @type {HTMLButtonElement} */ (el("button", {
      "class": "pop-typed-check",
      type: "button",
      id: "popTypedCheck",
      text: opts.button || "Check",
      "aria-label": opts.buttonLabel || "Check my answer",
    }));
    row.appendChild(input);
    row.appendChild(check);
    function submit() {
      if (!input.value.trim()) return;
      if (opts.onSubmit) opts.onSubmit(input.value);
    }
    // Enter is the submit key. stopPropagation keeps the page's own key map
    // from also acting on it (the field owns Enter while it has focus).
    input.addEventListener("keydown", function (e) {
      if (/** @type {KeyboardEvent} */ (e).key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        submit();
      }
    });
    check.addEventListener("click", submit);
    return {
      row: row,
      input: input,
      /** @returns {string} */
      value: function () {
        return input.value;
      },
      /** @param {string} v */
      set: function (v) {
        input.value = v;
      },
      clear: function () {
        input.value = "";
        input.classList.remove("pop-typed-good", "pop-typed-bad");
        input.removeAttribute("aria-invalid");
        input.disabled = false;
      },
      /** @param {boolean} ok @param {boolean} [lock] disable further edits */
      mark: function (ok, lock) {
        input.classList.remove("pop-typed-good", "pop-typed-bad");
        input.classList.add(ok ? "pop-typed-good" : "pop-typed-bad");
        if (ok) input.removeAttribute("aria-invalid");
        else input.setAttribute("aria-invalid", "true");
        if (lock) input.disabled = true;
      },
      focus: function () {
        setTimeout(function () {
          input.focus();
          input.select();
        }, 30);
      },
    };
  }

  /** A "type instead" toggle for a game's .controls row, remembered per game so
      a child who prefers the keyboard does not have to ask twice.
      opts: { key, typingLabel, choosingLabel, onChange }
      @param {any} opts @returns {any} */
  function modeToggle(opts) {
    opts = opts || {};
    var storeKey = "pop-mode-" + String(opts.key || "game");
    var typing = lsGet(storeKey) === "type";
    var btn = /** @type {HTMLButtonElement} */ (el("button", {
      "class": "ctrl",
      id: "modeBtn",
      "aria-pressed": "false",
      text: "⌨ Type it",
    }));
    function paint() {
      var choose = opts.choosingLabel || "🎯 Choose";
      var type = opts.typingLabel || "⌨ Type it";
      btn.innerHTML = typing ? choose : type;
      btn.setAttribute("aria-pressed", String(typing));
      // the label repeats the visible words (WCAG 2.5.3: a voice-control user
      // says what they can see) and then says what pressing it will switch to
      var words = (typing ? choose : type).replace(/[^\w\s]/g, "").trim();
      btn.setAttribute(
        "aria-label",
        words + (typing ? ", switch to answering by choosing" : ", switch to typing answers"),
      );
    }
    btn.addEventListener("click", function () {
      typing = !typing;
      lsSet(storeKey, typing ? "type" : "choose");
      paint();
      announce(typing ? "Typing mode." : "Choosing mode.");
      if (opts.onChange) opts.onChange(typing);
    });
    var controls = document.querySelector(".controls");
    if (controls) controls.appendChild(btn);
    else if (document.body) document.body.appendChild(btn);
    paint();
    return {
      /** @returns {boolean} */
      typing: function () {
        return typing;
      },
      button: btn,
    };
  }

  /* ---------- PWA wiring (manifest + icons + service worker) ---------- */
  function wirePWA() {
    var head = document.head;
    function ensure(sel, make) {
      if (!document.querySelector(sel)) head.appendChild(make());
    }
    ensure('link[rel="manifest"]', function () {
      return el("link", { rel: "manifest", href: new URL("manifest.webmanifest", ROOT).href });
    });
    ensure('meta[name="theme-color"]', function () {
      return el("meta", { name: "theme-color", content: themeMetaColour(currentTheme()) });
    });
    ensure('link[rel="apple-touch-icon"]', function () {
      return el("link", { rel: "apple-touch-icon", href: new URL("icons/icon-180.png", ROOT).href });
    });
    ensure('meta[name="apple-mobile-web-app-capable"]', function () {
      return el("meta", { name: "apple-mobile-web-app-capable", content: "yes" });
    });
    ensure('meta[name="apple-mobile-web-app-status-bar-style"]', function () {
      return el("meta", { name: "apple-mobile-web-app-status-bar-style", content: "default" });
    });
    ensure('meta[name="apple-mobile-web-app-title"]', function () {
      return el("meta", { name: "apple-mobile-web-app-title", content: "Pop Learning" });
    });

    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register(
          new URL("service-worker.js", ROOT).href,
          { scope: ROOT.pathname },
        ).catch(function () {/* offline support is best-effort */});
      });
    }
  }
  wirePWA();

  /* ---------- voice picker UI (shared across every app) ---------- */
  var voiceListEl = null, modalEl = null, modalEsc = null;

  function renderVoiceList() {
    if (!voiceListEl) return;
    var list = englishVoices(), cur = currentVoiceName();
    voiceListEl.innerHTML = "";
    if (!list.length) {
      voiceListEl.appendChild(
        el("p", { "class": "pop-modal-hint", text: "No voices found on this device yet." }),
      );
      return;
    }
    list.forEach(function (v) {
      var row = el("button", { "class": "pop-voice-row" + (v.name === cur ? " sel" : "") });
      var tag = (v.lang || "") + (v.localService ? " · offline" : " · online");
      row.innerHTML = "<span>" + v.name + "</span><small>" + tag + "</small>";
      row.addEventListener("click", function () {
        setVoiceName(v.name);
        renderVoiceList();
        sampleVoice();
      });
      voiceListEl.appendChild(row);
    });
  }

  function closeVoiceModal() {
    cancel();
    if (modalEsc) {
      document.removeEventListener("keydown", modalEsc);
      modalEsc = null;
    }
    if (modalEl) {
      modalEl.remove();
      modalEl = null;
      voiceListEl = null;
    }
  }

  function openVoiceModal() {
    closeVoiceModal();
    modalEl = el("div", { "class": "pop-modal-backdrop" });
    var modal = el("div", {
      "class": "pop-modal",
      role: "dialog",
      "aria-label": "Choose a voice",
      "aria-modal": "true",
    });
    modal.appendChild(el("h2", { text: "🗣 Choose a voice" }));
    modal.appendChild(
      el("p", {
        "class": "pop-modal-hint",
        text: "Tap a voice to hear it — your choice is saved for every game.",
      }),
    );
    voiceListEl = el("div", { "class": "pop-voice-list" });
    modal.appendChild(voiceListEl);
    modal.appendChild(
      el("p", {
        "class": "pop-modal-tip",
        html:
          "Tip: on iPhone &amp; Mac, download an <b>Enhanced</b> or <b>Premium</b> voice in Settings → Accessibility → Spoken Content — it'll then appear here and sound far more natural.",
      }),
    );
    var done = el("button", { "class": "pop-modal-done", text: "Done" });
    done.addEventListener("click", closeVoiceModal);
    modal.appendChild(done);
    modalEl.appendChild(modal);
    modalEl.addEventListener("click", function (e) {
      if (e.target === modalEl) closeVoiceModal();
    });
    modalEsc = function (e) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeVoiceModal();
      }
    };
    document.addEventListener("keydown", modalEsc);
    document.body.appendChild(modalEl);
    renderVoiceList();
  }

  function injectVoiceButton() {
    if (document.getElementById("popVoiceBtn")) return;
    var controls = document.querySelector(".controls"), btn;
    if (controls) {
      btn = el("button", {
        "class": "ctrl",
        id: "popVoiceBtn",
        "aria-label": "Choose a voice",
        text: "🗣 Voice",
      });
      controls.appendChild(btn);
    } else {
      var row = document.querySelector(".installRow");
      if (!row) return;
      btn = el("button", {
        "class": "install",
        id: "popVoiceBtn",
        "aria-label": "Choose a voice",
        text: "🗣 Choose a voice",
      });
      btn.style.display = "inline-flex";
      row.appendChild(btn);
    }
    btn.addEventListener("click", openVoiceModal);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", injectVoiceButton);
  else injectVoiceButton();

  /* ---------- daily-plan activity tracking ----------
     On a game page, count interactions today so the plan can tick it off.
     Recorded against the current profile. */
  function loadActivity() {
    try {
      return JSON.parse(readPart("activity") || "{}");
    } catch (e) {
      return {};
    }
  }
  (function trackActivity() {
    var m = location.pathname.match(/\/apps\/([^\/]+?)\.html$/i);
    if (!m) return;
    var slug = m[1];
    function pad(n) {
      return n < 10 ? "0" + n : "" + n;
    }
    function today() {
      var d = new Date();
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    }
    function bump() {
      try {
        var t = today();
        var a = loadActivity();
        a[t] = a[t] || {};
        if ((a[t][slug] || 0) >= 12) return; // enough for today; stop writing
        a[t][slug] = (a[t][slug] || 0) + 1;
        var keys = Object.keys(a).sort();
        while (keys.length > 14) { // keep ~2 weeks
          var oldest = keys.shift();
          if (oldest) delete a[oldest];
        }
        writePart("activity", JSON.stringify(a));
      } catch (e) {}
    }
    bump(); // opening counts as a touch
    document.addEventListener("click", bump, true);

    /* ---------- time played today (the honest minute count) ----------
       Activity counts taps, which is not minutes: a child can tap forty times
       in a minute or sit thinking for three. The grown-up pages report minutes,
       so this counts the seconds the page is actually VISIBLE and writes them
       under the profile's own `time` part. Sampling keeps it cheap (a timer
       every 5 s adds nothing while the tab is hidden); the flush happens every
       15 s and whenever the tab is hidden, so a closed tablet loses at most a
       few seconds. Two weeks are kept — the report's window. */
    var SAMPLE_MS = 5000;
    var FLUSH_SECS = 15;
    var KEEP_DAYS = 14;
    var SYNC_EVERY_MS = 60000; // at most one extra sync a minute for the minutes
    var pending = 0, lastSync = 0;
    function flush() {
      if (pending <= 0) return;
      try {
        var t = readJsonPart("time");
        if (!t || typeof t !== "object") t = {};
        var key = today();
        t[key] = (Number(t[key]) || 0) + pending;
        pending = 0;
        var keys = Object.keys(t).sort();
        while (keys.length > KEEP_DAYS) {
          var oldest = keys.shift();
          if (oldest) delete t[oldest];
        }
        writePart("time", JSON.stringify(t));
        // Minutes are the one number a grown-up watches while the child plays,
        // so hand them over as we go — but no more than once a minute, or a
        // long session would post on every 15-second flush.
        if (Date.now() - lastSync > SYNC_EVERY_MS) {
          lastSync = Date.now();
          syncProgress(loadProgress());
        }
      } catch (e) {}
    }
    function visible() {
      return !document.visibilityState || document.visibilityState !== "hidden";
    }
    setInterval(function () {
      if (!visible()) return;
      pending += SAMPLE_MS / 1000;
      if (pending >= FLUSH_SECS) flush();
    }, SAMPLE_MS);
    document.addEventListener("visibilitychange", function () {
      if (!visible()) flush();
    });
    window.addEventListener("pagehide", flush);
  })();

  global.Pop = {
    ROOT: ROOT,
    $: $,
    el: el,
    shuffle: shuffle,
    COLORS: COLORS,
    color: color,
    /** the same palette, dark enough for white text on it */
    shade: shade,
    speak: speak,
    sound: sound,
    speakSeq: speakSeq,
    cancel: cancel,
    sampleVoice: sampleVoice,
    englishVoices: englishVoices,
    setVoiceName: setVoiceName,
    currentVoiceName: currentVoiceName,
    openVoiceModal: openVoiceModal,
    setSound: setSound,
    getSound: getSound,
    setEffects: setEffects,
    getEffects: getEffects,
    theme: {
      names: THEMES,
      /** band -> the look it gets by default */
      of: themeFor,
      current: currentTheme,
      /** a profile's override, or null when its band decides */
      override: function (id) {
        return savedTheme(id == null ? currentProfile().id : id);
      },
      /** set (or clear, with null) the override for one profile, and apply it.
          @param {string|null} theme @param {string} [id] defaults to current */
      set: function (theme, id) {
        storeTheme(id == null ? currentProfile().id : id, theme);
        return applyTheme();
      },
      apply: applyTheme,
    },
    stats: stats,
    profile: profileApi,
    progress: {
      all: loadProgress,
      record: recordProgress,
      totalCorrect: totalCorrect,
      reset: resetProgress,
      linkDevice: linkDevice,
    },
    activity: {
      all: loadActivity,
    },
    stickers: {
      earned: stickersEarned,
      all: function () {
        return STICKERS.slice();
      },
      per: PER_STICKER,
    },
    sparkle: sparkle,
    /** opt a game's keys in: { prev, next, confirm, back, pick } */
    keys: keys,
    /** say something to a screen reader (aria-live=polite) */
    announce: announce,
    /** correct/incorrect feedback for a screen reader, with the score */
    feedback: feedback,
    /** write the visible score so it also reads as "Score 4" */
    setScore: setScore,
    reducedMotion: reducedMotion,
    decorative: decorative,
    /** say a card's aria-label whenever it changes (card games navigate blind) */
    followCard: followCard,
    /** name a card from its own visible words (WCAG 2.5.3 label in name) */
    nameCard: nameCard,
    /** Escape's default target: back to the hub */
    exitToHub: exitToHub,
    /** fold case/space/curly punctuation so a typed answer can be compared */
    normaliseWord: normaliseWord,
    sameWord: sameWord,
    /** the shared typed-answer row (input + Check, Enter submits) */
    typedAnswer: typedAnswer,
    /** the shared "type instead" toggle for a game's controls row */
    modeToggle: modeToggle,
  };
})(window);
