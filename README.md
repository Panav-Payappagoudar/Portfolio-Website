# Panav Payappagoudar — Portfolio (`panav.xyz`)

Source code for [**panav.xyz**](https://panav.xyz), a minimalist, static-generated multi-page engineering portfolio built with **Vite**, self-hosted typography (**Manrope**, **Inter**, and **Priestacy**), quiet monochrome light & OLED-calibrated dark themes, progressive client-side navigation, and **Netlify Functions** for ALTCHA proof-of-work contact verification.

---

## Features

- **Static Multi-Page Architecture**: Generates clean extensionless routes (`/`, `/work`, `/experience`, `/achievements`, `/about`, `/contact`) plus legal/error pages (`privacy.html`, `terms.html`, `404.html`) from a single structured data module (`src/data/portfolio.js`).
- **Soft Navigation & View Transitions**: Morphing hamburger trigger opening a full-screen minimalist navigation overlay (`Home`, `Work`, `Experience`, `Achievements`, `About`, `Contact`), route prefetching, smooth DOM-swapped page transitions (`softNavigate`), Apple-weighted inertial wheel scrolling on fine-pointer devices, and a View Transitions API radial theme toggle defaulting first-time visitors to light mode (`#F6F6F5`) with an OLED-calibrated dark mode (`#111113`).
- **Self-Hosted Fonts & Brand Assets**: Bundles WOFF2 font weights from `@fontsource/manrope` and `@fontsource/inter` alongside the local `Priestacy.otf` navbar wordmark, Enso favicon/touch icons, and automated `<link rel="preload">` injection during the Vite build (`vite.config.js`).
- **SEO & AI Discoverability (GEO)**: Generates Schema.org JSON-LD graphs (`Person`, `WebSite`, `CollectionPage`, `SoftwareSourceCode`), `public/og-image.png` via `satori` + `@resvg/resvg-js`, `sitemap.xml` (backed by Git commit dates), `robots.txt` (allowing search and retrieval crawlers while restricting model-training bots), `llms.txt`, `llms-full.txt`, `humans.txt`, and `.well-known/ard.json`.
- **Hardened Contact Pipeline**: Protected by cryptographic ALTCHA SHA-256 challenges, `@netlify/blobs` distributed anti-replay storage, rate limiting, Zod validation, disposable-domain checks, honeypot filtering, strict CSP headers, and Nodemailer Gmail SMTP delivery sending monochrome-templated owner notifications plus automated sender confirmation emails.

---

## Quick Start

### Prerequisites

- **Node.js** (ES Modules project; LTS recommended)
- **npm**

### Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure local environment variables (optional unless testing real email delivery)
cp .env.example .env
# PowerShell: Copy-Item .env.example .env

# 3. Start Vite dev server (includes multi-page rewrites and /api/* Netlify Function middleware)
npm run dev
```

`vite.config.js` automatically maps clean routes (e.g. `/work` -> `/work/index.html`) and serves `/.netlify/functions/altcha`, `/.netlify/functions/submit`, and `/api/*` locally inside Vite's dev middleware.

---

## Available Commands

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the local Vite dev server with route rewrites and Netlify Function endpoints. |
| `npm run build` | Generate `public/og-image.png`, SEO/AI discovery files, all HTML pages, and the production `dist/` bundle. |
| `npm run preview` | Preview the built `dist/` bundle locally via Vite. |
| `npm run lint` | Run ESLint across project JavaScript files (`dist`, `node_modules`, `public`, `.netlify` ignored). |
| `npm test` | Run security, ALTCHA, anti-replay, payload validation, quota, and CORS unit tests (`tests/security.test.js`). |
| `node scripts/audit-site.js` | Verify route existence, nav rules, factual content invariants, JSON-LD, SEO outputs, and CSP hash alignment. |

---

## Routes

| Route | Source Template | Purpose |
| :--- | :--- | :--- |
| `/` | `index.html` | Personal introduction, hero statement, live IST colophon metadata, and curated CTAs (`/work`, `/contact`). |
| `/work` | `work/index.html` | 12 engineering projects (5 flagship projects with specs and expandable case studies + 7 secondary builds). |
| `/experience` | `experience/index.html` | Chronological timeline across 11 fellowships, research roles, internships, open-source cohorts, writing, and mentoring with a scroll-linked SVG progress rail. |
| `/achievements` | `achievements/index.html` | 10 verified hackathon placements, fellowships (Aspire Leaders Cohort 4, Amazon ML Summer School ’26), and certifications. |
| `/about` | `about/index.html` | Education background, narrative bio, technical focus areas, and side projects. |
| `/contact` | `contact/index.html` | Animated `Copy ↔ Copied` direct email button, Cal.com link, profiles, animated Topic selector, and ALTCHA-verified contact form. |
| `/privacy.html`, `/terms.html`, `/404.html` | Root HTML files | Legal notices and custom fallback page sharing the global shell. |

---

## Project Structure

```text
Portfolio-Website/
├── src/
│   ├── assets/fonts/Priestacy.otf   # Custom wordmark font used for the navbar brand
│   ├── data/portfolio.js            # Single source of truth for personal info, projects, experience, achievements & skills
│   ├── index.css                    # Tailwind CSS entry, @font-face declarations, theme tokens, and dark-mode overrides
│   └── main.js                      # Navigation, theme toggle, soft navigation, scroll reveals, timeline SVG, and contact form logic
├── scripts/
│   ├── generate-og.js               # Generates public/og-image.png using Satori & Resvg
│   ├── generate-seo.js              # Generates robots.txt, sitemap.xml, llms.txt, llms-full.txt, humans.txt & ard.json
│   ├── generate-site.js             # Compiles HTML pages and JSON-LD from src/data/portfolio.js
│   └── audit-site.js                # Post-build static verification script (HTML, SEO, typography, legal, CSP hash)
├── netlify/functions/
│   ├── altcha.js                    # Issues HMAC-signed SHA-256 ALTCHA challenges (10-minute TTL)
│   ├── submit.js                    # Validates submissions, verifies ALTCHA tokens, enforces anti-replay, and sends SMTP email
│   ├── persistence.js               # @netlify/blobs storage with in-memory fallback for replay cache, rate limits & daily quota
│   ├── security.js                  # Fail-closed HMAC secret check, strict Origin/CORS rules, rate limiter & redacted logging
│   ├── blocklists.js                # Disposable email domain and profanity filters
│   └── api.js                       # Legacy /api/* router delegating to altcha.js and submit.js
├── public/                          # Static favicons, manifest.json, og-image.png, robots.txt, sitemap.xml, llms*.txt & sw.js
├── tests/security.test.js           # Node test runner suite for serverless security & ALTCHA flows
├── netlify.toml                     # Build config, canonical/extensionless redirects, cache headers & security/CSP headers
└── vite.config.js                   # Multi-page Rollup inputs, font preload injector, route rewrites & dev function proxy
```

---

## Contact Security & CSP Notes

- **Security Headers & CSP Hash**: [`netlify.toml`](netlify.toml) enforces a strict `Content-Security-Policy` (`default-src 'none'`, `frame-ancestors 'none'`, `font-src 'self'`). If you edit the inline synchronous theme-initializer `<script>` inside `renderHead()` in [`scripts/generate-site.js`](scripts/generate-site.js), recompute its SHA-256 base64 hash and update `script-src` in `netlify.toml`. Running `node scripts/audit-site.js` checks that the hash matches automatically.
- **Anti-Replay & Persistence**: In production on Netlify, [`persistence.js`](netlify/functions/persistence.js) uses strongly consistent `@netlify/blobs` stores so used ALTCHA challenges, IP rate-limit windows, and daily outbound email counters persist across serverless container instances, falling back cleanly to bounded in-memory maps in local development.
- **Updating Portfolio Content**: Edit [`src/data/portfolio.js`](src/data/portfolio.js) and run `npm run build` followed by `node scripts/audit-site.js` so all generated HTML pages, JSON-LD schemas, and AI/SEO manifests stay in sync.

---

## Environment Variables & Deployment

Deployed on **Netlify** with build command `npm install --include=dev && npm run build` and publish directory `dist` (configured in [`netlify.toml`](netlify.toml)).

Configure the following variables in **Netlify Site Configuration -> Environment variables** (or `.env` for local SMTP testing — see [`.env.example`](.env.example)):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `ALTCHA_HMAC_KEY` | Production | High-entropy cryptographic secret (`>= 16` chars; recommended 32+ hex bytes via `openssl rand -hex 32`) used to sign and verify ALTCHA proof-of-work challenges. |
| `EMAIL_USER` | Production | Gmail address used for Nodemailer SMTP authentication. |
| `EMAIL_PASS` | Production | 16-character Gmail App Password (not your primary Google account password). |
| `NOTIFICATION_EMAIL` | Optional | Recipient override for contact notifications. Leave blank (or set to `EMAIL_USER`) to preserve Gmail-to-Proton forwarding. |
