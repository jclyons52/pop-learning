// Content authoring CLI: add one new item to a band's content pack, wired into
// every place `deno task validate` checks, in one command.
//
//   deno task new-item --band y34 --game story-pop --slug the-lighthouse
//   deno task new-story --band y34 --slug the-lighthouse --title "The Lighthouse"
//
// What it does, in order:
//   1. resolves the item kind from the game (story-pop -> a passage in a band
//      that serves passages, a mini story in the phonics bands);
//   2. creates content/<band>/<area>.js from a skeleton if that pack does not
//      exist yet, and writes the content/manifest.json entry + the
//      service-worker PRECACHE line for it;
//   3. appends a correctly shaped placeholder item — every rule in
//      scripts/packs.ts satisfied, the words still to be written;
//   4. re-validates the whole tree in-process, and reverts every file it
//      touched if anything fails, so the tool can never leave the repo broken;
//   5. re-stamps the offline-cache hash (a precached file changed).
//
// The item is deliberately placeholder text: it passes validation so the pack
// stays loadable, and it reads like a first draft so nobody ships it by mistake.
import fs from "node:fs";
import path from "node:path";
import { computeAssetsHash, ROOT } from "./lib.ts";
import {
  BAND_KEYS,
  checkPacks,
  diskPackFiles,
  idsOf,
  loadPack,
  type Manifest,
  readManifest,
  shimSource,
} from "./packs.ts";
import "../shared/plan-core.js"; // sets globalThis.PopPlanCore

const C = (globalThis as any).PopPlanCore;
const MANIFEST = "content/manifest.json";

/** item kinds this CLI can scaffold: a single row that is valid on its own. */
const KIND_AREA: Record<string, string> = {
  passages: "reading",
  stories: "reading",
  sentences: "reading",
  sightSets: "reading",
  animals: "words",
  colors: "words",
  firstWords: "words",
};

/** The kind a game's newest content usually is. */
const GAME_KINDS: Record<string, string> = {
  "story-pop": "passages",
  "sight-words": "sightSets",
  "speed-words": "sightSets",
  "sentence-pop": "sentences",
  "animal-pop": "animals",
  "color-pop": "colors",
  "where-is-it": "firstWords",
};

/** Bands whose Story Pop serves real comprehension passages. */
const PASSAGE_BANDS = ["y34", "y56"];

const USAGE = `deno task new-item --band <band> --game <game> --slug <slug> [options]

  --band    pre | found | y12 | y34 | y56              (required)
  --game    a game slug from plan-core GAMES           (required)
  --slug    the new item's name, lowercase-hyphenated  (required)
  --title   display title                (default: the slug, in Title Case)
  --year    school year, ${
  ["3", "4", "5", "6"].join("/")
}           (passages; default: the band's first year)
  --genre   narrative | information | persuasive  (passages; default narrative)
  --word    the word for a vocabulary/sight-word item (default: a placeholder)
  --kind    force the item kind instead of deriving it from the game

Scaffoldable kinds: ${Object.keys(KIND_AREA).join(", ")}.
Word-level phonics rows (cvc, digraphs, blends, vowelTeams, magicE) and spelling
items need real content — a word, a pattern, a sound, decoy spellings — so they
are edited by hand in content/<band>/<area>.js, then checked with deno task validate.`;

type Args = Record<string, string>;

/** The only flags that take no value; every other flag needs one. */
const BOOLEAN_FLAGS = new Set(["help", "h"]);

/** `missing` names the flags that were given no value (a flag followed by
    another --flag, or by nothing) — the caller fails with usage rather than
    letting the literal "true" through as a slug. */
export function parseArgs(argv: string[]): { args: Args; missing: string[] } {
  const args: Args = {};
  const missing: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const eq = a.indexOf("=");
    if (eq > 0) {
      const name = a.slice(2, eq);
      const value = a.slice(eq + 1);
      if (value === "") missing.push(name);
      else args[name] = value;
      continue;
    }
    const name = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) {
      if (BOOLEAN_FLAGS.has(name)) args[name] = "true";
      else missing.push(name);
    } else {
      args[name] = next;
      i++;
    }
  }
  return { args, missing };
}

function fail(msg: string): never {
  console.error("✗ new-item: " + msg + "\n");
  Deno.exit(1);
}

function titleCase(slug: string): string {
  return slug.split("-").filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
}

/** The placeholder passage: two literal questions, one inference, one main
    idea, each quoting the text that proves it. 170 words, so it clears the
    150-350 window. Rewrite the whole thing — the shape is what is being
    scaffolded, not the story. */
function passageTemplate(opts: { slug: string; title: string; year: number; genre: string }) {
  const text = [
    "The little boat came back to the harbour just as the sun went down. Every evening the same thing happened, and every evening the people on the hill stopped to watch it. The boat was small and slow, and its paint had worn away in three places.",
    "Out past the point, the water was dark and the wind was cold. The boat turned in a wide circle and then came home, because the person steering it could see the beam on the headland. The beam went round and round and never stopped, and the boat followed it in.",
    "When the boat was tied up, the person on board climbed out and stretched. A boy on the hill asked why the boat always came back at the same time. The answer was simple: the beam turned once every minute, and the boat could not be lost as long as it kept the light in sight.",
  ];
  return {
    slug: opts.slug,
    year: opts.year,
    genre: opts.genre,
    title: opts.title,
    text,
    gloss: [
      ["harbour", "a safe place where boats are tied up"],
      ["beam", "a line of light that turns and shines"],
    ],
    questions: [
      {
        type: "literal",
        q: "Where did the little boat come back to?",
        options: ["The harbour", "The open sea", "A river mouth", "The beach"],
        answer: 0,
        because: "The passage says the boat came back to the harbour as the sun went down.",
        sentence: "The little boat came back to the harbour just as the sun went down.",
      },
      {
        type: "literal",
        q: "What could the person on the boat see?",
        options: ["The beam on the headland", "Another boat", "The boy on the hill", "The beach"],
        answer: 0,
        because: "It says the person steering the boat could see the beam on the headland.",
        sentence: "the person steering it could see the beam on the headland",
      },
      {
        type: "inference",
        q: "Why did the boat always come home safely?",
        options: [
          "The beam showed the way in",
          "The water was always calm",
          "Someone on the hill called out",
          "The boat was too small to get lost",
        ],
        answer: 0,
        because: "The last paragraph explains the light kept the boat from being lost.",
        sentence: "the boat could not be lost as long as it kept the light in sight",
      },
      {
        type: "mainIdea",
        q: "What is this passage mostly about?",
        options: [
          "A boat that comes home by following a light",
          "A boy who wants to sail a boat",
          "How to paint a small boat",
          "Why the wind is cold at night",
        ],
        answer: 0,
        because: "Every paragraph is about the boat following the beam back to the harbour.",
        sentence: "The beam went round and round and never stopped, and the boat followed it in.",
      },
    ],
  };
}

/** Placeholder item for a kind. Simple decodable words throughout, so the item
    passes a young band's grapheme list as well as an older band's. */
export function scaffoldItem(
  kind: string,
  opts: { slug: string; title: string; year: number; genre: string; word?: string },
) {
  const word = opts.word || "";
  switch (kind) {
    case "passages":
      return passageTemplate(opts);
    case "stories":
      return {
        lines: [
          "A cat sat on a mat.",
          "A dog ran to a hut.",
          "A man fed a cat.",
        ],
        q: "Who sat on the mat?",
        options: ["the cat", "the dog", "the man"],
        answer: 0,
      };
    case "sentences":
      return "A cat sat on a mat.";
    case "sightSets":
      return [[word || "mat", "A cat sat on a mat."]];
    case "animals":
    case "firstWords":
      return [word || "todo", "🫥"];
    case "colors":
      return [word || "todo", "#cccccc"];
    default:
      return fail(`no scaffold for kind "${kind}"`);
  }
}

/** Kinds whose placeholder identity comes from `--word`, so a clash has an
    easy fix (pick another word) instead of "the scaffold text is fixed". */
const WORD_KINDS = new Set(["sightSets", "animals", "colors", "firstWords"]);

/** A pack file that does not exist yet: same shape as a hand-written one. */
function packSkeleton(band: string, area: string, key: string, item: unknown): string {
  return `/* Pop Learning content pack — ${band} / ${area}.
   Data only: shared/content.js loads this file on demand and merges the keys.
   Started by \`deno task new-item\` — replace the placeholder item. */
(function (global) {
  "use strict";
  var r = global.PopContentPacks || (global.PopContentPacks = {});
  r["${band}/${area}"] = {
${indent(`${key}: ${itemSource([item])},`, 4)}
  };
})(window);
`;
}

function indent(text: string, spaces: number): string {
  const pad = " ".repeat(spaces);
  return text.split("\n").map((l) => (l ? pad + l : l)).join("\n");
}

/** JS source for an item: JSON is valid JS, but the packs are hand-written with
    bare keys, so quote only what has to be quoted. */
export function itemSource(item: unknown): string {
  return JSON.stringify(item, null, 2).replace(/^(\s*)"([A-Za-z_$][\w$]*)":/gm, "$1$2:");
}

/** Append one item to a top-level key array in an existing pack file. The packs
    are formatted (deno fmt) so a top-level key closes at four spaces; nested
    arrays are deeper, so the first four-space `],` is this key's end. */
export function insertItem(src: string, key: string, item: unknown): string {
  const lines = src.split("\n");
  const open = lines.findIndex((l) => new RegExp(`^\\s{4}${key}: \\[$`).test(l));
  const body = indent(itemSource(item) + ",", 6);
  if (open >= 0) {
    lines.splice(open + 1, 0, body);
    return lines.join("\n");
  }
  // key missing from the pack: add it as a new block before the object closes
  const close = lines.findIndex((l) => /^\s{2}\};$/.test(l));
  if (close < 0) throw new Error("could not find the object's closing brace in the pack file");
  const block = [`    ${key}: [`, body, "    ],"];
  lines.splice(close, 0, ...block);
  return lines.join("\n");
}

/** Add `slug` to the pack's `games` list, or add the whole area entry. */
function wireManifest(manifest: Manifest, band: string, area: string, file: string, game: string): boolean {
  const bandEntry = manifest.bands[band];
  if (!bandEntry) throw new Error(`content/manifest.json has no "${band}" band to add an area to`);
  bandEntry.areas = bandEntry.areas || {};
  const entry = bandEntry.areas[area];
  if (!entry) {
    bandEntry.areas[area] = { file, games: [game] };
    return true;
  }
  if (!entry.games.includes(game)) {
    entry.games.push(game);
    return true;
  }
  return false;
}

/** Insert a PRECACHE line after the last existing content/ line. */
function wirePrecache(src: string, rel: string): string {
  if (src.includes(`"${rel}"`)) return src;
  const lines = src.split("\n");
  let at = -1;
  lines.forEach((l, i) => {
    if (/^\s*"content\/[^"]+\.js",$/.test(l)) at = i;
  });
  if (at < 0) throw new Error("could not find the content/ lines in service-worker.js PRECACHE");
  lines.splice(at + 1, 0, `  "${rel}",`);
  return lines.join("\n");
}

/** Write ASSETS_HASH into service-worker.js. */
function stamp(): string {
  const p = path.join(ROOT, "service-worker.js");
  const src = fs.readFileSync(p, "utf8");
  const hash = computeAssetsHash();
  if (!/var ASSETS_HASH = "[0-9a-f]*";/.test(src)) throw new Error("no ASSETS_HASH in service-worker.js");
  fs.writeFileSync(p, src.replace(/var ASSETS_HASH = "[0-9a-f]*";/, `var ASSETS_HASH = "${hash}";`));
  return hash;
}

function loadShim(): Record<string, unknown> | null {
  const p = path.join(ROOT, "shared/data.js");
  const win: any = {};
  new Function("window", fs.readFileSync(p, "utf8"))(win);
  return (win.Pop && win.Pop.data) || null;
}

/** Undo a run: write back every file that existed before it, and delete the
    files it created. A snapshot of null means the path did not exist — writing
    "" over it would leave a 0-byte pack file behind. */
export function rollback(before: Map<string, string | null>): void {
  before.forEach((text, p) => {
    if (text === null) {
      try {
        fs.unlinkSync(p);
      } catch (_e) {
        // already gone — nothing to undo
      }
    } else {
      fs.writeFileSync(p, text);
    }
  });
}

/** Format the files this run touched. Formatting is a repo rule (deno task
    fmt:check), so a scaffold that isn't formatted is not finished. */
async function fmt(files: string[]) {
  const cmd = new Deno.Command(Deno.execPath(), {
    args: ["fmt", ...files.map((f) => path.relative(ROOT, f))],
    cwd: ROOT,
    stdout: "piped",
    stderr: "piped",
  });
  const { code, stderr } = await cmd.output();
  if (code !== 0) throw new Error("deno fmt failed: " + new TextDecoder().decode(stderr).trim());
}

async function main() {
  const { args, missing } = parseArgs(Deno.args);
  if (missing.length) {
    const flags = missing.map((f) => "--" + f);
    fail(
      `${flags.join(", ")} ${
        flags.length === 1 ? "needs" : "need"
      } a value — a flag followed by another --flag (or by nothing) has no value\n\n` + USAGE,
    );
  }
  if (args.help || args.h) {
    console.log(USAGE);
    return;
  }
  const band = args.band || "";
  const game = args.game || "";
  const slug = args.slug || "";

  if (!band || !game || !slug) fail("--band, --game and --slug are all required.\n\n" + USAGE);
  if (!BAND_KEYS.includes(band)) {
    fail(`"${band}" is not an age band (${BAND_KEYS.join(", ")})`);
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    fail(`--slug "${slug}" should be lowercase words joined by hyphens, e.g. the-lighthouse`);
  }
  if (!C.GAMES[game]) {
    fail(`"${game}" is not a game in plan-core GAMES (${Object.keys(C.GAMES).join(", ")})`);
  }
  const inBand = ["reading", "numbers"].some((track) =>
    (C.trackStages(band, track) as Array<{ games: string[] }>).some((s) => s.games.includes(game))
  );
  if (!inBand) {
    fail(
      `${game} is not in any ${band} stage, so a pack item serving it could never be played ` +
        `(see BANDS in shared/plan-core.js)`,
    );
  }

  const kind = args.kind || GAME_KINDS[game] || "";
  if (!kind || !KIND_AREA[kind]) {
    fail(
      `${game} has no scaffoldable item kind (scaffoldable: ${Object.keys(KIND_AREA).join(", ")}).\n\n` +
        USAGE,
    );
  }
  // story-pop serves real passages only where manifest.json allows school years
  let resolved = kind;
  if (resolved === "passages" && !PASSAGE_BANDS.includes(band)) {
    resolved = "stories";
  }
  const area = KIND_AREA[resolved];
  const rel = `content/${band}/${area}.js`;

  const yearFlag = args.year ? Number(args.year) : null;
  const year = yearFlag != null ? yearFlag : (resolved === "passages" ? (band === "y34" ? 3 : 5) : 0);
  const genre = args.genre || "narrative";
  const item = scaffoldItem(resolved, {
    slug,
    title: args.title || titleCase(slug),
    year,
    genre,
    word: args.word,
  });

  const manifest = readManifest();
  const packPath = path.join(ROOT, rel);
  const packExists = fs.existsSync(packPath);
  /** how many rows the item's key must hold after the write (a guard against
      inserting into a pack whose layout the CLI did not understand) */
  let expectRows = -1;
  const before = new Map<string, string | null>();

  const read = (p: string) => fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
  /** Snapshot a path before its first write: null means it did not exist. */
  const keep = (p: string) => {
    if (!before.has(p)) before.set(p, fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null);
  };
  const touched: string[] = [];
  const write = (p: string, text: string) => {
    keep(p);
    fs.writeFileSync(p, text);
    if (!touched.includes(p)) touched.push(p);
  };

  try {
    if (!packExists) {
      wireManifest(manifest, band, area, rel, game);
      write(path.join(ROOT, MANIFEST), JSON.stringify(manifest, null, 2) + "\n");
      write(packPath, packSkeleton(band, area, resolved, item));
      write(
        path.join(ROOT, "service-worker.js"),
        wirePrecache(read(path.join(ROOT, "service-worker.js")), rel),
      );
    } else {
      const pack = loadPack(rel);
      if (pack.error) throw new Error(`${rel} ${pack.error}`);
      const data = (pack.data || {}) as Record<string, unknown>;
      const rows = Array.isArray(data[resolved]) ? (data[resolved] as unknown[]) : [];
      // the placeholder's identity is derived from its content (the story's
      // first line, the sentence, the word), so a second scaffold in one pack
      // would be a duplicate id — say so before writing rather than failing
      // validation after the fact
      const taken = new Set(idsOf(resolved, data));
      const clash = idsOf(resolved, { [resolved]: [item] }).find((id) => id && taken.has(id));
      if (clash) {
        throw new Error(
          resolved === "passages"
            ? `${rel} already has a passage with the slug "${clash}"`
            : WORD_KINDS.has(resolved)
            ? `${rel} already has a ${resolved} item whose id is "${clash}" — pick a different --word`
            : `${rel} already has a ${resolved} item whose id is "${clash}" — the placeholder text is ` +
              `fixed, so a pack holds one unwritten ${resolved} placeholder at a time. Finish that ` +
              `item first, or add the next one by hand.`,
        );
      }
      write(packPath, insertItem(read(packPath), resolved, item));
      expectRows = rows.length + 1;
      if (wireManifest(manifest, band, area, rel, game)) {
        write(path.join(ROOT, MANIFEST), JSON.stringify(manifest, null, 2) + "\n");
      }
    }

    if (band === "found") {
      // shared/data.js is the synchronous shim of the found packs
      const packs = diskPackFiles().map(loadPack);
      write(path.join(ROOT, "shared/data.js"), shimSource(readManifest(), packs));
    }

    // everything this run touched gets formatted, the generated shim included —
    // `deno task packs` formats data.js too, and fmt:check compares against it
    await fmt(touched.filter((f) => f.endsWith(".js") || f.endsWith(".json")));

    // prove the item really landed, then prove it over the whole tree
    if (packExists) {
      const after = loadPack(rel);
      const rows = Array.isArray((after.data as any)?.[resolved])
        ? ((after.data as any)[resolved] as unknown[]).length
        : -1;
      if (rows !== expectRows) {
        throw new Error(
          `${rel} now holds ${rows} ${resolved} rows, expected ${expectRows} — the pack's layout is not ` +
            `what this tool expects (add the item by hand)`,
        );
      }
    }
    const packs = diskPackFiles().map(loadPack);
    const errors = checkPacks({
      manifest: readManifest(),
      bandKeys: BAND_KEYS,
      games: C.GAMES,
      packs,
      shim: loadShim(),
    });
    if (errors.length) {
      throw new Error("the new item does not validate:\n  • " + errors.join("\n  • "));
    }
  } catch (e) {
    // leave the repo exactly as it was found
    rollback(before);
    fail((e as Error).message + "\n\n(every file was restored — nothing was changed)");
  }

  // a precached file changed, so the offline cache has to bust
  const previous = fs.readFileSync(path.join(ROOT, "service-worker.js"), "utf8").match(
    /var ASSETS_HASH = "([0-9a-f]*)"/,
  )?.[1];
  keep(path.join(ROOT, "service-worker.js"));
  const hash = stamp();

  console.log(
    `✓ ${rel}: added a ${resolved} item${packExists ? "" : " (new pack, wired into the manifest)"}`,
  );
  console.log(`  slug:   ${slug}`);
  if (resolved === "passages") console.log(`  title:  ${itemTitle(item)} (year ${year}, ${genre})`);
  console.log(`  games:  ${game} (${band})`);
  console.log(`  files:  ${touched.map((f) => path.relative(ROOT, f)).join(", ")}`);
  console.log(`  cache:  ASSETS_HASH ${previous} -> ${hash}`);
  console.log("\n  next:  write the real text into that item, then `deno task all`");
}

function itemTitle(item: unknown): string {
  const t = (item as { title?: string }).title;
  return t ? `"${t}"` : "(untitled)";
}

if (import.meta.main) await main();
