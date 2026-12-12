// File-backed store: data/db.json, atomic writes (temp file + rename).
// Override location with TALENTBRIDGE_DB (used by the API test suite).
import { readFile, writeFile, rename, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { buildSeed } from "./seed.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// On Vercel the project filesystem is read-only; /tmp is the only writable
// location (ephemeral per warm instance — this demo DB re-seeds on cold start).
export const DB_PATH = process.env.TALENTBRIDGE_DB
  ? join(process.env.TALENTBRIDGE_DB)
  : process.env.VERCEL
    ? join(tmpdir(), "talentbridge-db.json")
    : join(root, "data", "db.json");

class Store {
  constructor() {
    this.db = null;
    this.ready = null;
  }

  async init() {
    if (!this.ready) this.ready = this.load();
    return this.ready;
  }

  async load() {
    await mkdir(dirname(DB_PATH), { recursive: true });
    if (existsSync(DB_PATH)) {
      this.db = JSON.parse(await readFile(DB_PATH, "utf8"));
    } else {
      this.db = await buildSeed();
      await this.save();
    }
    return this.db;
  }

  async save() {
    const tmp = `${DB_PATH}.tmp`;
    await writeFile(tmp, JSON.stringify(this.db, null, 2));
    await rename(tmp, DB_PATH);
  }

  // Convenience lookups
  userByEmail(email) { return this.db.users.find((u) => u.email === String(email).toLowerCase()); }
  userById(id) { return this.db.users.find((u) => u.id === id); }
  candidateByUserId(userId) { return this.db.candidates.find((c) => c.userId === userId); }
  companyByUserId(userId) { return this.db.companies.find((c) => c.userId === userId); }
  candidateById(id) { return this.db.candidates.find((c) => c.id === id); }
  companyById(id) { return this.db.companies.find((c) => c.id === id); }
  jobById(id) { return this.db.jobs.find((j) => j.id === id); }
}

export const store = new Store();

// Strip secrets before sending a user over the wire.
export function publicUser(user) {
  if (!user) return null;
  const { hash, salt, ...safe } = user;
  return safe;
}
