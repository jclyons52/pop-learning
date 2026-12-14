// Content + contract validator. Catches the regressions unit tests can't:
// malformed game data, a band pack that breaks its area's contract, a game
// missing from the plan or the offline cache, and a stale service-worker hash
// (the stale-cache bug). Exits non-zero on failure.
// Run: deno task validate
import fs from "node:fs";
import path from "node:path";
import "../shared/plan-core.js"; // sets globalThis.PopPlanCore
import {
  appSlugs,
  computeAssetsHash,
  htmlPages,
  hubSets,
  loadData,
  parsePrecache,
  readAssetsHash,
  ROOT,
  scriptSrcs,
} from "./lib.ts";
import { contractErrors } from "./contract.ts";
import { curriculumFor } from "./curriculum.ts";
import {
  AREA_KEYS,
  BAND_KEYS,
  checkPacks,
  diskPackFiles,
  LIMITS,
  loadLoader,
  loadPack,
  readManifest,
} from "./packs.ts";

const C = globalThis.PopPlanCore;
const errors: string[] = [];
const ok = (cond, msg) => {
  if (!cond) errors.push(msg);
};

/* ---------------- bundled content (the Pop.data shim) ---------------- */
const data = loadData();

ok(Array.isArray(data.letters) && data.letters.length === 26, "letters should have 26 entries");
data.letters.forEach((l, i) => {
  ok(/^[A-Z]$/.test(l[0]), `letters[${i}] first field should be one A–Z letter`);
  ok(l[1] && l[2], `letters[${i}] needs a word and an emoji`);
});

const cvcSeen = new Set();
data.cvc.forEach((w, i) => {
  ok(/^[a-z]{3}$/.test(w[0]), `cvc[${i}] "${w[0]}" should be 3 lowercase letters`);
  ok(!!w[1], `cvc[${i}] "${w[0]}" needs an emoji`);
  ok(!cvcSeen.has(w[0]), `cvc has a duplicate: "${w[0]}"`);
  cvcSeen.add(w[0]);
});

[["digraphs", 4], ["blends", 4], ["vowelTeams", 3]].forEach(([key, len]) => {
  data[key].forEach((row, i) => {
    ok(row.length >= (len as number), `${key}[${i}] is malformed`);
    ok(/^[a-z]+$/.test(row[0]), `${key}[${i}] pattern "${row[0]}" should be lowercase letters`);
    ok(!!row[1] && !!row[2], `${key}[${i}] needs a word and an emoji`);
  });
});
// digraphs and blends carry a spoken-sound respelling in slot 3
[["digraphs"], ["blends"]].forEach(([key]) => {
  data[key].forEach((row, i) => ok(!!row[3], `${key}[${i}] "${row[0]}" needs a spoken sound`));
});

data.magicE.forEach((row, i) => {
  ok(row[1] === row[0] + "e", `magicE[${i}] "${row[1]}" should be "${row[0]}" + e`);
  ok(!!row[2], `magicE[${i}] needs an emoji`);
});

ok(
  data.phonicsCheck.some((w) => w.real) && data.phonicsCheck.some((w) => !w.real),
  "phonicsCheck needs both real and made-up words",
);

ok(Array.isArray(data.numberWords) && data.numberWords.length === 20, "numberWords should have 20 entries");
ok(data.countObjects.length >= 20, "countObjects should have at least 20 emoji");
data.sightSets.forEach((set, s) =>
  set.forEach((pair, i) => {
    ok(pair.length === 2 && pair[0] && pair[1], `sightSets[${s}][${i}] should be [word, sentence]`);
  })
);

/* ---------------- content packs: manifest, packs, graphemes, budget ------ */
const manifest = readManifest();
const packs = diskPackFiles().map(loadPack);
checkPacks({ manifest, bandKeys: BAND_KEYS, games: C.GAMES, packs, shim: data })
  .forEach((e) => errors.push(e));

/* the loader's own area map must agree with the validator's */
const loader = loadLoader();
if (!loader) {
  errors.push("shared/content.js did not define PopContent (does it still parse?)");
} else {
  ["load", "loadBand", "bundled", "currentBand"].forEach((fn) => {
    ok(typeof loader[fn] === "function", `PopContent.${fn} is missing from shared/content.js`);
  });
  Object.keys(AREA_KEYS).forEach((area) => {
    const mine = [...(loader.PACK_KEYS?.[area] || [])].sort().join(",");
    const theirs = [...AREA_KEYS[area]].sort().join(",");
    ok(mine === theirs, `PopContent.PACK_KEYS.${area} disagrees with AREA_KEYS in scripts/packs.ts`);
  });
  ok(
    BAND_KEYS.join(",") === C.BAND_KEYS.join(","),
    `scripts/packs.ts BAND_KEYS (${BAND_KEYS.join(", ")}) must mirror plan-core's BAND_KEYS (${
      C.BAND_KEYS.join(", ")
    })`,
  );
  ok(
    loader.BANDS.join(",") === C.BAND_KEYS.join(","),
    `PopContent.BANDS in shared/content.js (${
      loader.BANDS.join(", ")
    }) disagrees with plan-core's BAND_KEYS (${C.BAND_KEYS.join(", ")})`,
  );
}

/* ---------------- contract: every game in all five places ---------------- */
// A game is real when it has a page, a GAMES entry, a stage in a band, a tile on
// the home screen and a line in the offline cache — and when nothing else
// advertises a game that no band plays. Per-item messages: the failing slug is
// in the message, so a content author knows exactly what to fix.
const slugsInPlan = Object.keys(C.GAMES);
const precache = parsePrecache();
const hubs = hubSets();
if (!hubs.length || hubs.every((h) => !h.slugs.length)) {
  errors.push("index.html has no hub categories (no HUB_* set with apps/<slug>.html tiles was found)");
}
contractErrors({
  games: C.GAMES,
  skills: C.SKILLS || null,
  bands: C.BANDS,
  bandKeys: C.BAND_KEYS,
  appsOnDisk: appSlugs(),
  hubs,
  precache,
}).forEach((e) => errors.push(e));

[
  "index.html",
  "parent.html",
  "placement.html",
  "curriculum.html",
  "manifest.webmanifest",
  "shared/pop.css",
  "shared/profile-core.js",
  "shared/pop.js",
  "shared/qrcode.js",
  "shared/share.js",
  "shared/data.js",
  "shared/content.js",
  "shared/plan-core.js",
  "shared/placement.js",
  "shared/plan.js",
  "content/manifest.json",
]
  .forEach((f) => ok(precache.includes(f), `${f} is not in the service-worker PRECACHE`));

/* every pack is precached (offline-first) but only executed per band */
packs.forEach((p) => {
  ok(precache.includes(p.rel), `${p.rel} is not in the service-worker PRECACHE`);
});
precache
  .filter((f) => f.startsWith("content/") && f.endsWith(".js"))
  .forEach((f) => ok(packs.some((p) => p.rel === f), `${f} is precached but not a manifest pack`));

/* ---------------- passages: registered in the plan, and unique by slug ------- */
// A passage pack is only worth having if the daily plan can send a reader to the
// game that serves it, so the serving slug must appear in that band's reading
// stages (plan-core). Slugs are also unique across the tree: they are how a
// passage is named in the brief, the comment table and its own progress notes.
const passageSlugs = new Set<string>();
packs.forEach((p) => {
  const passages = (p.data as any)?.passages;
  if (!Array.isArray(passages) || !passages.length) return;
  passages.forEach((item: any) => {
    const slug = String(item?.slug || "");
    if (!slug) return;
    ok(!passageSlugs.has(slug), `passage slug "${slug}" is used by more than one pack`);
    passageSlugs.add(slug);
  });
  const served = (manifest.bands[p.band]?.areas?.[p.area]?.games || []) as string[];
  const stages = C.trackStages(p.band, "reading") as Array<{ games: string[] }>;
  ok(
    served.some((slug) => stages.some((stage) => stage.games.includes(slug))),
    `${p.rel} serves passages, but none of its games (${
      served.join(", ")
    }) are in the ${p.band} reading stages`,
  );
});

C.READING.concat(C.NUMBERS).forEach((stage) =>
  stage.games.forEach((slug) => {
    ok(C.GAMES[slug], `stage "${stage.name}" lists unknown game "${slug}"`);
  })
);

/* ---------------- script load order: pop.js needs profile-core.js first ------- */
// Every page that loads shared/pop.js must load shared/profile-core.js before it,
// or Pop.profile never exists and nothing records under the selected child.
[...htmlPages(), "server.tsx"].forEach((rel) => {
  const srcs = scriptSrcs(rel);
  const core = srcs.findIndex((s) => s.endsWith("shared/profile-core.js"));
  const pop = srcs.findIndex((s) => s.endsWith("shared/pop.js"));
  if (pop < 0) return;
  ok(core >= 0 && core < pop, `${rel} loads shared/pop.js without shared/profile-core.js before it`);
});

/* ---------------- plan-core stays pure: no DOM, no storage, no clock ------- */
// Every function takes the state it needs, which is why the plan engine is unit
// testable. A `Date.now()` in here would also break per-day determinism.
const coreSrc = fs.readFileSync(new URL("../shared/plan-core.js", import.meta.url), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "") // comments mention these words on purpose
  .replace(/\/\/.*$/gm, "");
["Date.now", "new Date()", "localStorage", "sessionStorage", "document", "window"].forEach((banned) => {
  ok(!coreSrc.includes(banned), `shared/plan-core.js must stay pure but uses "${banned}"`);
});

/* ---------------- the level screener stays pure too ---------------- */
// Same contract as plan-core: the placement walk is the answer history and
// nothing else, so the same responses always give the same level, on any device.
const placeSrc = fs.readFileSync(new URL("../shared/placement.js", import.meta.url), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\/\/.*$/gm, "");
["Date.now", "new Date()", "localStorage", "sessionStorage", "document", "window"].forEach((banned) => {
  ok(!placeSrc.includes(banned), `shared/placement.js must stay pure but uses "${banned}"`);
});

/* ---------------- the curriculum map cannot drift from the plan ---------------- */
// curriculum.html is generated from plan-core, so a stale page means it is
// telling a parent something the app no longer does. Rendering it here and
// comparing bytes makes a plan edit and a curriculum edit one commit.
{
  const curriculumPath = path.join(ROOT, "curriculum.html");
  if (!fs.existsSync(curriculumPath)) {
    errors.push("curriculum.html is missing — run `deno task curriculum`");
  } else if (fs.readFileSync(curriculumPath, "utf8") !== curriculumFor()) {
    errors.push(
      "curriculum.html is out of date (a band, stage, game or skill line changed) — " +
        "run `deno task curriculum`",
    );
  }
  // and every game a band plays has to be on the page for that band
  const html = fs.existsSync(curriculumPath) ? fs.readFileSync(curriculumPath, "utf8") : "";
  C.BAND_KEYS.forEach((band) => {
    const section = html.split(`id="band-${band}"`)[1] || "";
    const mine = section.split('id="band-')[0];
    ["reading", "numbers"].forEach((track) => {
      (C.trackStages(band, track) as Array<{ name: string; games: string[] }>).forEach((stage) => {
        stage.games.forEach((slug) => {
          ok(
            mine.includes(`apps/${slug}.html`),
            `curriculum.html does not list "${slug}" under the ${band} band stage "${stage.name}"`,
          );
        });
      });
    });
  });
}

/* ---------------- service-worker hash guard (kills the stale-cache bug) ---------------- */
const stamped = readAssetsHash();
const actual = computeAssetsHash();
ok(
  stamped === actual,
  `service-worker ASSETS_HASH is stale (have "${stamped}", assets hash to "${actual}"). ` +
    "A precached file changed — run `deno task stamp` (and bump VERSION) so the offline cache busts.",
);

/* ---------------- report ---------------- */
const packBytes = packs.reduce((n, p) => n + p.bytes, 0);
const biggest = packs.slice().sort((a, b) => b.bytes - a.bytes)[0];
const precacheBytes = precache.filter((f) => f !== "./").reduce((n, f) => {
  try {
    return n + fs.statSync(path.join(ROOT, f)).size;
  } catch (_e) {
    return n;
  }
}, 0);
const kb = (n: number) => (n / 1024).toFixed(1) + " KB";
console.log(
  `  packs: ${packs.length} files, ${kb(packBytes)} total ` +
    `(budget ${kb(LIMITS.totalBytes)}), largest ${biggest ? biggest.rel + " " + kb(biggest.bytes) : "-"} ` +
    `(budget ${kb(LIMITS.packBytes)} per pack)`,
);
console.log(`  precache: ${precache.length - 1} files, ${kb(precacheBytes)} stamped on first load`);

if (errors.length) {
  console.error("✗ validate: " + errors.length + " problem(s):\n");
  errors.forEach((e) => console.error("  • " + e));
  Deno.exit(1);
}
console.log(
  `  contract: ${slugsInPlan.length} games, 0 orphans — each has a page, a GAMES entry, a band ` +
    `stage, a home tile, a skill line and a PRECACHE entry`,
);
console.log(
  "✓ validate: content, packs, contract and service-worker cache all consistent (" + slugsInPlan.length +
    " games).",
);
