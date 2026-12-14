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
  differByRule,
  diskPackFiles,
  HOMOPHONE_SETS,
  loadLoader,
  loadPack,
  type Manifest,
  MORPH_SETS,
  type PackInput,
  parseShim,
  PROOF_KINDS,
  readManifest,
  SPELL_RULES,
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

/* ---------------- passages (Story Pop's comprehension texts) ----------------
   A passage is a lot of free text, so the rules that matter are the ones that
   keep it honest: the word window, the fixed question mix, and every answer
   quoting the sentence from the passage that proves it. */

const PASSAGE_LINE = "The cat sat on the mat and the dog ran to the gate.";
const PASSAGE_TEXT = [
  Array.from({ length: 7 }, () => PASSAGE_LINE).join(" "),
  Array.from({ length: 6 }, () => PASSAGE_LINE).join(" ") + " That is all.",
];

function passage() {
  return {
    slug: "the-test-passage",
    year: 3,
    genre: "narrative",
    title: "The Test Passage",
    text: PASSAGE_TEXT.slice(),
    gloss: [
      ["mat", "a small rug"],
      ["gate", "a door in a fence"],
    ],
    questions: [
      {
        type: "literal",
        q: "Where did the cat sit?",
        options: ["on the mat", "on the bed", "in the box", "by the gate"],
        answer: 0,
        because: "The first sentence says where the cat was.",
        sentence: "The cat sat on the mat",
      },
      {
        type: "literal",
        q: "Who ran to the gate?",
        options: ["the dog", "the cat", "the cat and the dog", "nobody"],
        answer: 0,
        because: "The first sentence names the dog.",
        sentence: "the dog ran to the gate",
      },
      {
        type: "inference",
        q: "What kind of animal is on the mat?",
        options: ["a cat", "a dog", "a bird", "a mouse"],
        answer: 0,
        because: "The text puts the cat on the mat and the dog at the gate.",
        sentence: "The cat sat on the mat",
      },
      {
        type: "mainIdea",
        q: "What is the passage mostly about?",
        options: [
          "where a cat and a dog are",
          "how to look after a cat",
          "why dogs bark",
          "the colour of a gate",
        ],
        answer: 0,
        because: "Every sentence says where the two animals are.",
        sentence: "That is all.",
      },
    ],
  };
}

function passageFixture() {
  const data = { passages: [passage()] };
  const manifest: Manifest = {
    version: 1,
    bands: {
      y34: {
        graphemes: LETTERS,
        sightWords: ["the"],
        areas: { reading: { file: "content/y34/reading.js", games: ["story-pop"] } },
      },
    },
  };
  const packs: PackInput[] = [
    { rel: "content/y34/reading.js", bytes: 4000, band: "y34", area: "reading", data },
  ];
  return { manifest, packs, data };
}

type PF = ReturnType<typeof passageFixture>;

function runP(f: PF) {
  return checkPacks({ manifest: f.manifest, bandKeys: ["y34"], games, packs: f.packs, shim: {} });
}

/** the passage inside a fixture, as anything, so a test can break one field */
function p0(f: PF): any {
  return f.packs[0].data.passages[0];
}

Deno.test("a good passage pack passes every rule", () => {
  assert.deepEqual(runP(passageFixture()), []);
});

Deno.test("a passage with the questions out of order fails", () => {
  const f = passageFixture();
  p0(f).questions[2].type = "mainIdea";
  assert.match(runP(f).join("\n"), /questions should be literal, literal, inference, mainIdea/);
});

Deno.test("an answer whose supporting sentence isn't in the passage fails", () => {
  const f = passageFixture();
  p0(f).questions[0].sentence = "The cat sat on a sofa";
  assert.match(runP(f).join("\n"), /supporting sentence is not quoted from the passage/);
});

Deno.test("an answer index outside the four options fails", () => {
  const f = passageFixture();
  p0(f).questions[1].answer = 9;
  assert.match(runP(f).join("\n"), /answer should index one of its options/);
});

Deno.test("a question without a because-explanation fails", () => {
  const f = passageFixture();
  p0(f).questions[3].because = "";
  assert.match(runP(f).join("\n"), /one-line "because…" explanation/);
});

Deno.test("a glossed word that isn't in the passage fails", () => {
  const f = passageFixture();
  p0(f).gloss[0][0] = "zebra";
  assert.match(runP(f).join("\n"), /"zebra" does not appear in the passage/);
});

Deno.test("a passage shorter than the word window fails", () => {
  const f = passageFixture();
  p0(f).text = ["The cat sat on the mat."];
  assert.match(runP(f).join("\n"), /is 6 words \(passages run 150-350\)/);
});

Deno.test("a passage written for a year the band doesn't serve fails", () => {
  const f = passageFixture();
  p0(f).year = 6;
  assert.match(runP(f).join("\n"), /year 6, which the "y34" band does not serve \(3, 4\)/);
});

Deno.test("a band that serves no passages at all fails", () => {
  const f = passageFixture();
  const manifest: Manifest = {
    version: 1,
    bands: {
      found: {
        graphemes: LETTERS,
        sightWords: ["the"],
        areas: { reading: { file: "content/found/reading.js", games: ["story-pop"] } },
      },
    },
  };
  const packs: PackInput[] = [
    { rel: "content/found/reading.js", bytes: 4000, band: "found", area: "reading", data: f.packs[0].data },
  ];
  const errs = checkPacks({ manifest, bandKeys: ["found"], games, packs, shim: {} });
  assert.match(errs.join("\n"), /the "found" band serves no passages/);
});

/* ---------------- spelling and word study ----------------
   The four Year 3-6 games read one pack each. What has to hold is that an item
   has exactly one right answer, that the decoys are plausible, and — for the
   rules where the slip is mechanical — that a decoy really breaks that rule.
   Any error, so `p0` is typed loosely on purpose. */

const MORPH_ITEM = {
  set: "un-",
  clue: "not + happy",
  parts: ["un", "happy"],
  word: "unhappy",
  meaning: "not happy",
};
const RULE_ITEM = {
  rule: "doubling",
  q: "run + ing",
  right: "running",
  wrongs: [["runing", "one n is not enough"], ["runnning", "three n's is too many"]],
  why: "Double the final consonant.",
};
const HOMO_ITEM = {
  set: "there",
  sentence: "_____ coats are on the hook.",
  answer: "their",
  wrongs: [["there", "that points at a place"], ["they're", "that is they are"]],
  rule: "their shows it belongs to them.",
};
const PROOF_ITEM = {
  kind: "capital",
  sentence: "We swam on saturday.",
  wrong: "saturday",
  right: "Saturday",
  wrongs: [["saterday", "still a misspelling"], ["sunday", "a different day"]],
  rule: "Days of the week take a capital.",
};

const SPELLING_GAMES = { "word-builders": {}, "spelling-rules": {}, "homophones": {}, "proofread": {} };

function spellingPack() {
  return {
    morphology: [JSON.parse(JSON.stringify(MORPH_ITEM))],
    spellRules: [JSON.parse(JSON.stringify(RULE_ITEM))],
    homophones: [JSON.parse(JSON.stringify(HOMO_ITEM))],
    proofread: [JSON.parse(JSON.stringify(PROOF_ITEM))],
  };
}

function spellingFixture() {
  const data = spellingPack();
  const manifest: Manifest = {
    version: 1,
    bands: {
      y34: {
        graphemes: LETTERS,
        sightWords: [],
        areas: {
          spelling: {
            file: "content/y34/spelling.js",
            games: ["word-builders", "spelling-rules", "homophones", "proofread"],
          },
        },
      },
    },
  };
  const packs: PackInput[] = [
    { rel: "content/y34/spelling.js", bytes: 2000, band: "y34", area: "spelling", data },
  ];
  return { manifest, packs, data };
}

type SF = ReturnType<typeof spellingFixture>;

function runS(f: SF) {
  return checkPacks({
    manifest: f.manifest,
    bandKeys: ["y34"],
    games: SPELLING_GAMES,
    packs: f.packs,
    shim: {},
  });
}

/** one list inside a fixture, so a test can break an item's field */
function rows(f: SF, key: string): any[] {
  return f.packs[0].data[key] as any[];
}

Deno.test("a good spelling pack passes every rule", () => {
  assert.deepEqual(runS(spellingFixture()), []);
});

Deno.test("morphology parts that do not spell the word fail", () => {
  const f = spellingFixture();
  rows(f, "morphology")[0].parts = ["un", "happi"];
  assert.match(runS(f).join("\n"), /do not spell "unhappy"/);
});

Deno.test("a morphology item whose taught affix is not one of its tiles fails", () => {
  const f = spellingFixture();
  rows(f, "morphology")[0].set = "dis-";
  assert.match(runS(f).join("\n"), /does not contain the "dis-"/);
});

Deno.test("a spelling item with no decoy that breaks its own rule fails", () => {
  const f = spellingFixture();
  rows(f, "spellRules")[0].wrongs = [["runner", "that is a different word"], [
    "runny",
    "that is a different word",
  ]];
  assert.match(runS(f).join("\n"), /actually breaks the "doubling" rule/);
});

Deno.test("a spelling item that lists its own answer as a decoy fails", () => {
  const f = spellingFixture();
  rows(f, "spellRules")[0].wrongs.push(["running", "that is the answer"]);
  assert.match(runS(f).join("\n"), /lists "running" twice/);
});

Deno.test("a homophone item that leaves one of its word group out fails", () => {
  const f = spellingFixture();
  rows(f, "homophones")[0].wrongs = [["there", "that points at a place"]];
  assert.match(runS(f).join("\n"), /should offer the whole "there" set/);
});

Deno.test("a homophone answer that already appears outside the gap fails", () => {
  const f = spellingFixture();
  rows(f, "homophones")[0].sentence = "_____ coats are their coats.";
  assert.match(runS(f).join("\n"), /already shows "their"/);
});

Deno.test("a homophone sentence with no single gap fails", () => {
  const f = spellingFixture();
  rows(f, "homophones")[0].sentence = "The coats are on the hook.";
  assert.match(runS(f).join("\n"), /needs exactly one gap/);
});

Deno.test("a proofread error that is not in its sentence fails", () => {
  const f = spellingFixture();
  rows(f, "proofread")[0].wrong = "sunday";
  assert.match(runS(f).join("\n"), /should appear exactly once in the sentence/);
});

Deno.test("a capital-letter proofread item has to change only the capital", () => {
  const f = spellingFixture();
  rows(f, "proofread")[0].right = "saterday";
  assert.match(runS(f).join("\n"), /is a capital-letter error/);
});

Deno.test("an apostrophe proofread item needs exactly one apostrophe in the pair", () => {
  const f = spellingFixture();
  rows(f, "proofread")[0].kind = "apostrophe";
  assert.match(runS(f).join("\n"), /only one of the two spellings should carry one/);
});

Deno.test("differByRule recognises the mechanical slips and nothing else", () => {
  // doubling: one n dropped, or a third added
  assert.equal(differByRule("doubling", "running", "runing"), true);
  assert.equal(differByRule("doubling", "running", "runnning"), true);
  assert.equal(differByRule("doubling", "running", "runner"), false);
  // silent e kept
  assert.equal(differByRule("dropE", "making", "makeing"), true);
  assert.equal(differByRule("dropE", "making", "makking"), false);
  // ie / ei transposed
  assert.equal(differByRule("ieBeforeE", "believe", "beleive"), true);
  assert.equal(differByRule("eiAfterC", "receive", "recieve"), true);
  assert.equal(differByRule("eiAfterC", "receive", "receeve"), false);
  // plurals
  assert.equal(differByRule("pluralIes", "babies", "babys"), true);
  assert.equal(differByRule("pluralIes", "babies", "babes"), false);
  assert.equal(differByRule("pluralVes", "knives", "knifes"), true);
  assert.equal(differByRule("pluralVes", "leaves", "leafs"), true);
  assert.equal(differByRule("pluralOes", "potatoes", "potatos"), true);
  // able / ible swapped
  assert.equal(differByRule("ableIble", "visible", "visable"), true);
  assert.equal(differByRule("ableIble", "enjoyable", "enjoyible"), true);
  // a rule with no mechanical slip never claims one
  assert.equal(differByRule("notARule", "running", "runing"), false);
});

Deno.test("the real tree's spelling packs pass the same check", () => {
  const C = (globalThis as any).PopPlanCore;
  const manifest = readManifest();
  const packs = diskPackFiles().map(loadPack);
  const shim = parseShim(fs.readFileSync(path.join(ROOT, "shared/data.js"), "utf8"));
  assert.deepEqual(checkPacks({ manifest, bandKeys: BAND_KEYS, games: C.GAMES, packs, shim }), []);
});

/* What the four games actually ship: the counts and the coverage the card
   promises. Read from the real packs, so a deleted item is a failing test. */
Deno.test("the real tree ships 40 items per spelling game, and teaches every rule", () => {
  const spell = diskPackFiles().map(loadPack).filter((p) => p.area === "spelling");
  assert.equal(spell.length, 2, "y34 and y56 each need a spelling pack");

  const byBand: Record<string, any[]> = {};
  spell.forEach((p) => (byBand[p.band] = [p.data as any]));
  const all = spell.flatMap((p) => {
    const d = p.data as any;
    return [].concat(d.morphology, d.spellRules, d.homophones, d.proofread);
  });
  assert.equal(all.length, 160); // 20 items x 4 games x 2 bands

  const morphology = spell.flatMap((p) => ((p.data as any).morphology || []) as any[]);
  const rules = spell.flatMap((p) => ((p.data as any).spellRules || []) as any[]);
  const homophones = spell.flatMap((p) => ((p.data as any).homophones || []) as any[]);
  const proofread = spell.flatMap((p) => ((p.data as any).proofread || []) as any[]);

  assert.equal(morphology.length, 40);
  assert.equal(rules.length, 40);
  assert.equal(homophones.length, 40);
  assert.equal(proofread.length, 40);

  // every taught set / rule / word group / error kind is represented
  MORPH_SETS.forEach((s) => assert.ok(morphology.some((m) => m.set === s), `no morphology item for "${s}"`));
  SPELL_RULES.forEach((r) => assert.ok(rules.some((x) => x.rule === r), `no spelling item for rule "${r}"`));
  Object.keys(HOMOPHONE_SETS).forEach((s) =>
    assert.ok(homophones.some((h) => h.set === s), `no homophone item for "${s}"`)
  );
  PROOF_KINDS.forEach((k) =>
    assert.ok(proofread.some((p) => p.kind === k), `no proofread item of kind "${k}"`)
  );

  // every rule item's answer is unique inside its own pack
  spell.forEach((p) => {
    const rs = ((p.data as any).spellRules || []) as any[];
    const keys = rs.map((r) => r.rule + "/" + r.right);
    assert.equal(new Set(keys).size, keys.length, `${p.rel} repeats a rule item`);
  });

  // a wrong-answer path always has the rule to echo
  rules.forEach((r) =>
    assert.ok(String(r.why || "").trim().length > 10, `"${r.right}" needs a rule to echo`)
  );
  homophones.forEach((h) =>
    assert.ok(String(h.rule || "").trim().length > 10, `"${h.answer}" needs a meaning rule`)
  );
  proofread.forEach((p) =>
    assert.ok(String(p.rule || "").trim().length > 10, `"${p.wrong}" needs a rule to echo`)
  );
  morphology.forEach((m) =>
    assert.ok(String(m.meaning || "").trim().length > 2, `"${m.word}" needs a meaning`)
  );
});

Deno.test("the real tree ships 12 passages: four Year 3, four Year 4, four Year 5-6", () => {
  const all = diskPackFiles().map(loadPack).flatMap((p) => ((p.data as any)?.passages || []) as any[]);
  assert.equal(all.length, 12);
  const years = all.reduce((m: Record<number, number>, p) => {
    m[p.year] = (m[p.year] || 0) + 1;
    return m;
  }, {});
  assert.equal(years[3], 4);
  assert.equal(years[4], 4);
  assert.equal((years[5] || 0) + (years[6] || 0), 4);
  // every passage asks two literal, one inference and one main-idea question
  all.forEach((p) => {
    assert.deepEqual(p.questions.map((q: any) => q.type), ["literal", "literal", "inference", "mainIdea"]);
    assert.equal(p.questions.length, 4);
    assert.equal(p.gloss.length, 2);
  });
});
