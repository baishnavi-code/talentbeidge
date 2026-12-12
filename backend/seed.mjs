// Demo seed data. Created on first run when data/db.json does not exist.
// Demo accounts (local demo only):
//   candidate: aarav@demo.talentbridge.local / demo1234
//   company:   hiring@demo.talentbridge.local / demo1234
import { randomUUID } from "node:crypto";
import { hashPassword } from "./auth.mjs";

const id = (prefix) => `${prefix}_${randomUUID().slice(0, 8)}`;

async function user(name, email, password, role) {
  const { salt, hash } = await hashPassword(password);
  return { id: id("usr"), name, email: email.toLowerCase(), salt, hash, role, createdAt: new Date().toISOString() };
}

export async function buildSeed() {
  const aaravUser = await user("Aarav Rao", "aarav@demo.talentbridge.local", "demo1234", "candidate");
  const hiringUser = await user("Nina Shah (Northstar)", "hiring@demo.talentbridge.local", "demo1234", "company");

  const northstar = { id: id("cmp"), userId: hiringUser.id, name: "Northstar Labs", industry: "SaaS", size: "51–200", location: "Bengaluru", website: "" };
  const arcCo = { id: id("cmp"), userId: null, name: "Arc & Co.", industry: "Fintech", size: "11–50", location: "Remote", website: "" };
  const fieldline = { id: id("cmp"), userId: null, name: "Fieldline", industry: "Health tech", size: "201–500", location: "Pune", website: "" };

  const candidates = [
    {
      id: id("cand"), userId: aaravUser.id, name: "Aarav Rao", headline: "Senior frontend engineer",
      yearsExp: 6, location: "Bengaluru", remote: true,
      bio: "Builds design systems and product UI. React/TypeScript, cares about accessibility.",
      skills: [
        { name: "React", years: 6, level: 5 }, { name: "TypeScript", years: 5, level: 5 },
        { name: "Design systems", years: 4, level: 4 }, { name: "Node", years: 3, level: 3 },
      ],
    },
    {
      id: id("cand"), userId: null, name: "Meera Khan", headline: "Frontend engineer",
      yearsExp: 4, location: "Pune", remote: true, bio: "Next.js and GraphQL specialist.",
      skills: [
        { name: "Next.js", years: 4, level: 4 }, { name: "GraphQL", years: 3, level: 4 },
        { name: "React", years: 4, level: 4 }, { name: "Testing", years: 3, level: 4 },
      ],
    },
    {
      id: id("cand"), userId: null, name: "Sam Iyer", headline: "Frontend engineer",
      yearsExp: 5, location: "Remote", remote: true, bio: "Vue and accessibility advocate.",
      skills: [
        { name: "Vue", years: 5, level: 5 }, { name: "A11y", years: 4, level: 5 },
        { name: "Design systems", years: 3, level: 4 },
      ],
    },
    {
      id: id("cand"), userId: null, name: "Priya Nair", headline: "ML engineer",
      yearsExp: 5, location: "Bengaluru", remote: false, bio: "Ranking and recommendations in production.",
      skills: [
        { name: "Python", years: 6, level: 5 }, { name: "Machine learning", years: 5, level: 5 },
        { name: "SQL", years: 4, level: 4 },
      ],
    },
    {
      id: id("cand"), userId: null, name: "Daniel Kim", headline: "Backend engineer",
      yearsExp: 7, location: "Remote", remote: true, bio: "Go services, payments infrastructure.",
      skills: [
        { name: "Go", years: 6, level: 5 }, { name: "PostgreSQL", years: 5, level: 4 },
        { name: "Docker", years: 4, level: 4 },
      ],
    },
  ];

  const jobs = [
    {
      id: id("job"), companyId: northstar.id, title: "Senior Frontend Engineer", status: "open",
      location: "Remote", remote: true, minYears: 5, salaryMin: 140000, salaryMax: 170000, currency: "$",
      description: "Own the design system and the product UI for a Series B SaaS platform.",
      skills: [
        { name: "React", minYears: 3, weight: 3 }, { name: "TypeScript", minYears: 2, weight: 2 },
        { name: "Design systems", minYears: 2, weight: 2 },
      ],
      createdAt: new Date().toISOString(),
    },
    {
      id: id("job"), companyId: arcCo.id, title: "Frontend Engineer, Platform", status: "open",
      location: "Remote", remote: true, minYears: 3, salaryMin: 100000, salaryMax: 130000, currency: "$",
      description: "Platform UI and component infrastructure for a fintech product.",
      skills: [{ name: "Vue", minYears: 2, weight: 2 }, { name: "A11y", minYears: 2, weight: 2 }],
      createdAt: new Date().toISOString(),
    },
    {
      id: id("job"), companyId: fieldline.id, title: "ML Engineer, Ranking", status: "open",
      location: "Bengaluru", remote: false, minYears: 4, salaryMin: 120000, salaryMax: 160000, currency: "$",
      description: "Ranking and recommendations for a health-tech marketplace.",
      skills: [
        { name: "Python", minYears: 3, weight: 2 }, { name: "Machine learning", minYears: 3, weight: 3 },
      ],
      createdAt: new Date().toISOString(),
    },
    {
      id: id("job"), companyId: northstar.id, title: "Backend Engineer (Go)", status: "open",
      location: "Remote", remote: true, minYears: 4, salaryMin: 130000, salaryMax: 165000, currency: "$",
      description: "Core services and payments infrastructure.",
      skills: [{ name: "Go", minYears: 3, weight: 3 }, { name: "PostgreSQL", minYears: 2, weight: 2 }],
      createdAt: new Date().toISOString(),
    },
    {
      id: id("job"), companyId: arcCo.id, title: "Product Designer", status: "open",
      location: "Pune", remote: false, minYears: 3, salaryMin: 80000, salaryMax: 110000, currency: "$",
      description: "End-to-end product design with engineering.",
      skills: [{ name: "Design systems", minYears: 2, weight: 2 }],
      createdAt: new Date().toISOString(),
    },
  ];

  return {
    users: [aaravUser, hiringUser],
    candidates,
    companies: [northstar, arcCo, fieldline],
    jobs,
    applications: [],
    messages: [],
    sessions: [],
  };
}
