import assert from "node:assert/strict";
import "../shared/profile-core.js"; // sets globalThis.PopProfileCore
const C = globalThis.PopProfileCore;

Deno.test("profileKey namespaces every per-learner part under the profile id", () => {
  assert.equal(C.profileKey("p1", "progress"), "pop.p1.progress");
  assert.equal(C.profileKey("p2", "activity"), "pop.p2.activity");
  assert.equal(C.profileKey("p12", "studentId"), "pop.p12.studentId");
  C.PARTS.forEach((part: string) => {
    assert.deepEqual(C.partOf(C.profileKey("p3", part)), { id: "p3", part });
  });
});

Deno.test("profileKey rejects bad ids and unknown parts", () => {
  ["", "P1", "1", "p 1", "pop.progress", "p1.progress", null, 3].forEach((bad) => {
    assert.throws(() => C.profileKey(bad as unknown as string, "progress"), /bad id/);
  });
  assert.throws(() => C.profileKey("p1", "pop-sound"), /unknown part/);
  assert.throws(() => C.profileKey("p1", "profiles"), /unknown part/);
});

Deno.test("partOf ignores app-wide and unknown keys", () => {
  assert.deepEqual(C.partOf("pop.p1.progress"), { id: "p1", part: "progress" });
  assert.equal(C.partOf("pop-sound"), null);
  assert.equal(C.partOf("pop.p1.theme"), null); // app-wide, not a learner part
  assert.equal(C.partOf("pop-progress"), null);
  assert.equal(C.partOf(""), null);
});

Deno.test("nextId keeps counting up from the highest existing id", () => {
  assert.equal(C.nextId([]), "p1");
  assert.equal(C.nextId([{ id: "p1" }]), "p2");
  assert.equal(C.nextId([{ id: "p1" }, { id: "p2" }]), "p3");
  assert.equal(C.nextId([{ id: "p1" }, { id: "p3" }]), "p4");
  assert.equal(C.nextId([{ id: "junk" }, { id: "p2" }]), "p3");
});

Deno.test("parseList keeps usable profiles and drops junk", () => {
  assert.deepEqual(C.parseList("not json"), []);
  assert.deepEqual(C.parseList(null), []);
  assert.deepEqual(C.parseList([]), []);
  const list = C.parseList(JSON.stringify([
    { id: "p1", name: "  Ada   Rose ", avatar: "🦊", band: 1 },
    { name: "no id" },
    { id: "p1", name: "duplicate" },
    { id: "p2" },
    "nonsense",
  ]));
  assert.equal(list.length, 2);
  // profiles carry an age band (`level`) as well as the where-to-start `band`
  assert.deepEqual(list[0], { id: "p1", name: "Ada Rose", avatar: "🦊", band: 1, level: "found" });
  // missing fields get safe defaults
  assert.equal(list[1].name, "Player 2");
  assert.equal(list[1].avatar, C.AVATARS[0]);
  assert.equal(list[1].band, 0);
  assert.equal(list[1].level, C.DEFAULT_LEVEL);
});

Deno.test("cleanLevel keeps a band token and defaults anything else", () => {
  assert.equal(C.cleanLevel("y12"), "y12");
  assert.equal(C.cleanLevel("  PRE "), "pre");
  assert.equal(C.cleanLevel(""), C.DEFAULT_LEVEL);
  assert.equal(C.cleanLevel(null), C.DEFAULT_LEVEL);
  assert.equal(C.cleanLevel(7), C.DEFAULT_LEVEL);
  assert.equal(C.cleanLevel("not a band!"), C.DEFAULT_LEVEL);
  assert.equal(C.newProfile("p3", "Ada", "🦊", 0, "y34").level, "y34");
});

Deno.test("name, avatar and band inputs are clamped", () => {
  assert.equal(C.cleanName("   "), "");
  assert.equal(C.cleanName(null), "");
  assert.equal(C.cleanName("x".repeat(40)).length, 24);
  assert.equal(C.cleanAvatar(""), C.AVATARS[0]);
  assert.equal(C.cleanAvatar(42), C.AVATARS[0]);
  assert.equal(C.cleanAvatar("🐙"), "🐙");
  assert.equal(C.cleanBand(-3), 0);
  assert.equal(C.cleanBand(99), C.BANDS.length - 1);
  assert.equal(C.cleanBand("1"), 1);
  assert.equal(C.cleanBand("nope"), 0);
});

Deno.test("bootstrap migrates single-learner data into p1", () => {
  const res = C.bootstrap([], {
    name: "Ada",
    progress: '{"spell":{"cat":{"seen":2,"right":2}}}',
    activity: '{"2024-03-15":{"spell-it":4}}',
    streak: '{"last":"2024-03-15","count":3}',
    voice: "Samantha",
    studentId: "abc123",
  });
  assert.ok(res.profile);
  assert.equal(res.profile.id, "p1");
  assert.equal(res.profile.name, "Ada");
  assert.equal(res.writes.length, 5);
  const byPart = Object.fromEntries(res.writes.map((w: { part: string; key: string }) => [w.part, w.key]));
  assert.equal(byPart.progress, "pop.p1.progress");
  assert.equal(byPart.activity, "pop.p1.activity");
  assert.equal(byPart.streak, "pop.p1.streak");
  assert.equal(byPart.voice, "pop.p1.voice");
  assert.equal(byPart.studentId, "pop.p1.studentId");
  // nothing is left written to the legacy key
  res.writes.forEach((w: { key: string }) => assert.match(w.key, /^pop\.p1\./));
});

Deno.test("bootstrap defaults the migrated name and skips empty legacy values", () => {
  const res = C.bootstrap([], { progress: "{}", activity: "", voice: null });
  assert.equal(res.profile.name, C.DEFAULT_NAME);
  assert.deepEqual(res.writes.map((w: { part: string }) => w.part), ["progress"]);
});

Deno.test("bootstrap is a no-op once profiles exist", () => {
  const res = C.bootstrap([{ id: "p1", name: "Ada", avatar: "🦊", band: 0 }], { progress: "{}" });
  assert.equal(res.profile, null);
  assert.deepEqual(res.writes, []);
});

Deno.test("startOverrides pins reading only for band > 0", () => {
  assert.equal(C.startOverrides({ id: "p1", name: "A", avatar: "🦉", band: 0 }), null);
  assert.deepEqual(C.startOverrides({ id: "p1", name: "A", avatar: "🦉", band: 1 }), { reading: 1 });
  assert.deepEqual(C.startOverrides({ id: "p1", name: "A", avatar: "🦉", band: 2 }), { reading: 2 });
});

Deno.test("legacyKey maps every part back to the pre-profile key", () => {
  assert.equal(C.legacyKey("progress"), "pop-progress");
  assert.equal(C.legacyKey("voice"), "pop-voice");
  assert.equal(C.legacyKey("studentId"), "pop-student-id");
  assert.equal(C.legacyKey("nope"), null);
});

Deno.test("only the adopting profile may read the legacy keys", () => {
  assert.equal(C.canReadLegacy("p1", "p1"), true);
  assert.equal(C.canReadLegacy("p1", "p2"), false); // a new child gets nothing
  assert.equal(C.canReadLegacy(null, "p1"), false); // nothing was adopted
  assert.equal(C.canReadLegacy(undefined, "p1"), false);
});

Deno.test("each profile links to its own student, and time is a per-learner part", () => {
  // Two children on one tablet must never share a student id: the dashboard
  // sync sends whatever this key holds, so one key per profile is the whole
  // isolation story.
  assert.equal(C.profileKey("p1", "studentId"), "pop.p1.studentId");
  assert.equal(C.profileKey("p2", "studentId"), "pop.p2.studentId");
  assert.notEqual(C.profileKey("p1", "studentId"), C.profileKey("p2", "studentId"));
  // seconds of practice per day — the dashboard's "minutes this week"
  assert.ok(C.PARTS.indexOf("time") >= 0, "time should be a per-learner part");
  assert.equal(C.profileKey("p2", "time"), "pop.p2.time");
  assert.equal(C.legacyKey("time"), null); // never existed before profiles
  assert.throws(() => C.profileKey("p1", "not-a-part"));
});
