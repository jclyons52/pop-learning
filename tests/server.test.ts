import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert";
import app from "../server.tsx";

// --- helpers ---

let signupCounter = 0;
const RUN_ID = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
async function createUser(displayName: string, email: string, password: string, cookieFile: string) {
  const res = await app.request(
    new Request("http://localhost/signup", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        displayName,
        email,
        password,
        confirm: password,
      }).toString(),
    }),
  );
  return res;
}

function cookieHeader(setCookie: string | null): string {
  const m = setCookie?.match(/pop_session=([^;]+)/);
  return `pop_session=${m![1]}`;
}

function uniqueEmail(seed: string): string {
  signupCounter += 1;
  return `${seed}-${signupCounter}-${RUN_ID}@example.com`;
}

async function signupAndLogin(seed: string): Promise<{ cookie: string; email: string; password: string }> {
  const email = uniqueEmail(seed);
  const password = "test-password-123";
  const res = await createUser(seed, email, password, "");
  assertEquals(res.status, 302);
  assertEquals(res.headers.get("location"), "/dashboard");
  const cookie = cookieHeader(res.headers.get("set-cookie"));
  return { cookie, email, password };
}

/** The server's "today" in the machine's own timezone, as YYYY-MM-DD. */
function localToday(): string {
  const d = new Date();
  const pad = (n: number) => (n < 10 ? "0" + n : String(n));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function get(path: string, cookie?: string): Promise<Response> {
  return await app.request(
    new Request(`http://localhost${path}`, {
      headers: cookie ? { Cookie: cookie } : {},
    }),
  );
}

async function body(path: string, cookie?: string): Promise<string> {
  return await (await get(path, cookie)).text();
}

/** Add a student from the dashboard form. */
async function addStudent(cookie: string, name: string): Promise<Response> {
  return await app.request(
    new Request("http://localhost/dashboard/student", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: cookie },
      body: `name=${encodeURIComponent(name)}`,
    }),
  );
}

/** The students listed on the dashboard, as {name, code, id}. */
async function studentsOn(cookie: string): Promise<{ name: string; code: string; id: string }[]> {
  const html = await body("/dashboard", cookie);
  return [...html.matchAll(
    /<strong[^>]*>([^<]*)<\/strong>[\s\S]*?link-code">([A-Z0-9]{4})<\/span>[\s\S]*?\/dashboard\/student\/([0-9a-f-]{36})"/g,
  )].map((m) => ({ name: m[1], code: m[2], id: m[3] }));
}

/** POST /api/link the way a device does (code, and a profile name for a class code). */
async function link(bodyObj: any, deviceIp?: string): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (deviceIp) headers["X-Forwarded-For"] = deviceIp;
  return await app.request(
    new Request("http://localhost/api/link", {
      method: "POST",
      headers,
      body: JSON.stringify(bodyObj),
    }),
  );
}

/** POST /api/sync the way a linked device does. */
async function sync(studentId: string, payload: any): Promise<Response> {
  return await app.request(
    new Request("http://localhost/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Student-ID": studentId },
      body: JSON.stringify(payload),
    }),
  );
}

/** A progress map worth 10/10 on Spelling It (the plan's mastery bar). */
function masteredSpellMap(): any {
  const map: any = { spell: {} };
  for (let i = 0; i < 10; i++) map.spell["word" + i] = { seen: 1, right: 1 };
  return map;
}

// --- auth page rendering ---

Deno.test("GET /login returns login page", async () => {
  const res = await app.request("/login");
  assertEquals(res.status, 200);
  const text = await res.text();
  assertStringIncludes(text, "Parent / Teacher Login");
  assertStringIncludes(text, "Create an account");
});

Deno.test("GET /signup returns signup page", async () => {
  const res = await app.request("/signup");
  assertEquals(res.status, 200);
  const text = await res.text();
  assertStringIncludes(text, "Create an account");
  assertStringIncludes(text, "Confirm password");
});

// --- signup validation ---

Deno.test("POST /signup rejects a too-short password", async () => {
  const res = await app.request(
    new Request("http://localhost/signup", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        displayName: "Sam",
        email: uniqueEmail("shortsam"),
        password: "short",
        confirm: "short",
      }).toString(),
    }),
  );
  assertEquals(res.status, 302);
  assertEquals(res.headers.get("location"), "/signup?error=1");
});

Deno.test("POST /signup rejects mismatched passwords", async () => {
  const res = await app.request(
    new Request("http://localhost/signup", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        displayName: "Sam",
        email: uniqueEmail("mismatchsam"),
        password: "password-123",
        confirm: "password-999",
      }).toString(),
    }),
  );
  assertEquals(res.status, 302);
  assertEquals(res.headers.get("location"), "/signup?error=1");
});

Deno.test("POST /signup rejects an invalid email", async () => {
  const res = await app.request(
    new Request("http://localhost/signup", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        displayName: "Sam",
        email: "not-an-email",
        password: "password-123",
        confirm: "password-123",
      }).toString(),
    }),
  );
  assertEquals(res.status, 302);
  assertEquals(res.headers.get("location"), "/signup?error=1");
});

Deno.test("POST /signup with valid details creates an account and logs in", async () => {
  const res = await createUser("Ruby Parent", uniqueEmail("ruby"), "password-123", "signup_valid_cookie.txt");
  assertEquals(res.status, 302);
  assertEquals(res.headers.get("location"), "/dashboard");
  const setCookie = res.headers.get("set-cookie")!;
  assertStringIncludes(setCookie, "pop_session=");
  assertStringIncludes(setCookie, "HttpOnly");
});

Deno.test("POST /signup rejects a duplicate email", async () => {
  const email = uniqueEmail("dupesam");
  await createUser("Sam One", email, "password-123", "");
  const res = await createUser("Sam Two", email, "password-123", "");
  assertEquals(res.status, 302);
  assertEquals(res.headers.get("location"), "/signup?error=1");
});

// --- login / logout ---

Deno.test("POST /login with correct credentials logs in", async () => {
  const { email, password } = await signupAndLogin("loginsam");
  const res = await app.request(
    new Request("http://localhost/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ email, password }).toString(),
    }),
  );
  assertEquals(res.status, 302);
  assertEquals(res.headers.get("location"), "/dashboard");
  assertStringIncludes(res.headers.get("set-cookie")!, "pop_session=");
});

Deno.test("POST /login with wrong password redirects to error", async () => {
  const { email } = await signupAndLogin("wrongpwsam");
  const res = await app.request(
    new Request("http://localhost/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ email, password: "wrong-password" }).toString(),
    }),
  );
  assertEquals(res.status, 302);
  assertEquals(res.headers.get("location"), "/login?error=1");
});

Deno.test("GET /dashboard redirects if not logged in", async () => {
  const res = await app.request("/dashboard");
  assertEquals(res.status, 302);
  assertEquals(res.headers.get("location"), "/login");
});

Deno.test("GET /dashboard redirects if a forged/guessable session is used", async () => {
  const res = await app.request(
    new Request("http://localhost/dashboard", {
      headers: { "Cookie": "pop_session=someforgedtoken" },
    }),
  );
  assertEquals(res.status, 302);
  assertEquals(res.headers.get("location"), "/login");
});

Deno.test("POST /logout clears the session, then dashboard is protected again", async () => {
  const { cookie } = await signupAndLogin("logoutam");
  const out = await app.request(
    new Request("http://localhost/logout", { method: "POST", headers: { "Cookie": cookie } }),
  );
  assertEquals(out.status, 302);
  assertEquals(out.headers.get("location"), "/login");
  const dash = await app.request(
    new Request("http://localhost/dashboard", { headers: { "Cookie": cookie } }),
  );
  assertEquals(dash.status, 302);
});

// --- full per-user flow ---

Deno.test("Dashboard integration flow: Create student -> Link -> Sync progress", async () => {
  const { cookie } = await signupAndLogin("integrationsam");

  // 1. Create student
  const createStudentReq = new Request("http://localhost/dashboard/student", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Cookie": cookie,
    },
    body: "name=IntegrationTestStudent",
  });
  const createRes = await app.request(createStudentReq);
  assertEquals(createRes.status, 302);
  assertEquals(createRes.headers.get("location"), "/dashboard");

  // 2. Fetch dashboard to find the link code
  const dashReq = new Request("http://localhost/dashboard", { headers: { "Cookie": cookie } });
  const dashRes = await app.request(dashReq);
  const dashHtml = await dashRes.text();
  const matches = [...dashHtml.matchAll(/<span class="link-code">([A-Z0-9]{4})<\/span>/g)];
  const linkCode = matches[matches.length - 1][1];

  // 3. Link device via /api/link
  const linkReq = new Request("http://localhost/api/link", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: linkCode }),
  });
  const linkRes = await app.request(linkReq);
  assertEquals(linkRes.status, 200);
  const linkData = await linkRes.json();
  const studentId = linkData.studentId;

  // 4. Sync progress via /api/progress
  const progressReq = new Request("http://localhost/api/progress", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Student-ID": studentId },
    body: JSON.stringify({ "test-game": { "test-item": { seen: 1, right: 1 } } }),
  });
  const progressRes = await app.request(progressReq);
  assertEquals(progressRes.status, 200);
  assertEquals((await progressRes.json()).success, true);

  // 5. Verify progress appears in the student dashboard
  const studentDashReq = new Request(
    `http://localhost/dashboard/student/${studentId}`,
    { headers: { "Cookie": cookie } },
  );
  const studentDashRes = await app.request(studentDashReq);
  assertStringIncludes(await studentDashRes.text(), "test-game");
});

Deno.test("A user cannot view another user's student (404)", async () => {
  const { cookie: samCookie } = await signupAndLogin("isolation_sam");
  // sam creates a student
  await app.request(
    new Request("http://localhost/dashboard/student", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "Cookie": samCookie },
      body: "name=PrivateKid",
    }),
  );
  const dashHtml = await (await app.request(
    new Request("http://localhost/dashboard", { headers: { "Cookie": samCookie } }),
  )).text();
  const linkCode = [...dashHtml.matchAll(/<span class="link-code">([A-Z0-9]{4})<\/span>/g)].pop()![1];
  const studentId = (await (await app.request(
    new Request("http://localhost/api/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: linkCode }),
    }),
  )).json()).studentId;

  // second user tries to view it
  const { cookie: otherCookie } = await signupAndLogin("isolation_other");
  const res = await app.request(
    new Request(`http://localhost/dashboard/student/${studentId}`, {
      headers: { "Cookie": otherCookie },
    }),
  );
  assertEquals(res.status, 404);
});

Deno.test("POST /dashboard/student rejects invalid names", async () => {
  const { cookie } = await signupAndLogin("badnamesam");
  for (const name of ["<script>alert(1)</script>", "", "   "]) {
    const req = new Request("http://localhost/dashboard/student", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "Cookie": cookie },
      body: `name=${encodeURIComponent(name)}`,
    });
    const res = await app.request(req);
    assertEquals(res.status, 400);
  }
});

// --- JSON API edge cases (no auth required on these endpoints) ---

Deno.test("POST /api/link with malformed/empty JSON returns 400 (not 500)", async () => {
  for (const body of ["", "not-json", "[]", "42"]) {
    const req = new Request("http://localhost/api/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
    const res = await app.request(req);
    assertEquals(res.status, 400);
  }
});

Deno.test("POST /api/link rejects invalid code format", async () => {
  const res = await app.request(
    new Request("http://localhost/api/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: "ab" }),
    }),
  );
  assertEquals(res.status, 400);
});

Deno.test("POST /api/link with unknown code returns 400", async () => {
  const res = await app.request(
    new Request("http://localhost/api/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: "ZZZZ" }),
    }),
  );
  assertEquals(res.status, 400);
});

Deno.test("POST /api/progress with malformed JSON returns 400", async () => {
  const res = await app.request(
    new Request("http://localhost/api/progress", {
      method: "POST",
      headers: { "X-Student-ID": "xyz", "Content-Type": "application/json" },
      body: "not-json",
    }),
  );
  assertEquals(res.status, 400);
});

Deno.test("POST /api/progress rejects non-object payloads", async () => {
  for (const payload of ["[1,2,3]", '"hello"', "null"]) {
    const res = await app.request(
      new Request("http://localhost/api/progress", {
        method: "POST",
        headers: { "X-Student-ID": "xyz", "Content-Type": "application/json" },
        body: payload,
      }),
    );
    assertEquals(res.status, 400);
  }
});

Deno.test("POST /api/progress rejects oversized payloads (413)", async () => {
  const big = JSON.stringify({ a: "x".repeat(500 * 1024) });
  const res = await app.request(
    new Request("http://localhost/api/progress", {
      method: "POST",
      headers: { "X-Student-ID": "xyz", "Content-Type": "application/json" },
      body: big,
    }),
  );
  assertEquals(res.status, 413);
});

// --- per-profile linking: two children, one tablet ---

Deno.test("Two device profiles link to their own student and sync only their own progress", async () => {
  const { cookie } = await signupAndLogin("twokids");
  await addStudent(cookie, "Ada");
  await addStudent(cookie, "Ben");
  const rows = await studentsOn(cookie);
  const ada = rows.find((r) => r.name === "Ada")!;
  const ben = rows.find((r) => r.name === "Ben")!;
  assert(ada && ben, "both students should be listed on the dashboard");
  assertEquals(rows.length, 2);

  // Device profile p1 links with Ada's code, p2 with Ben's — each profile keeps
  // its own pop.<profileId>.studentId, so the codes must resolve to different
  // students and each student's record stays its own.
  const adaLink = await (await link({ code: ada.code, name: "Ada" })).json();
  const benLink = await (await link({ code: ben.code, name: "Ben" })).json();
  assertEquals(adaLink.studentId, ada.id);
  assertEquals(benLink.studentId, ben.id);
  assert(adaLink.studentId !== benLink.studentId, "profiles must link to different students");

  const today = localToday();
  assertEquals(
    (await sync(adaLink.studentId, {
      progress: { spell: { "ada-word": { seen: 3, right: 3 } } },
      activity: { [today]: { "spell-it": 4 } },
      time: { [today]: 300 },
      streak: { last: today, count: 2 },
      level: "found",
    })).status,
    200,
  );
  assertEquals(
    (await sync(benLink.studentId, {
      progress: { tables: { "ben-fact": { seen: 2, right: 1 } } },
      activity: { [today]: { tables: 6 } },
      time: { [today]: 120 },
      level: "y34",
    })).status,
    200,
  );
  // Ada plays again: her second sync must not touch Ben's record.
  await sync(adaLink.studentId, {
    progress: { spell: { "ada-word": { seen: 4, right: 4 } } },
    activity: { [today]: { "spell-it": 8 } },
    time: { [today]: 600 },
    level: "found",
  });

  const adaPage = await body(`/dashboard/student/${ada.id}`, cookie);
  const benPage = await body(`/dashboard/student/${ben.id}`, cookie);
  assertStringIncludes(adaPage, "ada-word");
  assert(!adaPage.includes("ben-fact"), "Ada's dashboard must not show Ben's progress");
  assertStringIncludes(benPage, "ben-fact");
  assert(!benPage.includes("ada-word"), "Ben's dashboard must not show Ada's progress");

  const adaReport = await body(`/dashboard/student/${ada.id}/report`, cookie);
  const benReport = await body(`/dashboard/student/${ben.id}/report`, cookie);
  // Ada practised 10 minutes today, Ben 2 — in both the summary and the report.
  assertStringIncludes(adaReport, ">10<");
  assertStringIncludes(benReport, ">2<");
  assert(!adaReport.includes("ben-fact"), "Ada's report must not carry Ben's facts");
  assert(!benReport.includes("ada-word"), "Ben's report must not carry Ada's words");
});

// --- class codes ---

Deno.test("A class code joins children to the account and the class page aggregates them", async () => {
  const { cookie } = await signupAndLogin("teacher");
  const noCode = await body("/dashboard/class", cookie);
  assertStringIncludes(noCode, "No class code yet");

  const made = await app.request(
    new Request("http://localhost/dashboard/class/code", { method: "POST", headers: { Cookie: cookie } }),
  );
  assertEquals(made.status, 302);
  const classHtml = await body("/dashboard/class", cookie);
  const codeMatch = /link-code">([A-Z0-9]{6})</.exec(classHtml);
  assert(codeMatch, "the class page should print the class code");
  const classCode = codeMatch![1];

  // Two children on two devices join with the class code alone; the name comes
  // from their own profile, so the teacher never types it.
  const ruby = await (await link({ code: classCode, name: "Ruby" })).json();
  const mateo = await (await link({ code: classCode, name: "Mateo" })).json();
  assertEquals(ruby.name, "Ruby");
  assertEquals(mateo.name, "Mateo");
  assert(ruby.studentId !== mateo.studentId, "each child gets their own student record");

  const today = localToday();
  await sync(ruby.studentId, {
    progress: masteredSpellMap(),
    activity: { [today]: { "spell-it": 7 } },
    time: { [today]: 600 },
    level: "y34",
  });
  await sync(mateo.studentId, {
    progress: { tables: { "7 × 8 = 56": { seen: 4, right: 1 } } },
    activity: { [today]: { tables: 3 } },
    time: { [today]: 120 },
    level: "y56",
  });

  const page = await body("/dashboard/class", cookie);
  assertStringIncludes(page, "Ruby");
  assertStringIncludes(page, "Mateo");
  assertStringIncludes(page, classCode);
  assertStringIncludes(page, "10 min"); // Ruby's 600 s
  assertStringIncludes(page, "2 min"); // Mateo's 120 s
  assertStringIncludes(page, "1 secure"); // Ruby mastered Spell It
  assertStringIncludes(page, "0 secure"); // Mateo has nothing secure
  assertStringIncludes(page, "Today".toLowerCase() === "today" ? ">today<" : "today"); // both active today
  assertStringIncludes(page, "still learning");
  // the drill-down the class row points at is the existing per-student page
  assertStringIncludes(page, `/dashboard/student/${ruby.studentId}`);
  assertStringIncludes(page, `/dashboard/student/${ruby.studentId}/report`);

  // rotating the code stops the old one working but keeps the children
  const rotated = await app.request(
    new Request("http://localhost/dashboard/class/code", { method: "POST", headers: { Cookie: cookie } }),
  );
  assertEquals(rotated.status, 302);
  const newCode = /link-code">([A-Z0-9]{6})</.exec(await body("/dashboard/class", cookie))![1];
  assert(newCode !== classCode, "a rotated class code must be a different code");
  assertEquals((await link({ code: classCode, name: "Late" })).status, 400);
  assertStringIncludes(await body("/dashboard/class", cookie), "Ruby"); // still on the list
});

Deno.test("The class view is private to its account", async () => {
  const unauth = await get("/dashboard/class");
  assertEquals(unauth.status, 302);
  assertEquals(unauth.headers.get("location"), "/login");

  const { cookie: teacher } = await signupAndLogin("classowner");
  await app.request(
    new Request("http://localhost/dashboard/class/code", { method: "POST", headers: { Cookie: teacher } }),
  );
  const classCode = /link-code">([A-Z0-9]{6})</.exec(await body("/dashboard/class", teacher))![1];
  const joined = await (await link({ code: classCode, name: "Solo" })).json();

  const { cookie: stranger } = await signupAndLogin("nottheteacher");
  const theirView = await body("/dashboard/class", stranger);
  assert(!theirView.includes("Solo"), "another account's class list must not show the class");
  assert(theirView.includes("No students linked yet") || theirView.includes("No class code yet"));
  assertEquals((await get(`/dashboard/student/${joined.studentId}`, stranger)).status, 404);
});

Deno.test("A class code needs a valid name, and an unknown code is rejected", async () => {
  const unknown = await link({ code: "QQQQQQ", name: "Nobody" });
  assertEquals(unknown.status, 400);

  const { cookie } = await signupAndLogin("namelessclass");
  await app.request(
    new Request("http://localhost/dashboard/class/code", { method: "POST", headers: { Cookie: cookie } }),
  );
  const classCode = /link-code">([A-Z0-9]{6})</.exec(await body("/dashboard/class", cookie))![1];
  // A device with no usable profile name still joins, under a neutral label —
  // the name is a label, never a way in.
  const joined = await (await link({ code: classCode, name: "<script>alert(1)</script>" })).json();
  assertEquals(joined.name, "Student");
  const page = await body("/dashboard/class", cookie);
  assert(!page.includes("<script>alert(1)</script>"), "a hostile name must never be rendered");
});

// --- weekly report ---

Deno.test("The weekly report requires the owner's session", async () => {
  const { cookie } = await signupAndLogin("reportowner");
  await addStudent(cookie, "Ruby R");
  const ruby = (await studentsOn(cookie)).find((r) => r.name === "Ruby R")!;

  const unauth = await get(`/dashboard/student/${ruby.id}/report`);
  assertEquals(unauth.status, 302);
  assertEquals(unauth.headers.get("location"), "/login");

  const { cookie: other } = await signupAndLogin("reportstranger");
  assertEquals((await get(`/dashboard/student/${ruby.id}/report`, other)).status, 404);
  assertEquals((await get(`/dashboard/student/${ruby.id}/report`, cookie)).status, 200);
});

Deno.test("The weekly report prints on one A4 page with the child's week on it", async () => {
  const { cookie } = await signupAndLogin("reportpage");
  await addStudent(cookie, "Imogen");
  const imogen = (await studentsOn(cookie)).find((r) => r.name === "Imogen")!;
  const linked = await (await link({ code: imogen.code, name: "Imogen" })).json();

  const today = localToday();
  const progress = masteredSpellMap();
  progress.tables = {
    "7 × 8 = 56": { seen: 4, right: 1 },
    "6 × 9 = 54": { seen: 4, right: 4 },
    "12 × 3 = 36": { seen: 2, right: 1 },
  };
  await sync(linked.studentId, {
    progress,
    activity: { [today]: { "spell-it": 6, tables: 4 } },
    time: { [today]: 900 },
    streak: { last: today, count: 3 },
    level: "y34",
  });

  const res = await get(`/dashboard/student/${imogen.id}/report`, cookie);
  assertEquals(res.status, 200);
  const html = await res.text();

  assertStringIncludes(html, "<h1>Imogen — weekly report</h1>");
  assertStringIncludes(html, "@page { size: A4 portrait");
  assertStringIncludes(html, "Secure skills (1)"); // Spell It
  assertStringIncludes(html, "Spell It");
  assertStringIncludes(html, "Practise next");
  assertStringIncludes(html, "7 × 8 = 56"); // the shakiest fact, from the child's own data
  assertStringIncludes(html, "Table Dash — 1 of 4 right");
  assertStringIncludes(html, "Day streak");
  assertStringIncludes(html, ">3<"); // streak
  assertStringIncludes(html, "Minutes this week");
  assertStringIncludes(html, ">15<"); // 900 s
  assertStringIncludes(html, "Send to teacher");
  assertStringIncludes(html, "Pop Learning — weekly report for Imogen"); // the copy block
  // seven day cells, one per weekday, and no email is implied anywhere
  assertEquals([...html.matchAll(/class="day[ "]/g)].length, 7);
  assert(!/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(html), "the report must not imply an email address");
});

// --- /api/sync validation (the per-profile sync endpoint) ---

Deno.test("POST /api/sync rejects an unlinked device and malformed parts", async () => {
  const noHeader = await app.request(
    new Request("http://localhost/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ progress: {} }),
    }),
  );
  assertEquals(noHeader.status, 400);

  for (const payload of ['["a"]', '"hi"', "null", "not-json"]) {
    const res = await app.request(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Student-ID": "sync-edge" },
        body: payload,
      }),
    );
    assertEquals(res.status, 400);
  }
  // a part of the wrong shape is a 400, not a silent overwrite
  for (const bad of [{ progress: [] }, { activity: [] }, { time: "9" }, { overrides: 3 }, { streak: [] }]) {
    assertEquals((await sync("sync-edge", bad)).status, 400);
  }
  // oversized bodies are refused before they are parsed
  assertEquals((await sync("sync-edge", { progress: { a: "x".repeat(500 * 1024) } })).status, 413);
});

Deno.test("POST /api/sync keeps a part it was not sent, and ignores an unknown band", async () => {
  const { cookie } = await signupAndLogin("syncparts");
  await addStudent(cookie, "Partial");
  const student = (await studentsOn(cookie)).find((r) => r.name === "Partial")!;
  const linked = await (await link({ code: student.code, name: "Partial" })).json();
  const today = localToday();

  await sync(linked.studentId, {
    progress: { spell: { sun: { seen: 2, right: 2 } } },
    activity: { [today]: { "spell-it": 3 } },
    time: { [today]: 300 },
    level: "y34",
  });
  // a later sync that only carries progress must not blank the minutes
  assertEquals(
    (await sync(linked.studentId, { progress: { spell: { sun: { seen: 3, right: 3 } } } })).status,
    200,
  );
  const page = await body("/dashboard/class", cookie);
  assertStringIncludes(page, "5 min");

  // a band the plan does not know is dropped rather than stored
  assertEquals((await sync(linked.studentId, { level: "not-a-band" })).status, 200);
  assertStringIncludes(await body(`/dashboard/student/${student.id}/report`, cookie), "Letter Patterns");
});

// --- the stage a child's own device pinned is the stage the report names ---

Deno.test("A pinned stage from the device is what the class page and report show", async () => {
  const C = (globalThis as any).PopPlanCore;
  const { cookie } = await signupAndLogin("pinnedstage");
  await addStudent(cookie, "Pinned");
  const pinned = (await studentsOn(cookie)).find((r) => r.name === "Pinned")!;
  const linked = await (await link({ code: pinned.code, name: "Pinned" })).json();

  // The screener (or a grown-up stepper) pins the stage; the device sends the
  // pins it is playing under, and the grown-up pages must agree with the device.
  const stages = C.trackStages("y34", "reading");
  const pin = 3;
  assertEquals(
    (await sync(linked.studentId, {
      progress: { spell: { sun: { seen: 2, right: 2 } } },
      overrides: { reading: pin },
      level: "y34",
    })).status,
    200,
  );

  // names like "Spelling & Check" are HTML-escaped on the way out
  const stageName = String(stages[pin].name).replace(/&/g, "&amp;");
  const report = await body(`/dashboard/student/${pinned.id}/report`, cookie);
  assertStringIncludes(report, `Reading stage ${pin + 1}/${stages.length}`);
  assertStringIncludes(report, stageName);
  assertStringIncludes(report, `Reading stage: ${stageName} of ${stages.length}`);
  assertStringIncludes(await body("/dashboard/class", cookie), stageName);
});

// --- removing a child ---

Deno.test("A teacher can remove a child, and the removal is private to the account", async () => {
  const { cookie } = await signupAndLogin("remover");
  await addStudent(cookie, "Wrong Entry");
  await addStudent(cookie, "Staying");
  const rows = await studentsOn(cookie);
  const wrong = rows.find((r) => r.name === "Wrong Entry")!;
  const staying = rows.find((r) => r.name === "Staying")!;
  const linked = await (await link({ code: wrong.code, name: "Wrong Entry" })).json();
  await sync(linked.studentId, { progress: { spell: { sun: { seen: 1, right: 1 } } } });

  // another account cannot delete it
  const { cookie: stranger } = await signupAndLogin("removerstranger");
  const notTheirs = await app.request(
    new Request(`http://localhost/dashboard/student/${wrong.id}/delete`, {
      method: "POST",
      headers: { Cookie: stranger },
    }),
  );
  assertEquals(notTheirs.status, 404);
  assertEquals((await get(`/dashboard/student/${wrong.id}`, cookie)).status, 200);

  // the owner can, and it takes the link code and the record with it
  const removed = await app.request(
    new Request(`http://localhost/dashboard/student/${wrong.id}/delete`, {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/x-www-form-urlencoded" },
      body: "back=class",
    }),
  );
  assertEquals(removed.status, 302);
  assertEquals(removed.headers.get("location"), "/dashboard/class");
  const dash = await body("/dashboard", cookie);
  assert(!dash.includes("Wrong Entry"), "the removed child should be gone from the dashboard");
  assertStringIncludes(dash, "Staying");
  assertEquals((await get(`/dashboard/student/${wrong.id}`, cookie)).status, 404);
  assertEquals((await get(`/dashboard/student/${wrong.id}/report`, cookie)).status, 404);
  assertEquals((await link({ code: wrong.code, name: "Wrong Entry" })).status, 400); // code retired
  // a second delete of the same child is a 404, not a crash
  assertEquals(
    (await app.request(
      new Request(`http://localhost/dashboard/student/${wrong.id}/delete`, {
        method: "POST",
        headers: { Cookie: cookie },
      }),
    )).status,
    404,
  );
  assert(staying.id !== wrong.id);
});

// --- class joins are rate limited per device ---

Deno.test("A device cannot join a class code without limit", async () => {
  const { cookie } = await signupAndLogin("joinlimit");
  await app.request(
    new Request("http://localhost/dashboard/class/code", { method: "POST", headers: { Cookie: cookie } }),
  );
  const classCode = /link-code">([A-Z0-9]{6})</.exec(await body("/dashboard/class", cookie))![1];

  const device = "203.0.113.9";
  let lastStatus = 0, lastError = "";
  for (let i = 0; i < 13; i++) {
    const res = await link({ code: classCode, name: "Kid " + i }, device);
    lastStatus = res.status;
    if (res.status === 429) {
      lastError = (await res.json()).error;
      break;
    }
    assertEquals(res.status, 200);
  }
  assertEquals(lastStatus, 429);
  assertStringIncludes(lastError, "Too many joins");
  // a different device is unaffected by another's burst
  assertEquals((await link({ code: classCode, name: "Someone Else" }, "198.51.100.4")).status, 200);
});
