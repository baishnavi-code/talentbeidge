# TalentBridge — Finalized Plan

Premium black & orange (`#080808` / `#FF6B00`) front-end build, step by step.

## Steps

- [x] **1. Project setup** — project folder, `package.json`, zero-dependency dev
      server (`server.mjs`, port 5173), `.gitignore`, `.editorconfig`, README.
- [x] **2. Design tokens** — `:root` tokens in `style.css` (surfaces, lines, ink,
      orange scale, radii, Inter + JetBrains Mono, easing).
- [x] **3. Navigation** — fixed header (blur on scroll), active-link underline,
      Login / Get Started, full-screen mobile menu (≤1100px), scroll-progress bar.
- [x] **4. Hero** — eyebrow chip, "Connecting Talent with Opportunity.",
      CTAs, animated demo stats, match-engine console (role brief, ranked
      candidates with score bars) + floating "Skills verified" card.
- [x] **5. Features** — 4 cards, each with its own animated product stage:
      AI matching ring, skill-analysis bars, talent-discovery list, career path.
- [x] **6. How it works** — 3 steps (profile → match → connect) with mini previews.
- [x] **7. For Job Seekers** — checklist + profile panel (skill meters, gaps, strength).
- [x] **8. For Companies** — checklist + shortlist panel (ranked by skill fit).
- [x] **9. Closing CTA + Footer** — orange-adjacent CTA panel, footer columns,
      contact placeholders, prototype/demo notice, giant wordmark.
- [x] **10. Motion & JS** — `script.js`: mobile menu (focus mgmt, Esc, inert),
      smooth anchor nav with focus landing, scroll-spy, IntersectionObserver
      reveals, animated counters; `prefers-reduced-motion` support throughout.
- [x] **11. Responsive pass** — breakpoints 1100 / 1024 / 980 / 768 / 640 / 480 /
      390 / 360px; compact phone hero; screenshots in `shots/`.
- [x] **12. Validation** — `npm run check`: JS syntax, anchors, sprite refs,
      JS id lookups, CSS brace balance, no placeholder copy; dev server smoke test.

## Status

Frontend + local backend complete. Landing-page metrics/profiles remain
labelled "demo / illustrative"; the app itself runs on the real local API
with seeded demo accounts.

## Backend (built — v0.2.0)

- [x] **B1. Auth** — register/login/logout, scrypt password hashing, hashed
      session tokens (7-day expiry), role enforcement (candidate/company).
- [x] **B2. Data layer** — `data/db.json` store with atomic writes, seeded on
      first run (2 demo users, 5 candidates, 3 companies, 5 jobs).
- [x] **B3. Profiles & jobs APIs** — candidate/company profile upsert, job
      create/list/search/close with ownership checks.
- [x] **B4. Matching engine** — skills 70 + experience 20 + location/remote 10,
      with evidence strings and skill gaps for every score.
- [x] **B5. Applications & messaging** — apply (duplicate-safe), company
      shortlist/hire/reject, candidate withdraw, user-to-user messages.
- [x] **B6. App frontend** — `app.html` dashboards wired to the API; landing
      page Login/Get Started now point to it.
- [x] **B7. Tests** — `scripts/test-api.mjs`: 29 end-to-end checks against a
      throwaway DB (auth, roles, matching, applications, messages, security).

## Next (optional)

Production database (SQLite/Postgres), email verification, password reset,
pagination, deploy config.
