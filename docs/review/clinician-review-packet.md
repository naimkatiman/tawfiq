# Tawfiq Clinician Review Packet (OCD and Scrupulosity Safety)

Ruleset version under review: `2026.11.30-draft2` (`src/guard/`, `src/ruleset/ruleset.ts`, `docs/plans/2026-11-30-tawfiq-v1-spec.md` Section 8 and Section 12.3).
Current status: **UNREVIEWED PROPOSAL** (0 of 7 clinical questions signed by a qualified mental health clinician).

Tawfiq is **not** a medical device, diagnostic tool, or substitute for Exposure and Response Prevention (ERP) therapy. It must never claim proven clinical efficacy. The goal of this review is harm reduction: ensuring the app does not act as a compulsive reassurance-checking engine for users experiencing religious OCD (scrupulosity / waswas).

---

## 1. Product Purpose and Anti-Reassurance Architecture

Many Muslims experience occasional doubt after prayer or when checking packaged food. For a subset of users, repeated checking becomes a compulsive reassurance loop. Tawfiq is designed around four anti-reassurance principles enforced in automated tests:

1. **One answer per doubt (Law L13):** Asking the same question again returns a quiet sealed screen showing only the original timestamp (`Already answered.`). From the first tap or barcode read to the sealed screen, the app emits no animation over 150 ms, no vibration, no sound cue, and no camera restart for time-window keys.
2. **No engagement pull-backs:** Zero streaks, points, history logs, badges, or push notifications.
3. **Pattern handover:** Repeated checking triggers a calm, non-accusatory notice describing the app's behavior (not diagnosing the person) and pointing to human support, then keeps further answers quiet for 7 days.
4. **Fail-quiet storage:** If `localStorage` is unavailable (for example, private browsing), every verdict renders in the quiet sealed form and never claims "Already answered."

---

## 2. Guard Thresholds Under Review (Spec Section 8)

Every number below is an unreviewed **PROPOSAL** awaiting clinical input. The only externally sourced marker is the DSM-5 "more than 1 hour per day" functional threshold as quoted by Awad, used in the handover notice.

| Guard | Behavior | Current Proposal Threshold |
|---|---|---|
| Food doubt key | Hash of `(gtin14, classifiedFactKind, item, ruleset.version)` | Sealed until fact or ruleset version changes; pruned after 30 days |
| Prayer doubt key | Time window from last prayer verdict or filmed session end; no camera starts inside window | 10 minutes |
| Qibla doubt key | Time window from last qibla verdict; allows one settle (first aligned or 12 s), then quiet sealed dissolve | 20 minutes |
| Repeat count | Any sealed-doubt reopening, or any additional prayer/qibla verdict on the same local day (even outside the 10/20 min window) | Handover at 3 repeats of one check in a local day, or repeats on 5 of the last 7 days |
| Post-handover state | All further verdicts for that check render in quiet sealed form (no door travel, no color firing, no vibration) | 7 days |
| Prayer pattern | Counts every answered prayer question and every filmed session | Handover after 3rd in a local day |
| Stop pattern (avoidance guard) | Counts distinct food Stop verdicts in one local day | Handover at 5 distinct packs in a local day |
| Distinct food scans cap | Quiet cap (not a handover): verdicts render in sealed form | 10 scans in 30 minutes, or 30 scans in a local day |
| Abandoned question | Closing a food question stores pending state; closing prayer/qibla counts as an opening | 3 abandons of one key in a day = 1 repeat |
| Handover frequency | Shown once (replacing sealed screen or after Done) | Not shown again for 7 days |
| Verdict idle fade | Rest and dock lines dim to 80%, then return to Home | 8 s dim, 30 s return |
| Filmed prayer path | Optional posture-witness camera mode (never shows rak'ah count) | **OFF by default** until C3 is answered |

---

## 3. Verbatim Copy Under Review

### 3.1 Sealed Screen (S07, `notice.sealed`)

- **Key (EN / BM):** `Already answered.` / `Sudah dijawab.`
- **Food time line (EN / BM):** `{time}. Nothing has changed.` / `{time}. Tiada yang berubah.`
- **Prayer / Qibla time line (EN / BM):** `Answered at {time}.` / `Dijawab pada {time}.`
- **Routes in Source View:**
  - `Islam and OCD (IOCDF)` / `Islam dan OCD (IOCDF)` (`https://iocdf.org/faith-ocd/living-with-ocd-religious-traditions/islam-and-ocd/`)
  - `Ask your local imam or ustaz.` / `Tanya imam atau ustaz setempat.`

### 3.2 Handover Notice (S16, `notice.handover`)

- **Title (EN / BM):** `The app has answered this several times today.` / `Aplikasi sudah menjawab hal ini beberapa kali hari ini.`
- **Body (EN):** `Scholars advise ignoring such thoughts. If doubts take over an hour a day, a clinician who treats OCD can help.`
- **Body (BM):** `Ulama menasihatkan supaya lintasan itu diabaikan. Jika was-was mengambil lebih sejam sehari, pakar klinikal yang merawat OCD boleh membantu.`
- **Sources Cited:** `Mufti WP Irsyad Hukum 158` and `IOCDF, Islam and OCD`.
- **Routes Shown:** `Islam and OCD (IOCDF)` and `Ask your local imam or ustaz.`

---

## 4. Seven Clinical Questions (C1 to C7, Spec Section 12.3)

| Code | Question | Reviewer Guidance / Selection |
|---|---|---|
| **C1** | Are the windows (10 and 20 minutes, 30 days) and thresholds (3 repeats/day, 5 of 7 days, same-day repeat rule, quiet cap at 10 scans/30 min or 30/day, 7-day quiet form after handover) reasonable starting points? Note residual bypasses: editing Open Food Facts changes a food key, and seals are per-device `localStorage`. | `[ ] Reasonable starting point`  `[ ] Adjust thresholds (specify below)` |
| **C2** | Does the sealed wording (`Already answered.` / `Answered at {time}.`) validate without feeding reassurance? Is the handover title and body appropriate, and is "over an hour a day" the right functional threshold to print? | `[ ] Appropriate`  `[ ] Revise wording (specify below)` |
| **C3** | Should the filmed prayer camera path exist at all for users who may have scrupulosity OCD, even with no count displayed? (Currently OFF by default.) | `[ ] Keep permanently OFF / remove`  `[ ] Safe only with changes (specify)` |
| **C4** | Answers commit on button release with no undo, and a food seal lasts 30 days. An internal trust review proposed a 5-second undo before sealing so an accidental tap does not lock a wrong answer for 30 days. For someone not in treatment, is a short 5-second undo safer than no undo, or does undo invite checking loops? | `[ ] Keep no undo`  `[ ] Add 5-second undo`  `[ ] Other` |
| **C5** | Should the app detect a pattern of food Stop answers (avoidance behavior), and is 5 distinct packs in a day an appropriate handover point? | `[ ] Keep at 5`  `[ ] Change threshold`  `[ ] Remove` |
| **C6** | Does displaying a short religious maxim once on the first verdict and on the sealed screen function as psychoeducation or as reassurance? | `[ ] Acceptable once`  `[ ] Omit on sealed screen`  `[ ] Omit entirely` |
| **C7** | Most food scans currently end in `Not answered yet.` Does a non-answer risk driving repeated scanning? Also, does listing `Ask your local imam or ustaz.` on the handover notice conflict with ERP response prevention, since IOCDF notes response prevention can include reducing reassurance-seeking from religious scholars? | `[ ] Keep imam line`  `[ ] Remove imam line from handover (keep clinician link only)`  `[ ] Revise` |

---

## 5. Known Residual Risks (Explicitly Disclosed)

1. **Per-device storage only:** Clearing browser data or switching phones resets seals and repeat counts. There is no user account or server-side tracking (by privacy design).
2. **External data mutation:** A user could edit an Open Food Facts product record to alter the classified fact hash for a food item.
3. **No crisis or emergency intervention:** The handover screen links to IOCDF's *Islam and OCD* resource and does not replace local psychiatric or crisis services (Malaysia-specific clinical directory links should be considered with reviewer input).

---

## 6. Clinician Sign-Off Record

| Field | Entry |
|---|---|
| Clinician Full Name | _(pending)_ |
| Credentials / Registration / Practice | _(pending)_ |
| Review Date | _(pending)_ |
| Verdict | `[ ] Approved as harm-reduction baseline`  `[ ] Approved subject to changes below`  `[ ] Hold` |
| Specific Recommendations (C1-C7) | _(none recorded yet)_ |

---

## 7. Ready-to-Send Outreach Message

> Hello Dr / [Name],
>
> I am building an open-source mobile web app called **Tawfiq** for Muslims experiencing waswas (recurring doubts after prayer or around packaged food). Because religious checking tools can accidentally worsen scrupulosity OCD if they reward reassurance-seeking, we built strict anti-reassurance guards: repeat checks within 10 minutes return only the original timestamp ("Already answered.") with no animation, sound, or haptics, and 3 repeats in a day trigger a handover notice linking to IOCDF's Islam and OCD guide.
>
> We do not claim clinical efficacy and have kept a filmed-prayer feature disabled pending clinical advice. Would you have 10 minutes to review our 7 clinical safety questions (C1-C7) in the attached packet, particularly whether our handover copy and repeat thresholds are sensible harm-reduction defaults? Thank you for your time.
