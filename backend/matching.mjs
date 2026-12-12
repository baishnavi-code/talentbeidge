// TalentBridge match engine.
// Evidence-based scoring: skills (70 pts) + experience (20 pts) + location/remote (10 pts).
// Every score ships with human-readable evidence and skill gaps — no black box.

export function normalizeSkillName(name) {
  return String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
}

// Accepts skills as objects [{name, years, level}] or strings ["React", "React: 6", "React (6 yrs)"].
export function normalizeSkills(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const raw of input) {
    if (raw && typeof raw === "object") {
      const name = String(raw.name || "").trim();
      if (!name) continue;
      out.push({
        name,
        years: Math.max(0, Number(raw.years) || 0),
        level: Math.min(5, Math.max(1, Number(raw.level) || 3)),
      });
    } else {
      const text = String(raw || "").trim();
      if (!text) continue;
      const m = text.match(/^(.*?)(?:\s*[:,(]?\s*)(\d+(?:\.\d+)?)\s*(?:yrs?|years?)?\)?$/i);
      if (m && m[2]) out.push({ name: m[1].trim(), years: Number(m[2]), level: 3 });
      else out.push({ name: text, years: 0, level: 3 });
    }
  }
  return out;
}

function skillMap(candidate) {
  const map = new Map();
  for (const s of candidate.skills || []) map.set(normalizeSkillName(s.name), s);
  return map;
}

/**
 * Score one candidate against one job.
 * job.skills: [{name, minYears, weight}] — weight defaults to 1.
 * Returns { score (0-100), evidence: string[], gaps: [{skill, have, need}] }.
 */
export function scoreCandidateForJob(candidate, job) {
  const evidence = [];
  const gaps = [];
  const skills70 = scoreSkills(candidate, job, evidence, gaps);
  const exp20 = scoreExperience(candidate, job, evidence);
  const loc10 = scoreLocation(candidate, job, evidence);
  const score = Math.round(Math.min(100, skills70 + exp20 + loc10));
  return { score, evidence, gaps };
}

function scoreSkills(candidate, job, evidence, gaps) {
  const required = job.skills || [];
  if (!required.length) return 70;
  const have = skillMap(candidate);
  const totalWeight = required.reduce((sum, s) => sum + (Number(s.weight) || 1), 0);
  let earned = 0;
  for (const req of required) {
    const weight = Number(req.weight) || 1;
    const minYears = Number(req.minYears) || 0;
    const mine = have.get(normalizeSkillName(req.name));
    if (!mine) {
      gaps.push({ skill: req.name, have: 0, need: minYears });
      continue;
    }
    // Full credit at/above the requirement; partial credit grows with coverage,
    // with a base for simply having the skill.
    const coverage = minYears > 0 ? Math.min(1, (Number(mine.years) || 0) / minYears) : 1;
    const credit = weight * (0.55 + 0.45 * coverage);
    earned += credit;
    if (coverage >= 1 || minYears === 0) {
      evidence.push(`${mine.name} — ${mine.years ? `${mine.years} yrs` : "evidenced"}${minYears ? ` (covers ${minYears}+ yr requirement)` : ""}`);
    } else {
      evidence.push(`${mine.name} — ${mine.years} yrs (requirement ${minYears}+ yrs)`);
      gaps.push({ skill: req.name, have: Number(mine.years) || 0, need: minYears });
    }
  }
  return 70 * (earned / totalWeight);
}

function scoreExperience(candidate, job, evidence) {
  const mine = Number(candidate.yearsExp) || 0;
  const need = Number(job.minYears) || 0;
  if (!need) return 20;
  const ratio = Math.min(1, mine / need);
  if (ratio >= 1) evidence.push(`${mine} yrs experience (role asks ${need}+)`);
  return 20 * (0.3 + 0.7 * ratio) * (mine > 0 ? 1 : 0.4);
}

function scoreLocation(candidate, job, evidence) {
  if (job.remote) {
    if (candidate.remote) evidence.push("Open to remote work");
    return 10;
  }
  if (candidate.location && job.location &&
      normalizeSkillName(candidate.location) === normalizeSkillName(job.location)) {
    evidence.push(`Based in ${job.location}`);
    return 10;
  }
  return 4;
}

// Ranked jobs for a candidate: [{ job, company, score, evidence, gaps }]
export function rankJobsForCandidate(candidate, jobs, companiesById) {
  return jobs
    .filter((j) => j.status === "open")
    .map((job) => ({ job, company: companiesById.get(job.companyId) || null, ...scoreCandidateForJob(candidate, job) }))
    .sort((a, b) => b.score - a.score);
}

// Ranked candidates for a job: [{ candidate, score, evidence, gaps }]
export function rankCandidatesForJob(job, candidates) {
  return candidates
    .map((candidate) => ({ candidate, ...scoreCandidateForJob(candidate, job) }))
    .sort((a, b) => b.score - a.score);
}
