// The content-pack rules must actually bite: a deliberately broken pack has to
// fail the same check the real tree passes. Runs with `deno test --no-check`.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../scripts/lib.ts";
import "../shared/plan-core.js"; // sets globalThis.PopPlanCore
import {
  AREA_KEYS,
  BAND_KEYS,
  checkPacks,
  decodable,
  diskPackFiles,
  loadLoader,
  loadPack,
  type Manifest,
  type PackInput,
  parseShim,
  readManifest,
  stable,
} from "../scripts/packs.ts";

/* ---- a reading pack (two stories) for each of two bands ---- */
const STORIES = [
  {
    lines: ["The cat sat.", "The cat is red."],
    q: "What is red?",
    options: ["the cat", "the dog"],
    answer: 0,
  },
  {
    lines: ["A big dog ran.", "The dog can jump."],
    q: "What ran?",
    options: ["the dog", "the cat"],
    answer: 0,
  },
];
const LETTERS = "abcdefghijklmnopqrstuvwxyz".split("");

function fixture() {
  const foundData = { stories: JSON.parse(JSON.stringify(STORIES)) };
  const manifest: Manifest = {
    version: 1,
    bands: {
      found: {
        graphemes: LETTERS.concat(["sh", "ch", "th"]),
        sightWords: ["the", "a", "is"],
        areas: { reading: { file: "content/found/reading.js", games: ["story-pop"] } },
      },
      // a later band that has taught the r-controlled vowel
      y12: {
        graphemes: LETTERS.concat(["sh", "ch", "th", "air", "er"]),
        sightWords: ["the", "a", "is"],
        areas: { reading: { file: "content/y12/reading.js", games: ["story-pop"] } },
      },
    },
  };
  const packs: PackInput[] = [
    { rel: "content/found/reading.js", bytes: 800, band: "found", area: "reading", data: foundData },
    {
      rel: "content/y12/reading.js",
      bytes: 800,
      band: "y12",
      area: "reading",
      data: { stories: JSON.parse(JSON.stringify(STORIES)) },
    },
  ];
  return { manifest, packs, data: foundData };
}

const games = { "story-pop": { name: "Story Pop" } };

function run(f: { manifest: Manifest; packs: PackInput[]; data: Record<string, unknown> }) {
  return checkPacks({
    manifest: f.manifest,
    bandKeys: ["found", "y12"],
    games,
    packs: f.packs,
    shim: f.data,
  });
}

Deno.test("a good pack tree passes every rule", () => {
  assert.deepEqual(run(fixture()), []);
});

Deno.test("a manifest entry with no file fails", () => {
  const f = fixture();
  f.packs = f.packs.filter((p) => p.rel !== "content/y12/reading.js");
  assert.match(run(f).join("\n"), /content\/y12\/reading\.js, which does not exist/);
});

Deno.test("a duplicate id inside a pack fails", () => {
  const f = fixture();
  (f.packs[0].data as any).stories.push({ ...STORIES[0] }); // same first line = same story
  assert.match(run(f).join("\n"), /duplicate id "The cat sat\."/);
});

Deno.test("a pack naming a game that isn't in plan-core fails", () => {
  const f = fixture();
  f.manifest.bands.found.areas.reading.games = ["story-pop", "not-a-game"];
  assert.match(run(f).join("\n"), /"not-a-game", which is not in plan-core GAMES/);
});

Deno.test("story text using a grapheme beyond the band fails", () => {
  const f = fixture();
  (f.packs[0].data as any).stories[0].lines[1] = "The chair is red."; // ch + air: air is Year 1
  assert.match(run(f).join("\n"), /"chair".*beyond this band's list/);
});

Deno.test("a pack over the size budget fails", () => {
  const f = fixture();
  f.packs[0].bytes = 41 * 1024;
  assert.match(run(f).join("\n"), /budget 40\.0 KB per pack/);
});

Deno.test("a stale Pop.data shim fails", () => {
  const f = fixture();
  assert.match(run({ ...f, data: { stories: [] } }).join("\n"), /shared\/data\.js is out of step/);
});

Deno.test("a pack whose registered band/area disagrees with its path fails", () => {
  const f = fixture();
  f.packs[1].band = "y34";
  assert.match(run(f).join("\n"), /registers "y34\/reading" but sits at y12\/reading/);
});

Deno.test("a band that drops a grapheme taught earlier fails", () => {
  const f = fixture();
  f.manifest.bands.pre = {
    graphemes: LETTERS,
    sightWords: [],
    areas: { phonics: { file: "content/pre/phonics.js", games: ["alphabet-pop"] } },
  };
  f.packs.push({
    rel: "content/pre/phonics.js",
    bytes: 400,
    band: "pre",
    area: "phonics",
    data: { cvc: [["cat", "🐱"]] },
  });
  f.manifest.bands.found.graphemes = ["a", "b", "c"]; // stops teaching the rest
  const errs = checkPacks({
    manifest: f.manifest,
    bandKeys: ["pre", "found", "y12"],
    games: { ...games, "alphabet-pop": {} },
    packs: f.packs,
    shim: f.data,
  });
  assert.match(errs.join("\n"), /dropped the grapheme/);
});

Deno.test("decodable() reads the spelling, not a letter-by-letter escape", () => {
  const found = LETTERS.concat(["sh", "ch", "th", "ng", "ai", "ee", "ow", "er", "air"]);
  const y56 = found.concat(["tion", "ation"]);
  const inventory = y56;
  assert.equal(decodable("cat", LETTERS, inventory), true);
  assert.equal(decodable("ship", found, inventory), true);
  assert.equal(decodable("chair", LETTERS.concat(["sh", "ch", "th"]), inventory), false); // ch + air
  assert.equal(decodable("chair", found, inventory), true);
  assert.equal(decodable("played", found, inventory), true); // -ed is a transparent affix
  assert.equal(decodable("station", found, inventory), false); // -tion is not taught yet
  assert.equal(decodable("station", y56, inventory), true);
});

Deno.test("the real tree passes the same check", () => {
  const C = (globalThis as any).PopPlanCore;
  const manifest = readManifest();
  const packs = diskPackFiles().map(loadPack);
  const shim = parseShim(fs.readFileSync(path.join(ROOT, "shared/data.js"), "utf8"));
  assert.deepEqual(checkPacks({ manifest, bandKeys: BAND_KEYS, games: C.GAMES, packs, shim }), []);
});

Deno.test("the loader exposes the API and agrees with the pack contract", () => {
  const loader = loadLoader();
  assert.ok(loader, "shared/content.js should define PopContent");
  ["load", "loadBand", "bundled", "currentBand"].forEach((fn) => assert.equal(typeof loader[fn], "function"));
  Object.keys(AREA_KEYS).forEach((area) => {
    assert.deepEqual([...loader.PACK_KEYS[area]].sort(), [...AREA_KEYS[area]].sort());
  });
  assert.deepEqual(loader.BANDS, BAND_KEYS);
});

Deno.test("stable() ignores key order so a reformatted shim still matches", () => {
  assert.equal(stable({ a: 1, b: [1, { x: 2, y: 3 }] }), stable({ b: [1, { y: 3, x: 2 }], a: 1 }));
});
