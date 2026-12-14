/** @jsx jsx */
/** @jsxFrag Fragment */
import { Hono } from "npm:hono";
import { HTTPException } from "npm:hono/http-exception";
import { serveStatic } from "npm:hono/deno";
import { deleteCookie, getCookie, setCookie } from "npm:hono/cookie";
import { Fragment, jsx } from "npm:hono/jsx";
// Pure logic, shared with the offline PWA (and unit tested there): the plan
// owns the games/bands/stage ladders, the teacher view turns a child's stored
// numbers into the summary the class table and the weekly report render.
import "./shared/plan-core.js";
import "./shared/teacher-core.js";

type AppVariables = { userId: string };
const app = new Hono<{ Variables: AppVariables }>();
const kv = await Deno.openKv();
const PlanCore = (globalThis as any).PopPlanCore;
const Teacher = (globalThis as any).PopTeacherCore;

// Basic Layout Component
const Layout = (props: { title: string; children?: any }) => (
  <html>
    <head>
      <title>{props.title} - Pop Learning</title>
      <link rel="stylesheet" href="/shared/pop.css" />
      <link rel="stylesheet" href="/shared/parent-ui.css" />
      <style>
        {`
          .dashboard-container { font-family: system-ui, sans-serif; padding: 2rem; max-width: 800px; margin: 0 auto; width: 100%; box-sizing: border-box; }
          .dashboard-card { background: white; padding: 2rem; border-radius: 12px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); margin-bottom: 2rem; color: #333; }
          input, button { padding: 0.5rem 1rem; font-size: 1rem; border-radius: 8px; border: 1px solid #ccc; margin-right: 1rem; }
          button { background: var(--c1, #FF6B6B); color: white; border: none; cursor: pointer; font-weight: bold;}
          button:hover { filter: brightness(1.1); }
          .link-code { font-family: monospace; font-size: 1.5rem; background: #eee; padding: 0.2rem 0.5rem; border-radius: 4px; letter-spacing: 2px;}
          ul { list-style: none; padding: 0; }
          .auth-form { display: flex; flex-direction: column; gap: 0.9rem; }
          .auth-form label { display: flex; flex-direction: column; gap: 0.35rem; font-weight: 600; font-size: 0.9rem; color: #444; }
          .auth-form input { padding: 0.7rem 0.85rem; font-size: 1rem; border-radius: 10px; border: 1px solid #cbd0d8; width: 100%; box-sizing: border-box; }
          .auth-form input:focus { outline: 3px solid #a5d8ff; outline-offset: 0; border-color: #4dabf7; }
          .auth-form button { margin: 0; padding: 0.8rem 1rem; border-radius: 10px; width: 100%; font-size: 1.05rem; }
          .auth-sub { color: #666; margin-top: 0; }
          .auth-alt { margin: 1.2rem 0 0; text-align: center; font-size: 0.92rem; color: #555; }
          .auth-alt a { color: var(--c2, #4dabf7); font-weight: 700; }
        `}
      </style>
    </head>
    <body style="background: var(--bg, #FFFBEB); display: block;">
      <div class="dashboard-container">
        <header style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 2rem; color: #333;">
          <h1 style="margin: 0;">🎈 Pop Learning Dashboard</h1>
          <div style="display: flex; gap: 1rem; align-items: center;">
            <a href="/" style="color: var(--ink);">Back to Game</a>
            <form method="post" action="/logout" style="margin: 0;">
              <button
                type="submit"
                style="background: var(--c4, #999); padding: 0.3rem 0.8rem; font-size: 0.85rem;"
              >
                Log out
              </button>
            </form>
          </div>
        </header>
        {props.children}
      </div>
    </body>
  </html>
);

// --- Auth ---
// Sessions are random tokens stored in KV (never a guessable fixed value), so
// a client can't just set session_id themselves. Cookie is hardened and
// HttpOnly, so browser JS can't read it either.
const SESSION_COOKIE = "pop_session";
const IS_PRODUCTION = !!Deno.env.get("DENO_DEPLOYMENT_ID");
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const PBKDF2_ITERATIONS = 100_000;

const te = new TextEncoder();

// --- Password hashing (WebCrypto PBKDF2; no external deps) ---
async function hashPassword(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    te.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: te.encode(salt), iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    key,
    256,
  );
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Constant-time string compare to avoid timing side-channels.
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// --- User + session helpers ---
type User = {
  userId: string;
  email: string;
  displayName: string;
  passwordHash: string;
  salt: string;
  createdAt: number;
};

async function userById(userId: string): Promise<User | null> {
  return (await kv.get<User>(["users", userId])).value || null;
}

async function userByEmail(email: string): Promise<User | null> {
  const userId = (await kv.get<string>(["users_by_email", email])).value;
  if (!userId) return null;
  return userById(userId);
}

const authMiddleware = async (c: any, next: any) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return c.redirect("/login");
  const session = await kv.get<{ userId: string }>(["sessions", token]);
  if (!session.value || !(await userById(session.value.userId))) {
    return c.redirect("/login");
  }
  c.set("userId", session.value.userId);
  await next();
};

const setSession = async (c: any, userId: string) => {
  const token = crypto.randomUUID();
  await kv.set(["sessions", token], { userId, createdAt: Date.now() }, {
    expireIn: SESSION_TTL_MS,
  });
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: IS_PRODUCTION,
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
  return token;
};

const clearSession = async (c: any) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    await kv.delete(["sessions", token]);
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
  }
};

// --- Global error handler: never leak stack traces to clients ---
app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse();
  console.error("Unhandled error:", err);
  return c.json({ error: "Internal server error" }, 500);
});

// --- Security headers: applied to every response ---
app.use("*", async (c, next) => {
  await next();
  c.res.headers.set("X-Content-Type-Options", "nosniff");
  c.res.headers.set("X-Frame-Options", "DENY");
  c.res.headers.set("Referrer-Policy", "same-origin");
  if (IS_PRODUCTION) {
    c.res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  }
});

// --- Routes ---

// --- Grown-up view: one child's stored numbers, read once ---
// The class table, a child's drill-down and the weekly report all show the same
// child, so they all go through here: if they read KV separately they could
// disagree about what happened this week.
type StudentData = {
  student: any;
  progress: any;
  activity: any;
  streak: any;
  time: any;
  overrides: any;
  meta: any;
};

/** The grown-up's "today" in the server's own timezone, as YYYY-MM-DD. */
function localToday(): string {
  const d = new Date();
  const pad = (n: number) => (n < 10 ? "0" + n : String(n));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function listStudents(parentId: string): Promise<any[]> {
  const out: any[] = [];
  for await (const res of kv.list({ prefix: ["students", parentId] })) out.push(res.value);
  return out;
}

async function loadStudentData(student: any): Promise<StudentData> {
  const id = student.id;
  const [progress, activity, streak, time, overrides, meta] = await Promise.all([
    kv.get(["progress", id]),
    kv.get(["activity", id]),
    kv.get(["streak", id]),
    kv.get(["time", id]),
    kv.get(["overrides", id]),
    kv.get(["student_meta", id]),
  ]);
  return {
    student,
    progress: progress.value || {},
    activity: activity.value || {},
    streak: streak.value || null,
    time: time.value || {},
    // The stage pins are their own KV row (that is what /api/sync writes), so
    // they must be read from there: a pinned stage is what the child's own
    // device shows, and the report would otherwise name a different one.
    overrides: overrides.value || {},
    meta: meta.value || {},
  };
}

/** Band, stage, streak, minutes, mastered-vs-shaky and the week's grid for one
    child — computed from what the device actually sent, never from a guess. */
function studentSummary(d: StudentData) {
  return Teacher.summary({
    progress: d.progress,
    activity: d.activity,
    streak: d.streak,
    time: d.time,
    level: d.meta?.level,
    overrides: d.overrides,
    today: localToday(),
  });
}

// --- accounts: students ---
const MAX_CLASS_STUDENTS = 100;

/** A class code is meant to be handed round a whole class, so the join it
    unlocks is the one unauthenticated write here that can create rows. A
    per-device ceiling keeps a bored child (or a leaked code) from filling the
    class list; it is a speed bump, not a wall, so it is deliberately generous
    and forgets: past the window the device may join again. */
const JOIN_WINDOW_MS = 10 * 60 * 1000;
const JOIN_MAX_PER_WINDOW = 12;
const joinHits = new Map<string, number[]>();

/** The caller's device, as far as we can tell. Behind a proxy the forward
    header is the real answer; a browser talking to the server directly has
    neither, so everyone shares the "unknown" bucket (which only makes the
    ceiling stricter for a single-device deployment). */
function callerKey(c: any): string {
  const fwd = c.req.header("x-forwarded-for");
  const ip = (fwd ? fwd.split(",")[0] : c.req.header("x-real-ip")) || "unknown";
  return String(ip).trim();
}

function joinsUsed(key: string): number {
  const now = Date.now();
  const hits = (joinHits.get(key) || []).filter((t) => now - t < JOIN_WINDOW_MS);
  joinHits.set(key, hits);
  return hits.length;
}

function noteJoin(key: string) {
  const hits = joinHits.get(key) || [];
  hits.push(Date.now());
  joinHits.set(key, hits);
}

/** Drop a student and everything filed under them, so a class list can be
    corrected (a sibling joined by mistake, a duplicate from a second device).
    Only the owning account can do this, and only its own student. */
async function removeStudent(parentId: string, studentId: string): Promise<boolean> {
  const res = await kv.get<any>(["students", parentId, studentId]);
  const student = res.value;
  if (!student) return false;
  await kv.delete(["students", parentId, studentId]);
  if (student.code) {
    const linked = await kv.get(["link_codes", student.code]);
    if (linked.value === studentId) await kv.delete(["link_codes", student.code]);
  }
  for (const part of ["progress", "activity", "streak", "time", "overrides", "student_meta"]) {
    await kv.delete([part, studentId]);
  }
  return true;
}

/** A unique 4-letter personal link code. */
async function newLinkCode(): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const candidate = Math.random().toString(36).substring(2, 6).toUpperCase();
    if (!(await kv.get(["link_codes", candidate])).value) return candidate;
  }
  throw new HTTPException(500, { message: "Could not allocate a link code" });
}

/** Create a student on an account and give it its own 4-letter code, so a child
    who joined with the class code can also be re-linked on a second device. */
async function createStudent(parentId: string, name: string, extra: any = {}) {
  const studentId = crypto.randomUUID();
  const code = await newLinkCode();
  const student = { id: studentId, name, code, parentId, createdAt: Date.now(), ...extra };
  await kv.set(["students", parentId, studentId], student);
  await kv.set(["link_codes", code], studentId);
  return student;
}

/** The account's one class code, or null when it has never asked for one. */
async function classCodeFor(parentId: string): Promise<string | null> {
  const res = await kv.get<{ code: string }>(["classes", parentId]);
  return res.value?.code || null;
}

/** Issue a fresh 6-character class code and retire the old one: a code that has
    been screenshotted for a class that has moved on stops working. Students who
    joined with it stay on the account — they are the class. */
async function rotateClassCode(parentId: string): Promise<string> {
  const old = await classCodeFor(parentId);
  let code = "";
  for (let i = 0; i < 10; i++) {
    const candidate = Math.random().toString(36).substring(2, 8).toUpperCase();
    if (
      candidate.length === 6 && !(await kv.get(["class_codes", candidate])).value &&
      !(await kv.get(["link_codes", candidate])).value
    ) {
      code = candidate;
      break;
    }
  }
  if (!code) throw new HTTPException(500, { message: "Could not allocate a class code" });
  await kv.set(["class_codes", code], parentId);
  await kv.set(["classes", parentId], { code, createdAt: Date.now() });
  if (old && old !== code) await kv.delete(["class_codes", old]);
  return code;
}

// --- Auth pages ---
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const AuthLayout = (props: { title: string; error?: boolean; children?: any }) => (
  <Layout title={props.title}>
    <div class="dashboard-card" style="max-width:460px; margin:0 auto;">
      {props.error
        ? (
          <p style="color:#c00; font-weight:600;">
            That didn't work — please check your details and try again.
          </p>
        )
        : null}
      {props.children}
    </div>
  </Layout>
);

app.get("/login", (c) => {
  const error = c.req.query("error");
  return c.html(
    <AuthLayout title="Login" error={!!error}>
      <h2>Parent / Teacher Login</h2>
      <form method="post" action="/login" class="auth-form">
        <label>
          Email<input type="email" name="email" placeholder="you@school.edu" required autocomplete="email" />
        </label>
        <label>
          Password<input
            type="password"
            name="password"
            placeholder="Your password"
            required
            autocomplete="current-password"
          />
        </label>
        <button type="submit">Log in</button>
      </form>
      <p class="auth-alt">
        New here? <a href="/signup">Create an account</a>
      </p>
    </AuthLayout>,
  );
});

app.post("/login", async (c) => {
  const body = await c.req.parseBody();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const user = await userByEmail(email);
  if (!user) return c.redirect("/login?error=1");
  const hash = await hashPassword(password, user.salt);
  if (!safeEqual(hash, user.passwordHash)) return c.redirect("/login?error=1");
  await setSession(c, user.userId);
  return c.redirect("/dashboard");
});

app.get("/signup", (c) => {
  const error = c.req.query("error");
  return c.html(
    <AuthLayout title="Sign up" error={!!error}>
      <h2>Create an account</h2>
      <p class="auth-sub">Track your child's or class's progress across devices.</p>
      <form method="post" action="/signup" class="auth-form">
        <label>
          Your name<input
            type="text"
            name="displayName"
            placeholder="e.g. Sam Jones"
            required
            maxlength="60"
            autocomplete="name"
          />
        </label>
        <label>
          Email<input type="email" name="email" placeholder="you@school.edu" required autocomplete="email" />
        </label>
        <label>
          Password<input
            type="password"
            name="password"
            placeholder="At least 8 characters"
            required
            minlength="8"
            autocomplete="new-password"
          />
        </label>
        <label>
          Confirm password<input
            type="password"
            name="confirm"
            placeholder="Repeat password"
            required
            minlength="8"
            autocomplete="new-password"
          />
        </label>
        <button type="submit">Create account</button>
      </form>
      <p class="auth-alt">
        Already have an account? <a href="/login">Log in</a>
      </p>
    </AuthLayout>,
  );
});

app.post("/signup", async (c) => {
  const body = await c.req.parseBody();
  const displayName = String(body.displayName || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const confirm = String(body.confirm || "");

  if (!displayName) return c.redirect("/signup?error=1");
  if (!EMAIL_RE.test(email) || email.length > 120) return c.redirect("/signup?error=1");
  if (password.length < 8 || password.length > 200) return c.redirect("/signup?error=1");
  if (password !== confirm) return c.redirect("/signup?error=1");

  if (await userByEmail(email)) return c.redirect("/signup?error=1");

  const userId = crypto.randomUUID();
  const salt = randomSalt();
  const passwordHash = await hashPassword(password, salt);
  const user: User = { userId, email, displayName, salt, passwordHash, createdAt: Date.now() };

  // Guard against a race where two sign-ups use the same email (atomic check).
  const emailRes = await kv
    .atomic()
    .check({ key: ["users_by_email", email], versionstamp: null })
    .set(["users_by_email", email], userId)
    .commit();
  if (!emailRes.ok) return c.redirect("/signup?error=1");
  await kv.set(["users", userId], user);

  await setSession(c, userId);
  return c.redirect("/dashboard");
});

app.post("/logout", authMiddleware, async (c) => {
  await clearSession(c);
  return c.redirect("/login");
});

app.get("/dashboard", authMiddleware, async (c) => {
  const userId = c.get("userId");
  const students = await listStudents(userId);

  return c.html(
    <Layout title="Dashboard">
      <div class="dashboard-card">
        <h2>Your Students</h2>
        {students.length === 0 ? <p>No students added yet.</p> : (
          <ul>
            {students.map((s) => (
              <li style="margin-bottom: 1rem; display: flex; align-items: center; gap: 1rem; flex-wrap: wrap;">
                <strong style="font-size: 1.2rem; min-width: 100px;">{s.name}</strong>
                <span>
                  Link Code: <span class="link-code">{s.code}</span>
                </span>
                <a href={`/dashboard/student/${s.id}`} style="margin-left: auto;">View Progress</a>
                <a href={`/dashboard/student/${s.id}/report`}>Weekly Report</a>
                <form
                  method="post"
                  action={`/dashboard/student/${s.id}/delete`}
                  style="margin: 0;"
                  onsubmit="return confirm('Remove this child and their practice record? This cannot be undone.');"
                >
                  <button
                    type="submit"
                    style="background: none; border: none; padding: 0; color: #b23b3b; font: inherit; text-decoration: underline; cursor: pointer;"
                  >
                    Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <hr style="margin: 2rem 0; border: none; border-top: 1px solid #eee;" />
        <h3>Add Student</h3>
        <form method="post" action="/dashboard/student">
          <input type="text" name="name" placeholder="Student Name" required />
          <button type="submit">Add Student</button>
        </form>
      </div>
      <div class="dashboard-card">
        <h2>Teaching a class?</h2>
        <p class="auth-sub">
          A class code links every child in one go — they enter it once on their device and appear on the{" "}
          <a href="/dashboard/class">class list</a> with their own band, minutes and skills.
        </p>
        <a href="/dashboard/class">
          <button type="button">Open class view</button>
        </a>
      </div>
    </Layout>,
  );
});

app.post("/dashboard/student", authMiddleware, async (c) => {
  const body = await c.req.parseBody();
  const name = String(body.name || "").trim();
  if (!NAME_RE.test(name)) {
    throw new HTTPException(400, { message: "Invalid student name" });
  }
  await createStudent(c.get("userId"), name);
  return c.redirect("/dashboard");
});

// Removing a child is part of running a class list: a sibling joins by mistake,
// a second device makes a duplicate, a term ends. It deletes that child's rows
// and their link code, and nothing outside the account can reach it.
app.post("/dashboard/student/:id/delete", authMiddleware, async (c) => {
  const parentId = c.get("userId");
  const studentId = c.req.param("id");
  const body = await c.req.parseBody();
  const removed = await removeStudent(parentId, studentId);
  if (!removed) throw new HTTPException(404, { message: "Student not found" });
  return c.redirect(String(body.back || "") === "class" ? "/dashboard/class" : "/dashboard");
});

// --- Class view: every child on the account, side by side ---
// A teacher wants one page: who is in the class, where each child sits, who has
// practised and who has gone quiet, and which skills are secure. The per-child
// drill-down is the same page a parent gets.
app.get("/dashboard/class", authMiddleware, async (c) => {
  const userId = c.get("userId");
  const [code, students] = await Promise.all([classCodeFor(userId), listStudents(userId)]);
  const rows = await Promise.all(students.map(async (s) => ({
    student: s,
    sum: studentSummary(await loadStudentData(s)),
  })));
  // A child who has never played yet has nothing to act on, so those rows sink
  // to the bottom (by name) instead of burying the class. Among the children who
  // have played, the quietest comes first — that is where a teacher should look.
  rows.sort((a, b) => {
    const la = a.sum.lastActive;
    const lb = b.sum.lastActive;
    if (!la && !lb) return a.student.name.localeCompare(b.student.name);
    if (!la) return 1;
    if (!lb) return -1;
    return la < lb ? -1 : la > lb ? 1 : a.student.name.localeCompare(b.student.name);
  });

  return c.html(
    <Layout title="Class">
      <div class="dashboard-card">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap;">
          <h2 style="margin: 0;">Class: {rows.length} student{rows.length === 1 ? "" : "s"}</h2>
          <a href="/dashboard">← Back to Dashboard</a>
        </div>
        <p class="auth-sub" style="margin-top: 0.8rem;">
          Share the class code below: a child enters it in the Grown-up Corner and is added to this list under
          their own name, with their own band, minutes and skills.
        </p>
        {code
          ? (
            <p>
              Class code: <span class="link-code">{code}</span>
            </p>
          )
          : <p class="auth-sub">No class code yet — create one to let children join.</p>}
        <form method="post" action="/dashboard/class/code" style="margin: 1rem 0;">
          <button type="submit">{code ? "Replace class code" : "Create class code"}</button>
        </form>

        {rows.length === 0
          ? <p>No students linked yet. Share the class code, or add a student from the dashboard.</p>
          : (
            <table style="width: 100%; border-collapse: collapse; margin-top: 1.5rem; font-size: 0.95rem;">
              <thead>
                <tr style="text-align: left; border-bottom: 2px solid #eee;">
                  <th style="padding: 0.5rem 0.4rem;">Name</th>
                  <th style="padding: 0.5rem 0.4rem;">Band</th>
                  <th style="padding: 0.5rem 0.4rem;">Stage</th>
                  <th style="padding: 0.5rem 0.4rem;">Last active</th>
                  <th style="padding: 0.5rem 0.4rem;">Minutes this week</th>
                  <th style="padding: 0.5rem 0.4rem;">Skills</th>
                  <th style="padding: 0.5rem 0.4rem;"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ student, sum }) => (
                  <tr style="border-bottom: 1px solid #f0f0f0; vertical-align: top;">
                    <td style="padding: 0.5rem 0.4rem; font-weight: 600;">{student.name}</td>
                    <td style="padding: 0.5rem 0.4rem;">{sum.band.label}</td>
                    <td style="padding: 0.5rem 0.4rem;">
                      {sum.reading.name}
                      <div style="color: #777; font-size: 0.85rem;">numbers: {sum.numbers.name}</div>
                    </td>
                    <td style="padding: 0.5rem 0.4rem;">{sum.lastActiveLabel}</td>
                    <td style="padding: 0.5rem 0.4rem;">
                      {sum.minutesWeek} min
                      <div style="color: #777; font-size: 0.85rem;">
                        {sum.daysActiveWeek} day{sum.daysActiveWeek === 1 ? "" : "s"}
                      </div>
                    </td>
                    <td style="padding: 0.5rem 0.4rem;">
                      {sum.masteredCount} secure
                      <div style="color: #777; font-size: 0.85rem;">{sum.learningCount} still learning</div>
                    </td>
                    <td style="padding: 0.5rem 0.4rem; white-space: nowrap;">
                      <a href={`/dashboard/student/${student.id}`}>Detail</a>
                      {" · "}
                      <a href={`/dashboard/student/${student.id}/report`}>Report</a>
                      {" · "}
                      <form
                        method="post"
                        action={`/dashboard/student/${student.id}/delete`}
                        style="display: inline; margin: 0;"
                        onsubmit="return confirm('Remove this child and their practice record from the class list? This cannot be undone.');"
                      >
                        <input type="hidden" name="back" value="class" />
                        <button
                          type="submit"
                          style="background: none; border: none; padding: 0; margin: 0; color: #b23b3b; font: inherit; text-decoration: underline; cursor: pointer;"
                        >
                          Remove
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>
    </Layout>,
  );
});

app.post("/dashboard/class/code", authMiddleware, async (c) => {
  await rotateClassCode(c.get("userId"));
  return c.redirect("/dashboard/class");
});

app.get("/dashboard/student/:id", authMiddleware, async (c) => {
  const studentId = c.req.param("id");
  const parentId = c.get("userId");

  const [studentRes, progressRes] = await Promise.all([
    kv.get(["students", parentId, studentId]),
    kv.get(["progress", studentId]),
  ]);

  const student = studentRes.value as any;
  if (!student) throw new HTTPException(404, { message: "Student not found" });
  const pData = progressRes.value || {};
  const progressJson = JSON.stringify(pData)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

  return c.html(
    <Layout title={`${student.name}'s Progress`}>
      <script src="/shared/profile-core.js"></script>
      <script src="/shared/pop.js"></script>
      <script src="/shared/parent-ui.js"></script>
      <script
        dangerouslySetInnerHTML={{
          __html: `window.STUDENT_PROGRESS = ${progressJson};`,
        }}
      >
      </script>

      <div style="margin-bottom: 2rem;">
        <a href="/dashboard" style="text-decoration: none; font-weight: bold; color: var(--ink-soft);">
          ← Back to Dashboard
        </a>
        {" · "}
        <a href={`/dashboard/student/${student.id}/report`} style="font-weight: bold;">Weekly report</a>
        <h2 style="margin-top: 1rem; font-size: 2rem;">{student.name}'s Progress</h2>
      </div>

      <div id="progress-root"></div>

      <script
        dangerouslySetInnerHTML={{
          __html: `Pop.renderParentUI(window.STUDENT_PROGRESS, document.getElementById("progress-root"));`,
        }}
      >
      </script>
    </Layout>,
  );
});

// --- Weekly report: one A4 page, printed from the browser, no JS needed ---
// Everything on the page is rendered here, from KV, so printing never depends
// on a script running: Ctrl/Cmd-P gives one sheet. The only script on the page
// is the optional "copy" button (the text block is a <pre>, selectable without
// it), and it is excluded from print along with the nav links.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-14" -> "14 Dec" (the year is in the header already). */
function prettyDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

const ReportLayout = (props: { title: string; children?: any }) => (
  <html>
    <head>
      <title>{props.title} - Pop Learning</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <style>
        {`
        @page { size: A4 portrait; margin: 10mm; }
        html, body { margin: 0; padding: 0; background: #eef0f4; }
        body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #1c1f26; }
        .sheet { width: 190mm; min-height: 277mm; box-sizing: border-box; margin: 6mm auto; padding: 6mm 7mm; background: #fff; box-shadow: 0 2px 14px rgba(0,0,0,.12); }
        .sheet h1 { font-size: 17pt; margin: 0; }
        .sheet .sub { color: #5b6270; font-size: 9pt; margin: 2px 0 0; }
        .rule { height: 3px; background: #FF6B6B; border-radius: 2px; margin: 4mm 0 3mm; }
        .stats { display: grid; grid-template-columns: repeat(5, 1fr); gap: 2.5mm; }
        .stat { border: 1px solid #e3e6ec; border-radius: 3mm; padding: 2mm 2.5mm; }
        .stat .num { display: block; font-size: 14pt; font-weight: 700; line-height: 1.1; }
        .stat .lbl { display: block; font-size: 7.5pt; color: #5b6270; text-transform: uppercase; letter-spacing: .04em; }
        .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; margin-top: 4mm; }
        .box { border: 1px solid #e3e6ec; border-radius: 3mm; padding: 2.5mm 3mm; }
        .box h2 { font-size: 10pt; margin: 0 0 1.5mm; letter-spacing: .01em; }
        .box .hint { font-size: 8pt; color: #5b6270; margin: 0 0 2mm; }
        .pills { list-style: none; margin: 0; padding: 0; }
        .pills li { display: inline-block; font-size: 8.5pt; background: #eef7ee; border: 1px solid #cfe6cf; color: #245b24; border-radius: 10px; padding: .6mm 2mm; margin: 0 1mm 1mm 0; }
        .pills li.shaky { background: #fff6e6; border-color: #f3ddb4; color: #7a5200; }
        .next { margin: 0; padding-left: 4.5mm; font-size: 9.5pt; }
        .next li { margin-bottom: 1.5mm; }
        .next .meta { color: #5b6270; font-size: 8pt; }
        .week { display: grid; grid-template-columns: repeat(7, 1fr); gap: 1.5mm; margin-top: 4mm; }
        .day { border: 1px solid #e3e6ec; border-radius: 2mm; text-align: center; padding: 1.5mm 1mm; }
        .day .dow { font-size: 7.5pt; color: #5b6270; text-transform: uppercase; letter-spacing: .04em; }
        .day .date { font-size: 7.5pt; color: #9aa1ad; }
        .day .mins { font-size: 11pt; font-weight: 700; }
        .day .games { font-size: 7pt; color: #5b6270; }
        .day.on { background: #f6fbf6; border-color: #cfe6cf; }
        .send { margin-top: 4mm; }
        .send pre { font-size: 8pt; line-height: 1.35; background: #f6f7f9; border: 1px solid #e3e6ec; border-radius: 2mm; padding: 2.5mm 3mm; margin: 0; white-space: pre-wrap; }
        .no-print { margin: 0; }
        .toolbar { width: 190mm; margin: 6mm auto -2mm; display: flex; gap: 8px; align-items: center; font-size: 10pt; color: #5b6270; }
        .toolbar button, .toolbar a { font: inherit; padding: 4px 12px; border-radius: 6px; border: 1px solid #cbd0d8; background: #fff; cursor: pointer; color: #1c1f26; text-decoration: none; }
        .foot { font-size: 7.5pt; color: #9aa1ad; margin-top: 3mm; }
        @media print {
          html, body { background: #fff; }
          .sheet { width: auto; min-height: 0; margin: 0; padding: 0; box-shadow: none; }
          .no-print { display: none !important; }
        }
        `}
      </style>
    </head>
    <body>
      {props.children}
    </body>
  </html>
);

app.get("/dashboard/student/:id/report", authMiddleware, async (c) => {
  const studentId = c.req.param("id");
  const parentId = c.get("userId");
  const studentRes = await kv.get(["students", parentId, studentId]);
  const student = studentRes.value as any;
  if (!student) throw new HTTPException(404, { message: "Student not found" });

  const sum = studentSummary(await loadStudentData(student));
  const text = Teacher.reportText(sum, student.name);
  const mastered = sum.skills.mastered as any[];
  const learning = sum.skills.learning as any[];
  const shownMastered = mastered.slice(0, Teacher.REPORT_MASTERY_LIMIT);

  return c.html(
    <ReportLayout title={`${student.name} — weekly report`}>
      <div class="toolbar no-print">
        <a href={`/dashboard/student/${student.id}`}>← Back to progress</a>
        <a href="/dashboard/class">Class view</a>
        <span style="margin-left: auto;">Print with Ctrl/Cmd-P — one A4 page.</span>
      </div>
      <div class="sheet">
        <h1>{student.name} — weekly report</h1>
        <p class="sub">
          Week {prettyDate(sum.week.start)} – {prettyDate(sum.week.end)} · {sum.band.label} ({sum.band.ages})
          {" · "}generated {prettyDate(localToday())}
        </p>
        <div class="rule"></div>

        <div class="stats">
          <div class="stat">
            <span class="num">{sum.reading.name || "—"}</span>
            <span class="lbl">Reading stage {sum.reading.index + 1}/{sum.reading.count}</span>
          </div>
          <div class="stat">
            <span class="num">{sum.numbers.name || "—"}</span>
            <span class="lbl">Number stage {sum.numbers.index + 1}/{sum.numbers.count}</span>
          </div>
          <div class="stat">
            <span class="num">{sum.streak}</span>
            <span class="lbl">Day streak</span>
          </div>
          <div class="stat">
            <span class="num">{sum.minutesWeek}</span>
            <span class="lbl">Minutes this week</span>
          </div>
          <div class="stat">
            <span class="num">{sum.daysActiveWeek}/7</span>
            <span class="lbl">Days practised</span>
          </div>
        </div>

        <div class="cols">
          <div class="box">
            <h2>Secure skills ({sum.masteredCount})</h2>
            <p class="hint">
              A skill counts as secure once it has been answered ten times at 75% or better, or played through
              for the build-and-explore games.
            </p>
            {mastered.length === 0
              ? (
                <p class="hint" style="margin:0;">
                  Nothing secure on record yet — the first few games will fill this in.
                </p>
              )
              : (
                <ul class="pills">
                  {shownMastered.map((r) => <li>{r.name}</li>)}
                  {mastered.length > shownMastered.length
                    ? <li class="shaky">and {mastered.length - shownMastered.length} more</li>
                    : null}
                </ul>
              )}
            {learning.length
              ? (
                <ul class="pills" style="margin-top:1.5mm;">
                  {learning.slice(0, 6).map((r) => <li class="shaky">{r.name}</li>)}
                  {learning.length > 6 ? <li class="shaky">+{learning.length - 6}</li> : null}
                </ul>
              )
              : null}
            <p class="hint" style="margin:1.5mm 0 0;">
              {learning.length} of {sum.skills.tried.length} started skills are still learning.
            </p>
          </div>

          <div class="box">
            <h2>Practise next</h2>
            <p class="hint">The shakiest things this child has actually tried, weakest first.</p>
            {sum.practise.length === 0
              ? (
                <p class="hint" style="margin:0;">
                  Nothing shaky on record — a new game or a harder level will find more.
                </p>
              )
              : (
                <ol class="next">
                  {(sum.practise as any[]).map((p) => (
                    <li>
                      <strong>{p.text}</strong>
                      <div class="meta">{p.game} — {p.right} of {p.seen} right</div>
                    </li>
                  ))}
                </ol>
              )}
            <p class="hint" style="margin:2mm 0 0;">
              Last active: {sum.lastActiveLabel}
            </p>
          </div>
        </div>

        <div class="week">
          {sum.week.days.map((d: any) => (
            <div class={`day${d.played ? " on" : ""}`}>
              <div class="dow">{d.label}</div>
              <div class="date">{prettyDate(d.date)}</div>
              <div class="mins">{d.minutes}</div>
              <div class="games">{d.games} game{d.games === 1 ? "" : "s"}</div>
            </div>
          ))}
        </div>

        <div class="box send">
          <h2>Send to teacher</h2>
          <p class="hint">
            Select and copy (or use the button) and paste it into a message. Nothing is emailed or sent from
            here.
          </p>
          <button
            class="no-print"
            type="button"
            onclick="var t=document.getElementById('teacher-text').textContent; if(navigator.clipboard){navigator.clipboard.writeText(t).then(function(){document.getElementById('copy-note').textContent='Copied.';},function(){document.getElementById('copy-note').textContent='Select the text above and copy it.';});} else {document.getElementById('copy-note').textContent='Select the text above and copy it.';}"
            style="padding: 4px 12px; border-radius: 6px; border: 1px solid #cbd0d8; background: #fff; cursor: pointer;"
          >
            Copy for teacher
          </button>
          <span class="no-print" id="copy-note" style="font-size: 9pt; color: #5b6270; margin-left: 6px;">
          </span>
          <pre id="teacher-text">{text}</pre>
        </div>

        <p class="foot">
          Pop Learning · practice snapshot, not a test score · {sum.week.start} to {sum.week.end}
        </p>
      </div>
    </ReportLayout>,
  );
});

// --- API for Device Linking & Syncing ---

// Parse a JSON request body, returning 400 (not 500) on malformed input.
async function readJson(c: any, { maxBytes = 64 * 1024 } = {}) {
  const body = await c.req.text();
  if (body.length > maxBytes) {
    throw new HTTPException(413, { message: "Payload too large" });
  }
  try {
    return JSON.parse(body);
  } catch {
    throw new HTTPException(400, { message: "Invalid JSON body" });
  }
}

const NAME_RE = /^[a-zA-Z0-9 _.'-]{1,60}$/;

// One device, several children: each child's profile carries its own
// pop.<profileId>.studentId, so linking and syncing are per profile. A code is
// either a child's personal 4-letter code or the account's class code.
app.post("/api/link", async (c) => {
  const { code, name } = await readJson(c);
  if (typeof code !== "string" || !/^[A-Z0-9]{4,6}$/.test(code)) {
    throw new HTTPException(400, { message: "Invalid link code" });
  }
  const upper = code.toUpperCase();

  const personal = await kv.get<string>(["link_codes", upper]);
  if (personal.value) return c.json({ studentId: personal.value, name: null, viaClass: false });

  // A class code joins the child to the account that owns the code, under the
  // name their device sent (the profile name) — the teacher never types it.
  const owner = await kv.get<string>(["class_codes", upper]);
  if (!owner.value) throw new HTTPException(400, { message: "Invalid link code" });

  const students = await listStudents(owner.value);
  if (students.length >= MAX_CLASS_STUDENTS) {
    return c.json({
      error: "This class is full — ask your teacher to remove a student first.",
    }, 429);
  }
  const device = callerKey(c);
  if (joinsUsed(device) >= JOIN_MAX_PER_WINDOW) {
    return c.json({ error: "Too many joins from this device — try again in a few minutes." }, 429);
  }
  const label = NAME_RE.test(String(name || "").trim()) ? String(name).trim() : "Student";
  const student = await createStudent(owner.value, label, { viaClass: upper });
  noteJoin(device);
  return c.json({ studentId: student.id, name: student.name, viaClass: true });
});

/** Record when a child last sent anything, without disturbing the band/stage
    pins the client also sends (an old client sends no level at all). */
async function touchStudent(studentId: string, patch: any = {}) {
  const prev = (await kv.get<any>(["student_meta", studentId])).value || {};
  await kv.set(["student_meta", studentId], {
    ...prev,
    ...patch,
    lastActive: Date.now(),
    updatedAt: Date.now(),
  });
}

app.post("/api/progress", async (c) => {
  const studentId = c.req.header("X-Student-ID");
  if (!studentId) return c.json({ error: "Unlinked device" }, 400);

  const body = await readJson(c, { maxBytes: 256 * 1024 });
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new HTTPException(400, { message: "Progress must be an object" });
  }
  await kv.set(["progress", studentId], body);
  await touchStudent(studentId);
  return c.json({ success: true });
});

// The whole picture in one request: progress plus the numbers the grown-up
// pages read (activity, seconds played, streak, band, stage pins). Splitting it
// into several calls would let the class list show one child's minutes beside
// another child's skills. A device only ever sends its own profile's parts.
const SYNC_MAPS = ["progress", "activity", "time", "overrides"];

app.post("/api/sync", async (c) => {
  const studentId = c.req.header("X-Student-ID");
  if (!studentId) return c.json({ error: "Unlinked device" }, 400);

  const body = await readJson(c, { maxBytes: 384 * 1024 });
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new HTTPException(400, { message: "Sync payload must be an object" });
  }
  for (const part of SYNC_MAPS) {
    const value = body[part];
    if (value === undefined) continue;
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new HTTPException(400, { message: `${part} must be an object` });
    }
  }
  const streak = body.streak;
  if (streak != null && (typeof streak !== "object" || Array.isArray(streak))) {
    throw new HTTPException(400, { message: "streak must be an object" });
  }
  // Only a band the plan actually knows is stored; anything else falls back to
  // the default band when the summary is built.
  const level = typeof body.level === "string" && PlanCore.BAND_KEYS.includes(body.level)
    ? body.level
    : undefined;

  for (const part of SYNC_MAPS) {
    if (body[part] === undefined) continue;
    await kv.set([part, studentId], body[part]);
  }
  if (streak != null) await kv.set(["streak", studentId], streak);
  await touchStudent(studentId, level ? { level } : {});
  return c.json({ success: true });
});

// --- Static Files ---
app.use("/*", serveStatic({ root: "./" }));
app.get("/", serveStatic({ path: "./index.html" }));

export default app;
if (import.meta.main) {
  Deno.serve(app.fetch);
}
