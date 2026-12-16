# Tawfiq Hackathon Gap Closure Plan (2026-12-16)

Target event: Conf Muslim '26 Hackathon, Sunway University, Saturday 19 December 2026 (Track 3: Bring Your Own Idea, portal cutoff 15:30 MYT).

## Gaps Addressed

1. Technical execution and test suite health:
   - Fix `src/screens/speaker.test.ts` and `src/screens/budget.test.ts` 5,000 ms timeouts under parallel worker load (deduplicating `Source` renders and batching em-dash assertions), restoring 106/106 passing test files (`pnpm test`).
   - Verify all automated gates (`typecheck`, `lint`, `test`, `build:draft`, `build:review`, CSP headers check, bundle size G10, live network G12b, frametime G13/G15, pitch verification `judges/check.cjs`).
   - Keep unfinished Dec 6 Round 67 switches (`PRODUCT_LEAD`, `SPEAKER_WAVES`) at `false` and leave Codex's `judges/` files untouched.

2. Islamic and clinical credibility (turnkey review pipeline, zero fabricated approvals):
   - Create bilingual (English and Bahasa Melayu) scholar review packet at `docs/review/scholar-review-packet.md` prioritized for 5-minute Priority 1 Prayer Hero sign-off (`prayer.doubt-after-salam`, `prayer.cannot`, `notice.sealed`, `notice.handover`, questions SQ7, SQ9-SQ14) followed by full Food and Qibla ruleset review (SQ1-SQ6, SQ8) and outreach templates.
   - Create clinician review packet at `docs/review/clinician-review-packet.md` covering C1-C7.
   - Add `scripts/review-status.mjs` reading live `RULESET` and `STRINGS` to report approval counts by check, plus optional `--check-urls` live citation verification.

3. Real-world validation (20 to 30 Muslim user field study kit, zero fabricated data):
   - Create structured 3-minute session protocol at `docs/validation/user-study-protocol.md` covering Gate G19 silent pose comprehension, Prayer hero and second-tap comprehension, referral safety, EN/BM clarity, and consent.
   - Create clean empty CSV log schema at `docs/validation/sessions.csv` and zero-dependency summary script at `scripts/validation-report.mjs`.
   - Generate the three real Gate G19 silent 1-second clips (`food-stop`, `prayer-result`, `food-ask`, text hidden) into `cook/stills/g19-clips/`.

4. Physical iPhone and Android demonstration readiness:
   - Add `scripts/phone-lab.mjs` to bootstrap local physical-device testing (`adb reverse` for Android Chrome over USB, self-signed HTTPS preview via `openssl` for iPhone Safari on LAN, plus exact live and `/?perf=` test URLs).
   - Add physical device verification checklist and structured result ledger at `docs/validation/device-checks.md` and `docs/validation/device-checks.json` covering G14 and spec U1-U24.

5. Public repository and submission readiness (Spec Leaf A15):
   - Write root `README.md` with product overview, Track 3 pitch summary, enforced Engine Laws (L1-L24), architecture, local verification commands, honest review/validation status, complete tool/AI disclosure, pre-existing code disclosure, and licensing.
   - Create `docs/submission/HACKATHON_SUBMISSION.md` with organiser pre-existing code eligibility inquiry message, portal submission copy, YouTube video metadata and timestamps, and judge Q&A defense matrix.
   - Add `.scratch-*.log` to `.gitignore` so local preview logs stay untracked.
   - Add `scripts/submission-check.mjs` (including `--ci` mode) to verify public-repo hygiene, automated gates, and honest human-gated readiness status in one command.
   - Add GitHub Actions CI (`.github/workflows/ci.yml`), GitHub Pages deployment (`.github/workflows/pages.yml`) hosting `docs/index.html`, `docs/review/ustaz-review.html`, `docs/validation/field-logger.html` (with committed silent Gate G19 clips in `docs/validation/clips/`), and `docs/validation/device-check.html`, plus `scripts/apply-evidence.mjs` for strict zero-fabrication import of real scholar, session, and phone evidence.

## Hard Boundaries

- No fabricated scholar approvals, user study data, or physical phone measurements.
- Owner approved N4 contact email (`naimkatiman@gmail.com` in `worker/index.ts`) and public GitHub push (`https://github.com/naimkatiman/tawfiq`); local 61 MB `judges/` MP4/HTML exports stay outside git history for YouTube upload.
- No edits to religious strings in `src/ruleset/ruleset.ts`, `src/i18n/strings.ts`, or `docs/plans/2026-11-30-tawfiq-v1-spec.md`.
- No new npm dependencies.
