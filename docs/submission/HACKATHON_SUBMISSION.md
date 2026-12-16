# Tawfiq Hackathon Submission Kit (Conf Muslim '26)

Event: **Conf Muslim '26 Hackathon**, Sunway University (5, Jln Universiti, Bandar Sunway, 47500 Petaling Jaya, Selangor), Saturday **19 December 2026**, 09:00 to 18:00 MYT
Recommended track: **Track 3: Bring Your Own Idea (Open Track)**
Build sprint: **10:30 to 15:30 MYT** (5 hours)
Submission portal cutoff: **15:30 MYT, Saturday 19 December 2026**
Round 1 Judging & Code Review: **15:30 to 16:30 MYT** | Live Finalist Pitching (10 finalists): **16:30 to 17:30 MYT**
Official event page: `https://theconfidentmuslim.app/events/hackathon-2026`
Registration & "Contact the Host": `https://luma.com/5khh0pn7` (Hosts: Mohamed Azhan, Hafiz Syed Ashir Hassan, MUHAMMAD AWAIS GHAFFAR, Sunway Sudanese Society, Nebius Developer Community)
Official WhatsApp community: `https://chat.whatsapp.com/EreRB1uFCVT70PQ9AGIyy1`
Public GitHub repository: `https://github.com/naimkatiman/tawfiq`
Live draft prototype: `https://tawfiq-preview--ggv0nngmfh.expo.app/`
Hosted Field & Review Hub (GitHub Pages): `https://naimkatiman.github.io/tawfiq/`
- Ustaz 5-min review card (WhatsApp-ready): `https://naimkatiman.github.io/tawfiq/review/ustaz-review.html`
- Muslim user study logger (with inline Gate G19 clips): `https://naimkatiman.github.io/tawfiq/validation/field-logger.html`
- Physical phone G14 + U-item checker: `https://naimkatiman.github.io/tawfiq/validation/device-check.html`

---

## 1. Pre-Existing Code Eligibility Inquiry (Owner Action N5)

No rule on the public event page or Luma listing forbids pre-existing open-source code, so send this message directly via the official WhatsApp community (`https://chat.whatsapp.com/EreRB1uFCVT70PQ9AGIyy1`) or Luma "Contact the Host" (`https://luma.com/5khh0pn7`) before claiming eligibility:

> Assalamualaikum Conf Muslim '26 team,
>
> I am registered for the hackathon on 19 December and plan to enter **Track 3 (Bring Your Own Idea)** with **Tawfiq**, an open-source mobile web app that helps Muslims experiencing waswas (recurring doubts after prayer, when checking packaged food, or finding qibla).
>
> For full transparency: I started prototyping Tawfiq earlier in December 2026, and the full git history is preserved in our public repository. Could you confirm:
> 1. Whether pre-existing open-source prototype code is permitted in Track 3 if we clearly disclose prior commits and highlight what was built and validated during the hackathon sprint?
> 2. If only sprint-day code is judged, how you prefer teams to mark the pre-event baseline commit vs hackathon-day work?
>
> Thank you for clarifying.

Record the organiser's reply here before portal submission:
- **Organiser reply received:** _(pending)_
- **Baseline commit before sprint:** `3e830d5` (2026-12-06)
- **Sprint-day additions clearly tagged:** _(record commit range on event day)_

---

## 2. Track 3 Submission Portal Copy

### Project Title
`Tawfiq`

### One-Line Tagline
`One sourced answer, one ceramic door, and a quiet second tap designed to help Muslims walk away from waswas.`

### Problem Statement
Millions of Muslims experience *waswas* (persistent, intrusive doubt) right after completing prayer ("Did I pray 3 rak'ah or 4?"), when holding packaged food, or when checking qibla. Existing apps either dump long walls of unverified text, generate ungrounded AI answers, or inadvertently reward compulsive checking loops.

### Solution
Tawfiq replaces anxious scrolling with a calm, low-text 3D ceramic door that answers with its posture: open into warm light (proceed), closed and bolted (stop), or shut with a hollow token (ask a human).

1. **Zero runtime AI rulings:** Every verdict is a fixed, cited string from one ruleset file (`src/ruleset/ruleset.ts`), enforced by 24 automated engine laws and 106 test files.
2. **The second tap (anti-reassurance by design):** Asking the same prayer question again within 10 minutes returns only the original timestamp (`Already answered.`) with no animation over 150 ms, no haptics, no sound, and no camera restart. Repeated checking across the day triggers a calm handover notice pointing to scholarly and OCD support resources.
3. **Human referral first:** When a user is certain something was missed or asks outside the cited scope, Tawfiq explicitly declines (`Ask in person. Your local imam or ustaz.`).
4. **On-device privacy:** Camera frames never leave the phone, enforced by `Content-Security-Policy: connect-src 'self'` and verified by automated live-camera network tests. Only validated barcode digits reach our Cloudflare Worker proxy.
5. **Bilingual and honest:** Full English and Bahasa Melayu support. Every screen visibly marks unreviewed wording (`Draft. No scholar has reviewed this.`), and the public production build intentionally refuses to compile until a named human scholar approves every reachable string (Gate G21).

### Honest Current Boundaries
- All religious text is currently in **Draft** mode awaiting formal scholar sign-off (bilingual Ustaz review packet prepared at `docs/review/scholar-review-packet.md`; clinician review packet at `docs/review/clinician-review-packet.md`).
- Tawfiq is not a fatwa, not halal certification, and not clinical therapy.
- Three inferred food entries (E2, E3, E4) remain intentionally blocked in user builds until scholarly approval.

---

## 3. YouTube Video Metadata (2 to 3 Minutes Required)

Local export ready for review and upload (do not upload without owner sign-off): `judges/Tawfiq-Judges.mp4` (2:12 / 132 s, 1080p, 30 fps). Short 60-second stage cut: `judges/Tawfiq-60s.mp4`.

### Suggested Title
`Tawfiq: The Second Tap | Helping Muslims Walk Away from Waswas (Conf Muslim '26 Track 3)`

### Suggested Description (Ready to Paste)
```text
Tawfiq is an open-source, mobile-first app designed for Muslims dealing with waswas (recurring doubts after prayer, packaged food checks, and qibla).

Most apps want you to keep coming back. Tawfiq is designed to help you walk away.

Chapters:
0:00 The post-prayer doubt ("3 rak'ah or 4?")
0:11 Two-question Shafi'i doubt gate (After salam, Not sure)
0:27 Referral contrast: certainty routes to human help ("Ask in person.")
0:46 Opening the cited primary Arabic source (Minhaj al-Talibin)
1:02 The second tap: "Already answered." (anti-reassurance guard)
1:23 Food barcode lookup: withholding unreviewed inferences honestly
1:53 Fixed ruleset architecture, privacy, and draft status disclosure

Live draft prototype: https://tawfiq-preview--ggv0nngmfh.expo.app/
GitHub repository: https://github.com/naimkatiman/tawfiq

Disclaimer: Every verdict string shown is an unreviewed draft pending formal scholar review. Tawfiq is not a fatwa, not halal certification, and not clinical therapy.

Tools and AI disclosure:
- Product: React 19, TypeScript 7, Vite 8, Three.js, React Three Fiber, barcode-detector (self-hosted ZXing WASM), Open Food Facts API v3, Cloudflare Workers, Expo Hosting.
- Presentation: Self-contained offline HTML, Three.js, Playwright, Chrome, Plus Jakarta Sans, Python (NumPy/SciPy), FFmpeg, esbuild.
- AI coding agents (Claude Code, Codex, Devin) assisted development under human supervision. No LLM generates religious rulings at runtime. No sponsor-tool use is claimed.
```

---

## 4. Live Pitch Structure (Centering on the Second Tap)

Reference cue sheet: `judges/Presenter.md` and offline stage deck `judges/Tawfiq.html`.

1. **Hook (0:00-0:10):** "Have you ever finished praying, said salam, and suddenly wondered whether you prayed three rakaat or four?"
2. **First Tap (0:10-0:30):** Walk through `Prayer -> After salam -> Not sure`. The 3D ceramic door swings open. Tap the citation chip to reveal the Arabic text of *Minhaj al-Talibin* / *Mukhtasar Tuhfat al-Muhtaj* 1/235. Point directly to the visible draft label.
3. **Judge Choice (0:30-0:40):** Show that selecting `Sure, or other` immediately declines and sends the person to a local imam or ustaz.
4. **The Winning Moment, Second Tap (0:40-0:55):** Ask the same prayer question again. The door stays locked and quiet: **`Already answered.`** with the original timestamp. Pause and deliver the core line:
   > "Most apps want you to keep coming back. We designed Tawfiq to help you walk away."
5. **Credibility Close (0:55-1:10):** State exact live numbers from `node scripts/review-status.mjs`, `node scripts/validation-report.mjs`, and `docs/validation/device-checks.json` (never overstate pending reviews or tests), and note `connect-src 'self'` on-device camera privacy.

---

## 5. Judge Q&A Defense Matrix

| Judge Question | Honest, Direct Answer |
|---|---|
| **1. Are you using AI to issue fatwas?** | No. Zero LLM calls run at runtime. Every verdict is a fixed, cited string stored in `src/ruleset/ruleset.ts`, verified by `spec.test.ts` and Law L8. Every screen shows a visible draft warning until a named human scholar signs off, and `pnpm build` refuses to compile unapproved strings (Gate G21). |
| **2. Has a qualified ustaz reviewed the rulings?** | State the exact live status from `node scripts/review-status.mjs`. Show `docs/review/scholar-review-packet.md` (bilingual EN/BM, prioritized for a 5-minute Prayer Hero sign-off) and explain that our code enforces scholar review as a compile-time gate rather than an afterthought. |
| **3. What if the person actually missed a rak'ah and is sure?** | Law L20 and the two-question gate (`Salam said, then the doubt came?` + `Sure you missed something?`) exclude certainty (`وخرج بالشك العلم`), in-prayer doubts, intention, takbir, and salam, routing immediately to `Ask in person.` We also explicitly flagged the time-sensitive gap question (`قبل طول الفصل`) as SQ13 for scholars. |
| **4. Could this worsen scrupulosity OCD?** | That is our central safety concern. We do not claim clinical efficacy. Law L13 strips animation (>150 ms), haptics, sound, and camera restarts from repeat checks; 3 repeats in a day trigger a handover notice linking to IOCDF's *Islam and OCD* resource; and the filmed-prayer camera mode is disabled by default pending clinician review (C3, `docs/review/clinician-review-packet.md`). |
| **5. Does camera video leave the phone?** | Never. Enforced by `Content-Security-Policy: connect-src 'self'` (`scripts/headers.mjs`), verified by Gate G12b (`node scripts/live-net.mjs`) using a real camera stream and barcode decode with 0 cross-origin requests. The only outbound data is validated barcode digits sent to our own Cloudflare Worker. |
| **6. Why do most food barcodes answer "Not answered yet."?** | Because three inferred food rulings (E2, E3, E4) are deliberately blocked by Law L5 until a scholar signs them, and product halal status belongs to certifiers like JAKIM, not an app guessing from crowd-edited records. |
| **7. How many real Muslim users have tested Tawfiq?** | Quote the exact number from `node scripts/validation-report.mjs` (never inflate). Walk through our 3-minute protocol (`docs/validation/user-study-protocol.md`) and Gate G19 silent 1-second clip comprehension test. |
| **8. Was any code written before hackathon day?** | Yes, and we disclosed full git history transparently and contacted the organisers (item N5). Pre-event commits (`<= 3e830d5`) and hackathon-sprint work are clearly separated in git history. |
| **9. Why a 3D ceramic door instead of standard text cards?** | When someone is anxious after prayer, walls of legal text fuel rumination. A physical door communicates open, bolted, or ask-someone in under a second without color dependence (verified in grayscale/achromatopsia Gate G18) and renders 0 frames at idle (Gate G13) to protect phone battery. |
| **10. What if conference Wi-Fi drops during our demo?** | The app precaches its shell, fonts, and ZXing WASM as an offline PWA; the Prayer flow needs zero network; and the interactive stage presentation (`judges/Tawfiq.html`) plus both MP4 exports run 100% offline. |

---

## 6. Final Submission Checklist (Before 15:30 MYT, Saturday 19 December 2026)

### Automated Checks (Run `node scripts/submission-check.mjs`)
- [ ] `pnpm typecheck` green
- [ ] `pnpm lint` green
- [ ] `pnpm test` green (106/106 files)
- [ ] `pnpm build:draft` and `pnpm build:review` green
- [ ] `node scripts/headers.mjs --check dist/_headers` -> `headers ok: connect-src 'self'`
- [ ] `pnpm size` -> within G10 budgets
- [ ] `node scripts/live-net.mjs` -> 0 cross-origin requests
- [ ] `node scripts/frametime.mjs --idle home` -> `idle renders=0`
- [ ] `node scripts/frametime.mjs --state food-proceed` -> `Neutral ok`, no late shader programs
- [ ] `node judges/check.cjs` -> `PITCH_VERIFIED`
- [ ] Gate G19 silent clips generated in `cook/stills/g19-clips/`

### Human-Action Items (Owner / External Verification Required)
- [ ] **N5:** Send Section 1 message in WhatsApp (`https://chat.whatsapp.com/EreRB1uFCVT70PQ9AGIyy1`) or Luma (`https://luma.com/5khh0pn7`) to confirm Track 3 eligibility for pre-existing open-source code.
- [ ] **Priority 1 Ustaz Review:** Open `docs/review/ustaz-review.html` (or `docs/review/scholar-review-packet.md`) with a qualified ustaz for 5-minute Prayer Hero sign-off; record name/date/edits in spec and `src/ruleset/ruleset.ts`.
- [ ] **20-30 Muslim User Field Study:** Open `docs/validation/field-logger.html` alongside `cook/stills/g19-clips/` clips, collect real sessions, drop exported CSV into `docs/validation/sessions.csv`, and run `node scripts/validation-report.mjs --markdown`.
- [ ] **Physical iPhone + Android Verification:** Run `node scripts/phone-lab.mjs --android` on Android Chrome and `https://tawfiq-preview--ggv0nngmfh.expo.app/` (or `--iphone`) on iPhone Safari, fill `docs/validation/device-checks.json`, and confirm `node scripts/phone-lab.mjs --check-ledger`.
- [x] **N4 (Worker contact email):** Configured `naimkatiman@gmail.com` in `worker/index.ts`.
- [x] **N10 (Public GitHub repository):** Published at `https://github.com/naimkatiman/tawfiq`.
- [ ] **YouTube upload:** Upload `judges/Tawfiq-Judges.mp4` (2:12, 28 MB) using Section 3 title, chapters, and disclosure.
- [ ] Submit portal entry (GitHub URL, YouTube URL, live draft URL, Track 3 copy, tool disclosure) before **15:30 MYT**.
