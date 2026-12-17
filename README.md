# Tawfiq

[![CI](https://github.com/naimkatiman/tawfiq/actions/workflows/ci.yml/badge.svg)](https://github.com/naimkatiman/tawfiq/actions/workflows/ci.yml)

Point the camera, get one sourced verdict, stop second-guessing.

Tawfiq is an open-source, mobile-first web application built for Muslims dealing with *waswas* (persistent, recurring doubt after prayer, when checking packaged food, or when finding qibla).

Most applications are built to bring you back. Tawfiq is designed to help you walk away.

- **Public repository:** `https://github.com/naimkatiman/tawfiq`
- **Live draft app:** `https://app.taufiq.io/` (mirrors: `https://tawfiq.m-naim.workers.dev/`, `https://tawfiq-preview.expo.app/`)
- **Hosted Field & Review Hub (GitHub Pages):** `https://naimkatiman.github.io/tawfiq/`
  - **Ustaz 5-min review card (BM/EN):** `https://naimkatiman.github.io/tawfiq/review/ustaz-review.html` (packet: `docs/review/scholar-review-packet.md`)
  - **Muslim user study logger (with inline Gate G19 clips):** `https://naimkatiman.github.io/tawfiq/validation/field-logger.html` (protocol: `docs/validation/user-study-protocol.md`)
  - **Physical iPhone & Android G14 checker:** `https://naimkatiman.github.io/tawfiq/validation/device-check.html` (ledger: `docs/validation/device-checks.json`)
- **Evidence importer CLI:** `node scripts/apply-evidence.mjs <scholar|sessions|device> <file> [--write]`
- **Full build specification:** `docs/plans/2026-11-30-tawfiq-v1-spec.md`

> **Important status notice:** Every religious verdict string in this repository is currently an **unreviewed AI draft** (`approvedBy: null`). Tawfiq is **not** a fatwa, **not** halal certification, and **not** clinical therapy or diagnosis. The public production build (`pnpm build`) intentionally fails to compile until a named human reviewer approves every reachable string (Gate G21).

---

## Core Design: The Second Tap

1. You finish praying and wonder whether you prayed three rak'ah or four.
2. You open **Prayer**, confirm the doubt began after salam, and confirm you are not certain something was missed.
3. The 3D ceramic door swings open into warm light with one fixed, cited draft line (`Prayer is done. Do not repeat.`) and a source chip (`Minhaj al-Talibin · draft`) that opens the Arabic passage and primary reference.
4. If you ask the same question again within 10 minutes, the door stays quiet and locked: **`Already answered.`** with the original timestamp, no camera restart, no animation over 150 ms, no vibration, and no sound.
5. If you are certain something was missed, Tawfiq declines to answer and refers you directly to human guidance (`Ask in person. Your local imam or ustaz.`).
6. Repeated checking across the day triggers a calm handover notice pointing to scholarly and OCD support resources (`Mufti WP Irsyad Hukum 158` and `IOCDF: Islam and OCD`).

---

## Honest Readiness Status

| Area | Current State | Verification / Artifact |
|---|---|---|
| Automated tests & 24 Engine Laws | Verified locally (106 test files, 2,258 tests) | `pnpm test`, `pnpm typecheck`, `pnpm lint` |
| Privacy & CSP enforcement | Verified locally (`connect-src 'self'`, 0 cross-origin live camera requests) | `node scripts/headers.mjs --check dist/_headers`, `node scripts/live-net.mjs` |
| 3D door rendering & idle GPU budget | Verified locally (0 idle renders, Neutral tone mapping, 0 late shader programs) | `node scripts/frametime.mjs --idle home`, `node scripts/frametime.mjs --state food-proceed` |
| Bilingual scholar review (Ustaz) | **Pending** (0/10 entries reviewed, 103 reachable strings unapproved) | `docs/review/scholar-review-packet.md`, `node scripts/review-status.mjs` |
| OCD / scrupulosity clinician review | **Pending** (0/7 clinical questions C1-C7 reviewed; filmed prayer OFF by default) | `docs/review/clinician-review-packet.md` |
| Real-world Muslim user study (20-30 users) | **Pending** (0 sessions logged; protocol and Gate G19 silent clips ready) | `docs/validation/user-study-protocol.md`, `docs/validation/sessions.csv`, `node scripts/validation-report.mjs` |
| Physical iPhone & Android verification | **Pending** (0/2 devices recorded; USB/HTTPS phone lab and ledger ready) | `docs/validation/device-checks.md`, `docs/validation/device-checks.json`, `node scripts/phone-lab.mjs` |
| Open Food Facts contact email (N4) | Configured (`naimkatiman@gmail.com` in `worker/index.ts`, verified by `worker/index.test.ts`) | `worker/index.ts` |
| Hackathon pre-existing code eligibility (N5) | **Pending organiser confirmation** | `docs/submission/HACKATHON_SUBMISSION.md` |

Run `node scripts/submission-check.mjs` for a live combined audit of all automated and human-gated items.

---

## Three Checks

| Check | Behavior | Privacy Boundary |
|---|---|---|
| **Prayer** (Hero) | Two-question doubt gate citing *Minhaj al-Talibin* / *Mukhtasar Tuhfat al-Muhtaj* 1/235 (Shafi'i school). Certainty or in-prayer doubts refer to a local imam or ustaz. 10-minute sealed repeat window. Filmed-prayer witness mode stays **OFF** by default pending clinical review (C3). | Zero network requests; no camera required for the default prayer flow. |
| **Food** | On-device barcode scan (native `BarcodeDetector` with self-hosted ZXing WASM 3.1.8 fallback) plus manual barcode entry. Three inferred entries (E2, E3, E4) are blocked in user builds until signed by a scholar (Law L5). Never claims halal certification. | Camera frames never leave the device. Only validated barcode digits are sent to the app's own Cloudflare Worker (`GET /api/food/:digits`), which queries Open Food Facts. |
| **Qibla** | Flat phone compass + geolocation estimate citing Mufti WP *Bayan Linnas 96* and *Irsyad Hukum 382*. Never fires ruling color for an instrument estimate (Law L21). 20-minute sealed repeat window. | Location and orientation stay strictly on-device. |

---

## Enforced Engine Laws

All 24 laws from Section 1 of `docs/plans/2026-11-30-tawfiq-v1-spec.md` are verified by unit and boundary tests:

- **L1 (Confirm, never accuse):** Prayer and Qibla never return `stop` or `redo`.
- **L2 / L4 (The person decides):** No camera reading or product record issues a verdict on its own.
- **L5 (Block rule):** Unreviewed `inference` entries (E2, E3, E4) never reach user builds and are tree-shaken out (`RULESET_FOR_USERS`).
- **L8 (Fixed text):** No LLM runs at runtime. Every verdict string comes character-for-character from `src/ruleset/ruleset.ts`.
- **L9 (Forbidden words):** No verdict key, rest, or closing contains `eat`, `makan`, `halal`, or `haram`.
- **L10 / L11 / L22 / L23 (Evidence and authorship):** Every entry has a cited `https://` source, explicit `author`, `approvedBy`, and human escalation route where declining. Unapproved strings force the visible draft warning.
- **L13 / L14 (One answer per doubt):** Sealed repeats emit zero animation > 150 ms, zero haptics, zero sound, and zero camera restart; reaching a verdict stops camera and sensors immediately.
- **L15 (No count shown):** The app never shows a rak'ah count.
- **L17 (Word budgets):** Every screen model in English and Bahasa Melayu fits strict word budgets with zero em dashes.
- **L18 (Only digits leave):** The sole `fetch()` in `src/` calls `/api/food/<digits>` on the same origin, backed by `Content-Security-Policy: connect-src 'self'`.
- **L19 (Flags isolated):** Reviewer, shot, and perf query flags are stripped from public builds.
- **L21 (Color means a ruling):** Instrument estimates (`qibla.estimate`) never trigger ruling glow color.
- **L24 (Prompts in the tap):** Camera, iOS orientation permission, haptics, and speech run synchronously inside the DOM click handler.

---

## Architecture

```text
src/
  contract/     Shared types, closed IDs, and stage pixel coordinates
  ruleset/      Fixed cited strings (ruleset.ts), pure decision table (decide.ts), validators, G21 gate
  guard/        Doubt-key hashing, 10m/20m/30d seals, repeat & handover counters, fail-quiet localStorage
  door/         Procedural 3D ceramic door (Three.js / React Three Fiber), damped spring poses, Neutral tone mapping
  screens/      Pure ScreenModel builder, DOM layout, bilingual word budgets, WCAG/CVD contrast
  food/         EAN/UPC validation, on-device BarcodeDetector + ZXing WASM fallback, Open Food Facts normalizer
  prayer/       Posture framing & witness latch (filmed mode off by default)
  qibla/        Great-circle bearing, flat-device heading gate, synchronous iOS permission flow
  camera/       MediaStream lifecycle with generation-counter race guard & Wake Lock
  i18n/         English and Bahasa Melayu interface strings, word counter, local-only TTS
  app/          Pure state machine (step), synchronous gesture effects, LiveApp & ReviewShell
worker/         Cloudflare Worker serving static assets + GET /api/food/:digits cache proxy
scripts/        Verification harnesses (shots, live-net, frametime, size, headers, review-status, validation-report, phone-lab, submission-check)
docs/           Build spec, bilingual scholar packet, clinician packet, user study protocol, device ledger, submission kit
judges/         Offline interactive presentation (Tawfiq.html), presenter cues, and 60s / 2:12 MP4 exports
data/           Open Food Facts offline snapshot folder (currently empty: 0 records, ODbL 1.0)
```

---

## Local Development and Verification

Prerequisites: Node.js 24+ and `pnpm`.

```bash
pnpm install

# Core automated verification
pnpm typecheck
pnpm lint
pnpm test

# Build modes (see table below)
pnpm build:draft
pnpm build:review

# Policy and bundle budgets
node scripts/headers.mjs --check dist/_headers
pnpm size

# Browser runtime gates (start `pnpm preview --port 4173` in another terminal)
node scripts/live-net.mjs
node scripts/frametime.mjs --idle home
node scripts/frametime.mjs --state food-proceed

# Credibility, validation, phone lab, and submission audits
node scripts/review-status.mjs
node scripts/review-status.mjs --check-urls
node scripts/validation-report.mjs
node scripts/phone-lab.mjs
node scripts/submission-check.mjs
```

### Build Modes

| Command | Mode | Purpose |
|---|---|---|
| `pnpm build` | Public | Intentionally fails Gate G21 while any reachable string has `approvedBy: null`. |
| `pnpm build:draft` | Draft (`VITE_DRAFT=1`) | Compiles user-facing build with the fixed draft notice on every verdict, question, and handover screen; strips blocked entries (E2, E3, E4). |
| `pnpm build:review` | Review (`VITE_DRAFT=1`, `VITE_REVIEW=1`) | Enables `/?review=1`, `/?shot=`, `/?live=`, and `/?perf=` for scholars, clinicians, and device benchmarking. |

---

## Tool, AI, and Pre-Existing Code Disclosure

- **Product stack:** React 19.3.1, TypeScript 7.0.2, Vite 8.4.0, Three.js 0.187.0, React Three Fiber 9.8.2, `barcode-detector` 3.2.5 (`zxing-wasm` 3.1.8 self-hosted), `@mediapipe/tasks-vision` 1.2.3 (disabled by default), `vite-plugin-pwa` 2.0.0, Cloudflare Workers (`wrangler` 4.169.1), Open Food Facts API v3, Expo Hosting (draft preview).
- **Presentation stack:** Self-contained offline HTML (`judges/Tawfiq.html`), Three.js, Playwright, Chrome, Plus Jakarta Sans, Python (NumPy/SciPy for audio cues), FFmpeg, esbuild.
- **AI coding tools used:** AI coding agents (Claude Code, Codex, Devin) assisted with architecture, spec drafting, implementation, testing, and documentation under human direction. All AI-drafted religious strings are explicitly tagged `author: 'ai:...'` with `approvedBy: null` and never run through an LLM at runtime. No sponsor-tool claim is made.
- **Pre-existing code transparency:** Git history preserves initial specification and engineering rounds starting 30 November 2026 alongside hackathon sprint deliverables. Organiser confirmation for Track 3 pre-existing open-source code is tracked in `docs/submission/HACKATHON_SUBMISSION.md` (N5).

---

## License

- Application source code: **MIT License** (`LICENSE`).
- Offline food snapshot (`data/off-snapshot/`): **ODbL 1.0** (`data/off-snapshot/LICENSE-ODbL.md`, currently 0 records).
