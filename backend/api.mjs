// TalentBridge REST API. Mounted by server.mjs under /api/*.
// Responses: { ok: true, data } or { ok: false, error }.
import { randomUUID } from "node:crypto";
import { store, publicUser } from "./store.mjs";
import { hashPassword, verifyPassword, newSessionToken, hashToken, isValidEmail, SESSION_TTL_MS } from "./auth.mjs";
import { normalizeSkills, rankJobsForCandidate, rankCandidatesForJob, scoreCandidateForJob } from "./matching.mjs";

class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const err = (status, message) => { throw new ApiError(status, message); };
const id = (p) => `${p}_${randomUUID().slice(0, 8)}`;

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1_000_000) err(413, "Request body too large");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { err(400, "Invalid JSON body"); }
}

function bearerToken(req) {
  const h = req.headers.authorization || "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : null;
}

async function requireAuth(req) {
  const token = bearerToken(req);
  if (!token) err(401, "Authentication required");
  const tokenHash = hashToken(token);
  const now = Date.now();
  store.db.sessions = store.db.sessions.filter((s) => s.expiresAt > now);
  const session = store.db.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) err(401, "Invalid or expired session");
  const user = store.userById(session.userId);
  if (!user) err(401, "Account no longer exists");
  return user;
}

function requireRole(user, role) {
  if (user.role !== role) err(403, `This endpoint requires a ${role} account`);
}

async function createSession(user) {
  const token = newSessionToken();
  store.db.sessions.push({ tokenHash: hashToken(token), userId: user.id, expiresAt: Date.now() + SESSION_TTL_MS });
  await store.save();
  return token;
}

function normalizeJobSkills(input) {
  if (!Array.isArray(input)) return [];
  return input.map((raw) => {
    if (raw && typeof raw === "object") {
      return {
        name: String(raw.name || "").trim(),
        minYears: Math.max(0, Number(raw.minYears ?? raw.years) || 0),
        weight: Math.min(5, Math.max(1, Number(raw.weight) || 1)),
      };
    }
    const m = String(raw).match(/^(.*?)(?:\s*[:,(]?\s*)(\d+(?:\.\d+)?)\s*(?:yrs?|years?)?\)?$/i);
    return m && m[2]
      ? { name: m[1].trim(), minYears: Number(m[2]), weight: 1 }
      : { name: String(raw).trim(), minYears: 0, weight: 1 };
  }).filter((s) => s.name);
}

function myCandidate(user) {
  const c = store.candidateByUserId(user.id);
  if (!c) err(400, "Create your candidate profile first");
  return c;
}
function myCompany(user) {
  let c = store.companyByUserId(user.id);
  if (!c) {
    c = { id: id("cmp"), userId: user.id, name: user.name, industry: "", size: "", location: "", website: "" };
    store.db.companies.push(c);
  }
  return c;
}

export async function handleApi(req, res, url) {
  const path = url.pathname.replace(/^\/api\/?/, "");
  const parts = path.split("/").filter(Boolean);
  const method = req.method;
  const db = store.db;

  try {
    // ---- Health & public stats ----
    if (method === "GET" && path === "health") {
      return sendJson(res, 200, { ok: true, data: { service: "talentbridge-api", time: new Date().toISOString() } });
    }
    if (method === "GET" && path === "stats") {
      return sendJson(res, 200, { ok: true, data: {
        candidates: db.candidates.length,
        companies: db.companies.length,
        openJobs: db.jobs.filter((j) => j.status === "open").length,
        applications: db.applications.length,
      } });
    }

    // ---- Auth ----
    if (method === "POST" && path === "auth/register") {
      const body = await readJson(req);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const role = body.role === "company" ? "company" : "candidate";
      if (!name) err(400, "Name is required");
      if (!isValidEmail(email)) err(400, "A valid email is required");
      if (password.length < 6) err(400, "Password must be at least 6 characters");
      if (store.userByEmail(email)) err(409, "An account with that email already exists");
      const { salt, hash } = await hashPassword(password);
      const user = { id: id("usr"), name, email, salt, hash, role, createdAt: new Date().toISOString() };
      db.users.push(user);
      if (role === "candidate") {
        db.candidates.push({ id: id("cand"), userId: user.id, name, headline: "", yearsExp: 0, location: "", remote: false, bio: "", skills: [] });
      } else {
        db.companies.push({ id: id("cmp"), userId: user.id, name: String(body.companyName || name).trim(), industry: "", size: "", location: "", website: "" });
      }
      const token = await createSession(user);
      return sendJson(res, 201, { ok: true, data: { token, user: publicUser(user) } });
    }

    if (method === "POST" && path === "auth/login") {
      const body = await readJson(req);
      const email = String(body.email || "").trim().toLowerCase();
      const user = store.userByEmail(email);
      if (!user || !(await verifyPassword(String(body.password || ""), user.salt, user.hash))) {
        err(401, "Invalid email or password");
      }
      const token = await createSession(user);
      return sendJson(res, 200, { ok: true, data: { token, user: publicUser(user) } });
    }

    if (method === "POST" && path === "auth/logout") {
      const token = bearerToken(req);
      if (token) db.sessions = db.sessions.filter((s) => s.tokenHash !== hashToken(token));
      await store.save();
      return sendJson(res, 200, { ok: true, data: { loggedOut: true } });
    }

    if (method === "GET" && path === "auth/me") {
      const user = await requireAuth(req);
      return sendJson(res, 200, { ok: true, data: { user: publicUser(user) } });
    }

    // ---- Directory (for messaging) ----
    if (method === "GET" && path === "directory") {
      await requireAuth(req);
      return sendJson(res, 200, { ok: true, data: db.users.map((u) => ({ id: u.id, name: u.name, role: u.role })) });
    }

    // ---- Candidates ----
    if (method === "GET" && parts[0] === "candidates" && parts[1] === "me") {
      const user = await requireAuth(req); requireRole(user, "candidate");
      return sendJson(res, 200, { ok: true, data: myCandidate(user) });
    }
    if (method === "PUT" && parts[0] === "candidates" && parts[1] === "me") {
      const user = await requireAuth(req); requireRole(user, "candidate");
      const body = await readJson(req);
      let candidate = store.candidateByUserId(user.id);
      if (!candidate) {
        candidate = { id: id("cand"), userId: user.id, name: user.name, headline: "", yearsExp: 0, location: "", remote: false, bio: "", skills: [] };
        db.candidates.push(candidate);
      }
      candidate.name = String(body.name || candidate.name).trim() || candidate.name;
      candidate.headline = String(body.headline ?? candidate.headline);
      candidate.yearsExp = Math.max(0, Number(body.yearsExp) || 0);
      candidate.location = String(body.location ?? candidate.location);
      candidate.remote = Boolean(body.remote);
      candidate.bio = String(body.bio ?? candidate.bio);
      if (body.skills !== undefined) candidate.skills = normalizeSkills(body.skills);
      await store.save();
      return sendJson(res, 200, { ok: true, data: candidate });
    }
    if (method === "GET" && parts[0] === "candidates" && parts.length === 1) {
      await requireAuth(req);
      return sendJson(res, 200, { ok: true, data: db.candidates });
    }
    if (method === "GET" && parts[0] === "candidates" && parts[1]) {
      await requireAuth(req);
      const candidate = store.candidateById(parts[1]) || err(404, "Candidate not found");
      return sendJson(res, 200, { ok: true, data: candidate });
    }

    // ---- Companies ----
    if (method === "GET" && path === "companies") {
      return sendJson(res, 200, { ok: true, data: db.companies });
    }
    if (method === "GET" && parts[0] === "company" && parts[1] === "me") {
      const user = await requireAuth(req); requireRole(user, "company");
      return sendJson(res, 200, { ok: true, data: myCompany(user) });
    }
    if (method === "PUT" && parts[0] === "company" && parts[1] === "me") {
      const user = await requireAuth(req); requireRole(user, "company");
      const body = await readJson(req);
      const company = myCompany(user);
      company.name = String(body.name || company.name);
      company.industry = String(body.industry ?? company.industry);
      company.size = String(body.size ?? company.size);
      company.location = String(body.location ?? company.location);
      company.website = String(body.website ?? company.website);
      await store.save();
      return sendJson(res, 200, { ok: true, data: company });
    }

    // ---- Jobs ----
    if (method === "POST" && path === "jobs") {
      const user = await requireAuth(req); requireRole(user, "company");
      const body = await readJson(req);
      const title = String(body.title || "").trim();
      if (!title) err(400, "Job title is required");
      const company = myCompany(user);
      const job = {
        id: id("job"), companyId: company.id, title, status: "open",
        location: String(body.location || ""), remote: Boolean(body.remote),
        minYears: Math.max(0, Number(body.minYears) || 0),
        salaryMin: Math.max(0, Number(body.salaryMin) || 0),
        salaryMax: Math.max(0, Number(body.salaryMax) || 0),
        currency: String(body.currency || "$"),
        description: String(body.description || ""),
        skills: normalizeJobSkills(body.skills),
        createdAt: new Date().toISOString(),
      };
      db.jobs.push(job);
      await store.save();
      return sendJson(res, 201, { ok: true, data: { ...job, company } });
    }
    if (method === "GET" && parts[0] === "jobs" && parts.length === 1) {
      const search = (url.searchParams.get("search") || "").toLowerCase();
      const mine = url.searchParams.get("mine") === "1";
      let jobs = db.jobs;
      if (mine) {
        const user = await requireAuth(req); requireRole(user, "company");
        const company = myCompany(user);
        jobs = jobs.filter((j) => j.companyId === company.id);
      } else {
        jobs = jobs.filter((j) => j.status === "open");
      }
      if (search) jobs = jobs.filter((j) => `${j.title} ${j.description} ${j.skills.map((s) => s.name).join(" ")}`.toLowerCase().includes(search));
      const companiesById = new Map(db.companies.map((c) => [c.id, c]));
      return sendJson(res, 200, { ok: true, data: jobs.map((j) => ({ ...j, company: companiesById.get(j.companyId) || null })) });
    }
    if (method === "GET" && parts[0] === "jobs" && parts[1]) {
      const job = store.jobById(parts[1]) || err(404, "Job not found");
      return sendJson(res, 200, { ok: true, data: { ...job, company: store.companyById(job.companyId) || null } });
    }
    if (method === "POST" && parts[0] === "jobs" && parts[2] === "close") {
      const user = await requireAuth(req); requireRole(user, "company");
      const job = store.jobById(parts[1]) || err(404, "Job not found");
      if (job.companyId !== myCompany(user).id) err(403, "You do not own this job");
      job.status = "closed";
      await store.save();
      return sendJson(res, 200, { ok: true, data: job });
    }

    // ---- Matching ----
    if (method === "GET" && path === "matches/jobs") {
      const user = await requireAuth(req); requireRole(user, "candidate");
      const candidate = myCandidate(user);
      const companiesById = new Map(db.companies.map((c) => [c.id, c]));
      return sendJson(res, 200, { ok: true, data: rankJobsForCandidate(candidate, db.jobs, companiesById) });
    }
    if (method === "GET" && path === "matches/candidates") {
      const user = await requireAuth(req); requireRole(user, "company");
      const jobId = url.searchParams.get("jobId");
      const job = jobId && store.jobById(jobId);
      if (!job) err(400, "A valid jobId query parameter is required");
      if (job.companyId !== myCompany(user).id) err(403, "You do not own this job");
      return sendJson(res, 200, { ok: true, data: { job, ranked: rankCandidatesForJob(job, db.candidates) } });
    }

    // ---- Applications ----
    if (method === "POST" && path === "applications") {
      const user = await requireAuth(req); requireRole(user, "candidate");
      const body = await readJson(req);
      const job = store.jobById(body.jobId) || err(404, "Job not found");
      if (job.status !== "open") err(400, "This job is no longer open");
      const candidate = myCandidate(user);
      if (!(candidate.skills || []).length) err(400, "Add skills to your profile before applying");
      if (db.applications.some((a) => a.jobId === job.id && a.candidateId === candidate.id)) {
        err(409, "You have already applied to this job");
      }
      const { score, evidence, gaps } = scoreCandidateForJob(candidate, job);
      const application = {
        id: id("app"), candidateId: candidate.id, jobId: job.id, status: "applied",
        matchScore: score, evidence, gaps, createdAt: new Date().toISOString(),
      };
      db.applications.push(application);
      await store.save();
      return sendJson(res, 201, { ok: true, data: application });
    }
    if (method === "GET" && path === "applications") {
      const user = await requireAuth(req);
      const jobFilter = url.searchParams.get("jobId");
      let list;
      if (user.role === "candidate") {
        const candidate = myCandidate(user);
        list = db.applications.filter((a) => a.candidateId === candidate.id);
      } else {
        const company = myCompany(user);
        const myJobIds = new Set(db.jobs.filter((j) => j.companyId === company.id).map((j) => j.id));
        list = db.applications.filter((a) => myJobIds.has(a.jobId));
      }
      if (jobFilter) list = list.filter((a) => a.jobId === jobFilter);
      const enriched = list.map((a) => ({
        ...a,
        job: store.jobById(a.jobId) || null,
        candidate: store.candidateById(a.candidateId) || null,
      }));
      return sendJson(res, 200, { ok: true, data: enriched });
    }
    if (method === "PATCH" && parts[0] === "applications" && parts[1]) {
      const user = await requireAuth(req);
      const body = await readJson(req);
      const application = db.applications.find((a) => a.id === parts[1]) || err(404, "Application not found");
      const allowed = ["applied", "shortlisted", "rejected", "hired", "withdrawn"];
      if (!allowed.includes(body.status)) err(400, `Status must be one of: ${allowed.join(", ")}`);
      if (user.role === "company") {
        const job = store.jobById(application.jobId);
        if (!job || job.companyId !== myCompany(user).id) err(403, "You do not own this job");
        if (body.status === "withdrawn") err(400, "Companies cannot withdraw an application");
      } else {
        if (application.candidateId !== myCandidate(user).id) err(403, "Not your application");
        if (body.status !== "withdrawn") err(400, "Candidates can only withdraw an application");
      }
      application.status = body.status;
      await store.save();
      return sendJson(res, 200, { ok: true, data: application });
    }

    // ---- Messages ----
    if (method === "POST" && path === "messages") {
      const user = await requireAuth(req);
      const body = await readJson(req);
      const text = String(body.body || "").trim();
      if (!text) err(400, "Message body is required");
      const recipient = store.userById(body.recipientUserId) || err(404, "Recipient not found");
      if (recipient.id === user.id) err(400, "You cannot message yourself");
      const message = {
        id: id("msg"), senderUserId: user.id, recipientUserId: recipient.id,
        jobId: body.jobId || null, body: text, createdAt: new Date().toISOString(),
      };
      db.messages.push(message);
      await store.save();
      return sendJson(res, 201, { ok: true, data: message });
    }
    if (method === "GET" && path === "messages") {
      const user = await requireAuth(req);
      const list = db.messages
        .filter((m) => m.senderUserId === user.id || m.recipientUserId === user.id)
        .map((m) => ({
          ...m,
          senderName: store.userById(m.senderUserId)?.name || "Unknown",
          recipientName: store.userById(m.recipientUserId)?.name || "Unknown",
          jobTitle: (m.jobId && store.jobById(m.jobId)?.title) || null,
        }))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return sendJson(res, 200, { ok: true, data: list });
    }

    err(404, "API route not found");
  } catch (e) {
    if (e instanceof ApiError) return sendJson(res, e.status, { ok: false, error: e.message });
    console.error(e);
    return sendJson(res, 500, { ok: false, error: "Internal server error" });
  }
}
