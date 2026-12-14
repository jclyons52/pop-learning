// Shared helpers for the validator + the SW stamper. Deno-native (uses node:
// built-ins, which Deno provides without any install).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Parse the PRECACHE list out of service-worker.js. */
export function parsePrecache() {
  const sw = fs.readFileSync(path.join(ROOT, "service-worker.js"), "utf8");
  const m = sw.match(/var PRECACHE = \[([\s\S]*?)\];/);
  if (!m) throw new Error("Could not find PRECACHE array in service-worker.js");
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
}

/** Read the stamped ASSETS_HASH from service-worker.js. */
export function readAssetsHash() {
  const sw = fs.readFileSync(path.join(ROOT, "service-worker.js"), "utf8");
  const m = sw.match(/var ASSETS_HASH = "([0-9a-f]+)"/);
  return m ? m[1] : null;
}

/** Digest of every precached file's contents (service-worker.js is not
    precached, so there's no chicken-and-egg). Throws if a file is missing. */
export function computeAssetsHash() {
  const files = parsePrecache().filter((p) => p !== "./").sort();
  const h = crypto.createHash("sha256");
  for (const f of files) {
    h.update(f + "\0");
    h.update(fs.readFileSync(path.join(ROOT, f)));
  }
  return h.digest("hex").slice(0, 10);
}

/** Load shared/data.js in a tiny sandbox and return Pop.data. data.js is an
    IIFE invoked with `window`, so we run it as a function body with a fake one. */
export function loadData() {
  const src = fs.readFileSync(path.join(ROOT, "shared/data.js"), "utf8");
  const win: any = {};
  new Function("window", src)(win);
  return win.Pop.data;
}

/** Game slugs from apps/*.html */
export function appSlugs() {
  return fs.readdirSync(path.join(ROOT, "apps"))
    .filter((f) => f.endsWith(".html"))
    .map((f) => f.replace(/\.html$/, ""));
}

/** Every HTML page in the repo, root-relative: root pages + apps/*.html. */
export function htmlPages() {
  const pages = fs.readdirSync(ROOT).filter((f) => f.endsWith(".html")).map((f) => f);
  for (const f of fs.readdirSync(path.join(ROOT, "apps"))) {
    if (f.endsWith(".html")) pages.push("apps/" + f);
  }
  return pages.sort();
}

/** <script src="..."> paths of a page, in the order the browser runs them.
    Works for .html pages and for the JSX server routes (same tag shape). */
export function scriptSrcs(rel: string) {
  const html = fs.readFileSync(path.join(ROOT, rel), "utf8");
  return [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
}

/** The home screen's category sets, one per hub look (HUB_CRAYON, HUB_STUDIO).
    Every `href:"apps/<slug>.html"` inside a set is a tile someone can tap —
    which is what makes a game reachable without the daily plan. */
export function hubSets(): { name: string; slugs: string[] }[] {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const starts = [...html.matchAll(/var (HUB_[A-Z]+) = \{/g)];
  return starts.map((m, i) => {
    const from = m.index || 0;
    const to = i + 1 < starts.length ? starts[i + 1].index || html.length : html.length;
    const block = html.slice(from, to);
    const slugs = [...block.matchAll(/href:\s*"apps\/([a-z0-9-]+)\.html"/g)].map((x) => x[1]);
    return { name: m[1], slugs: [...new Set(slugs)] };
  });
}
