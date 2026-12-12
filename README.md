# TalentBridge

**Connecting Talent with Opportunity** — an AI-powered human capital exchange that
connects skilled people with the right companies through evidence-based skill matching.

Premium **black & orange** design (`#080808` background, `#FF6B00` accent).
This is a front-end concept/demo build: accounts, login and AI matching are not
live, and every profile, score and metric shown is illustrative demo data
(labelled as such in the UI).

## Run it

No dependencies — Node 18+ only.

```bash
npm run dev        # static dev server -> http://localhost:5173/
npm run validate   # check anchors, ids, sprite refs, CSS, placeholder copy
npm run check      # node --check script.js + validate
```

Or simply open `index.html` in a browser (the page works from `file://` too).

## Structure

```
talentbridge/
├── index.html        # Page: nav, hero + match console, features, how it works,
│                     #       for job seekers, for companies, CTA, footer
├── style.css         # Design tokens + all styling (see section index at top)
├── script.js         # Mobile menu, sticky header, scroll progress, scroll-spy,
│                     #       reveal animations, animated counters
├── server.mjs        # Zero-dependency static dev server (port 5173)
├── scripts/
│   └── validate.mjs  # Frontend validator (anchors / ids / icons / CSS)
├── docs/
│   └── PLAN.md       # Finalized build plan & progress
├── shots/            # Reference screenshots at multiple viewport widths
├── package.json
└── README.md
```

## Design system (summary)

| Token        | Value                                   |
| ------------ | --------------------------------------- |
| Background   | `#080808` / surfaces `#0e0e0f`–`#141416` |
| Accent       | `#FF6B00` (bright `#FF7E1F`)            |
| Ink          | `#f4f2ed`, secondary `#b6b3ae`, muted `#8a8781` |
| Type         | Inter (UI) + JetBrains Mono (labels/scores) |
| Radius       | 14px cards, 10px buttons                |
| Motion       | `prefers-reduced-motion` respected everywhere |

Sections: skip-link + scroll progress → sticky nav + full-screen mobile menu →
hero with live-feeling match console → 4 feature cards with animated product
stages → 3-step "How it works" → For Job Seekers (profile panel) →
For Companies (shortlist panel) → closing CTA → footer with demo notice.

Fully responsive: 1440 / 1280 / 1024 / 820 / 768 / 640 / 390 / 360 / 320px
(see `shots/`).
