// The contract that keeps content and code in step, over the real repo and over
// deliberately broken copies of it:
//   • every game is wired into all five places, and nothing is an orphan;
//   • curriculum.html lists every game every band plays, with its skill and rule;
//   • the scaffolder's placeholder item really is valid (and really is a
//     placeholder), for every kind it offers.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import "../shared/plan-core.js"; // sets globalThis.PopPlanCore
import { contractErrors, type ContractTree, stageUses } from "../scripts/contract.ts";
import { bandSection, masteryRule, renderCurriculum } from "../scripts/curriculum.ts";
import { appSlugs, hubSets, parsePrecache, ROOT } from "../scripts/lib.ts";
import { BAND_KEYS, decodable, loadPack, readManifest, shapeErrors } from "../scripts/packs.ts";
import { insertItem, itemSource, scaffoldItem } from "../scripts/new-item.ts";

const C = (globalThis as any).PopPlanCore;

/** The real repo, as the validator sees it. */
function realTree(): ContractTree {
  return {
    games: C.GAMES,
    skills: C.SKILLS,
    bands: C.BANDS,
    bandKeys: C.BAND_KEYS,
    appsOnDisk: appSlugs(),
    hubs: hubSets(),
    precache: parsePrecache(),
  };
}

/** A copy this test can break one place at a time. SKILLS is present in the
    real repo, so the fixture types it as non-null and edits it directly. */
type Fixture = ContractTree & { skills: Record<string, string> };

function tree(): Fixture {
  const t = realTree();
  return {
    ...t,
    games: { ...t.games },
    skills: { ...(t.skills || {}) },
    hubs: t.hubs.map((h) => ({ name: h.name, slugs: [...h.slugs] })),
    precache: [...t.precache],
    appsOnDisk: [...t.appsOnDisk],
  };
}

Deno.test("the real repo satisfies the game contract", () => {
  assert.deepEqual(contractErrors(realTree()), []);
  // and nothing is hiding: every game in the catalogue is played somewhere
  const used = stageUses(realTree());
  Object.keys(C.GAMES).forEach((slug) => {
    assert.ok((used.get(slug) || []).length > 0, slug + " is played in at least one band stage");
  });
});

Deno.test("a deliberately orphaned game fails with a message naming it", () => {
  const t = tree();
  // a game in the catalogue that no band stage plays — wired everywhere else,
  // so the only complaint is the orphan one
  t.games["lonely-pop"] = { name: "Lonely Pop", gid: null, kind: "flash" };
  t.skills["lonely-pop"] = "Nothing in particular";
  t.appsOnDisk.push("lonely-pop");
  t.precache.push("apps/lonely-pop.html");
  t.hubs[0].slugs.push("lonely-pop");
  const errors = contractErrors(t);
  assert.equal(errors.length, 2, errors.join("\n"));
  assert.ok(
    errors.every((e) => e.includes("lonely-pop")),
    "every message names the orphan: " + errors.join(" | "),
  );
  assert.match(errors[0], /"lonely-pop" is in plan-core GAMES but no band stage uses it \(orphan/);
  assert.match(errors[1], /orphan tile/);
});

Deno.test("each missing wire is reported per item", () => {
  const t = tree();
  delete t.games["story-pop"]; // now the tile, page and cache entry have no owner
  const errors = contractErrors(t);
  assert.ok(
    errors.some((e) =>
      e.includes("index.html") && e.includes("apps/story-pop.html") && e.includes("not in plan-core GAMES")
    ),
    "a tile with no catalogue entry is an error: " + errors.join(" | "),
  );
  assert.ok(
    errors.some((e) => e.includes("apps/story-pop.html exists but is not in plan-core GAMES")),
    "a page with no catalogue entry is an error",
  );

  const t2 = tree();
  t2.precache = t2.precache.filter((f) => f !== "apps/story-pop.html");
  assert.match(
    contractErrors(t2).join("\n"),
    /game "story-pop" is missing from the service-worker PRECACHE \(apps\/story-pop\.html\)/,
  );

  const t3 = tree();
  t3.hubs = t3.hubs.map((h) => ({ name: h.name, slugs: h.slugs.filter((s) => s !== "story-pop") }));
  assert.match(
    contractErrors(t3).join("\n"),
    /game "story-pop" has no home-screen tile/,
  );

  const t4 = tree();
  delete t4.skills["story-pop"];
  assert.match(
    contractErrors(t4).join("\n"),
    /game "story-pop" has no skill line in plan-core SKILLS/,
  );

  const t5 = tree();
  t5.skills["not-a-game"] = "Nothing";
  assert.match(
    contractErrors(t5).join("\n"),
    /plan-core SKILLS describes "not-a-game", which is not in GAMES/,
  );
});

Deno.test("a home-screen tile no band plays is an orphan tile", () => {
  const t = tree();
  // tile + page + catalogue, but no stage: the daily plan could never use it
  t.games["lost-tile"] = { name: "Lost Tile", gid: null, kind: "flash" };
  t.skills["lost-tile"] = "Something";
  t.appsOnDisk.push("lost-tile");
  t.precache.push("apps/lost-tile.html");
  t.hubs[1].slugs.push("lost-tile");
  const errors = contractErrors(t);
  assert.ok(errors.length >= 2, errors.join("\n"));
  assert.match(errors.join("\n"), /shows "lost-tile", which no band stage uses \(orphan tile/);
});

Deno.test("curriculum.html lists every game every band plays", () => {
  const html = renderCurriculum(C);
  const bands = C.bandList() as Array<{ key: string }>;
  assert.equal(bands.length, 5);
  bands.forEach((b) => {
    const section = bandSection(C, b.key);
    ["reading", "numbers"].forEach((track) => {
      (C.trackStages(b.key, track) as Array<{ name: string; games: string[] }>).forEach((stage) => {
        stage.games.forEach((slug: string) => {
          assert.ok(section.includes(`apps/${slug}.html`), `${b.key} lists ${slug}`);
          assert.ok(html.includes(`apps/${slug}.html`), `${slug} is on the page`);
        });
      });
    });
  });
  // every game in the catalogue appears at least once, and the promise stays on the page
  Object.keys(C.GAMES).forEach((slug) => assert.ok(html.includes(`apps/${slug}.html`), slug));
  ["Free", "Works offline", "No ads", "No sign-up to play"].forEach((p) =>
    assert.ok(html.includes(p), "the page still makes the promise: " + p)
  );
  // a page per band, for printing
  assert.match(html, /break-after:\s*page/);
});

Deno.test("the curriculum states each game's skill and mastery rule", () => {
  assert.equal(masteryRule(C, "story-pop"), "10 attempts at 75% or better");
  assert.equal(masteryRule(C, "animal-pop"), "played once");
  const html = bandSection(C, "y34");
  assert.ok(html.includes("Comprehension: literal, inference and main-idea questions"));
  assert.ok(html.includes("Mastery: 10 attempts at 75% or better"));
  // the stages are numbered in teaching order
  assert.match(html, /<span class="num">1<\/span>/);
  assert.match(html, /<span class="num">2<\/span>/);
});

Deno.test("the last band's stages come in the order plan-core declares", () => {
  const stages = C.trackStages("y56", "reading") as Array<{ name: string }>;
  const html = bandSection(C, "y56");
  const at = (name: string) => html.indexOf(name.replace(/&/g, "&amp;"));
  const positions = stages.map((s) => at(s.name));
  positions.forEach((p, i) => assert.ok(p >= 0, stages[i].name + " is on the page"));
  const sorted = [...positions].sort((a, b) => a - b);
  assert.deepEqual(positions, sorted, "stages appear in order");
});

Deno.test("a scaffolded passage passes every passage rule, and only in a passage band", () => {
  const item = scaffoldItem("passages", {
    slug: "the-lighthouse",
    title: "The Lighthouse",
    year: 3,
    genre: "narrative",
  });
  assert.deepEqual(shapeErrors("passages", { passages: [item] }, "y34"), []);
  // a band that serves no passages rejects it, which is why the CLI downgrades
  // to a mini story there
  assert.ok(shapeErrors("passages", { passages: [item] }, "found").length > 0);
  // and it is 150-350 words
  const words = (item as any).text.join(" ").trim().split(/\s+/).length;
  assert.ok(words >= 150 && words <= 350, "the placeholder is " + words + " words");
});

Deno.test("scaffolded placeholder text is decodable in the youngest band too", () => {
  const manifest = readManifest();
  const inventory = BAND_KEYS.flatMap((b) => manifest.bands[b]?.graphemes || []);
  const pre = manifest.bands.pre.graphemes;
  const story = scaffoldItem("stories", { slug: "s", title: "S", year: 0, genre: "" }) as any;
  (story.lines as string[]).forEach((line) => {
    line.toLowerCase().replace(/[^a-z ]/g, "").split(/\s+/).filter(Boolean).forEach((word) => {
      assert.ok(decodable(word, pre, inventory), `"${word}" is decodable before a child decodes`);
    });
  });
});

Deno.test("insertItem adds a key the pack does not have yet", () => {
  const src = [
    "/* fixture pack */",
    "(function (global) {",
    '  "use strict";',
    "  var r = global.PopContentPacks || (global.PopContentPacks = {});",
    '  r["y34/reading"] = {',
    "    sentences: [",
    '      "A cat sat on a mat.",',
    "    ],",
    "  };",
    "})(window);",
    "",
  ].join("\n");
  const next = insertItem(src, "sightSets", ["mat", "A cat sat on a mat."]);
  const win: any = {};
  new Function("window", next)(win);
  const pack = win.PopContentPacks["y34/reading"];
  assert.equal(pack.sentences.length, 1, "the existing key is untouched");
  assert.deepEqual(pack.sightSets, [["mat", "A cat sat on a mat."]]);
});

Deno.test("insertItem appends to an existing key without disturbing it", () => {
  const src = [
    "(function (global) {",
    "  var r = global.PopContentPacks || (global.PopContentPacks = {});",
    '  r["y34/reading"] = {',
    "    sentences: [",
    '      "A cat sat on a mat.",',
    "    ],",
    "  };",
    "})(window);",
    "",
  ].join("\n");
  const win: any = {};
  new Function("window", insertItem(src, "sentences", "A dog ran to a hut."))(win);
  const pack = win.PopContentPacks["y34/reading"];
  assert.equal(pack.sentences.length, 2);
  assert.ok(pack.sentences.includes("A cat sat on a mat."));
  assert.ok(pack.sentences.includes("A dog ran to a hut."));
});

Deno.test("scaffolded items keep the pack loadable after insertion", () => {
  const rel = "content/y34/reading.js";
  const before = loadPack(rel);
  assert.ok(!before.error, before.error);
  const rows = ((before.data as any).passages as unknown[]).length;
  const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
  const item = scaffoldItem("passages", {
    slug: "the-lighthouse",
    title: "The Lighthouse",
    year: 3,
    genre: "narrative",
  });
  const next = insertItem(src, "passages", item);
  // strip the "export" the sandbox doesn't have; the pack is a plain script
  const win: any = {};
  new Function("window", next)(win);
  const pack = win.PopContentPacks["y34/reading"];
  assert.equal(pack.passages.length, rows + 1);
  assert.equal(itemSource(item).includes('"slug":'), false, "keys are bare, like the hand-written packs");
  assert.ok(next.includes('slug: "the-lighthouse"'));
});
