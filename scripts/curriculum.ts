// Renders curriculum.html: what is taught, in what order, for every age band.
//
// This page is generated from shared/plan-core.js — the same BANDS/GAMES/SKILLS
// the plan engine runs on — so it cannot drift from what the app actually
// teaches. `deno task validate` re-renders it and fails if the file on disk is
// stale, which is why a plan change and a curriculum change are one commit.
//
//   deno task curriculum           write curriculum.html
//   deno task validate             fail if it is out of date
//
// Print it: one page per band (@media print breaks after each band).
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./lib.ts";
import "../shared/plan-core.js"; // sets globalThis.PopPlanCore

const C = (globalThis as any).PopPlanCore;

const PAGE = "curriculum.html";
const TRACKS = [
  { key: "reading", label: "Reading", icon: "📖" },
  { key: "numbers", label: "Numbers", icon: "🔢" },
] as const;

/** How a game counts as mastered, in the words a parent needs. Recall games are
    judged on attempts and accuracy (plan-core MASTER_SEEN / MASTER_ACC); the
    look-and-say games only need to have been played. */
export function masteryRule(core: any, slug: string): string {
  const g = core.GAMES[slug];
  if (!g) return "unknown game";
  if (g.kind === "recall") {
    return `${core.MASTER_SEEN} attempts at ${Math.round(core.MASTER_ACC * 100)}% or better`;
  }
  return "played once";
}

function esc(s: unknown): string {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** One game row: what it is called, what it teaches, how mastery is judged. */
function gameRow(core: any, slug: string): string {
  const g = core.GAMES[slug];
  const name = g ? g.name : slug;
  const skill = (core.SKILLS && core.SKILLS[slug]) || "—";
  return (
    `          <li class="game">\n` +
    `            <a class="gname" href="apps/${esc(slug)}.html">${esc(name)}</a>\n` +
    `            <span class="skill">${esc(skill)}</span>\n` +
    `            <span class="rule">Mastery: ${esc(masteryRule(core, slug))}</span>\n` +
    `          </li>`
  );
}

/** One band: its stages in order, per track, with every game in each stage. */
export function bandSection(core: any, bandKey: string): string {
  const band = core.BANDS[bandKey] || core.bandAt(bandKey);
  const info = core.bandInfo(bandKey);
  const trackHtml = TRACKS.map((track) => {
    const stages = core.trackStages(bandKey, track.key) as Array<{ name: string; games: string[] }>;
    if (!stages.length) return "";
    const items = stages.map((stage, i) => {
      const games = stage.games.map((slug: string) => gameRow(core, slug)).join("\n");
      return (
        `        <li class="stage">\n` +
        `          <h4><span class="num">${i + 1}</span> ${esc(stage.name)}</h4>\n` +
        `          <ul class="games">\n${games}\n          </ul>\n` +
        `        </li>`
      );
    }).join("\n");
    return (
      `      <div class="track" data-track="${track.key}">\n` +
      `        <h3>${track.icon} ${track.label}</h3>\n` +
      `        <ol class="stages">\n${items}\n        </ol>\n` +
      `      </div>`
    );
  }).join("\n");

  return (
    `<section class="band" id="band-${esc(bandKey)}">\n` +
    `  <header class="band-head">\n` +
    `    <h2>${esc(band.label)} <span class="ages">ages ${esc(band.ages)}</span></h2>\n` +
    `    <p class="band-sub">A session is ${info.steps} games — about ${info.minutes} minutes. ` +
    `Stages unlock in order; the next one opens when every game in this one is mastered.</p>\n` +
    `  </header>\n` +
    `  <div class="tracks">\n${trackHtml}\n  </div>\n` +
    `</section>`
  );
}

const CSS = `
  :root{
    --paper:#fff8ee; --ink:#2b2440; --ink-soft:#5d5672; --pop:#fa5252; --rule:#e6d9c2;
    --read:#2f6fed; --num:#1c8b4a;
    --font:"Fredoka",ui-rounded,"SF Pro Rounded","Segoe UI Rounded","Nunito",system-ui,sans-serif;
  }
  *{box-sizing:border-box}
  body{margin:0;background:var(--paper);color:var(--ink);font-family:var(--font);line-height:1.4}
  .wrap{max-width:1080px;margin:0 auto;padding:26px 20px 60px}
  a{color:var(--ink)}
  .top{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:10px}
  .top a{text-decoration:none;font-weight:700;background:#fff;border-radius:999px;padding:9px 16px;
    box-shadow:0 2px 0 rgba(43,36,64,.16)}
  h1{font-size:clamp(1.6rem,4vw,2.2rem);margin:6px 0 4px}
  .lede{margin:0 0 12px;color:var(--ink-soft);max-width:70ch;font-weight:500}
  .promise{display:flex;gap:10px;flex-wrap:wrap;list-style:none;padding:0;margin:0 0 22px;font-weight:700;font-size:.9rem}
  .promise li{background:#fff3bf;border-radius:999px;padding:6px 14px}
  .band{background:#fffdf8;border-radius:22px;padding:18px 20px 22px;margin:0 0 26px;
    box-shadow:0 4px 0 rgba(43,36,64,.1)}
  .band-head h2{margin:0;font-size:clamp(1.15rem,2.6vw,1.5rem)}
  .band-head .ages{font-size:.8rem;font-weight:600;color:var(--ink-soft);margin-left:8px}
  .band-sub{margin:6px 0 16px;color:var(--ink-soft);font-size:.9rem;font-weight:500;max-width:78ch}
  .tracks{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:22px}
  .track h3{margin:0 0 10px;font-size:1rem;letter-spacing:.02em}
  .track[data-track="reading"] h3{color:var(--read)}
  .track[data-track="numbers"] h3{color:var(--num)}
  .stages{list-style:none;margin:0;padding:0;counter-reset:stage}
  .stage{margin:0 0 14px;padding-left:12px;border-left:3px solid var(--rule)}
  .stage h4{margin:0 0 8px;font-size:.95rem}
  .stage .num{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;
    background:var(--ink);color:#fff;font-size:.72rem;margin-right:4px}
  .games{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:7px}
  .game{background:var(--paper);border-radius:12px;padding:8px 11px;display:flex;flex-direction:column}
  .gname{font-weight:700;text-decoration:none;font-size:.92rem}
  .skill{font-size:.82rem;color:var(--ink-soft);font-weight:500}
  .rule{font-size:.74rem;color:var(--ink-soft);font-weight:600;margin-top:2px}
  .foot{margin-top:26px;color:var(--ink-soft);font-size:.82rem;font-weight:500}
  .foot code{background:#fff;border-radius:6px;padding:1px 5px}
  @media print{
    @page{size:A4 portrait;margin:10mm}
    body{background:#fff;line-height:1.25}
    .wrap{max-width:none;padding:0}
    .top,.promise,.foot{display:none}
    h1{font-size:15pt;margin:0 0 2pt}
    .lede{font-size:8.5pt;margin:0 0 6pt}
    .band{box-shadow:none;border:1px solid #ddd;border-radius:0;padding:0;margin:0;
      break-after:page;page-break-after:always}
    .band:last-of-type{break-after:auto;page-break-after:auto}
    .band-head h2{font-size:12pt}
    .band-sub{font-size:7.5pt;margin:2pt 0 6pt;line-height:1.3}
    .tracks{gap:10pt;grid-template-columns:1fr 1fr}
    .track h3{font-size:9pt;margin:0 0 3pt}
    .stages{margin:0}
    .stage{margin:0 0 5pt;padding-left:7pt;border-left:2px solid var(--rule)}
    .stage h4{font-size:8pt;margin:0 0 2pt}
    .stage .num{width:13px;height:13px;font-size:6pt}
    .games{gap:2pt}
    .game{padding:0;background:none;break-inside:avoid}
    .gname{font-size:8pt;line-height:1.2}
    .skill{font-size:7pt;line-height:1.2}
    .rule{font-size:6.5pt;line-height:1.2;margin-top:0}
  }
`;

/** The whole page, generated. Same input, same bytes — validate compares them. */
export function renderCurriculum(core: any = C): string {
  const bands = core.bandList() as Array<{ key: string; label: string; ages: string }>;
  const sections = bands.map((b) => bandSection(core, b.key)).join("\n");
  const gameCount = Object.keys(core.GAMES).length;
  return `<!DOCTYPE html>
<html lang="en-AU">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Curriculum map · Pop Learning</title>
<meta name="description" content="What Pop Learning teaches, in what order, for each age band — stages, games, the skill each targets and the rule for mastery." />
<style>${CSS}</style>
</head>
<body>
<div class="wrap">
  <div class="top">
    <a href="index.html">🏠 Back to the games</a>
    <a href="parent.html">Grown-up Corner</a>
  </div>
  <h1>Curriculum map</h1>
  <p class="lede">
    One plan engine, five levels. Each age band is a complete curriculum: a reading ladder and a
    numbers ladder, in teaching order. Every game below teaches one skill and is mastered before the
    next stage opens. ${gameCount} games in all.
  </p>
  <ul class="promise">
    <li>Free</li><li>Works offline</li><li>No ads</li><li>No sign-up to play</li>
  </ul>
${sections}
  <p class="foot">
    Generated from <code>shared/plan-core.js</code> by <code>deno task curriculum</code> — the same
    stages, games and mastery rules the app runs on, so this page cannot drift from what is taught.
    Print it for one band per page.
  </p>
</div>
</body>
</html>
`;
}

/** The CLI + the drift check validate.ts uses. */
export function curriculumFor(): string {
  return renderCurriculum(C);
}

if (import.meta.main) {
  const target = path.join(ROOT, PAGE);
  const next = curriculumFor();
  const had = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
  fs.writeFileSync(target, next);
  const bands = (C.bandList() as unknown[]).length;
  console.log(
    had === next
      ? `= ${PAGE} already current (${bands} bands, ${Object.keys(C.GAMES).length} games)`
      : `✓ curriculum: wrote ${PAGE} (${bands} bands, ${Object.keys(C.GAMES).length} games)`,
  );
}
