# Tawfiq v2 Plan: Broad Daily Muslim Companion (4 Plinth Doors)

Date: 2026-12-18
Worktree: `D:\Ai\tawfiq-wt\daily-companion`
Branch: `feat/daily-companion` (base `main` at `b6d344d`)
Deploy: None (isolated worktree, no production changes to `app.taufiq.io` or apex `taufiq.io`)

## Goal

Expand Tawfiq from its v1 three-check scope (`food`, `prayer`, `qibla`) into a broad, privacy-first, offline-capable daily Muslim companion anchored by **4 engraved ceramic roundels** on the existing 3D Ceramic Door plinth:

1. **Food** (`food`, barcode ribs) — Live halal barcode scanner, manual barcode lookup, and v1 sourced food check.
2. **Prayer** (`prayer`, three-step stair) — V1 sourced post-salam prayer doubt check (and filmed count when enabled).
3. **Qibla** (`qibla`, compass wedge) — Live 3D ceramic dial compass and sourced qibla effort check.
4. **Daily** (`daily`, 8-point rub-el-hizb geometric star) — Opens the **Daily Muslim Companion (`S27`)**, a calm Slate sheet beneath the standing 3D Ceramic Door covering six daily Muslim tabs:
   - **Times (`Waktu`)**: 100% offline solar prayer-time calculator (Imsak, Fajr/Subuh, Sunrise/Syuruk, Dhuhr/Zohor, Asr/Asar, Maghrib, Isha/Isyak) with live next-prayer countdown, offline Hijri calendar (+/-1 day hilal offset), built-in city presets (Malaysia, Singapore, Indonesia, Makkah, Madinah, London, New York) plus optional local browser GPS, calculation method selector (JAKIM Malaysia, MUIS Singapore, MWL, Umm al-Qura, ISNA; Shafi'i / Hanafi Asr), 1-tap Qibla compass jump, and a local daily 5-prayer checklist.
   - **Purity (`Taharah`)**: 6 RAW-verified purity doubt checks from `cook/research/fiqh-ruleset.md` (wudu doubt, wudu certainty, rewashing past 3 times, istinja drops, ghusl completeness, najis spot on clothes/floor).
   - **Prayer (`Solat`)**: Direct 1-tap jump to the v1 post-salam Prayer check plus 3 RAW-verified in-prayer doubt checks (felt movement/wind, mid-prayer rak'ah count with sujud sahwi, repeating opening takbir/niyyah). Each interactive check answers with fixed bilingual EN/BM rulings (`approvedBy: null` draft) and moves the 3D Ceramic Door above the slab into its pale unfired pose (`fired: false, light: false` per L21) with clickable primary sources and explicit "do not apply when" limits.
   - **Adhkar (`Zikir`)**: Authentic daily remembrances (Morning, Evening, After Prayer, Sleep, Daily Acts) with verified Arabic text (`Noto Naskh Arabic`), transliteration, EN/BM translations, clickable `sunnah.com` links, per-item repetition counters persisted daily in `localStorage`, and a quick 33 / 99 / Free Tasbih counter (Sahih Muslim 597a).
   - **Fasting (`Puasa`)**: Daily Imsak, Subuh (fast starts), and Maghrib/Iftar times derived from the local solar engine, automatic Sunnah fast badges (Monday/Thursday, Ayyamul Bidh 13-15 Hijri, Ramadan), local daily fast log and Qada replacement counter, and 2 RAW-verified fasting doubt checks (ate/drank forgetfully, Bukhari 1933; natural saliva, Mufti WP Irsyad Ramadhan #144).
   - **Zakat (`Zakat`)**: 100% local private calculator for Savings/Wealth (85g gold Nisab, default PPZ-MAIWP 2026 Nisab RM 33,995.75 at RM 399.95/g, editable gold price, MYR/SGD/USD/GBP), Income (2.5% annual/monthly), and Zakat Fitrah (household multiplier), with clickable PPZ-MAIWP and Mufti WP citations.

## Architectural Principles

- **Zero regression on v1 Engine Laws (`L1`-`L24`)**:
  - `CHECKS` remains `['food', 'prayer', 'qibla']` for the v1 deterministic verdict engine (`src/ruleset/`), keeping `spec.test.ts`, `ruleset/laws.test.ts`, and `guard` tests 100% green and truthful.
  - `PLINTH_DOORS = ['food', 'prayer', 'qibla', 'daily']` governs the 4 engraved 3D ceramic roundels on the plinth (`x = [-0.945, -0.315, 0.315, 0.945]` keeping `ROUNDEL.radius = 0.224` and `BEZEL.outer = 0.262` unchanged with zero plinth widening; `ROUNDEL.segments = 18` keeps the full 3D scene within the 12,075-triangle budget).
  - `Phase` gains `{ at: 'companion'; tab: CompanionTab; outcome: CompanionOutcome | null }` mapped to `S27` (`daily-companion`), rendered via `layout: 'companion'` in `Screen.tsx`.
  - **Zero new network calls (`L18`)**: all solar calculations, Hijri conversions, adhkar, fasting logs, and zakat calculations run 100% locally offline (`food/lookup.ts` remains the single `fetch` call in `src/`).
  - **Zero new npm dependencies** and **zero em dashes** in code/UI strings.
  - All new religious rulings stay fixed, RAW-cited, bilingual (EN/BM), and explicitly marked draft (`approvedBy: null`).

## Verification Gates (Verified 2026-12-18)

1. `pnpm typecheck` — PASS (`typecheck ok`).
2. `pnpm lint` — PASS (`lint ok`, zero warnings in newly added files).
3. `pnpm test -- --maxWorkers=4` — PASS (131/131 test files, 2,809 passed, 1 skipped, 0 failed; `words ok: 842 models x 2 languages, worst S01 6/6`).
4. `pnpm build:draft` and `pnpm build:review` — PASS (`build ok` on both).
5. `node scripts/headers.mjs --check dist/_headers` — PASS (`headers ok: connect-src 'self'`).
6. `pnpm size` — PASS (`size ok: initial 436.7 KB, precache 830.2 KB`).
7. `node scripts/live-net.mjs` and `node scripts/review-status.mjs` — PASS (`live cross-origin requests: 0`, `live csp violations: 0`, `review status: 103 reachable strings unapproved, P1 prayer 0/48`).
8. Playwright visual walkthrough (`390x844`, 2x DPR, real Chromium WebGL) — PASS across `S01` Home (4 roundels EN + BM) and all 6 `S27` Daily Companion tabs (`Times`, `Purity` ruling moving 3D door to pale open pose, `Prayer`, `Adhkar` + `Tasbih`, `Fasting`, `Zakat` computing RM 1,250.00 on RM 50,000), zero console/page errors, zero cross-origin requests.
