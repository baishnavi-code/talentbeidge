// End-to-end API test: boots the real server on an ephemeral port with a
// throwaway DB, then exercises auth -> profile -> job -> match -> apply -> message.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "talentbridge-test-"));
process.env.TALENTBRIDGE_DB = join(dir, "db.json");

let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "ok" : "FAIL"}: ${name}${extra ? ` (${extra})` : ""}`);
  if (!cond) failures++;
};

const { createAppServer } = await import("../server.mjs");
const server = createAppServer();
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;

async function call(method, path, body, token) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

try {
  // Health + seed stats
  let r = await call("GET", "/api/health");
  check("health", r.status === 200 && r.json.ok === true);
  r = await call("GET", "/api/stats");
  check("seeded stats", r.json.data.candidates >= 5 && r.json.data.openJobs >= 5, JSON.stringify(r.json.data));

  // Demo candidate login
  const candLogin = await call("POST", "/api/auth/login", { email: "aarav@demo.talentbridge.local", password: "demo1234" });
  check("demo candidate login", candLogin.status === 200 && !!candLogin.json.data.token);
  const candToken = candLogin.json.data.token;
  const aaravUserId = candLogin.json.data.user.id;
  check("demo candidate role", candLogin.json.data.user.role === "candidate");
  check("wrong password rejected", (await call("POST", "/api/auth/login", { email: "aarav@demo.talentbridge.local", password: "nope-nope" })).status === 401);
  check("unauthenticated profile rejected", (await call("GET", "/api/candidates/me")).status === 401);

  // Candidate matches: frontend job should rank Aarav at the top with evidence
  r = await call("GET", "/api/matches/jobs", undefined, candToken);
  check("candidate job matches", r.status === 200 && r.json.data.length >= 5);
  const top = r.json.data[0];
  check("top job is a strong fit", top.score >= 85, `${top.job.title} @ ${top.score}%`);
  check("match includes evidence + gaps shape", Array.isArray(top.evidence) && Array.isArray(top.gaps));
  const frontendJob = r.json.data.find((m) => m.job.title === "Senior Frontend Engineer");
  check("senior frontend job present", !!frontendJob && frontendJob.score >= 85, frontendJob?.score);

  // Register a fresh candidate, build profile, match
  const reg = await call("POST", "/api/auth/register", { name: "Test Person", email: "test@example.com", password: "secret1", role: "candidate" });
  check("register candidate", reg.status === 201 && !!reg.json.data.token);
  check("duplicate email rejected", (await call("POST", "/api/auth/register", { name: "Dup", email: "test@example.com", password: "secret1", role: "candidate" })).status === 409);
  const newToken = reg.json.data.token;
  r = await call("PUT", "/api/candidates/me", { headline: "Go engineer", yearsExp: 4, location: "Remote", remote: true, skills: ["Go: 4", "PostgreSQL: 3"] }, newToken);
  check("upsert candidate profile", r.status === 200 && r.json.data.skills.length === 2);
  r = await call("GET", "/api/matches/jobs", undefined, newToken);
  const goMatch = r.json.data.find((m) => m.job.title.includes("Backend Engineer"));
  check("new candidate matches Go job", !!goMatch && goMatch.score >= 75 && goMatch.evidence.length > 0, goMatch?.score);

  // Demo company: ranked candidates for the frontend job -> Aarav near top
  const compLogin = await call("POST", "/api/auth/login", { email: "hiring@demo.talentbridge.local", password: "demo1234" });
  const compToken = compLogin.json.data.token;
  check("demo company login", compLogin.status === 200 && compLogin.json.data.user.role === "company");
  r = await call("GET", "/api/jobs");
  const jobId = r.json.data.find((j) => j.title === "Senior Frontend Engineer").id;
  r = await call("GET", `/api/matches/candidates?jobId=${jobId}`, undefined, compToken);
  check("company ranked candidates", r.status === 200 && r.json.data.ranked.length >= 5);
  check("Aarav ranked #1 for frontend job", r.json.data.ranked[0].candidate.name === "Aarav Rao", `#1=${r.json.data.ranked[0].candidate.name} ${r.json.data.ranked[0].score}%`);

  // Role enforcement: candidate cannot post a job
  check("candidate cannot post job", (await call("POST", "/api/jobs", { title: "Nope" }, candToken)).status === 403);

  // Company posts a new job; unowned job ranked-candidates forbidden for other company handled by ownership
  r = await call("POST", "/api/jobs", { title: "QA Engineer", location: "Remote", remote: true, minYears: 2, skills: ["Testing: 2"] }, compToken);
  check("company creates job", r.status === 201 && r.json.data.id, r.json.data.title);
  const newJobId = r.json.data.id;

  // Apply (once), duplicate rejected, company sees + shortlists it
  r = await call("POST", "/api/applications", { jobId }, candToken);
  check("candidate applies", r.status === 201 && r.json.data.matchScore >= 85, `score=${r.json.data.matchScore}`);
  const appId = r.json.data.id;
  check("duplicate application rejected", (await call("POST", "/api/applications", { jobId }, candToken)).status === 409);
  r = await call("GET", `/api/applications?jobId=${jobId}`, undefined, compToken);
  check("company sees application", r.json.data.some((a) => a.id === appId));
  r = await call("PATCH", `/api/applications/${appId}`, { status: "shortlisted" }, compToken);
  check("company shortlists", r.status === 200 && r.json.data.status === "shortlisted");
  r = await call("GET", "/api/applications", undefined, candToken);
  check("candidate sees own application status", r.json.data[0].status === "shortlisted");

  // Messaging company -> candidate, candidate inbox
  r = await call("POST", "/api/messages", { recipientUserId: aaravUserId, jobId, body: "Loved your profile — can we talk Thursday?" }, compToken);
  check("company messages candidate", r.status === 201);
  r = await call("GET", "/api/messages", undefined, candToken);
  check("candidate inbox has message", r.json.data.some((m) => m.body.includes("Thursday")));

  // Static file + traversal protection through the same server
  const home = await fetch(`${base}/`);
  check("frontend served at /", home.status === 200 && (await home.text()).includes("<title>TalentBridge"));
  const blocked = await fetch(`${base}/data/db.json`);
  check("db.json not exposed", blocked.status === 403, `status=${blocked.status}`);

  // Logout invalidates token
  await call("POST", "/api/auth/logout", {}, newToken);
  check("token invalid after logout", (await call("GET", "/api/candidates/me", undefined, newToken)).status === 401);
} finally {
  server.close();
  rmSync(dir, { recursive: true, force: true });
}

if (failures) { console.error(`\nAPI test FAILED (${failures})`); process.exit(1); }
console.log("\nAPI test passed: auth, profiles, jobs, matching, applications, messages, static + security.");
