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
  function syncProgress(p) {
    if (!navigator.onLine) return;
    var studentId = readPart("studentId");
    if (!studentId) return; // Only sync if linked to a dashboard!

    fetch("/api/progress", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Student-ID": studentId,
      },
      body: JSON.stringify(p),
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
    fetch("/api/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code }),
    })
      .then(function (res) {
        if (!res.ok) throw new Error("Invalid link code");
        return res.json();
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
  function cancel() {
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
    var key = String(text), file = soundClips[key];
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
  /* Speak a list of parts in order, with optional gaps — used for blending.
     parts: [{ text, rate, pitch, gap }]   (gap = ms pause after the part) */
  function speakSeq(parts) {
    if (!soundOn || !("speechSynthesis" in window) || !parts.length) return;
    cancel();
    var i = 0;
    function next() {
      if (i >= parts.length || !soundOn) return;
      var p = parts[i++];
      var u = utter(p.text, p);
      u.onend = function () {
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
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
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

  /* ---------- keyboard helpers ---------- */
  function onArrows(prev, next, say) {
    document.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      } else if (e.key === " " || e.key === "Enter") {
        if (
          document.activeElement && document.activeElement.tagName === "BUTTON" &&
          !document.activeElement.classList.contains("card")
        ) return;
        e.preventDefault();
        if (say) say();
      }
    });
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
      return el("meta", { name: "theme-color", content: "#FA5252" });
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
  var voiceListEl = null, modalEl = null;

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
    document.addEventListener("keydown", function esc(e) {
      if (e.key === "Escape") {
        closeVoiceModal();
        document.removeEventListener("keydown", esc);
      }
    });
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
  })();

  global.Pop = {
    ROOT: ROOT,
    $: $,
    el: el,
    shuffle: shuffle,
    COLORS: COLORS,
    color: color,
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
    onArrows: onArrows,
  };
})(window);
