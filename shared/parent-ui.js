(function (global) {
  "use strict";

  if (!global.Pop) global.Pop = {};

  var ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  var SOUND_GAMES = ["sound-match", "first-sounds", "trace"];
  var GAME_NAMES = {
    "sound-match": "Sound Match",
    "first-sounds": "First Sounds",
    "spell": "Spell It",
    "rhyme": "Rhyme Time",
    "addtake": "Add & Take",
    "bonds": "Make Ten",
    "subitise": "Quick Count",
    "skip": "Skip Count",
    "shapes": "Shape Pop",
    "phonics-check": "Phonics Check",
    "speed": "Speed Words",
    "story": "Story Pop",
    "magic-e": "Magic e",
    "tables": "Table Dash",
    "fraction": "Fraction Pop",
    "money": "Money & Time",
    "wordproblems": "Word Problems",
  };

  function prettify(id) {
    return String(id).split(/[-_]/).map(function (w) {
      return w ? w.charAt(0).toUpperCase() + w.slice(1) : w;
    }).join(" ");
  }

  function gameName(id) {
    return GAME_NAMES[id] || prettify(id);
  }

  /* Bands whose Story Pop serves passages — mirrors PASSAGE_YEARS in
     scripts/packs.ts. Only those readers can record a comprehension type, so
     only their grown-up sees the comprehension panel. */
  var PASSAGE_BANDS = { y34: true, y56: true };

  /**
   * Render the core progress UI into the provided container.
   * This is used by both the offline PWA parent corner and the server-side Teacher Dashboard.
   * `opts.band` (optional) is the learner's band key: pass it when known, so
   * panels that only apply to some bands (comprehension) can be left out.
   */
  Pop.renderParentUI = function (progress, container, opts) {
    var band = opts && typeof opts.band === "string" ? opts.band : null;
    container.innerHTML = ""; // Clear existing

    var gameIds = [];
    for (var g in progress) {
      if (progress.hasOwnProperty(g)) gameIds.push(g);
    }

    // --- 1) Summary Strip ---
    var summary = Pop.el("section", { "class": "summary", "aria-label": "Summary" });

    var correctStat = Pop.el("div", { "class": "stat" });
    var totalCorrect = Pop.progress.totalCorrect(progress);
    correctStat.appendChild(Pop.el("span", { "class": "num", text: totalCorrect }));
    correctStat.appendChild(Pop.el("span", { "class": "lbl", text: "Correct answers" }));

    var gamesStat = Pop.el("div", { "class": "stat" });
    gamesStat.appendChild(Pop.el("span", { "class": "num", text: gameIds.length }));
    gamesStat.appendChild(Pop.el("span", { "class": "lbl", text: "Games played" }));

    var earned = Pop.stickers.earned(progress);
    var stickersStat = Pop.el("div", { "class": "stat" });
    stickersStat.appendChild(Pop.el("span", { "class": "num", text: earned.length }));
    stickersStat.appendChild(Pop.el("span", { "class": "lbl", text: "Stickers earned" }));

    summary.appendChild(correctStat);
    summary.appendChild(gamesStat);
    summary.appendChild(stickersStat);
    container.appendChild(summary);

    // --- 2) Sticker Shelf ---
    var shelfPanel = Pop.el("section", { "class": "panel", style: "margin-top: clamp(16px, 3vh, 24px);" });
    shelfPanel.appendChild(Pop.el("h2", { text: "🏅 Sticker shelf" }));
    if (!earned.length) {
      shelfPanel.appendChild(
        Pop.el("p", { "class": "sub", text: "No stickers yet — every bit of practice fills the shelf." }),
      );
    }

    var shelf = Pop.el("div", { "class": "shelf" });
    var allStickers = Pop.stickers.all();
    allStickers.forEach(function (emoji, i) {
      var got = i < earned.length;
      var slot = Pop.el("div", { "class": "slot" + (got ? "" : " locked") });
      slot.textContent = got ? earned[i] : emoji;
      if (!got) slot.setAttribute("aria-label", "Locked sticker");
      shelf.appendChild(slot);
    });
    shelfPanel.appendChild(shelf);
    shelfPanel.appendChild(Pop.el("p", {
      "class": "shelf-caption",
      text: "A sticker every " + Pop.stickers.per + " correct answers.",
      style: "font-size: 0.8rem; color: var(--ink-soft); margin-top: 10px;",
    }));
    container.appendChild(shelfPanel);

    // --- 3) Letter-sounds heat grid ---
    var heatPanel = Pop.el("section", { "class": "panel", style: "margin-top: clamp(16px, 3vh, 24px);" });
    heatPanel.appendChild(Pop.el("h2", { text: "🔤 Letter sounds A–Z" }));
    heatPanel.appendChild(
      Pop.el("p", {
        "class": "sub",
        text: "A quick look at which sounds are sticking, across the sound games.",
      }),
    );

    var heat = Pop.el("div", { "class": "heat" });
    ALPHA.forEach(function (L) {
      var seen = 0, right = 0;
      SOUND_GAMES.forEach(function (gid) {
        var game = progress[gid];
        if (game && game[L]) {
          seen += game[L].seen || 0;
          right += game[L].right || 0;
        }
      });
      var cls = "cold";
      if (seen >= 2 && (right / seen) >= 0.8) cls = "good";
      else if (seen >= 1) cls = "shaky";
      var cell = Pop.el("div", { "class": "cell " + cls });
      cell.textContent = L.toLowerCase();
      cell.setAttribute(
        "title",
        cls === "cold" ? L + " — not tried yet" : L + " — " + right + "/" + seen + " correct",
      );
      heat.appendChild(cell);
    });
    heatPanel.appendChild(heat);

    var legend = Pop.el("div", { "class": "legend" });
    legend.innerHTML =
      '<span><i class="dot good"></i> Sticking</span> <span><i class="dot shaky"></i> Still learning</span> <span><i class="dot cold"></i> Not tried yet</span>';
    heatPanel.appendChild(legend);
    container.appendChild(heatPanel);

    // --- 4) Per-game table ---
    var tablePanel = Pop.el("section", { "class": "panel", style: "margin-top: clamp(16px, 3vh, 24px);" });
    tablePanel.appendChild(Pop.el("h2", { text: "🎲 Each game" }));
    tablePanel.appendChild(
      Pop.el("p", { "class": "sub", text: "Attempts, correct answers and accuracy so far." }),
    );

    var table = Pop.el("table", { "class": "games" });
    table.innerHTML =
      '<thead><tr><th>Game</th><th class="right">Tries</th><th class="right">Right</th><th class="right">Accuracy</th></tr></thead>';
    var tbody = Pop.el("tbody");

    var rowIds = [];
    for (var k in GAME_NAMES) {
      if (GAME_NAMES.hasOwnProperty(k)) rowIds.push(k);
    }
    gameIds.forEach(function (id) {
      if (rowIds.indexOf(id) === -1) rowIds.push(id);
    });
    rowIds.sort(function (a, b) {
      return gameName(a).localeCompare(gameName(b));
    });

    rowIds.forEach(function (id) {
      var game = progress[id] || {};
      var seen = 0, right = 0;
      for (var key in game) {
        if (game.hasOwnProperty(key)) {
          seen += game[key].seen || 0;
          right += game[key].right || 0;
        }
      }
      var acc = seen ? Math.round((right / seen) * 100) : null;
      var accCls = acc === null ? "" : (acc >= 80 ? " good" : (acc >= 50 ? " shaky" : ""));

      var tr = Pop.el("tr");
      tr.appendChild(Pop.el("td", { "class": "name", text: gameName(id) }));
      tr.appendChild(Pop.el("td", { "class": "right", text: String(seen) }));
      tr.appendChild(Pop.el("td", { "class": "right", text: String(right) }));

      var accTd = Pop.el("td", { "class": "right" });
      var pill = Pop.el("span", { "class": "acc-pill" + accCls, text: acc === null ? "–" : acc + "%" });
      accTd.appendChild(pill);
      tr.appendChild(accTd);

      tbody.appendChild(tr);
    });

    if (totalCorrect === 0 && gameIds.length === 0) {
      var banner = Pop.el("tr");
      var td = Pop.el("td", { "class": "empty", text: "No stars yet — pick a game and start playing!" });
      td.setAttribute("colspan", "4");
      banner.appendChild(td);
      tbody.insertBefore(banner, tbody.firstChild);
    }

    table.appendChild(tbody);
    tablePanel.appendChild(table);
    container.appendChild(tablePanel);

    // --- 5) Reading comprehension: which kind of question is wobbly ---
    // Story Pop's passage mode records every answer under `story` with a
    // `type:` key (see apps/story-pop.html), so the three kinds of thinking a
    // comprehension question asks for can be read apart from the per-item keys.
    // A band that serves no passages can never record one, so it gets no panel:
    // an empty table would only promise something that cannot happen. A caller
    // that doesn't know the band (the server dashboard) sees the neutral panel.
    if (!band || PASSAGE_BANDS[band]) {
      var TYPES = [
        ["literal", "Literal"],
        ["inference", "Inference"],
        ["mainIdea", "Main idea"],
      ];
      var storyGame = progress.story || {};
      var typeRows = TYPES.map(function (t) {
        var e = storyGame["type:" + t[0]] || { seen: 0, right: 0 };
        return { key: t[0], label: t[1], seen: e.seen || 0, right: e.right || 0 };
      });
      var answered = 0, weakest = null;
      typeRows.forEach(function (r) {
        answered += r.seen;
        if (r.seen >= 3 && (!weakest || r.right / r.seen < weakest.right / weakest.seen)) weakest = r;
      });

      var compPanel = Pop.el("section", { "class": "panel", style: "margin-top: clamp(16px, 3vh, 24px);" });
      compPanel.appendChild(Pop.el("h2", { text: "📖 Reading comprehension" }));
      compPanel.appendChild(
        Pop.el("p", {
          "class": "sub",
          text: "The longer passages ask three kinds of question. This is where each one stands.",
        }),
      );

      var compTable = Pop.el("table", { "class": "games" });
      compTable.innerHTML =
        '<thead><tr><th>Question type</th><th class="right">Tries</th><th class="right">Right</th><th class="right">Accuracy</th></tr></thead>';
      var compBody = Pop.el("tbody");
      typeRows.forEach(function (r) {
        var acc = r.seen ? Math.round((r.right / r.seen) * 100) : null;
        var accCls = acc === null ? "" : (acc >= 80 ? " good" : (acc >= 50 ? " shaky" : ""));
        var tr = Pop.el("tr");
        tr.appendChild(Pop.el("td", { "class": "name", text: r.label }));
        tr.appendChild(Pop.el("td", { "class": "right", text: String(r.seen) }));
        tr.appendChild(Pop.el("td", { "class": "right", text: String(r.right) }));
        var accTd = Pop.el("td", { "class": "right" });
        accTd.appendChild(
          Pop.el("span", { "class": "acc-pill" + accCls, text: acc === null ? "–" : acc + "%" }),
        );
        tr.appendChild(accTd);
        compBody.appendChild(tr);
      });
      compTable.appendChild(compBody);
      compPanel.appendChild(compTable);
      compPanel.appendChild(Pop.el("p", {
        "class": "shelf-caption",
        text: !answered
          ? (band
            ? "No passage answers yet — Story Pop's longer texts start this record."
            : "No passage answers yet.")
          : (weakest
            ? weakest.label + " questions are the wobbliest so far (" + weakest.right + " of " +
              weakest.seen +
              " right). That is the one to talk through together."
            : "Not enough answers yet to say which type is hardest — a few more passages will show it."),
      }));
      container.appendChild(compPanel);
    }

    // --- 6) Maths: the individual facts that are not yet secure ---
    // The Year 3-6 number games record one entry per ITEM, keyed by the fact or
    // question itself ("7 × 8 = 56", "1/2 + 1/4" style; see shared/maths-core.js),
    // so a grown-up can name the wobbly facts instead of reading an average.
    // A fact counts as not yet secure below MASTER_ACC (0.75), the same bar the
    // plan uses to decide a game is mastered. The panel only appears once one of
    // these games has been played — an empty table would promise nothing.
    var MATHS_GAMES = [
      ["tables", "Table Dash"],
      ["fraction", "Fraction Pop"],
      ["money", "Money & Time"],
      ["wordproblems", "Word Problems"],
    ];
    var shakyItems = [];
    var mathsTried = 0;
    MATHS_GAMES.forEach(function (pair) {
      var game = progress[pair[0]] || {};
      for (var itemKey in game) {
        if (!game.hasOwnProperty(itemKey)) continue;
        var s = game[itemKey].seen || 0;
        if (!s) continue;
        var accItem = (game[itemKey].right || 0) / s;
        mathsTried++;
        if (accItem >= 0.75) continue;
        shakyItems.push({
          game: pair[1],
          text: itemKey,
          right: game[itemKey].right || 0,
          seen: s,
          acc: accItem,
        });
      }
    });

    if (mathsTried > 0) {
      shakyItems.sort(function (a, b) {
        return a.acc - b.acc || b.seen - a.seen;
      });
      var shown = shakyItems.slice(0, 12);
      var mathsPanel = Pop.el("section", { "class": "panel", style: "margin-top: clamp(16px, 3vh, 24px);" });
      mathsPanel.appendChild(Pop.el("h2", { text: "🔢 Maths: not yet secure" }));
      mathsPanel.appendChild(
        Pop.el("p", {
          "class": "sub",
          text: "The individual times-table facts, fractions and money/time questions that need another go.",
        }),
      );

      var mathsTable = Pop.el("table", { "class": "games" });
      mathsTable.innerHTML =
        '<thead><tr><th>Item</th><th>Game</th><th class="right">Right</th><th class="right">Tries</th></tr></thead>';
      var mathsBody = Pop.el("tbody");
      if (!shown.length) {
        var okRow = Pop.el("tr");
        var okCell = Pop.el("td", {
          "class": "empty",
          text:
            "Every maths item tried so far is secure. Nicely done — a new game or a harder level will find more.",
        });
        okCell.setAttribute("colspan", "4");
        okRow.appendChild(okCell);
        mathsBody.appendChild(okRow);
      }
      shown.forEach(function (item) {
        var tr = Pop.el("tr");
        tr.appendChild(Pop.el("td", { "class": "name", text: item.text }));
        tr.appendChild(Pop.el("td", { text: item.game }));
        tr.appendChild(Pop.el("td", { "class": "right", text: String(item.right) }));
        tr.appendChild(Pop.el("td", { "class": "right", text: String(item.seen) }));
        mathsBody.appendChild(tr);
      });
      mathsTable.appendChild(mathsBody);
      mathsPanel.appendChild(mathsTable);
      mathsPanel.appendChild(Pop.el("p", {
        "class": "shelf-caption",
        text: shakyItems.length > shown.length
          ? "Showing the " + shown.length + " wobbliest of " + shakyItems.length +
            " — a quick Table Dash round on the table that comes up most will move it."
          : (shakyItems.length
            ? "Little and often: replaying just these is worth more than a long session."
            : "Nothing shaky on record."),
      }));
      container.appendChild(mathsPanel);
    }

    // --- 7) Reassuring note ---
    var note = Pop.el("section", { "class": "note", style: "margin-top: clamp(16px, 3vh, 24px);" });
    note.innerHTML =
      "<b>How to use Pop Learning:</b> little and often works best — a few minutes a day beats a long session. Celebrate the effort rather than the score, and let her tap freely and explore; there's no way to get it wrong here. The numbers above are just for you — they're a gentle guide, not a report card.";
    container.appendChild(note);
  };
})(window);
