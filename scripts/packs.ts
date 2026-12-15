// Content-pack tooling for Pop Learning. One source of truth per band/area:
// content/<band>/<area>.js. This module:
//   • regenerates the synchronous shim shared/data.js from the `found` packs
//     (`deno task packs`), so the 27 existing games keep reading Pop.data;
//   • validates the whole pack tree (scripts/validate.ts), and is pure enough
//     for tests/packs.test.ts to run it over deliberately broken fixtures.
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./lib.ts";

/** Band order, easiest first — mirrors BAND_KEYS in shared/plan-core.js. */
export const BAND_KEYS = ["pre", "found", "y12", "y34", "y56"];

/** area -> the content keys a pack in that area may define. */
export const AREA_KEYS: Record<string, string[]> = {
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

/** Morpheme sets Word Builders teaches. A pack that invents a set is a content
    bug, not a new feature — the four sets below are the brief's list. */
export const MORPH_SETS = [
  "un-",
  "dis-",
  "mis-",
  "re-",
  "pre-",
  "-tion",
  "-ment",
  "-ness",
  "-able",
  "-ful",
  "-less",
  "tele-",
  "graph",
  "port",
  "bio",
];

/** One id per spelling rule Spelling Rules teaches. The id is what the game
    echoes after a wrong answer, so it is data, not a label. */
export const SPELL_RULES = [
  "doubling",
  "dropE",
  "ieBeforeE",
  "eiAfterC",
  "pluralIes",
  "pluralVes",
  "pluralOes",
  "ableIble",
];

/** Homophone groups: every word a sentence may choose between. A pack item
    must offer the WHOLE group, so "exactly one answer is right" is a real
    three-way (or two-way) choice rather than a guess between two decoys. */
export const HOMOPHONE_SETS: Record<string, string[]> = {
  there: ["there", "their", "they're"],
  to: ["to", "too", "two"],
  your: ["your", "you're"],
  its: ["its", "it's"],
  practice: ["practice", "practise"],
  bought: ["bought", "brought"],
};

/** What a Proofread sentence can get wrong. Also the label the game shows. */
export const PROOF_KINDS = ["spelling", "homophone", "tense", "capital", "apostrophe"];

/** Which school years each band's `passages` may be written for. A band that
    isn't listed here serves no passage texts at all: Story Pop's passage mode is
    for readers who can already decode, not for the phonics bands. */
export const PASSAGE_YEARS: Record<string, number[]> = {
  y34: [3, 4],
  y56: [5, 6],
};

/** The four question types every passage must carry, in order. Two literal
    questions check the reader can find what the text says; `inference` and
    `mainIdea` check what it means. Mastery is recorded per type, which is why
    the mix is fixed rather than free-form. */
export const QUESTION_TYPES = ["literal", "literal", "inference", "mainIdea"];

/** Passage word-count window (the brief: 150-350 words). */
export const PASSAGE_WORDS = { min: 150, max: 350 };

/** Size budgets (the brief): one pack stays small, the whole set stays cacheable. */
export const LIMITS = { packBytes: 40 * 1024, totalBytes: 350 * 1024 };

export const MANIFEST = "content/manifest.json";

export type PackEntry = { file: string; games: string[] };
export type BandEntry = { graphemes: string[]; sightWords: string[]; areas: Record<string, PackEntry> };
export type Manifest = { version: number; bands: Record<string, BandEntry> };

/** One loaded pack file, or the error that stopped it loading. */
export type PackInput = {
  rel: string;
  bytes: number;
  band: string;
  area: string;
  data: Record<string, unknown> | null;
  error?: string;
};

export function readManifest(rel = MANIFEST): Manifest {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}

/** Pack files named by the manifest, in band then area order. */
export function manifestFiles(manifest: Manifest): string[] {
  const out: string[] = [];
  for (const band of Object.keys(manifest.bands)) {
    const areas = manifest.bands[band].areas || {};
    for (const area of Object.keys(areas)) out.push(areas[area].file);
  }
  return out;
}

/** Execute a pack file in a sandbox and read back what it registered.
    A pack is data only: it assigns one `band/area` key on PopContentPacks. */
export function loadPack(rel: string): PackInput {
  let bytes = 0;
  try {
    bytes = fs.statSync(path.join(ROOT, rel)).size;
  } catch (_e) {
    return { rel, bytes: 0, band: "", area: "", data: null, error: "file is missing" };
  }
  const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
  const win: any = {};
  try {
    new Function("window", src)(win);
  } catch (e) {
    return { rel, bytes, band: "", area: "", data: null, error: "does not parse: " + (e as Error).message };
  }
  const reg = win.PopContentPacks || {};
  const keys = Object.keys(reg);
  if (keys.length !== 1) {
    return {
      rel,
      bytes,
      band: "",
      area: "",
      data: null,
      error: `should register exactly one PopContentPacks["band/area"], registered ${keys.length}`,
    };
  }
  const [key] = keys;
  const slash = key.indexOf("/");
  return {
    rel,
    bytes,
    band: slash < 0 ? "" : key.slice(0, slash),
    area: slash < 0 ? "" : key.slice(slash + 1),
    data: reg[key],
  };
}

/* ---------------- decodability ---------------- */

/** Spellings a reader can handle before they are formally taught: affixes you
    strip and read the base of (ed, ing, ly, ness, ment…) and longer forms of a
    pattern that IS taught (-ation/-ition once -tion is known — hence the base
    named in the value). Without this list every suffixed word would need a
    heart-word exemption. */
export const TRANSPARENT: Record<string, string | null> = {
  mb: null,
  le: null,
  ed: null,
  ing: null,
  ly: null,
  es: null,
  ies: null,
  ment: null,
  ness: null,
  ful: null,
  less: null,
  able: null,
  ible: null,
  ous: null,
  ious: null,
  ive: null,
  ity: null,
  ance: null,
  ence: null,
  ant: null,
  ent: null,
  ial: null,
  ian: null,
  ist: null,
  ism: null,
  ise: null,
  ation: "tion",
  ition: "tion",
  ce: null,
  ci: null,
  cy: null,
  ge: null,
  gi: null,
  gy: null,
};

/** Can `word` be read with the graphemes taught by a band?
    Segmentation runs longest-pattern-first over the WHOLE inventory (every band),
    because that is the spelling a reader is looking at: "chair" is ch + air, so
    it is a Year 1 word even though ch + a + i + r could be spelled out. A piece
    that the band has not taught yet — and that isn't a transparent affix — makes
    the word a stretch, which is what the graphemes list is supposed to catch.
    @param word the text to check @param taught the band's graphemes
    @param inventory every band's graphemes (superset of `taught`) */
export function decodable(word: string, taught: string[], inventory: string[] = taught): boolean {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return true;
  const pats = [...new Set(inventory)].filter((g) => /^[a-z]+$/.test(g)).sort((a, b) => b.length - a.length);
  const taughtSet = new Set(taught);
  /** a piece is readable if it is taught, or a transparent affix of taught base */
  const read = (piece: string): boolean => {
    if (taughtSet.has(piece)) return true;
    if (!Object.prototype.hasOwnProperty.call(TRANSPARENT, piece)) return false;
    const base = TRANSPARENT[piece];
    return base ? taughtSet.has(base) : true;
  };
  let i = 0;
  while (i < w.length) {
    let took = w[i];
    for (const p of pats) {
      if (w.startsWith(p, i)) {
        took = p;
        break;
      }
    }
    if (!read(took)) return false;
    i += took.length;
  }
  return true;
}

/** The words a pack's text is allowed to use, by key. Vocabulary lists (animals,
    colours, first words) are pictures to name, not decodable text, so they are
    not checked here. */
function textOf(key: string, data: any): string[] {
  const rows = data[key];
  if (!Array.isArray(rows)) return [];
  switch (key) {
    case "cvc":
    case "digraphs":
    case "blends":
    case "vowelTeams":
      return rows.map((r) => String(r[1]));
    case "families":
      return rows.flatMap((f) => (f.words || []).map((w: unknown[]) => String(w[1])));
    case "magicE":
      return rows.flatMap((r) => [String(r[0]), String(r[1])]);
    case "phonicsCheck":
      return rows.map((w) => String(w.word));
    case "sentences":
      return rows.map(String);
    case "stories":
      return rows.flatMap((s) => (s.lines || []).map(String));
    case "sightSets":
      // the word itself is a heart word; its sentence is the text to check
      return rows.flatMap((set) => set.map((p: unknown[]) => String(p[1])));
    case "passages":
      // A passage is comprehension text for a reader who can already decode:
      // 150-350 words of real vocabulary, by definition beyond what the band's
      // grapheme list has taught. Decodability is the wrong test here, so the
      // passage rules in shapeErrors() check shape and evidence instead:
      // word count, the fixed question mix, and every answer's supporting
      // sentence quoted verbatim from the text.
      return [];
    case "morphology":
    case "spellRules":
    case "homophones":
    case "proofread":
      // Spelling and word study is the point where a band stops being decoded
      // and starts being *known*: "irresponsible", "photosynthesis" and
      // "they're" are exactly the spellings the grapheme lists do not teach.
      // Spelling is exempt from decodability on purpose; the rules that matter
      // (a unique answer, the named rule, plausible decoys) are in shapeErrors().
      return [];
    default:
      return [];
  }
}

/* ---------------- duplicate-id check ---------------- */

/** A stable identity for every row, so a pack can't ship the same item twice.
    Returns [] for keys whose rows have no natural id (they get none). The
    scaffolder uses the same function to pre-check a new item's id. */
export function idsOf(key: string, data: any): string[] {
  const rows = data[key];
  if (!Array.isArray(rows)) return [];
  switch (key) {
    case "letters":
    case "cvc":
    case "numberWords":
    case "countObjects":
    case "sentences":
      return rows.map(String);
    case "digraphs":
    case "blends":
    case "vowelTeams":
    case "magicE":
      return rows.map((r) => String(r[1]));
    case "phonicsCheck":
      return rows.map((w) => String(w.word));
    case "families":
      return rows.flatMap((f) => (f.words || []).map((w: unknown[]) => `${f.rime}/${w[1]}`));
    case "sightSets":
      return rows.flatMap((set) => set.map((p: unknown[]) => String(p[0])));
    case "stories":
      return rows.map((s) => String((s.lines || [])[0] || ""));
    case "passages":
      return rows.map((s) => String(s.slug || ""));
    case "shapes":
      return rows.map((s) => String(s.name));
    case "morphology":
      return rows.map((r) => String(r.word));
    case "spellRules":
      // a rule can be asked many ways ("Which spelling is correct?"), so the
      // answer word is the identity, not the prompt
      return rows.map((r) => `${r.rule}/${r.right}`);
    case "homophones":
    case "proofread":
      return rows.map((r) => String(r.sentence || ""));
    case "animals":
    case "colors":
    case "firstWords":
      return rows.map((r) => String(r[0]));
    default:
      return [];
  }
}

/** Does `wrong` break exactly the rule `right` follows?
    The unit test and the validator both use this, so a spelling item can prove
    that at least one of its decoys is a slip of the rule the item claims to
    teach — not just a different-looking word. Only the rules where the slip is
    mechanical are covered: a tense or a spelling item's decoys are judged by a
    human, so they only need to differ.
    @param rule one of SPELL_RULES
    @param right the correct spelling
    @param wrong a decoy spelling */
export function differByRule(rule: string, right: string, wrong: string): boolean {
  const r = String(right).toLowerCase(), w = String(wrong).toLowerCase();
  if (!r || !w || r === w) return false;
  /** every spelling with one `ch` removed */
  const withoutOne = (s: string, ch: string): string[] => {
    const out: string[] = [];
    for (let i = 0; i < s.length; i++) if (s[i] === ch) out.push(s.slice(0, i) + s.slice(i + 1));
    return out;
  };
  /** w with its first ie/ei transposed */
  const transposeEi = (s: string): string => {
    const m = s.match(/ie|ei/);
    if (!m || m.index == null) return s;
    const swap = m[0] === "ie" ? "ei" : "ie";
    return s.slice(0, m.index) + swap + s.slice(m.index + 2);
  };
  switch (rule) {
    case "doubling": {
      // the right spelling doubles a consonant; the slip drops one copy or adds a third
      const pairs = r.match(/([bcdfgklmnprstvz])\1/g) || [];
      return pairs.some((p) => w === r.replace(p, p[0]) || w === r.replace(p, p[0].repeat(3)));
    }
    case "dropE":
      // the right spelling dropped the silent e; the slip kept it (or doubled it)
      return withoutOne(w, "e").includes(r);
    case "ieBeforeE":
    case "eiAfterC":
      // the slip puts the letters the wrong way round
      return transposeEi(w) === r;
    case "pluralIes":
      return /ies$/.test(r) && w === r.replace(/ies$/, "ys");
    case "pluralVes":
      return /ves$/.test(r) && (w === r.replace(/ves$/, "fs") || w === r.replace(/ves$/, "fes"));
    case "pluralOes":
      return /oes$/.test(r) && (w === r.replace(/oes$/, "os") || w === r.replace(/oes$/, "o"));
    case "ableIble":
      return w === r.replace(/able$/, "ible") || w === r.replace(/ible$/, "able");
    default:
      return false;
  }
}

/** Shape checks the games depend on. `bandKey` is the band the pack sits in, so
    a rule can be band-relative (which school years a passage may be written for). */
export function shapeErrors(key: string, data: any, bandKey = ""): string[] {
  const out: string[] = [];
  if (key === "sounds") {
    const s = data.sounds;
    if (!s || typeof s !== "object" || Array.isArray(s)) return ["sounds should be an object"];
    "abcdefghijklmnopqrstuvwxyz".split("").forEach((c) => {
      if (!s[c]) out.push(`sounds.${c} is missing a spoken sound`);
    });
    return out;
  }
  const rows = data[key];
  if (!Array.isArray(rows)) return [`${key} should be an array`];
  if (!rows.length) out.push(`${key} is empty`);
  if (key === "letters") {
    if (rows.length !== 26) out.push("letters should have 26 entries");
    rows.forEach((r: any, i: number) => {
      if (!/^[A-Z]$/.test(String(r[0]))) out.push(`letters[${i}] should start with one A-Z letter`);
      if (!r[1] || !r[2]) out.push(`letters[${i}] needs a word and an emoji`);
    });
  }
  if (key === "cvc") {
    rows.forEach((r: any, i: number) => {
      if (!/^[a-z]{3,5}$/.test(String(r[0]))) {
        out.push(`cvc[${i}] "${r[0]}" should be 3-5 lowercase letters`);
      }
      if (!r[1]) out.push(`cvc[${i}] "${r[0]}" needs an emoji`);
    });
  }
  if (key === "digraphs" || key === "blends") {
    rows.forEach((r: any, i: number) => {
      if (!/^[a-z]+$/.test(String(r[0]))) {
        out.push(`${key}[${i}] pattern "${r[0]}" should be lowercase letters`);
      }
      if (!r[1] || !r[2]) out.push(`${key}[${i}] needs a word and an emoji`);
      if (!r[3]) out.push(`${key}[${i}] "${r[0]}" needs a spoken sound`);
    });
  }
  if (key === "vowelTeams") {
    rows.forEach((r: any, i: number) => {
      if (!/^[a-z]+$/.test(String(r[0]))) {
        out.push(`vowelTeams[${i}] pattern "${r[0]}" should be lowercase letters`);
      }
      if (!r[1] || !r[2]) out.push(`vowelTeams[${i}] needs a word and an emoji`);
    });
  }
  if (key === "magicE") {
    rows.forEach((r: any, i: number) => {
      if (String(r[1]) !== String(r[0]) + "e") out.push(`magicE[${i}] "${r[1]}" should be "${r[0]}" + e`);
      if (!r[2]) out.push(`magicE[${i}] needs an emoji`);
    });
  }
  if (key === "phonicsCheck") {
    if (!rows.some((w: any) => w.real)) out.push("phonicsCheck needs at least one real word");
    if (!rows.some((w: any) => !w.real)) out.push("phonicsCheck needs at least one made-up word");
    rows.forEach((w: any, i: number) => {
      if (!/^[a-z]+$/.test(String(w.word))) out.push(`phonicsCheck[${i}] "${w.word}" should be lowercase`);
      if (typeof w.real !== "boolean") out.push(`phonicsCheck[${i}] needs a boolean "real"`);
    });
  }
  if (key === "sightSets") {
    rows.forEach((set: any, s: number) => {
      if (!Array.isArray(set) || !set.length) out.push(`sightSets[${s}] should be a non-empty list`);
      (set || []).forEach((p: any, i: number) => {
        if (!Array.isArray(p) || p.length !== 2 || !p[0] || !p[1]) {
          out.push(`sightSets[${s}][${i}] should be [word, sentence]`);
        }
      });
    });
  }
  if (key === "sentences") {
    rows.forEach((s: any, i: number) => {
      if (typeof s !== "string" || !s.trim()) out.push(`sentences[${i}] should be a non-empty string`);
    });
  }
  if (key === "stories") {
    rows.forEach((s: any, i: number) => {
      if (!Array.isArray(s.lines) || s.lines.length < 2) {
        out.push(`stories[${i}] needs at least 2 lines`);
      } else {
        s.lines.forEach((l: any, j: number) => {
          if (typeof l !== "string" || !l.trim()) out.push(`stories[${i}].lines[${j}] should be text`);
        });
      }
      if (!s.q) out.push(`stories[${i}] needs a question`);
      if (!Array.isArray(s.options) || s.options.length < 2) out.push(`stories[${i}] needs 2+ options`);
      if (!Number.isInteger(s.answer) || s.answer < 0 || s.answer >= (s.options || []).length) {
        out.push(`stories[${i}].answer should index one of its options`);
      }
    });
  }
  if (key === "passages") {
    const years = PASSAGE_YEARS[bandKey];
    if (!years) {
      out.push(
        `the "${bandKey}" band serves no passages (only ${Object.keys(PASSAGE_YEARS).join(", ")} do)`,
      );
    }
    rows.forEach((p: any, i: number) => {
      const at = `passages[${i}]`;
      const slug = String(p.slug || "");
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
        out.push(`${at} needs a lowercase hyphenated slug (got "${slug}")`);
      }
      if (typeof p.title !== "string" || !p.title.trim()) out.push(`${at} "${slug}" needs a title`);
      if (typeof p.year !== "number" || !Number.isInteger(p.year)) {
        out.push(`${at} "${slug}" needs an integer year`);
      } else if (years && !years.includes(p.year)) {
        out.push(
          `${at} "${slug}" is written for year ${p.year}, which the "${bandKey}" band does not serve (${
            years.join(", ")
          })`,
        );
      }
      if (!["narrative", "information", "persuasive"].includes(String(p.genre))) {
        out.push(`${at} "${slug}" genre should be narrative, information or persuasive (got "${p.genre}")`);
      }
      const paras = Array.isArray(p.text) ? p.text : [];
      if (paras.length < 2) out.push(`${at} "${slug}" needs at least 2 paragraphs`);
      paras.forEach((para: any, j: number) => {
        if (typeof para !== "string" || !para.trim()) out.push(`${at}.text[${j}] should be text`);
      });
      const flat = paras.join(" ");
      const words = flat.trim() ? flat.trim().split(/\s+/).length : 0;
      if (words < PASSAGE_WORDS.min || words > PASSAGE_WORDS.max) {
        out.push(
          `${at} "${slug}" is ${words} words (passages run ${PASSAGE_WORDS.min}-${PASSAGE_WORDS.max})`,
        );
      }
      // exactly two tricky words, each really in the text, so a tap-to-hear gloss can't dangle
      const gloss = Array.isArray(p.gloss) ? p.gloss : [];
      if (gloss.length !== 2) out.push(`${at} "${slug}" needs exactly 2 glossed words (got ${gloss.length})`);
      gloss.forEach((g: any, j: number) => {
        if (!Array.isArray(g) || g.length !== 2 || !g[0] || !g[1]) {
          out.push(`${at}.gloss[${j}] should be [word, meaning]`);
          return;
        }
        if (!new RegExp(`\\b${escapeRe(String(g[0]))}\\b`, "i").test(flat)) {
          out.push(`${at}.gloss[${j}] "${g[0]}" does not appear in the passage`);
        }
      });
      // the fixed question mix, in order: two literal, one inference, one main idea
      const qs = Array.isArray(p.questions) ? p.questions : [];
      const types = qs.map((q: any) => String(q.type));
      if (types.join(",") !== QUESTION_TYPES.join(",")) {
        out.push(
          `${at} "${slug}" questions should be ${QUESTION_TYPES.join(", ")} (got ${
            types.join(", ") || "none"
          })`,
        );
      }
      qs.forEach((q: any, j: number) => {
        const qat = `${at}.questions[${j}]`;
        if (typeof q.q !== "string" || !q.q.trim()) out.push(`${qat} needs a question`);
        const opts = Array.isArray(q.options) ? q.options : [];
        if (opts.length !== 4) out.push(`${qat} needs exactly 4 options (got ${opts.length})`);
        opts.forEach((o: any, k: number) => {
          if (typeof o !== "string" || !o.trim()) out.push(`${qat}.options[${k}] should be text`);
        });
        const lowered = opts.map((o: any) => String(o).trim().toLowerCase());
        if (new Set(lowered).size !== lowered.length) out.push(`${qat} lists the same option twice`);
        if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= opts.length) {
          out.push(`${qat} answer should index one of its options`);
        }
        if (typeof q.because !== "string" || !q.because.trim()) {
          out.push(`${qat} needs a one-line "because…" explanation`);
        }
        // the evidence rule: the answer must quote its own passage, word for word
        if (typeof q.sentence !== "string" || !q.sentence.trim()) {
          out.push(`${qat} needs the sentence from the passage that proves the answer`);
        } else if (!flat.includes(q.sentence)) {
          out.push(`${qat} supporting sentence is not quoted from the passage: "${q.sentence}"`);
        }
      });
    });
  }
  if (key === "morphology") {
    rows.forEach((it: any, i: number) => {
      const at = `morphology[${i}]`;
      const set = String(it.set || "");
      if (!MORPH_SETS.includes(set)) out.push(`${at} set "${set}" is not one of ${MORPH_SETS.join(", ")}`);
      const parts = Array.isArray(it.parts) ? it.parts.map(String) : [];
      if (parts.length < 2 || parts.length > 3) out.push(`${at} needs 2 or 3 parts (got ${parts.length})`);
      if (parts.some((p) => !/^[a-z]+$/.test(p))) out.push(`${at} parts should be lowercase letters`);
      const word = String(it.word || "");
      if (!/^[a-z]{4,20}$/.test(word)) out.push(`${at} "${word}" should be 4-20 lowercase letters`);
      if (parts.join("") !== word) out.push(`${at} parts "${parts.join(" + ")}" do not spell "${word}"`);
      if (typeof it.clue !== "string" || !it.clue.trim()) {
        out.push(`${at} needs a meaning clue (e.g. "not + happy")`);
      }
      if (typeof it.meaning !== "string" || !it.meaning.trim()) out.push(`${at} needs the word's meaning`);
      // the taught affix must be one of the tiles the child taps, and visible in the word
      if (set) {
        const bare = set.replace(/-/g, "");
        if (!word.includes(bare)) out.push(`${at} "${word}" does not contain the "${set}" it teaches`);
        if (set.endsWith("-")) {
          if (parts[0] !== bare) out.push(`${at} should start with the "${set}" tile`);
        } else if (set.startsWith("-")) {
          const last = parts[parts.length - 1];
          const ok = set === "-tion" ? ["tion", "ion", "ation", "ition"].includes(last) : last === bare;
          if (!ok) out.push(`${at} should end with a "${set}" tile (got "${last}")`);
        } else if (!parts.includes(bare)) {
          out.push(`${at} should use the root tile "${bare}"`);
        }
      }
    });
  }
  if (key === "spellRules") {
    rows.forEach((it: any, i: number) => {
      const at = `spellRules[${i}]`;
      const rule = String(it.rule || "");
      if (!SPELL_RULES.includes(rule)) {
        out.push(`${at} rule "${rule}" is not one of ${SPELL_RULES.join(", ")}`);
      }
      if (typeof it.q !== "string" || !it.q.trim()) out.push(`${at} needs a prompt`);
      const right = String(it.right || "");
      if (!/^[a-z']+$/.test(right)) out.push(`${at} answer "${right}" should be lowercase letters`);
      const wrongs = Array.isArray(it.wrongs) ? it.wrongs : [];
      if (wrongs.length < 2) out.push(`${at} needs at least 2 wrong options (got ${wrongs.length})`);
      const seen = new Set<string>([right]);
      wrongs.forEach((w: any, j: number) => {
        if (!Array.isArray(w) || w.length !== 2 || !w[0] || !w[1]) {
          out.push(`${at}.wrongs[${j}] should be [spelling, why it is wrong]`);
          return;
        }
        const text = String(w[0]);
        if (!/^[a-z']+$/.test(text)) out.push(`${at}.wrongs[${j}] "${text}" should be lowercase letters`);
        if (seen.has(text)) out.push(`${at} lists "${text}" twice (or as its own answer)`);
        seen.add(text);
      });
      if (typeof it.why !== "string" || !it.why.trim()) {
        out.push(`${at} needs the rule to echo after a wrong answer`);
      }
      // one of the decoys must be a slip of THIS rule, not just a different word
      if (
        rule && right && !wrongs.some((w: any) => Array.isArray(w) && differByRule(rule, right, String(w[0])))
      ) {
        out.push(`${at} has no wrong option that actually breaks the "${rule}" rule`);
      }
    });
  }
  if (key === "homophones") {
    rows.forEach((it: any, i: number) => {
      const at = `homophones[${i}]`;
      const group = HOMOPHONE_SETS[String(it.set || "")];
      if (!group) out.push(`${at} set "${it.set}" is not one of ${Object.keys(HOMOPHONE_SETS).join(", ")}`);
      const sent = String(it.sentence || "");
      const gaps = (sent.match(/_{3,}/g) || []).length;
      if (gaps !== 1) out.push(`${at} sentence needs exactly one gap (___), found ${gaps}`);
      const answer = String(it.answer || "");
      if (group && !group.includes(answer)) {
        out.push(`${at} answer "${answer}" is not in the "${it.set}" set`);
      }
      // the word must not already appear, or the gap tells the child nothing
      if (answer && new RegExp(`\\b${escapeRe(answer)}\\b`, "i").test(sent)) {
        out.push(`${at} already shows "${answer}" outside the gap`);
      }
      const wrongs = Array.isArray(it.wrongs) ? it.wrongs : [];
      const offered = [answer];
      wrongs.forEach((w: any, j: number) => {
        if (!Array.isArray(w) || w.length !== 2 || !w[0] || !w[1]) {
          out.push(`${at}.wrongs[${j}] should be [word, why it is wrong here]`);
          return;
        }
        const text = String(w[0]);
        if (text === answer) out.push(`${at}.wrongs[${j}] is the answer`);
        if (group && !group.includes(text)) {
          out.push(`${at}.wrongs[${j}] "${text}" is not in the "${it.set}" set`);
        }
        offered.push(text);
      });
      // offering the whole set is what makes "exactly one is right" a real choice
      if (group && new Set(offered).size !== group.length) {
        out.push(`${at} should offer the whole "${it.set}" set: ${group.join(", ")}`);
      }
      if (typeof it.rule !== "string" || !it.rule.trim()) {
        out.push(`${at} needs the meaning rule to echo after a wrong answer`);
      }
    });
  }
  if (key === "proofread") {
    rows.forEach((it: any, i: number) => {
      const at = `proofread[${i}]`;
      const kind = String(it.kind || "");
      if (!PROOF_KINDS.includes(kind)) {
        out.push(`${at} kind "${kind}" is not one of ${PROOF_KINDS.join(", ")}`);
      }
      const sent = String(it.sentence || "");
      if (sent.trim().split(/\s+/).length < 4) out.push(`${at} should be a whole sentence`);
      const wrong = String(it.wrong || "");
      const right = String(it.right || "");
      const hits = wrong ? (sent.match(new RegExp(`\\b${escapeRe(wrong)}\\b`, "g")) || []).length : 0;
      if (hits !== 1) {
        out.push(`${at} the error "${wrong}" should appear exactly once in the sentence (found ${hits})`);
      }
      if (!right) out.push(`${at} needs the correction`);
      if (right && right === wrong) out.push(`${at} correction is the same as the error`);
      const wrongs = Array.isArray(it.wrongs) ? it.wrongs : [];
      if (wrongs.length < 2) out.push(`${at} needs at least 2 other corrections to choose from`);
      const seen = new Set<string>([right, wrong]);
      wrongs.forEach((w: any, j: number) => {
        if (!Array.isArray(w) || w.length !== 2 || !w[0] || !w[1]) {
          out.push(`${at}.wrongs[${j}] should be [correction, why it is still wrong]`);
          return;
        }
        const text = String(w[0]);
        if (seen.has(text)) out.push(`${at}.wrongs[${j}] repeats "${text}" (the answer or the error)`);
        seen.add(text);
      });
      if (typeof it.rule !== "string" || !it.rule.trim()) {
        out.push(`${at} needs the rule to echo after a wrong answer`);
      }
      // where the error is mechanical, prove the correction really fixes it
      if (kind === "capital" && right && wrong) {
        if (right.toLowerCase() !== wrong.toLowerCase()) {
          out.push(`${at} is a capital-letter error, so "${right}" should be "${wrong}" with a capital`);
        }
        if (!/^[A-Z]/.test(right)) out.push(`${at} correction "${right}" should start with a capital`);
      }
      if (kind === "apostrophe" && right && wrong) {
        if (right.includes("'") === wrong.includes("'")) {
          out.push(`${at} is an apostrophe error, so only one of the two spellings should carry one`);
        }
      }
      if (kind === "homophone" && right && wrong) {
        const pair = Object.keys(HOMOPHONE_SETS).find((k) =>
          HOMOPHONE_SETS[k].includes(right.toLowerCase()) &&
          HOMOPHONE_SETS[k].includes(wrong.toLowerCase())
        );
        if (!pair) out.push(`${at} "${wrong}" -> "${right}" is not a homophone pair the game knows`);
      }
    });
  }
  if (key === "numberWords") {
    if (rows.length !== 20) out.push("numberWords should have 20 entries");
    rows.forEach((w: any, i: number) => {
      if (!/^[a-z]+$/.test(String(w))) out.push(`numberWords[${i}] should be lowercase letters`);
    });
  }
  if (key === "countObjects") {
    if (rows.length < 20) out.push("countObjects should have at least 20 emoji");
  }
  if (key === "shapes") {
    const allowed = ["circle", "square", "triangle", "rectangle", "star", "heart"];
    rows.forEach((s: any, i: number) => {
      if (!allowed.includes(String(s.name))) {
        out.push(`shapes[${i}] "${s.name}" has no SVG in apps/shapes.html (allowed: ${allowed.join(", ")})`);
      }
    });
  }
  if (key === "animals" || key === "colors" || key === "firstWords") {
    rows.forEach((r: any, i: number) => {
      if (!r[0] || !r[1]) out.push(`${key}[${i}] should be [name, emoji/colour]`);
    });
  }
  return out;
}

/* ---------------- the whole-tree check ---------------- */

export type CheckOptions = {
  manifest: Manifest;
  bandKeys: string[];
  games: Record<string, unknown>;
  packs: PackInput[];
  shim: Record<string, unknown> | null;
  limits?: { packBytes: number; totalBytes: number };
};

/** Every rule from the brief, over an injected tree so a fixture can fail it. */
export function checkPacks(opts: CheckOptions): string[] {
  const { manifest, bandKeys, games, packs, shim } = opts;
  const limits = opts.limits || LIMITS;
  const errors: string[] = [];
  const byRel = new Map(packs.map((p) => [p.rel, p]));

  // --- manifest shape -----------------------------------------------
  if (!manifest || typeof manifest.bands !== "object") return ["content/manifest.json has no bands"];
  bandKeys.forEach((b) => {
    if (!manifest.bands[b]) errors.push(`manifest is missing the "${b}" band`);
  });
  Object.keys(manifest.bands).forEach((b) => {
    if (!bandKeys.includes(b)) {
      errors.push(`manifest band "${b}" is not an age band (${bandKeys.join(", ")})`);
    }
  });

  // graphemes accumulate: a later band never stops teaching what an earlier one did
  let prevG: string[] = [];
  bandKeys.filter((b) => manifest.bands[b]).forEach((b) => {
    const band = manifest.bands[b];
    if (!Array.isArray(band.graphemes) || !band.graphemes.length) {
      errors.push(`band "${b}" needs a non-empty graphemes list`);
    } else {
      band.graphemes.forEach((g) => {
        if (!/^[a-z]+$/.test(g)) errors.push(`band "${b}" grapheme "${g}" should be lowercase letters`);
      });
      if (new Set(band.graphemes).size !== band.graphemes.length) {
        errors.push(`band "${b}" lists a grapheme twice`);
      }
      prevG.forEach((g) => {
        if (!band.graphemes.includes(g)) {
          errors.push(`band "${b}" dropped the grapheme "${g}" taught earlier`);
        }
      });
      prevG = band.graphemes;
    }
    if (!Array.isArray(band.sightWords)) errors.push(`band "${b}" needs a sightWords list (may be empty)`);
    const areas = band.areas || {};
    if (!Object.keys(areas).length) errors.push(`band "${b}" serves no content areas`);
    Object.keys(areas).forEach((area) => {
      if (!AREA_KEYS[area]) {
        errors.push(`band "${b}" area "${area}" is not one of ${Object.keys(AREA_KEYS).join(", ")}`);
      }
    });
  });

  // --- every manifest entry exists, and every pack file is in the manifest ---
  // The inventory for the decodability check is every pattern any band teaches:
  // a word is judged on the spelling a reader sees, not on what could spell it.
  const inventory: string[] = [];
  bandKeys.forEach((b) => {
    const g = manifest.bands[b] && manifest.bands[b].graphemes;
    if (Array.isArray(g)) g.forEach((x: string) => inventory.push(x));
  });
  const listed = new Set<string>();
  bandKeys.filter((b) => manifest.bands[b]).forEach((b) => {
    const band = manifest.bands[b];
    const areas = band.areas || {};
    Object.keys(areas).forEach((area) => {
      const entry = areas[area];
      const want = `content/${b}/${area}.js`;
      if (entry.file !== want) {
        errors.push(`manifest ${b}/${area} file should be "${want}" (got "${entry.file}")`);
      }
      listed.add(entry.file);
      if (!Array.isArray(entry.games) || !entry.games.length) {
        errors.push(`manifest ${b}/${area} should list the game slugs it serves`);
      }
      (entry.games || []).forEach((slug: string) => {
        if (!games[slug]) {
          errors.push(`manifest ${b}/${area} serves "${slug}", which is not in plan-core GAMES`);
        }
      });

      const pack = byRel.get(entry.file);
      if (!pack) {
        errors.push(`manifest ${b}/${area} points at ${entry.file}, which does not exist`);
        return;
      }
      if (pack.error) {
        errors.push(`${entry.file} ${pack.error}`);
        return;
      }
      if (pack.band !== b || pack.area !== area) {
        errors.push(`${entry.file} registers "${pack.band}/${pack.area}" but sits at ${b}/${area}`);
      }
      if (pack.bytes > limits.packBytes) {
        errors.push(`${entry.file} is ${kb(pack.bytes)} (budget ${kb(limits.packBytes)} per pack)`);
      }
      checkPackData(entry.file, area, pack.data || {}, b, band, inventory, errors);
    });
  });
  packs.forEach((p) => {
    if (!listed.has(p.rel)) errors.push(`${p.rel} is not listed in content/manifest.json`);
  });

  // --- total precache of packs -------------------------------------
  const total = [...byRel.values()].reduce((n, p) => n + p.bytes, 0);
  if (total > limits.totalBytes) {
    errors.push(`content packs total ${kb(total)} (budget ${kb(limits.totalBytes)} for the whole set)`);
  }

  // --- the shim must be the found band's packs, nothing more ---------
  if (!shim) {
    errors.push("shared/data.js did not define Pop.data (run `deno task packs`)");
  } else {
    const merged: Record<string, unknown> = {};
    const found = manifest.bands.found || { areas: {} };
    Object.keys(found.areas || {}).forEach((area) => {
      const pack = byRel.get(found.areas[area].file);
      if (pack && pack.data) Object.assign(merged, pack.data);
    });
    if (stable(merged) !== stable(shim)) {
      errors.push(
        "shared/data.js is out of step with the found packs " +
          "(the Pop.data shim the existing games read) — run `deno task packs`",
      );
    }
  }
  return errors;
}

/** One pack's contents: keys allowed in its area, unique ids, decodable text. */
function checkPackData(
  rel: string,
  area: string,
  data: any,
  bandKey: string,
  band: BandEntry,
  inventory: string[],
  errors: string[],
) {
  const allowed = AREA_KEYS[area] || [];
  const keys = Object.keys(data);
  if (!keys.length) errors.push(`${rel} defines no content keys`);
  keys.forEach((key) => {
    if (!allowed.includes(key)) errors.push(`${rel} defines "${key}", which is not a ${area} key`);
  });
  keys.filter((k) => allowed.includes(k)).forEach((key) => {
    shapeErrors(key, data, bandKey).forEach((e) => errors.push(`${rel}: ${e}`));
    const ids = idsOf(key, data);
    const seen = new Set<string>();
    ids.forEach((id) => {
      if (!id) return;
      if (seen.has(id)) errors.push(`${rel}: duplicate id "${id}" in ${key}`);
      seen.add(id);
    });
    const sight = new Set(band.sightWords || []);
    textOf(key, data).forEach((text) => {
      String(text).split(/\s+/).forEach((token) => {
        const word = token.toLowerCase().replace(/[^a-z']/g, "");
        if (!word || sight.has(word)) return;
        word.split("'").forEach((part) => {
          if (part && !decodable(part, band.graphemes || [], inventory)) {
            errors.push(
              `${rel}: "${part}" (in ${key}: "${text}") uses a grapheme ${
                band.sightWords ? "beyond" : "outside"
              } this band's list and isn't a sight word`,
            );
          }
        });
      });
    });
  });
}

function kb(n: number): string {
  return (n / 1024).toFixed(1) + " KB";
}

/** Escape a literal string for use inside a RegExp. */
function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** JSON with sorted object keys, so two trees compare regardless of key order. */
export function stable(value: unknown): string {
  const walk = (v: any): any => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      const out: Record<string, any> = {};
      Object.keys(v).sort().forEach((k) => (out[k] = walk(v[k])));
      return out;
    }
    return v;
  };
  return JSON.stringify(walk(value));
}

/* ---------------- the shim generator ---------------- */

/** shared/data.js: the merged `found` packs, inlined so Pop.data still answers
    synchronously for the games that read it at startup. */
export function shimSource(manifest: Manifest, packs: PackInput[]): string {
  const byRel = new Map(packs.map((p) => [p.rel, p]));
  const found = manifest.bands.found || { areas: {} };
  const data: Record<string, unknown> = {};
  const areas = Object.keys(found.areas || {});
  areas.forEach((area) => {
    const pack = byRel.get(found.areas[area].file);
    if (pack && pack.data) Object.assign(data, pack.data);
  });
  return [
    "/* ===========================================================",
    "   Pop Learning — bundled content (GENERATED — do not edit by hand)",
    "   Merged from content/found/*.js so Pop.data still answers",
    "   synchronously for the games that read it at startup. Edit the",
    "   packs, then run `deno task packs` (writes this file) and",
    "   `deno task stamp` (busts the offline cache).",
    "   =========================================================== */",
    "(function (global) {",
    '  "use strict";',
    "  global.Pop = global.Pop || {};",
    "  global.Pop.data = " + JSON.stringify(data, null, 2).replace(/\n/g, "\n  ") + ";",
    "})(window);",
    "",
  ].join("\n");
}

/** Merge every pack the manifest names, `found` first — used by tests. */
export function loadAll(manifest: Manifest): PackInput[] {
  return manifestFiles(manifest).map(loadPack);
}

/** Every .js pack file actually on disk under content/, manifest or not. */
export function diskPackFiles(): string[] {
  const out: string[] = [];
  const root = path.join(ROOT, "content");
  for (const band of fs.readdirSync(root).sort()) {
    const dir = path.join(root, band);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const f of fs.readdirSync(dir).sort()) {
      if (f.endsWith(".js")) out.push(`content/${band}/${f}`);
    }
  }
  return out;
}

/** Run shared/content.js in a bare sandbox and hand back PopContent, so the
    validator can check the loader's area map against AREA_KEYS. */
export function loadLoader(): any | null {
  const src = fs.readFileSync(path.join(ROOT, "shared/content.js"), "utf8");
  const win: any = {};
  const doc = {
    currentScript: null,
    getElementsByTagName: () => [],
    createElement: () => ({}),
    head: { appendChild: () => {} },
  };
  try {
    new Function("window", "document", "setTimeout", "clearTimeout", src)(win, doc, () => 0, () => {});
  } catch (_e) {
    return null;
  }
  return win.PopContent || null;
}

/* ---------------- CLI: deno task packs [--check] ---------------- */
if (import.meta.main) {
  const manifest = readManifest();
  const packs = loadAll(manifest);
  const broken = packs.filter((p) => p.error);
  if (broken.length) {
    broken.forEach((p) => console.error(`✗ ${p.rel}: ${p.error}`));
    Deno.exit(1);
  }
  const next = shimSource(manifest, packs);
  const target = path.join(ROOT, "shared/data.js");
  const had = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
  const bytes = packs.reduce((n, p) => n + p.bytes, 0);
  if (Deno.args.includes("--check")) {
    const same = had.length && stable(parseShim(had)) === stable(parseShim(next));
    console.log(
      same
        ? `= shared/data.js already matches the found packs (${packs.length} packs, ${kb(bytes)} of content)`
        : "✗ shared/data.js is out of step with content/found/*.js — run `deno task packs`",
    );
    Deno.exit(same ? 0 : 1);
  }
  fs.writeFileSync(target, next);
  console.log(`✓ packs: shared/data.js rebuilt from ${packs.length} packs (${kb(bytes)} of content)`);
}

/** Pop.data out of a data.js source, for the --check comparison. */
export function parseShim(src: string): Record<string, unknown> | null {
  const win: any = {};
  new Function("window", src)(win);
  return (win.Pop && win.Pop.data) || null;
}
