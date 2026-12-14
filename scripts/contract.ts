// The one contract every game has to satisfy. A game is only real when it is
// wired into all five places, and a slug left behind in any of them is an
// orphan: a tile nobody can reach, a cache entry for a page that is gone, a
// stage that points at a game with no page.
//
//   apps/<slug>.html        the page itself
//   plan-core GAMES         the catalogue the plan thinks in
//   a band's stage          where it is actually played, and in what order
//   index.html CATEGORIES   the tile a grown-up or child can tap directly
//   service-worker PRECACHE the line that makes it work offline
//
// Plus one line of SKILLS, so the curriculum map can say what the game teaches.
//
// The checks are pure over an injected tree, so tests/contract.test.ts can
// break one place at a time and read back the message a content author sees.
// `scripts/validate.ts` runs the same function over the real repo.

export type StageLike = { name: string; games: string[] };
export type BandLike = {
  key: string;
  label: string;
  reading?: StageLike[];
  numbers?: StageLike[];
};
/** One home-screen grouping: the crayon hub, the studio hub, or a fixture. */
export type HubSet = { name: string; slugs: string[] };

export type ContractTree = {
  /** plan-core GAMES */
  games: Record<string, unknown>;
  /** plan-core SKILLS */
  skills: Record<string, string> | null;
  /** plan-core BANDS */
  bands: Record<string, BandLike>;
  /** plan-core BAND_KEYS, easiest first */
  bandKeys: string[];
  /** slugs with an apps/<slug>.html on disk */
  appsOnDisk: string[];
  /** every home-screen copy set: a slug here is a tile someone can tap */
  hubs: HubSet[];
  /** service-worker PRECACHE */
  precache: string[];
};

/** Apps pages a game's tile links to. */
export function appHref(slug: string): string {
  return "apps/" + slug + ".html";
}

/** slug -> the stages that play it, as "band: Stage name" (in band order). */
export function stageUses(tree: Pick<ContractTree, "bands" | "bandKeys">): Map<string, string[]> {
  const out = new Map<string, string[]>();
  tree.bandKeys.forEach((band) => {
    const b = tree.bands[band];
    if (!b) return;
    for (const track of ["reading", "numbers"] as const) {
      for (const stage of b[track] || []) {
        for (const slug of stage.games || []) {
          const where = out.get(slug) || [];
          where.push(`${b.key}: ${stage.name}`);
          out.set(slug, where);
        }
      }
    }
  });
  return out;
}

/** Every tile slug in the home screen, both hub copies, deduped. */
export function hubSlugs(hubs: HubSet[]): Set<string> {
  const out = new Set<string>();
  hubs.forEach((h) => h.slugs.forEach((s) => out.add(s)));
  return out;
}

/** A content author's whole to-do list, one message per item. */
export function contractErrors(tree: ContractTree): string[] {
  const errors: string[] = [];
  const used = stageUses(tree);
  const tiles = hubSlugs(tree.hubs);
  const games = Object.keys(tree.games);
  const disk = new Set(tree.appsOnDisk);
  const cached = new Set(tree.precache);

  games.forEach((slug) => {
    const stages = used.get(slug) || [];
    if (!stages.length) {
      errors.push(
        `game "${slug}" is in plan-core GAMES but no band stage uses it (orphan: ` +
          `add it to a stage in a band, or delete it from GAMES)`,
      );
    }
    if (!disk.has(slug)) {
      errors.push(`game "${slug}" has no page (${appHref(slug)} is missing)`);
    }
    if (!cached.has(appHref(slug))) {
      errors.push(
        `game "${slug}" is missing from the service-worker PRECACHE (${appHref(slug)}) — ` +
          `it would not open offline`,
      );
    }
    if (!tiles.has(slug)) {
      errors.push(
        `game "${slug}" has no home-screen tile (no index.html category links ${appHref(slug)})`,
      );
    }
    if (tree.skills && !String(tree.skills[slug] || "").trim()) {
      errors.push(
        `game "${slug}" has no skill line in plan-core SKILLS — the curriculum map cannot say ` +
          `what it teaches`,
      );
    }
  });

  // the reverse direction: nothing advertises a game the catalogue doesn't have
  tree.appsOnDisk.forEach((slug) => {
    if (!tree.games[slug]) errors.push(`apps/${slug}.html exists but is not in plan-core GAMES`);
  });
  tree.hubs.forEach((hub) => {
    hub.slugs.forEach((slug) => {
      if (!tree.games[slug]) {
        errors.push(
          `index.html ${hub.name} links ${appHref(slug)}, which is not in plan-core GAMES`,
        );
      } else if (!(used.get(slug) || []).length) {
        errors.push(
          `index.html ${hub.name} shows "${slug}", which no band stage uses (orphan tile: the ` +
            `daily plan can never send a child there)`,
        );
      }
    });
  });
  if (tree.skills) {
    Object.keys(tree.skills).forEach((slug) => {
      if (!tree.games[slug]) {
        errors.push(`plan-core SKILLS describes "${slug}", which is not in GAMES`);
      }
    });
  }
  return errors;
}

/** Where a gap keeps the plan working: the nearest band that has the track. */
export function fallbackBand(tree: Pick<ContractTree, "bands" | "bandKeys">, band: string, track: string) {
  const has = (k: string) => {
    const b = tree.bands[k];
    const stages = b ? ((b as unknown as Record<string, StageLike[]>)[track] || []) : [];
    return stages.length > 0;
  };
  if (has(band)) return band;
  const at = tree.bandKeys.indexOf(band);
  let best: string | null = null;
  let bestD = Infinity;
  tree.bandKeys.forEach((k, i) => {
    if (!has(k)) return;
    const d = Math.abs(i - at);
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  });
  return best;
}
