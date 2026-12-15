// End-to-end checks of the content authoring CLI (scripts/new-item.ts). Each
// test runs the real command inside a throwaway copy of the repo, so a failed
// run can be inspected for exactly what it left on disk.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../scripts/lib.ts";
import { parseArgs } from "../scripts/new-item.ts";

/** A copy of the repo (no .git) the CLI can write to freely. */
function sandbox(): string {
  const parent = Deno.makeTempDirSync({ prefix: "pop-new-item-" });
  const dir = path.join(parent, "repo");
  fs.cpSync(ROOT, dir, { recursive: true, filter: (src) => path.basename(src) !== ".git" });
  return parent;
}

type Run = { code: number; stdout: string; stderr: string };

/** Run `deno task new-item` with the same permissions the task grants. */
function newItem(parent: string, args: string[]): Run {
  const out = new Deno.Command(Deno.execPath(), {
    args: [
      "run",
      "--allow-read",
      "--allow-write",
      "--allow-run",
      "scripts/new-item.ts",
      ...args,
    ],
    cwd: path.join(parent, "repo"),
    stdout: "piped",
    stderr: "piped",
  }).outputSync();
  const text = new TextDecoder();
  return { code: out.code, stdout: text.decode(out.stdout), stderr: text.decode(out.stderr) };
}

Deno.test("parseArgs reports a flag followed by another flag as missing its value", () => {
  const { args, missing } = parseArgs(["--band", "y34", "--slug", "--title", "The Lighthouse"]);
  assert.deepEqual(missing, ["slug"]);
  assert.equal(args.slug, undefined, 'the literal "true" is never stored as a value');
  assert.equal(args.title, "The Lighthouse");
  assert.equal(parseArgs(["--help"]).args.help, "true", "--help stays a boolean flag");
  assert.equal(parseArgs(["--year", "3"]).missing.length, 0);
  assert.equal(parseArgs(["--title="]).missing[0], "title", "an empty --flag= value is missing");
});

Deno.test("--slug with no value fails with usage instead of writing a passage slugged true", () => {
  const parent = sandbox();
  try {
    const rel = "content/y34/reading.js";
    const pack = path.join(parent, "repo", rel);
    const before = fs.readFileSync(pack, "utf8");
    const run = newItem(parent, [
      "--band",
      "y34",
      "--game",
      "story-pop",
      "--slug",
      "--title",
      "The Lighthouse",
    ]);
    assert.equal(run.code, 1, run.stdout);
    assert.match(run.stderr, /--slug needs a value/);
    assert.match(run.stderr, /deno task new-item --band/);
    assert.equal(fs.readFileSync(pack, "utf8"), before, "the pack is untouched");
    assert.ok(!before.includes('slug: "true"'));
  } finally {
    Deno.removeSync(parent, { recursive: true });
  }
});

Deno.test("a second placeholder in the same pack is refused with a clear message", () => {
  const parent = sandbox();
  try {
    const rel = "content/y12/reading.js";
    const pack = path.join(parent, "repo", rel);

    // the first scaffold succeeds and really lands in the pack
    const first = newItem(parent, ["--band", "y12", "--game", "story-pop", "--slug", "night-boat"]);
    assert.equal(first.code, 0, first.stderr + first.stdout);
    const afterFirst = fs.readFileSync(pack, "utf8");
    assert.ok(afterFirst.includes("A cat sat on a mat."), "the placeholder story was added");

    // a second stories placeholder has the same first line, so its id collides
    const second = newItem(parent, ["--band", "y12", "--game", "story-pop", "--slug", "day-boat"]);
    assert.equal(second.code, 1, "the duplicate is refused: " + second.stdout);
    assert.match(second.stderr, /already has a stories item whose id is "A cat sat on a mat\."/);
    assert.match(second.stderr, /Finish that item first/);
    assert.match(second.stderr, /nothing was changed/);
    assert.equal(fs.readFileSync(pack, "utf8"), afterFirst, "the pack is untouched");

    // the word-keyed scaffolds collide on the default --word too, and say how to fix it
    const sight1 = newItem(parent, ["--band", "found", "--game", "sight-words", "--slug", "sight-one"]);
    assert.equal(sight1.code, 0, sight1.stderr + sight1.stdout);
    const sight2 = newItem(parent, ["--band", "found", "--game", "sight-words", "--slug", "sight-two"]);
    assert.equal(sight2.code, 1, sight2.stdout);
    assert.match(sight2.stderr, /already has a sightSets item whose id is "mat" — pick a different --word/);
  } finally {
    Deno.removeSync(parent, { recursive: true });
  }
});

Deno.test("a failed new-pack run leaves no file where the pack did not exist", () => {
  const parent = sandbox();
  try {
    const dir = path.join(parent, "repo");
    const manifestPath = path.join(dir, "content/manifest.json");
    const swPath = path.join(dir, "service-worker.js");
    const packPath = path.join(dir, "content/y12/reading.js");

    // Fixture: y12/reading has no pack yet (no file, no manifest area, no
    // PRECACHE line), and a broken sibling pack makes the whole-tree check
    // fail after the new pack has been written.
    fs.unlinkSync(packPath);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    delete manifest.bands.y12.areas.reading;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
    fs.writeFileSync(
      swPath,
      fs.readFileSync(swPath, "utf8").replace(/^\s*"content\/y12\/reading\.js",\n/m, ""),
    );
    const mathsPath = path.join(dir, "content/y12/maths.js");
    fs.writeFileSync(mathsPath, fs.readFileSync(mathsPath, "utf8") + "\nthis is not javascript;\n");
    assert.ok(!fs.existsSync(packPath), "the pack does not exist before the run");

    const manifestBefore = fs.readFileSync(manifestPath, "utf8");
    const swBefore = fs.readFileSync(swPath, "utf8");
    const run = newItem(parent, [
      "--band",
      "y12",
      "--game",
      "sentence-pop",
      "--slug",
      "the-lighthouse",
    ]);
    assert.equal(run.code, 1, "the run fails on the broken tree: " + run.stdout);
    assert.match(run.stderr, /content\/y12\/maths\.js/);
    assert.match(run.stderr, /nothing was changed/);

    // the bug left a 0-byte pack file here, which then broke every later run
    assert.equal(fs.existsSync(packPath), false, "the new pack file was deleted on rollback");
    assert.equal(fs.readFileSync(manifestPath, "utf8"), manifestBefore, "manifest restored");
    assert.equal(fs.readFileSync(swPath, "utf8"), swBefore, "service-worker restored");
  } finally {
    Deno.removeSync(parent, { recursive: true });
  }
});
