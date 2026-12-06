# tawfiq.io v1 build spec

Written 2026-11-30 by the spec writer agent (S) and revised the same day by the reviser agent (R) after three independent reviews: trust (TR), build (BR), visual (VR). Sources: `cook/BRIEF.md`, `cook/research/*.md`, `cook/refs/INDEX.md`, R01 to R13 and the code in `src/`. Lead decisions D1 to D15 are applied and not reopened. No scholar and no clinician has reviewed anything in this file. Every verdict string below is an AI draft.

Labels carried from the research: **RAW** (an agent read the page text; the reader is named: S spec writer, R reviser, C concept-C, B concept-B, F fiqh-ruleset, T tech-feasibility, 3D 3d-interaction, L landscape, J judgement, TR, BR, VR), **SUMMARY** (read through a summarising fetch), **FILE** (carried from a research file or a review that did not reopen the page), **UNVERIFIED** (nobody opened a page, do not ship as fact), **PROPOSAL** and **ESTIMATE** (design values, not sourced, not measured).

Opened by R in this run, direct HTTP, text read, no instructions aimed at an automated reader in the passages read: sunnah.com Tirmidhi 2518 and Bukhari 2056; shamela.ws 20/222, 21719/49 and book 21642; Mufti WP Irsyad Hukum 441, 382 and 158, Al-Kafi 2048, Bayan Linnas 96, Tinta Mufti 64/2026 and the site home page; efatwa.muftiwp.gov.my; quran.com/2/144; the IOCDF Islam and OCD page; halal.gov.my. R searched each page for the passages TR quoted and found every one. Computed by R from this file's own values: the pinhole projections in sections 4 and 5 and the WCAG luminance and contrast figures in section 3. Nothing was rendered, so every pixel value is an ESTIMATE to confirm in stills. Read by R in the installed packages: fiber 9.8.2 maps `shadows="percentage"` to `PCFShadowMap` and sets ACES only when `gl.toneMapping` is undefined; three r187 puts `numDirLightShadows` and `shadowMapEnabled` in the program cache key; `renderer.compile` traverses invisible meshes and gathers only visible lights. Commands run by S: `pnpm test` (4 files, 33 tests passed), `pnpm typecheck` (exit 0). R ran no project command. `src/qibla/heading.ts` already reports `posture` and never labels the iOS value `rear-camera` (judge item 18 is closed in code).

## 1. Product and engine laws

1. One ceramic door fills the stage. You look at the thing you doubt through the doorway. The door answers with its body: it opens, it shuts and bolts, or it stays shut and holds a token out to you.
2. Three checks ship: scan food (stage hero), a doubt about a prayer (depth), find qibla (phone flat, camera off).
3. Each verdict is a fixed, sourced string from one ruleset file. No model writes, picks or rewords a verdict at run time. Every string is a draft until a named human approves it. A draft build says so on every verdict, question and handover screen, and the public build does not compile until every string a user can reach is approved (G21).
4. It answers once per doubt. A repeat shows the first answer with no reward. A pattern of repeats gets a handover notice.
5. No camera frame leaves the phone. The only network call is barcode digits to the app's own Worker, which passes them to Open Food Facts.

Engine laws. Each is enforced by a test named in the gates (section 10). "For all" means exhaustive enumeration of the finite observation space and of every answer sequence up to length 3, so no property-testing package is needed.

| # | Law | What the test asserts |
|---|---|---|
| L1 | The camera confirms, it never accuses | For prayer and qibla, for all observations `o` and all answer sequences `a`: `decide(o,a)` is never kind `stop` or `redo` |
| L2 | The record never rules | For all food observations `o`: `decide(o,[])` is a question or the cannot entry. Never stop, never proceed |
| L3 | Unknown never proceeds | `no_record` and `lookup_failed` give the cannot entry for every `a` |
| L4 | The person decides | Every food and prayer verdict of kind proceed or stop has `a.length >= 1`, and every stop has a last answer of `solid`. The only proceed with no answer is `qibla.estimate`, which has `basis: 'app'` and never fires |
| L5 | Block rule | An entry with `basis: 'inference'` and `review.status: 'unreviewed'` is never returned when `opts.review` is false. A `published-ruling` entry whose `dependsOn` is not empty counts as inference. `validateRuleset` fails when a user-reaching entry has UNVERIFIED in `dependsOn`. If a row would return a blocked entry, `decide` returns that check's cannot entry and reports `blockedEntryId`. A maxim with `maximBasis: 'inference'` is never shown |
| L6 | A cannot-answer entry always exists | Each check has exactly one entry of kind `ask` named in `ruleset.cannot`, and its basis is never `inference`. `food.cannot` holds no instruction to check and names no agency |
| L7 | No redo in v1 | No shipped entry has kind `redo`. `decide` never returns one |
| L8 | Fixed text | Every string in a verdict region of a `ScreenModel` is identical to a ruleset string. `src/ruleset/ruleset.ts` is the only file that holds them. `src/food`, `src/prayer`, `src/qibla`, `src/camera` import nothing from `src/ruleset` |
| L9 | Words the app may not say | No `key`, `rest` or `closing` contains the whole word eat, makan, halal or haram, in any letter case. "halal" appears only in question `food.q.logo` and in evidence and route labels |
| L10 | Evidence | Every entry and notice has at least one evidence item with an https URL and a `how` of RAW, SUMMARY or FILE. An UNVERIFIED `how` fails the build |
| L11 | Authorship | Every string has a non-empty `author`. `approvedBy === null` or `review.status === 'unreviewed'` puts the word draft on the chip, the hollow token on the door and the draft line on the screen. No `approvedBy` value starts with `ai:` |
| L12 | Citation chip and school | Chip text is `evidence[0].short + ' · ' + status`. No screen contains a school name except the source view of an entry with `school: 'shafii'` and the scoped sentence of the about view |
| L13 | One answer per doubt | Over the whole event sequence from the first barcode read (or the roundel tap) to the sealed screen, a sealed repeat produces no effect of type `animate` over 150 ms, `vibrate` or `sound`, and no `startCamera` for a time-window key |
| L14 | The session ends at the verdict | The transition into a verdict emits `stopCamera` and `stopSensors`. Verdict and sealed states accept only `openSource`, `leave`, `idleTick` and `setLang` |
| L15 | No count is shown | `decide` gives the same result for every `witness` value. No screen model carries a count except `steps: { count: intended }` on S09 and S10, always hollow. No app string holds a digit except the sealed time and evidence labels. None holds `%` or `°` |
| L16 | Commit on release | A second `Answer` event for the same question is ignored. Sliding off a control before release sends no `Answer` |
| L17 | Word budgets | `countWords(model) <= BUDGET[state]` for every state, entry, question, reason and language. No string contains an em dash |
| L18 | Only digits leave | The only `fetch(` in `src/` is in `src/food/lookup.ts` and its URL is `/api/food/` plus digits. The dependency allowlist holds no model SDK. This grep is a tripwire; the header policy and G12b are the enforcement |
| L19 | Flags stay out of the public build | No code path reads `location.search` into `opts.review`, shot mode or perf mode unless `import.meta.env.DEV` or `VITE_REVIEW` is set. The public bundle contains no string of a blocked entry and no `review=1` branch |
| L20 | No question that leads nowhere | A question is asked only when every entry in its `requires` list is unblocked. Otherwise that node resolves to the check's cannot entry with reason `pending`. The cannot entry is never returned after a hollow answer to `food.q.doubt` or a solid answer to `food.q.logo`. No prayer sequence that contains "Still praying" or "Sure, or other" returns `prayer.doubt-after-salam` |
| L21 | Color means a ruling | The `fire` effect carries the proceed or stop hue only for an entry whose basis is `published-ruling` (or a signed inference). An entry with `basis: 'app'` of kind proceed takes the pose and stays unfired |
| L22 | Scripture is copied, not written | When a maxim's evidence is a Quran verse or a hadith, each language needs a `translationSource` with `how: 'RAW'` and an author that does not start with `ai:`. Otherwise that language's maxim line is null and the dock line falls back to the closing |
| L23 | A route to a person | Every `ask` entry and the handover notice has at least one route whose `how` is RAW |
| L24 | Prompts run in the tap | `startSensors`, `startCamera`, `speak`, `focusInput` and `vibrate` effects are run synchronously inside the DOM event handler that produced them (section 9.3) |

## 2. Scope of v1 and the cut list

In: three checks; one door with rest, looking, held, proceed, stop, ask, estimate and sealed poses; a ruleset of 10 entries, 2 notices and 6 questions; guards with a doubt key for all three checks; English and Malay; source view; reviewer mode; offline shell; one Worker (static assets plus `/api/food/:barcode`); a shot harness for 26 states.

| Build | Command | Who opens it | What differs |
|---|---|---|---|
| Public | `pnpm build` | tawfiq.io | Fails while any entry, question or notice a user can reach has `approvedBy: null` (G21). The `review`, `shot` and `perf` flags do not exist in it (L19) |
| Draft | `pnpm build:draft` (Vite mode `draft`, `VITE_DRAFT=1`) | The event demo and named reviewers only | Same engine. A fixed draft line sits on every verdict, question and handover screen |
| Review | `pnpm build:review` (Vite mode `review`, `VITE_DRAFT=1` and `VITE_REVIEW=1`) | Reviewers and the shot harness, on localhost or a preview hostname, never tawfiq.io | Honours `?review=1`, `?shot=` and `?perf=`. Draft line. Seals and guards stay on |

`VITE_FILMED=1` adds the filmed prayer path to any build. It is off until a clinician answers C3; the shipped prayer check is the doubt about a prayer that was not filmed (TR, J section 6 item 6).

What a stage shows today, in the draft build: food Stop only for a pack whose record lists a pork term and whose holder sees it on the pack; for every other pack "Not answered yet." with the reason; the sealed repeat; the source view. Proceed is shown by the prayer doubt (three taps, no camera). Qibla shows an unfired estimate. The other food verdicts exist only in the review build under the reviewer line until a scholar answers SQ2 to SQ4 (section 12). No maxim line reaches a user today either (N6). This is a weaker hero than the brief hoped for and N8 asks Naim to decide the pitch around it.

| Cut | Reason |
|---|---|
| Hosted vision model, `/api/see`, label OCR | D8. No frame leaves the device, and OCR is slow on real labels (T B.5) |
| Madhhab switch | D7. Only Shafi'i entries were researched. Departs from the brief's "switchable" (open item N1) |
| Redo verdict, redo pose, any "complete what you missed" string | D2. F entry 5 lists certainty of a miss under do-not-answer |
| The lean, the push gesture, "Your call", earned tiles | D5. Suspense and a predict-then-check ritual |
| A verdict from the camera count; a second (ruku) counter; a live counter; any numeral for a count; steps on the question and result screens | D9 and TR. `counter.ts` has one prostration counter. The count never grounds a ruling. A count readout before an answer invites a doubt and rewards checking (L 1.2, J 2.3) |
| A `?review=1` switch in the public build; seals turned off for reviewers | TR and BR. A public query string would defeat the block rule and every guard. D3's reviewer mode lives in the review build |
| An undo after an answer | D4: the answer commits on release and cannot be changed. TR's mis-tap risk is met by 88 px sockets, slide-off cancel and question C4 |
| Held-up qibla with the camera on; a qibla door that stays live after the verdict (A); "Face this way. Pray." from a sensor | Held-up heading on iOS is UNVERIFIED (T C.3, J 18). A live instrument after the answer is a checking surface (L14). The page E8 cites calls an app direction an estimate only (TR, RAW R) |
| E-number table, anything derived from the Open Food Facts taxonomy file | D12. Its license is UNVERIFIED (T B.4). v1 uses hand-written word lists |
| The words ham and bacon, and alcohol terms, in the prohibited list | "chicken ham" and "beef bacon" hold no pork (TR, BR). No source for alcohol terms was opened by anyone |
| `@react-three/drei`, postprocessing, `@use-gesture/react`, react-spring | drei is removed from `package.json`: it ships MediaPipe 0.10.17, hls.js and detect-gpu (3D section 1) and nothing in v1 needs it |
| The flying bar, the token scale tween, the Back light, squash on 3D parts | VR. Each broke the hinge-and-seat law or lit nothing (sections 3.4, 4.1) |
| Skeleton overlay in prayer framing (A) | Reads as a debug overlay (J 2.1). Framing is shown by the leaves closing |
| Doubt bar gesture (A), tilt response, twist ring | A second gesture to teach. The ring and disc are the only confirm |
| Matcap low tier, transmission, bloom, iridescence | Research and the ban list. Low tier keeps the same materials at DPR 1 |
| Torch, camera switch, UPC-E, manual city picker | Not needed for the three checks. Location refused goes to the ruleset's own answer |
| History, accounts, analytics, notifications, streaks, free-text box | Guards (L 3.3) |
| "Not this" rescan button; a handover fired by the count of distinct scans | A free rescan (J 14). Ten packs in a shop is ordinary shopping, so the count only quiets the verdict motion (TR) |
| F entries 1 to 4, 6 to 9, 12 | No path in the three checks. No dead entries ship |

## 3. Visual identity

### 3.1 Palette

| Token | Hex | Role | Contrast note (computed by R unless a file is named) |
|---|---|---|---|
| Ink | `#0B0F12` | Stage, scrim, panels, sealed background | base |
| Slate | `#283239` | Pills, sockets, source slab | 1.47:1 on Ink; Mist on it 5.93:1, Porcelain on it 11.94:1 |
| Line | `#46535B` | 1 px edge on pills, sockets and the slab only | 1.65:1 on Slate, 2.43:1 on Ink |
| Porcelain | `#F3F5F4` | Primary text, solid disc, ring stroke, Beyond plane, spill | 17.57:1 on Ink |
| Mist | `#A7B0B5` | Secondary text | 8.72:1 on Ink; at 80% opacity 5.91:1 on Ink |
| Bisque | `#D8DDDF` | Door, token and roundels at rest (3D albedo only, never text) | luminance 0.716. PROPOSAL, kept under white so highlights do not clip |
| Plinth | `#3A454C` | Plinth (3D only) | 1.96:1 on Ink, 7.18:1 under Bisque |
| Ground | `#232C33` | Ground disc on the Ink stage (3D only) | 1.36:1 on Ink |
| Inlay | `#161D22` | Glyph inlays, the inside of hollow steps (3D only) | 12.43:1 against Bisque |
| Steel | `#C9CED3` | Hinge pins, token arm, bolt stops (3D only) | |
| Proceed | `#009E73` | Fired door on a proceed ruling | 5.62:1 on Ink, luminance 0.257 |
| Stop | `#D55E00` | Fired door and bolts on a stop ruling | 4.98:1 on Ink, luminance 0.222 |
| Ask | `#0072B2` | Fired token when the app declines | 3.71:1 on Ink, luminance 0.152 |

Rules: green and vermilion mean a ruling was applied, blue means the app declined, and color appears nowhere else (L21). Text is never set in a verdict color. Verdict hexes are from the palette at https://siegal.bio.nyu.edu/color-palette/ , credited there to Okabe and Ito (RAW C). `#E69F00` is reserved for redo and unused. The WCAG pass thresholds were not opened (UNVERIFIED, U17). The fired door is 2.8 to 4.7 times darker than the Bisque door at rest, and proceed and stop are nearly equal in luminance (1.13:1), so a verdict's value comes from the scene: light through the doorway and the backdrop on proceed, a flat dark stage on stop (sections 3.3, 4.3, G17). Text never sits on raw camera: porcelain text over a white frame reaches 9.69:1 under an 80% Ink scrim and only 3.88:1 under 55% (computed in B), so the top panel is Ink 80% and the dock panel Ink 92%. The old Slate `#161D22` and Line `#2B363D` were 1.13:1 and 1.56:1 on Ink and are gone from the interface (VR).

### 3.2 Type

Latin: Plus Jakarta Sans Variable, weights 200 to 800, OFL-1.1, `@fontsource-variable/plus-jakarta-sans` 5.3.0, Latin file 27,348 bytes (RAW B, registry and fontsource API). Reasons: one family carries a weight 800 key phrase that holds on a projector and a 13 px chip; tabular figures for the sealed time (SUMMARY B, U14); a grotesque drawn for Jakarta's city identity (SUMMARY B). Malay uses the Latin subset. Arabic: Noto Naskh Arabic Variable, weights 400 to 700, OFL-1.1, package 5.3.0 (RAW B, C), limited by `unicode-range` and shown only in the source view. Both are self-hosted because the policy is `connect-src 'self'`. Fallback stacks: `"Plus Jakarta Sans Variable", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` and `"Noto Naskh Arabic Variable", "Geeza Pro", "Noto Naskh Arabic", serif`. The font packages are a download and need Naim's yes. That decision (N2) comes before visual round 1: on the fallback stack the shots show the Windows system face, and the typography criterion is then recorded in `cook/ROUNDS.md` as scored on a fallback and not claimable at 9.9 (VR).

| Style | Size / line | Weight | Use |
|---|---|---|---|
| Key | 34 / 38 | 800 | Verdict key phrase, at most 4 words, one line (the fit is checked by G11) |
| Sealed | 30 / 36 | 800 | "Already answered." |
| Question | 22 / 28 | 700 | Confirm question, denied title, handover title |
| Line | 20 / 26 | 600 | Rest of verdict (Mist at 100%), instruction |
| Lead | 17 / 22 | 500 to 600 | Sealed time line, source translation, consent sentence |
| Body | 15 / 20 | 500 to 600 | Labels, subject line, closing line, rows |
| Small | 13 / 18 | 600 | Chips, pills, draft line, privacy words, language toggle |
| Arabic | 26 / 44 | 600 | Source view only |

Sentence case everywhere. No uppercase labels, no monospace, no letter-spacing, no eyebrow text: no small label sits above a headline. The source labels RAW, SUMMARY and FILE stay in the data and are shown as "Read in full" / "Dibaca penuh", "Read in summary" / "Dibaca ringkasan", "Carried over" / "Dibawa dari nota".

Heading stops (cook round 66): a fitted heading (`FitHeading`, in the Key, Sealed or Question style) keeps to one line by shrinking to its box, and each full stop in it that follows a letter, and is not the first dot of an ellipsis, is set in its own span (`Stopped`, class `tq-stop`) with a negative inline-start margin: -0.098 em at weight 800 (`.tq-stop`: Key and Sealed) and -0.075 em at 700 (`.tq-question > .tq-stop`: Question). The face draws the stop's ink 0.129 em into its box at 800 and 0.123 em at 700 and, among lower-case letters, kerns it only after f, r, v, w and y (or ý and ÿ; it also kerns it after some capitals, P, T, V and Y among them), so a heavy heading's stop stood about two letter gaps off its word; the margin breaks that kern, and both values allow for it. With them the stop's ink sits within a pixel of its word's median letter gap at 390 px, for every `FitHeading` stop in both languages, and being in em they scale with the fit. One value cannot serve both weights: "yet." at 800 needs 0.092 em or more, "back." at 700 takes 0.084 em at most. The confirm question (frame Q) and the handover title (S16) are set in the Question style but are not a `FitHeading`, so their stops get no span and keep the face's own gap. The characters and the accessible name are unchanged, so a screen reader and a copy read the same stop, and there is still no letter-spacing.

### 3.3 Light rig

Environment built in code: emissive planes (`MeshBasicMaterial`, `toneMapped: false`) rendered once through `PMREMGenerator.fromScene`. No HDRI, no drei, no ambient light, no emissive material on the object, no bloom. Starting values from 3D section 4, to tune from stills.

| Light | Kind | Position | Size | Intensity | Job |
|---|---|---|---|---|---|
| Key softbox | env plane | [0, 4, 3] | 6 x 3 | 3 | Broad highlight on the glaze |
| Strip | env plane | [-4, 1, 1] | 0.4 x 6 | 6 | A streak down every bevel, rail and star hole |
| Rim | env plane | [3, 2, -4] | 3 x 3 | 2 | Separates the door from the camera image |
| Bounce | env plane | [0, -3, 1] | 5 x 5 | 0.6 | Keeps undersides out of black |
| Sun | directional | [2, 5, 4] | | 1.2, sealed 0.5 | The only scene light. Shadow caster on High: `mapSize` 1024, ortho bounds x ±2.2, y -0.4 to 4.2, near 1, far 14 |

The old Back light is cut: its direction gave N·L of 0 on both jamb faces and -0.857 on front faces, so it lit nothing the viewer sees (VR). Light through the doorway is now two unlit surfaces, the Beyond plane and the spill decal (4.1). `scene.environmentIntensity`: 1.0 rest, 1.15 proceed, 0.75 stop, 0.4 sealed, each over 240 ms.

Shadows follow the research tiers (D11, 3D sections 5 and 8). Every tier has the blob shadow under the plinth (radial `CanvasTexture`, tagged `SRGBColorSpace`, opacity 0.55); on the Ink stage it falls on the ground disc. High adds the Sun shadow map through `shadows="percentage"`. Mid and Low have no shadow map; the depth it would give is baked: vertex shade on each leaf along its hinge edge and under the arch head. On every tier each bar throws its own cast: soft and straight down on the frame, ending where the bar ends, and on the leaves a crisp band (cook round 64). The band is 0.33 tall, its middle line 0.32 under and 0.18 right of the bar's when seated, soft over only 0.015 either side of its edges, and takes 0.92 of the albedo and the room light. Seated, its top edge stays where round 60's leaf cast had it, 0.155 under the bar's middle line, and its lower edge lies at local 0.67, in the gap between the first row of stars under the bars (lower tips at 0.71) and the second (top tips at 0.63). Round 60's leaf cast ended soft, 0.045 either side of local 0.77, across that first row, so each star there was near black at its top and centre and lit at its lower tips, which critics read as half-faded duplicates (r100 S05, S07, S08). A star in the band, told from the slate by its albedo (a part counts as a light inlay as the strongest channel of its linear albedo rises from 0.08 to 0.16; the slate is at most 0.05, a fired star at least 0.22), takes 0.45 of the cast where the slate takes it whole, so each star of the first row keeps part of its light and reads whole, with no edge across it. Under the band a leaf or a star also loses the Sun's direct light and reads the lift of a leaf's lower field (full below local 0.6, none above 0.95) no higher than the band's lower edge, so neither the Sun's own shadow of the bars nor the lift's ramp draws an edge across a star of the first row. Both casts turn with the bar, grow from under it as it drops and draw back as it lifts, never darker mid-swing than once settled on its pins (cook round 60). The sealed stop's pin (4.1) casts no shadow-map shadow on any tier, so on High the map lays no speckle on its rim and no shadow of it on the leaves; it still receives the map there, and its contact on the bars is its collar (4.2, cook round 66). VR asked for the map on every tier. D11 and the program cache key (a tier that drops the map compiles new programs) decide against it, and the tier is fixed before the first visible frame so the shadow state never changes (4.3). The map may move to Mid only if every G14 phone row passes with it on. Tone mapping `NeutralToneMapping`, set in `gl`.

Stage backdrop with no camera: CSS radial falloff from `#1A2228` at (195, 420) to Ink at radius 300, under a 64 px tiled grain layer at 4% opacity that breaks the 19 code values of the falloff into noise on a projector. On a fired proceed the centre goes to `#065743` (Proceed at 50% over Ink, 2.24:1 on Ink) and the radius to 420 over 240 ms. On stop the radial is removed and the stage is flat Ink. This is the whole-screen change of R06.

### 3.4 Motion language: hinge and seat

Cook round 11 (3 Dec 2026): the glaze no longer changes by a travelling front. Each fired part changes as a whole over 160 ms, triggered by the physical event (bolts strike, leaves pass 45 degrees, token lands), along an Oklab path that keeps the verdict hue, gains chroma at near rest lightness first (a light tint) and settles on the exact Okabe-Ito colour, so no frame passes through beige or toward black (src/door/glaze.ts). Four rounds of critics read every travelling front as a wipe band or a progress bar. The ask overshoot bounce is 0.45 and the ask settles at 950 ms; the qibla dial camera is at 40 degrees, distance 9.2.
Every 3D part moves on a hinge or a rail and ends against a stop. Parts never fade in, never teleport and never change scale. One motion at a time: anticipation, travel, settle. Overshoot only on proceed and ask. Nothing loops. At rest the canvas draws nothing. Springs are semi-implicit Euler at 1/120 s with delta clamped to 1/30 s, `k = (2π/response)²`, `c = 4πζ/response` (3D section 7). A spring is described by response and damping, never by duration: response 0.22 s settles in about 204 ms and 0.38 s in about 353 ms (computed). The only times in the table are phase start offsets (ESTIMATE). `poseAt(state, t)` starts from the previous state's end pose and runs the same `stepSpring` at fixed 1/120 s steps to `t`, so shot mode and the live door cannot differ (BR).

| Move | Phase start offsets, ms | Spring or easing |
|---|---|---|
| DOM text in, out | in: 120, opacity plus 6 px rise; out: 80 | `cubic-bezier(0.2, 0, 0, 1)`; linear |
| Swap to sealed | 150: the sealed door stands from frame 0 and its glaze tints from a grey of the hue's own Oklab lightness up to the hue (cook round 7; no door swap, no dip) | ease-out |
| 3D roundel press | 0: travels -0.03 on its axis in 50 ms and stops dead on its socket. Release: returns | response 0.20 s, ζ 1.0 |
| DOM ring, disc press | 0: scale 0.96 in one frame | response 0.20 s, ζ 1.0 |
| Leaves rest to looking (30° to 88°) | 0 | response 0.38 s, ζ 1.0 |
| First barcode read (88° to 40°), lock (40° to 24°) | 0 | response 0.22 s, ζ 1.0 |
| Read lost (back to 88°) | 0 | response 0.38 s, ζ 1.0 |
| S02 scan corners (DOM over the canvas, cook round 64) | Shown only while the door looks with no read. Out, on a first read and when S02 leaves with the door on its way (to S26, S01 or S17): 0: a clip from each side runs 33.5 px in over 59 ms, timed a frame ahead of the leaves' edges as a first read closes them (the corners reach 32 px along each edge of the 120 px box; 1.5 px more takes their anti-aliased ends), and on a first read the opacity goes to 0 over 240 ms (`--stage-ms`); when S02 leaves, the words' layer they sit in fades out over 80 ms and is removed at 80 ms, so they go with it. In, on the arrival and on a lost read: 0: the opacity comes up over 240 ms and the clip opens two frames behind the opening leaves, timed from a shut door, the slowest a door comes to looking from: shut to 163 ms, open at 300 ms. To S03 on a rescan: 0: out over 58 ms, half the 150 ms dissolve less a 17 ms frame, gone a frame before the held door swaps in at 75 ms. To S07: gone in the first frame, with the sealed door. Reduced motion: no clip; out over 0 to 58 ms and in over 92 to 150 ms, each a frame clear of the dissolve's swap at 75 ms; to S07 at once. `place.projection.test.ts` holds the corners' ink 0.1 px inside the measured leaf edge (`LEAF_EDGE`), which it holds within 0.1 px of the posed leaves, so no ink past a leaf's edge, at every 1/120 s step of each of these leaf moves from a settled door, with the door in step or a frame behind. That leaves out a read while the arrival still settles, frames over 33 ms while the leaves open (the door's springs count at most 1/30 s a frame, the CSS transitions the wall clock) and a browser without `@starting-style` or `linear()`; each can put corner ink on a leaf (cook round 64 review) | Clip: a `linear()` easing sampled at 24 steps from the door's own springs, stepped at 1/120 s (first read: response 0.22 s, ζ 1.0; arrival: 0.38 s, ζ 1.0), through the leaf edge measured on the posed door at each angle (`LEAF_EDGE`); opacity linear |
| Proceed | 0: pull back 2°. 80: swing to 85°, one overshoot to at most 88°, never past 90°. 80: fire front runs from the threshold to the apex in 240 ms; Beyond plane and spill go 0 to 1 in 240 ms | response 0.45 s, ζ 0.8 |
| Stop | 0: open 4°. 60: slam to 0°. 220: both bolts drop 90° and meet. 220: fire front runs outward from the bolt seat in 160 ms. 380: rigid recoil of the door group, z -0.025 over 30 ms and back over 60 ms | response 0.22 s, ζ 1.0 |
| Ask | 0: leaves shut to 0°. 160: the arm swings the token out and lands it on its stop. 160: fire front crosses the token from its hinge in 300 ms. The vibration lands on the stop | response 0.60 s, ζ 0.7 |
| Estimate (qibla) | 0: camera travels its arc from the dial view to the standard view while the leaves open to 85°. No fire | response 0.45 s, ζ 1.0 |
| Qibla yaw follow | continuous, at most 30 updates per second | response 0.12 s, ζ 1.0 |
| Source view open | 0 | response 0.45 s, ζ 0.8 |
| Acted hint (door turns 90° and back) | 0 out, 600 back, at most 3 times | response 0.38 s, ζ 1.0 |
| `prefers-reduced-motion` | 150 cross-dissolve to the end pose | linear |

The firing is a travelling front, not a whole-surface tween: one `uFire` uniform added to the door material through `onBeforeCompile`, present from the first frame so G15 sees no new program. Soft edge 0.25 units, with a 0.08 band at the front at roughness 0.15. A uniform lerp would hold the midpoint `#D79E70` (a tan, on the ban list as beige) across the whole door for about 80 ms on stop and `#6CBEA9` on proceed (computed); with the front no pixel shows a midpoint for longer than the edge width takes to pass (VR). three is pinned to 0.187.0, which bounds the risk 3D section 10 names for `onBeforeCompile`. If the patch cannot pass G15 in round 1 the fallback is a tween of at most 120 ms, recorded in `cook/ROUNDS.md`.

### 3.5 Reference and ban map

| Choice | Takes from | Ban it avoids |
|---|---|---|
| One thick object is the interface, about 65% of the width, seen from above its base so top faces and reveals show | R06, R05 | Counters and thin arrows in R06 are not copied |
| Dark stage that falls off to black, object on a plinth and a ground plane with a contact shadow | R07, R08 | No iridescent shader (purple gradient risk), no fog intro, no constellation lines |
| The object is the only colored thing; four levels of detail live on it (silhouette, arch orders and rails, stars, glaze grain) | R05, R08 | No decorative particles, no award badges |
| Key phrase bright, rest dimmer, one sentence over one instrument; qibla read on a dial seen from above | R09 | No green or gold theme (R11 is the category default to avoid) |
| Verdict is object, color, few words; evidence one level down | R01, R04 | No score, no percentage |
| Progress is shown by the leaves, on the live camera | R03 | No pulse rings (R02), no spinner, no glowing orb (R10) |
| Close top left, one instruction above the target, 24 px margins | R12 | The doorway is the frame. The scan window keeps heavy rounded corner brackets (stroke 8, arm 24, radius 7, round ends, Porcelain at 85%, outer edge on the scan box at x 135 to 255, y 412 to 508), a departure from the reference ban on a bracket overlay, kept since cook rounds 19 and 22 and made heavier in cook round 62. Since cook round 64 they show only while the door looks with no read and come and go behind the leaves, so they are not drawn on a leaf's face from a settled door at 30 fps or better on a browser with `@starting-style` and `linear()` (3.4, section 5) |
| Hollow ring and solid disc of equal footprint as the two-way answer | R13 (stoic.) | No confetti, no streak label |
| Citation as one small tappable line | R10 | No eyebrow labels: position does the labelling. The privacy mark is a dot, the language control names the other language in sentence case |
| Cool neutrals with Bisque `#D8DDDF`; the only strokes are the 10 px ring and 1 px edges, and the 8 px scan corners (the R12 row above) | all | No beige, no purple, no long thin decorative lines |
| One grotesque, Naskh only for quoted Arabic; stairs for counts | | No random serifs, no monospace uppercase, no 01/02/03 counters |

## 4. The door

### 4.1 Geometry (all procedural, world units, built once in `src/door/geometry.ts`; "local" means measured from the door's base on the plinth top)

| Part | Construction | Size |
|---|---|---|
| Frame, outer order | `Shape`: outer pointed arch, half width 1.1, spring line 1.95, apex 3.2, each curve an `absarc` of radius 1.2602 centred 0.1602 across the axis. `Path` hole: the doorway offset outward by 0.10 (half width 0.8, spring line 1.55, arcs of radius 1.0946, apex 2.604, computed). Second hole: a circle of radius 0.11 at local (0, 2.88), the token seat. `ExtrudeGeometry` depth 0.35, `bevelSize` 0.03, `bevelThickness` 0.03, `bevelSegments` 3, `curveSegments` 24 | 2.2 x 3.2 |
| Frame, inner order | The ring between the doorway (half width 0.7, spring line 1.55, arcs of radius 0.9946 centred 0.2946 across the axis, apex 2.5) and its 0.10 offset. Depth 0.23, front face set back 0.12. The stepped reveal is the first thing that reads as thickness (VR) | 0.10 wide |
| Base blocks | One at each jamb foot, 0.12 tall, 0.02 proud | |
| Leaf (built once, second is mirrored) | Half-doorway `Shape` inset 0.01, front face 0.22 behind the frame front, so on High the Sun throws a jamb shadow about 0.11 wide (13 px) and an arch-head shadow about 0.275 deep (32 px) on it (computed). 2 columns by 5 rows of 8-point star holes (16 points, outer radius 0.11, inner 0.063): column centres 0.20 and 0.50 from the centre line, row centres 0.22, 0.52, 0.82, 1.42, 1.72. A solid lock rail from local 0.93 to 1.31. Every ligament is 0.08 (9 px) and the nearest star point is 0.065 from the arch edge (computed; the old grid left 0.013 and the old bar cut a row of stars in half). A raised border rail 0.05 wide and 0.012 proud; the star field sunk 0.012. Extrude 0.08, bevel 0.012, 2 segments. Vertex shade along the hinge edge and under the head for tiers with no shadow map. Parent group pivots at the outer edge and swings away from the viewer | 0.7 x 2.5 |
| Bolts | Two rounded boxes hinged on the jamb front face at local (±0.82, 1.155). Stowed upright against the jamb, visible at rest (top at 1.975). On stop each drops 90° inward onto a Steel stop pin; they meet in a lap joint on the centre line over the lock rail and stand 0.16 proud of the frame. On a sealed stop the sealed pin stands across their meeting point (next row). Each bar throws its own cast (3.3): soft and straight down on the frame, ending where the bar ends, and on the leaves a crisp band 0.33 tall, 0.32 under and 0.18 right of the bar, soft over 0.015 either side, at 0.92 of the albedo and the room light, its lower edge at local 0.67 in the gap between the first and second rows of stars under the bars; the stars in it, told from the slate by their albedo, take 0.45 of it and read whole, and under it the leaves and stars lose the Sun's direct light and read their lower lift no higher than its lower edge (cook round 64). Both casts turn with the bar, grow from under it as it drops and draw back as it lifts, never darker mid-swing than once settled on its pins (cook round 60) | 0.82 x 0.23 x 0.16 each |
| Sealed pin (sealed stop only) | A porcelain boss across the bars' meeting point, centred at local (0, 1.155) on their front face, so a sealed stop reads as already locked at a glance (dims `SEAL_PIN`, `buildSealPin`, cook round 66). A rim revolved in 30 segments as a bead from radius 0.1 out to 0.14, its top 0.075 proud of the bars, rounded over 0.03 toward its wall in 2 segments, its root sunk 0.006 into the bars. At 0.28 across it is wider than the bars (0.23) and overhangs both of their long edges by 0.025 (about 3 CSS px on S07), so its root is in them only at the sides, to about 44 degrees either side of level, and stands open over their bevel and past their edges above and below. Inside it a flat field 0.062 proud, a step of 0.013 under the rim all round, at the pin's full albedo, as round 33's face was. A keyhole recessed 0.025 into the field: a round head of radius 0.036 centred 0.02 above the centre, over a slot 0.034 wide where it meets the head and 0.056 wide at its foot, 0.07 below the centre; its walls fall from the full albedo to 0.1 of it with depth onto a floor at 0.08 of it, a recess in shade. Baked into the albedo, the rim is lit where it turns to the key on the upper left, up to about 4 times the albedo on its outer side and 2 times on the side that turns in to the field, and falls by up to half where it turns away, so it reads by relief, and its lit side by a lighter value as well; the field keeps round 33's albedo (G18, 4.3). Its wall shades to 0.35 at the root, all round. Static: shown from the first frame of a sealed stop with the bars down, its geometry and place the same in every frame (its rim's catch rises and falls with the bars' pulse, 4.2), and never with the dial ring. 320 triangles | 0.28 across (1.73 times round 33's head, radius 0.081), 0.075 proud; 34 x 34 CSS px on S07, from 20 x 20.3 |
| Hinge pins, stop pins | 4 cylinders radius 0.025, height 0.18; 2 pins radius 0.03 | |
| Token and arm | `LatheGeometry`, 32 segments, bevelled disc radius 0.25, thickness 0.06. Draft form: a washer with a hole of radius 0.11, so the seat hole shows Ink or the camera through it. Signed form: solid. Carried on a Steel arm 0.27 long hinged on the frame at local (0, 2.61). Seated at (0, 2.88), 0.03 proud. On ask the token rides out along the arm to 0.45 from the hinge, the bar growing under it (cook round 57), and the arm swings out and down and lands on its stop 20° proud of the leaves, holding the token at about local (0, 2.19). No scale change. The seat is left visibly empty: the token has left the door (D2) and something carries it (VR) | 62 px across at rest |
| Threshold | Slab 1.4 x 0.06 x 0.35, flush | |
| Plinth | Extruded rounded rectangle. The door stands on its top at y 0.56 | 2.6 x 0.56 x 1.2 |
| Roundels | 3 discs radius 0.224, thickness 0.05, standing 0.04 proud of sockets on the plinth front at x -0.86, 0, 0.86. Glyphs are inlays recessed 0.03 and filled with Inlay, stroke at least 0.035 (4 px): five ribs of unequal width (food), a three-step stair (prayer), a wedge on a disc (qibla). The old raised glyphs were 1.7 px of Bisque on Bisque (VR) | 54 px across |
| Steps (filmed build only) | 2, 3 or 4 slabs on the plinth top in front of the threshold, riser 0.14, tread 0.09, widths 1.2, 1.1, 1.0, 0.9. Hollow form only: an outline with a 0.04 wall (4.6 px) and the inside face in Inlay, so it reads as a dark inset and not a wireframe | |
| Beyond plane | Plane at z -0.9, behind the sweep of the leaves. Porcelain, `toneMapped: false`, opacity 0 at rest. Through the open doorway it reads as a corridor: from a dark threshold the light gathers toward a far opening whose inside is brightest low at its foot and dimmer toward its head, outlined by a crisp lit pointed reveal, the brightest thing in the corridor (cook round 59). Used when no camera image is behind the doorway | 1.9 x 2.9 |
| Spill decal | Trapezoid on the plinth top from the threshold front edge (1.4 wide) to the plinth front edge (1.9 wide). `MeshBasicMaterial`, Porcelain, `toneMapped: false`, alpha 0.85 to 0, opacity 0 at rest | |
| Ground disc | Radius 1.9 at y 0, `MeshStandardMaterial` Ground, roughness 0.9, alpha falloff from radius 1.2 to 1.9. Receives the blob and the Sun shadow. Hidden when a camera image is behind | |
| Dial ring (S14, S14b) | A raised round housing about the plinth's foot, fixed to the world and clear of the plinth at every reading: a thick bezel with a dark top, a lit lip and a lighter outer wall, and a soft contact shadow on the floor round the near side of its foot. Porcelain ticks on the top face. The pointer is a porcelain faceted arrowhead lying across the rim at the door's heading, turned with the door, with a lit and a shaded facet at every heading and its own soft shadow on the rim and the floor. When aligned its point lands on the qibla mark, which runs across the top face and on down the lip and the outer wall. Value only: no hue, no number, no letter (cook round 61) | |
| Glaze grain | One 256 x 256 value-noise `DataTexture` (`NoColorSpace`) built at startup: `roughnessMap` (plus or minus 0.06) and `clearcoatNormalMap` at `clearcoatNormalScale` 0.04, assigned from the first frame | |

Triangles: 12,070 measured on the built geometry with the dial ring (cook round 61, `geometry.test.ts` budget), against its ceiling of 12,075, the first estimate of about 10,500 plus 15 percent. The sealed pin is 320 triangles (cook round 66), under the dial ring's 329, and no frame draws both, so the budget counts the ring: with the pin in its place the count is 12,061, and the frame total stays 12,070. Estimate: 18 draw calls, 4 shader programs (ESTIMATE). Geometry build time is logged at startup (G14); over 50 ms, the border rails go first. No people, animals, Kaaba, mushaf or calligraphy as texture (3D section 10; the suitability of the door, the bolts, the stairs and the token still needs a qualified reviewer, SQ12).

### 4.2 Materials

| Material | Type | Rest | Fired | Sealed |
|---|---|---|---|---|
| Door (frame, inner order, base blocks, both leaves; one instance, `vertexColors`, glaze grain, `uFire`) | `MeshPhysicalMaterial`, metalness 0 | color Bisque, roughness 0.62, clearcoat 0.06, clearcoatRoughness 0.5 | behind the front: verdict hue, roughness 0.38, clearcoat 1.0, clearcoatRoughness 0.08 | verdict hue, roughness 0.70, clearcoat 0.06, clearcoatRoughness 0.5 |
| Token | same type, own instance | as door rest | `#0072B2`, as door fired | as door sealed |
| Bolts | same type, own instance | as door rest | `#D55E00`, as door fired | as door sealed |
| Sealed pin (sealed stop only) | same type, own instance | | | `#6A6A6A`, porcelain with no hue, the field at this albedo; it takes the door's light, so on the dimmed sealed rig it is lit porcelain and not a lamp. Its rim catches the key in light and not in value, up to 0.3 where it turns to it, and loses up to 0.3 of its light where it turns away, so it reads as lit metal. At the peak of the bars' pulse, which is quiet over the first and last 50 ms of the 150 ms dissolve and peaks in its middle, the catch is 4 times that (1.2), rising and falling on the pulse's own curve: nothing moves, and the dissolve's first and last frames are the settled still. Its collar on the bars is a dark shade on their glaze that takes up to 0.95 of the albedo and the room light: a disc of radius 0.155, full out to 0.9 of it, centred 0.016 under the pin's centre and squashed 1.15 in height (fire.ts `tokenShade`), so past the rim it shows as a crescent at each side and not as a ring. At the rim's edge it is full below level, 0.92 level with the centre, 0.41 at 15 degrees up and gone from about 28 degrees up; level with the centre it is gone at 0.154, a tenth past the rim. Their hue is untouched (cook round 66) |
| Roundels | same type | Bisque as door rest; the pressed roundel `#EEF1F1`, roughness 0.38, clearcoat 1.0 | | |
| Plinth | `MeshStandardMaterial` | Plinth `#3A454C`, roughness 0.72, metalness 0 | | |
| Pins, arm | `MeshStandardMaterial` | Steel, metalness 1, roughness 0.32 | | |

Clearcoat moves between 0.06 and 1.0 and never touches zero, because three r187 bumps the material version when clearcoat crosses zero (RAW J; R read the same line in the installed `MeshPhysicalMaterial.js`). Every mesh is mounted from the first frame and toggled with `visible`. Startup calls `renderer.compile(scene, camera)`: in r187 it traverses invisible meshes too, and gathers only visible lights, so the Sun is visible at compile time (read by BR and R in the installed code). G15 confirms by program count at the first verdict.

### 4.3 States

Scrim values are the Ink layer over the camera image: outside the doorway, and inside the doorway window.

| State | Leaves | Bolts | Token | Door material | Scrim out / in | Env; light through | Reads with no text | Color-blind and grayscale |
|---|---|---|---|---|---|---|---|---|
| Rest | 30° | stowed | seated | rest | Ink backdrop | 1.0; off | A door standing ajar: not yet answered | Neutral, pale |
| Looking | 88°, clear opening about 144 px of the 158 px doorway (computed; at the old 78° it was 118 px) | stowed | seated | rest | 45% / 0%. Inside the doorway on S02 the feed outside the scan window carries black at 0.42, clear from 1.5 px inside the scan box over a sigma 1.6 px edge (Gaussian blur): about 0.35 on the box's edge, the corners' outer edge, half at 1.5 px in and under 0.03 at 4 px in, and the frame's own shadow falls on the feed: black at 0.65 under the frame, clear from 4 px in, offset 2.5 px right and 4 px down, away from the upper-left key, so it is deepest under the head and down the left side, thin down the right and none at the foot (sigma 1.5 px). Further inside the window it stays 0% (cook round 62) | 1.0; off | The open doorway is the viewfinder | Subject clear only inside the doorway |
| Held (question) | 24°, a 14 px gap at the centre | stowed | seated | rest | 62% / 0% | 1.0; off | The door has nearly closed on what it saw | The pack shows through the gap and the stars |
| Proceed | 72° (cook round 9, was 85°): each leaf shows a 31 px fired panel with its stars, lit by two softboxes behind the door (at 85° it was a 13 px sliver; at the old 105° both leaves and all 20 stars hid behind the jambs, computed) | stowed | seated | fired `#009E73` | Ink backdrop; over a scanned still the still goes and the doorway shows the lit corridor (cook round 56) | 1.15; Beyond on; spill on when the door stands on its floor (none on the scanned corridor) | The way is open, light comes through | Open silhouette, bright doorway, lit plinth top |
| Stop | 0° | down, meeting | seated | fired `#D55E00`, bolts too | 80% / 80% | 0.75; off, backdrop flat Ink | The way is shut and bolted | Horizontal bars, each throwing its own cast: soft and straight down on the frame, ending where the bar ends, and on the leaves a crisp dark band down and right of the bar over the whole first row of stars under the bars, its lower edge in the gap above the second row, each star in it dimmed but whole and the slate between them black; never darker mid-swing than once settled on its pins (cook rounds 60 and 64); darkest stage the app shows |
| Ask | 0° | stowed | offered on its arm, fired `#0072B2` | rest | unchanged | 1.0; off | The door will not say; it holds something out to you | No bar, a disc in front of a pale shut door, an empty seat above it |
| Estimate (qibla) | 72° | stowed | seated | rest, unfired | Ink backdrop | 1.0; Beyond and spill on | A pale door standing open toward you: a reading, not a ruling | Same silhouette as proceed, no glaze, no backdrop change |
| Sealed repeat | earlier pose, no travel | as before; on a stop the sealed pin stands across their meeting point, static, its rim's catch rising and falling with their pulse (4.1, 4.2; cook round 66) | as before | sealed (hue kept, matte) | Ink, no camera still | 0.4, Sun 0.5; as before at 40% | The same answer, set and cold; a sealed stop reads as already locked | Door face at most 55% of the luminance of the first answer (G18); with the pin, S07 measures 0.5422 of S05 on the achromatopsia stills, against the 0.55 limit (cook round 66; 0.5163 without it), so S07's doorway can get only about 1.4% lighter before G18 fails. Any change to the pin's albedo (`PALETTE.pin`), its baked lift (`SEAL_PIN.keyLift`, `innerLift`), its light (`SEAL_PIN_LOOK`) or its size needs the achromatopsia stills rendered and G18 measured again (`scripts/value-check.mjs --cvd`): `pnpm test` does not run G18, which reads only the stills, rendered on the High tier at 1200 ms, after the dissolve |
| Draft mark | any | | hollow washer while `review.status` is `unreviewed`; solid disc once signed | | | | The token is not filled in yet | A hole that shows the stage through the door |

`qibla.best-estimate` uses the proceed pose in the standard view with the Beyond plane and the spill off, so an open door does not pass for a direction the app does not have (TR).

Gates for reading (G17 to G19): in the proceed stills the doorway is at least 2.5 times the luminance of the held still and 4 times the stop still, the plinth-top band in front of the threshold is at least 3 times its rest value, and the stop stage mean is at most 0.6 of every other verdict. The stills pass a grayscale and a color vision deficiency render with value order kept and silhouettes different. Five people who have not seen the app name each pose from a silent 1 s clip with the text hidden: proceed and stop 5 of 5, ask at least 4 of 5. If ask fails, the arm grows to 0.45 before anything else changes; the token never scales.

Canvas decision: one transparent canvas sized to the stage zone, 390 x 524 CSS px at y 180 to 704. At DPR 1.5 that is 0.46 MP against 0.74 MP full bleed (arithmetic, 3D section 8). It is measured by the G14 phone rows, once with the stage canvas and once with `&canvas=full` (a flag that exists only in perf mode), both written to `cook/ROUNDS.md`. Config: `frameloop="demand"`, `dpr` from React state, `shadows="percentage"` on High only, `gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}`, `touchAction: 'none'`. `Stage.tsx` calls `invalidate()` on `webglcontextrestored`, because r187 restores GL state there and draws nothing.

Camera, `fov 30`. Standard view: position `[0, 3.55, 8.2]`, `lookAt [0, 1.75, 0]` (VR's values; R recomputed the projection). The old view `[0, 2.3, 8.43]` looked at the door almost level and gave 11 px of plinth top and a flat elevation. Dial view for S14: position `[0, 6.66, 6.96]`, `lookAt [0, 1.6, 0]`, elevation 36° at distance 8.6, so 59% of a yaw reads in the screen plane; the door and plinth stay inside x 51 to 343, y 200 to 682 at yaw 0, 40 and 85 (computed by `projectBounds`). Changed in cook round 6 (2 Dec 2026) from `[0, 8.4, 6.04]` at 50°: from that height the leaves read as an open V and the roundels as a squashed strip, so the dial door looked like a different object from the rest of the set. In the dial view the blob shadow rises to opacity 0.85 and the Sun shadow is held to 0.3; in the source view an unsealed pose below rest light is lit at rest level. Source view: the camera travels back and up until the door stands at about half size. The camera moves on arcs between these three points and nowhere else. Each pixel target is computed at its own depth by `projectBounds(camera, rect)`, never by one scale factor: the plinth front is 0.6 nearer the camera than the door plane, which is why the old plinth and roundel targets missed by 9 to 16 px (BR, VR).

Tiers: High (DPR 2, shadow map), Mid (DPR 1.5, baked shade, the default), Low (DPR 1, baked shade). The tier is chosen once, before the first visible frame: High when the hidden first frame with the shadow map on takes under 10 ms (PROPOSAL), otherwise Mid. After that only the DPR may step down, once, on a static frame, if the first resolve averages over 20 ms per frame. The shadow state and the light count never change after startup, so no program is compiled mid-session. Shot mode is High at `min(devicePixelRatio, 3)`.

## 5. Screen states

Shared frame at 390 x 844, gutter 24, assumed safe insets 47 top and 34 bottom (code uses `env(safe-area-inset-*)` and `100dvh`). Layers from the back: `<video playsinline muted autoplay>` or a still `<canvas>`, object-fit cover, full bleed; scrim `div` (Ink at the state value, with a CSS mask window on the doorway); finder `svg` between the scrim and the panels (cook round 62), always mounted and fading over 240 ms (`--stage-ms`) as the scrim leaves looking (from S02 to S24 the still stays and the finder fades alone), on only over a live camera feed behind the looking scrim, which only S02 shows (a still behind that scrim is no viewfinder, cook round 64), where it lays the 4.3 Looking row's dim round the scan window and the frame's shadow on the feed in pure black, not Ink, because Ink over the dimmed camera image tints the band teal; top panel, Ink 80% solid from y 0 to 192, then eased stops 62% at 208, 35% at 228, 12% at 252, 0% at 272, so it does not read as a letterbox bar (the canvas is above it, so the door apex is not dimmed); dock panel Ink 92% from y 704 down with a fade from 660; the WebGL canvas; DOM text and controls, among them S02's scan corners, drawn over the canvas because under it the door's own shade over the opening's edges would dim them and change S02, so they show only while the door looks with no read and come and go behind the leaves on their own clip and fade, inside the words' layer, whose rise and fade they take as well (3.4, cook round 64); a visually hidden `aria-live` line that mirrors the verdict. A question (and S09's choice) draws the door at 0.92 of its size, centred in the room between the header and the answers, in a stage box set in the frame the screen changes (cook round 54). When a question reframes the door this way, the finder and the leaving corners take the same move in that frame, so on a rescan from S02 to S03 they fade where the door now stands (cook round 64).

| Zone | y | Holds |
|---|---|---|
| Top bar | 47 to 91 | Left: wordmark "tawfiq" 20 px weight 700 at x 24 (S01) or close, 44 x 44 at x 12. Centre at (195, 69): the privacy mark, a solid 8 px dot while a camera or sensor is live, a hollow 8 px ring when off, no words. Right: one text toggle that names the other language, "Melayu" or "English", Small, Mist, 44 px hit height |
| Line zone | 96 to 192 | At most two lines of text plus the draft line, centred, 342 wide |
| Stage (canvas) | 180 to 704 | ESTIMATE, from `projectBounds` with the standard view: frame x 68 to 322, y 200 to 580. Doorway at the leaf plane x 116 to 274, y 288 to 572. Token seat 62 px at (195, 241); offered at about (195, 330) on the 0.45 arm (cook round 57, from 311). Bolts down y 441 to 464, x 98 to 292. Plinth top band y 580 to 598. Plinth front x 37 to 353, y 598 to 662. Roundels 54 px at (92, 630), (195, 630), (298, 630). Ground disc and blob y 640 to 700 |
| Dock | 712 to 810 | One line at y 712 to 732, then one row of controls |

Every pixel target lives in one module, `src/contract/stage.ts`, imported by `src/door/layout.test.ts` and by the DOM styles, so the scrim window, the labels and the 3D door cannot drift apart when the camera is tuned (G16).

Verdict frame (V): key phrase at y 96 to 134, rest at y 138 to 164 (Line, Mist). Draft line at y 170 to 188 in draft and review builds, Small, Mist: "Draft. No scholar has reviewed this." / "Draf. Belum disemak ulama." (6, 4). Dock line at y 712 to 732, Body, Mist: the maxim's short form the first time that maxim is met, otherwise the closing line when the entry has one, or the reviewer line when the entry is a preview. Dock row: citation chip at x 24, 36 high, Slate with a Line edge, Small, chevron, 44 px hit area; "Done" pill 96 x 44 at x 270, Slate fill, Line edge, Porcelain text, so the fired door stays the brightest saturated mass (the old Porcelain pill was brighter than the door, VR). After 8 s with no touch the rest line and the dock line go to 80%; the key phrase, the chip and the draft line are never dimmed (at the old 60% the rest line fell to 3.99:1 and the chip that carries the word draft to 3.64:1, computed). After 30 s the app returns to S01. No scan-again control. Budget 30 words with the draft line.

Question frame (Q): camera stopped. Subject line at y 96 to 116 (Body, Mist, one line with ellipsis: the product name; no fact sentence, because a record's claim above a doubt question creates the doubt, TR). Question at y 118 to 174 (Question style, at most 2 lines). Draft line at y 174 to 192. Two sockets of 88 x 88 (Slate fill, 1 px Line edge) centred at (107, 746) and (283, 746): a hollow ring 72 px with a 10 px Porcelain stroke in the first, a solid Porcelain disc 64 px in the second. Same footprint and target; the bright-area ratio is 1.65 where the old 72 px disc had 3.27 times the area of the ring and leaned the eye toward the answer that leads to Stop (computed, VR). Labels at y 790 to 810, Body weight 600. Speak control 44 x 44 at (195, 746): an ear glyph that speaks the question and both labels in the interface language through `speechSynthesis`, shown only when the phone has a voice for that language with `localService === true`, and that voice is passed to each utterance, so no question text goes to a remote speech service (BR). The answer commits on release inside the socket and cannot be changed; sliding off before release cancels the press. Budget 24 words with the draft line.

Word counts exclude the wordmark, the language toggle and record data (a product name, the `{item}` phrase), which sit on one line with an ellipsis. MS strings are drafts that need a native check.

### S01 Home, slug `home`
- Camera off. Door at rest, token hollow, three roundels with inlaid glyphs. Labels under the roundels at y 672 to 690, Small, Mist. A pill centred at y 766 to 798 opens the source view in its about form. Moves: a pressed roundel travels onto its socket, nothing else.
- Strings: "Food" / "Makanan" (1), "Prayer" / "Solat" (1), "Qibla" / "Kiblat" (1), "Draft · sources" / "Draf · rujukan" (2). Total 5 of 6. No school name here: 9 of the 10 entries cite no school text (TR, L12).

### S02 Food looking, slug `food-look`
- Rear camera live. Leaves at 88°. Instruction centred in the line zone, Line style. Link at y 774 to 794 with a 44 px hit height, Body, Mist, opens S26. Privacy words on the dock line, left at x 24, for the first 4 s. On the first valid read, before any leaf moves, the digits index is checked: a sealed key whose cached fact is unchanged goes straight to S07 with the 150 ms dissolve and no vibration; a pending question returns to S03 with no leaf motion (L13). Otherwise: first read 88° to 40°; second matching read locks to 24° and vibrates 8 ms on Android, then S24; a lost read returns to 88°.
- Strings: "Barcode through the door" / "Kod bar melalui pintu" (4), "Type the number" / "Taip nombor" (3, 2), "Camera stays on this phone" / "Kamera kekal di telefon" (5, 4). Total 12 of 12.

### S03 Food question, slug `food-question`
- Frame Q over the still frame. Leaves at 24°, rest finish. Today the only food question a user meets is `food.q.listed` (L20). On release the other socket drops to 30% and the verdict resolves at once.
- Strings (section 7.3): "Record lists {item}. On your pack?" / "Rekod menyenaraikan {item}. Ada pada bungkusan anda?" (5, 6), "Not there" / "Tiada" (2, 1), "I see it" / "Saya nampak" (3, 2), draft line. Total EN 16 of 24. Worst case in the review build 17.

### S04 Food proceed, slug `food-proceed` (review build only)
- Frame V. Proceed pose, unfired (L21). Since cook round 56 the open doorway shows the lit corridor at a proceed's whole light, not the still. The door keeps its camera backing, so it stands on no floor and lays no spill on the threshold, and the room around it is plain Ink with no lift. The still goes in the frame the verdict comes, behind the question's shut leaves, so the code never shows through the corridor.
- Strings (`food.logo-seen`): "Logo seen." / "Logo ada." (2), "The certifier vouches." / "Pensijil yang menjamin." (3), chip "Al-Kafi 2048 · draft" (3), "Done" / "Selesai" (1), reviewer line "Reviewer preview. Not shown to users." / "Pratonton penyemak. Tidak dipaparkan kepada pengguna." (6), draft line. Total 21 of 30.

### S05 Food stop, slug `food-stop`
- Frame V. Stop pose, bolts across.
- Strings (`food.listed-prohibited`): "Leave it." / "Tinggalkan." (2, 1), "Choose another." / "Pilih yang lain." (2, 3), dock line "It is listed on your pack." / "Ia tertulis pada bungkusan anda." (6, 5), chip "Quran 2:173 · draft" (3), "Done" (1), draft line. Total EN 20 of 30. The review build also renders `food.real-doubt` here under the reviewer line (20 of 30); once signed, its 13-word hadith line makes 27 of 30.

### S06 Food ask, slug `food-ask`
- Frame V. Ask pose. Tapping the token or the chip opens the source view at its route rows.
- Strings (`food.cannot`): "Not answered yet." / "Belum dijawab." (3, 2). The rest line is the reason: "Not on record." / "Tiada dalam rekod." (3), "Could not look it up." / "Tidak dapat disemak." (5, 3), "Record is incomplete." / "Rekod tidak lengkap." (3), or "This answer awaits review." / "Jawapan ini menunggu semakan." (4). Dock line "Product status is a certifier's call." / "Status produk ditentukan badan pensijilan." (6, 5), chip "Al-Kafi 2048 · draft" (3), "Done" (1), draft line. Worst case 24 of 30. No instruction to check, no agency named (TR, L6).

### S07 Sealed repeat, slug `sealed`
- Ink background, no camera image, privacy ring hollow. Door in its earlier pose with the sealed finish under 40% environment and a Sun of 0.5, so the frame differs from the first answer by value and not only by words (J 29, VR). On a stop the bars carry the sealed pin, a porcelain boss with a lit rim and a recessed keyhole across their meeting point, so the repeat reads as already locked at a glance (4.1, cook round 66). One 150 ms cross-dissolve. No travel, no vibration, no sound.
- Strings: "Already answered." / "Sudah dijawab." (2). Time line in Lead with tabular figures at y 142 to 164: for a food key "4:41 pm. Nothing has changed." / "4:41 petang. Tiada yang berubah." (5), true because the key holds the fact and the ruleset version; for a time-window key (prayer, qibla) "Answered at 4:41 pm." / "Dijawab pada 4:41 petang." (4), with no claim the app cannot know. Dock line with the maxim's short form or the closing, chip, pill 140 x 44 "Walk away" / "Tinggalkan" (2, 1) in the Done style, draft line. Today at most 24 words; budget 32 for the day `food.real-doubt` is signed.

### S08 Source view, slug `source`
- Opened by the chip. The camera travels back until the door stands at half size in y 184 to 402. A Slate slab with 24 px top corners rises to y 412. Rows, no paragraphs: the governing text in Arabic or Malay when the ruleset has it, its translation (Lead), up to three evidence rows of 56 px (short label left, grade, scope or source school right, the display word for `how`, chevron; opens the primary page in a new tab), one "seen" sentence, one "does not cover" sentence built from `doNotAnswerWhen`, the school row when the entry has one, the route rows. Footer at y 744 to 800 with the sound toggle. The slab scrolls.
- Fixed strings: "Draft. Not a fatwa. No scholar has reviewed it." / "Draf. Bukan fatwa. Belum disemak ulama." (9, 6), "Wording drafted by AI. Not yet approved." / "Ayat didraf oleh AI. Belum diluluskan." (7, 6), "Shafi'i school" / "Mazhab Syafi'i" (2), "Read the ruleset" / "Baca set rujukan" (3), food seen row "Open Food Facts record. Not checked against JAKIM's register." / "Rekod Open Food Facts. Tidak disemak dengan daftar JAKIM." (9), about sentence "Prayer entry: Shafi'i school. Other entries cite hadith and Mufti WP articles." / "Entri solat: mazhab Syafi'i. Entri lain memetik hadis dan artikel Mufti WP." (12, 12). Route rows in 7.3. Budget 90, only on request.

### S12 Prayer doubt, slug `prayer-doubt` (second question: shot S12b, slug `prayer-sure`)
- Frame Q on the Ink stage, no camera. Door at 24°. No steps, filmed or not. Two questions in turn (section 7.3). The "Still praying" picture (cook round 63) is a person in sujud drawn in the system of the seated "After salam" figure, with the same head circle (radius 2.75 on the 24 px grid) and its 0.95 nose mirrored to point the way the body faces, the same 3.25 line with round caps and joins, and the same ground line at y 20 of the grid: the knees and shins lie on the ground line, the hips are the highest point, the back slopes about 43° down from them to the head, which rests on the floor ahead of the knees, and the arm comes straight down from the shoulder to the palm on the floor beside the head, the elbow raised and the forearm not laid along the floor (Sahih Muslim 494, https://sunnah.com/muslim:494 , and Sahih al-Bukhari 822, https://sunnah.com/bukhari:822 , RAW (cook round 63, 2026-12-06)); the head stands 0.54 grid px clear of the neck and 0.55 of the arm (about 1.8 px in the 79 px `ANSWER_POSE` box), so it stays its own shape on a 390 px review sheet, and the ink keeps round 18's box, x 0.4 to 23.6 and y 5.9 to 21.6 of the grid. These are grid values: the figure is drawn on the grid, then lifted 1.5 (`shift`), as round 18's was, so in its box the ground line sits at y 18.5, 1.75 grid px (about 5.8 px) above the seated figure's, which moves a quarter down.
- Strings: "Salam said, then the doubt came?" / "Sudah salam, kemudian datang syak?" (6, 5), "Still praying" / "Masih solat" (2), "After salam" / "Selepas salam" (2); then "Sure you missed something?" / "Yakin ada yang tertinggal?" (4), "Not sure" / "Tidak pasti" (2), "Sure, or other" / "Yakin, atau hal lain" (3, 4); draft line. Worst case 16 of 24.

### S13 Prayer result, slug `prayer-result`
- Frame V. Proceed pose on the Ink stage: Beyond plane and spill on, backdrop to the green centre. No steps. The dock line is empty until a scholar supplies the governing maxim (7.2 E6).
- Strings (`prayer.doubt-after-salam`): "Prayer is done." / "Solat sudah selesai." (3), "Do not repeat." / "Jangan ulang." (3, 2), chip "Minhaj al-Talibin · draft" (3), "Done" (1), draft line. Total 16 of 30.

### S14 Qibla finding, slug `qibla-find` (aligned heading: shot S14b)
- Camera off, phone flat, dial view. The door and plinth turn together by `rotation.y = -clamp(angularDifference(bearing, heading), -85, 85)` in radians. It is a mapped indicator read on the plinth top, not an object fixed in the room: a flat phone turns about the screen normal and the scene's vertical axis is 86° from it (VR). Leaves at 30°, opening toward 62° as the reading comes within 5° of the bearing, with light through the doorway and a short floor spill ahead of the threshold scaled by alignment (cook round 7). No degree is shown. Compass not trusted: the plinth tips through a figure of eight, at most 3 times. Inside a qibla window the screen allows one settle only (section 8).
- Strings: "Hold flat. Turn slowly." / "Pegang rata. Pusing perlahan." (4), hint "Move like this" / "Gerak begini" (3, 2), "Stays on this phone" / "Kekal di telefon" (4, 3) for the first 4 s. Total 11 of 12.

### S15 Qibla estimate, slug `qibla-estimate`
- Frame V. Estimate pose: the camera comes down to the standard view while the leaves open, unfired. Sensors stop. The compass caveat is the dock line on every showing, the first included.
- Strings (`qibla.estimate`): "About this way." / "Lebih kurang ke sini." (3, 4), "A phone estimate." / "Anggaran telefon." (3, 2), dock line "A phone compass can be off." / "Kompas telefon boleh tersasar." (6, 4), chip "Phone compass · draft" / "Kompas telefon · draf" (3), "Done" (1), draft line. Total EN 22 of 30.

### S16 Handover notice, slug `handover`
- Layout of S08: door at half size in the ask pose with the sealed finish, no motion. Slab with a title (Question style), a body (Body, Mist), the draft line, one link row of 56 px, one plain sentence, the chip and a "Close" pill.
- Strings (`notice.handover`): "The app has answered this several times today." / "Aplikasi sudah menjawab hal ini beberapa kali hari ini." (8, 9), which describes the app and not the person; "Scholars advise ignoring such thoughts. If doubts take over an hour a day, a clinician who treats OCD can help." / "Ulama menasihatkan supaya lintasan itu diabaikan. Jika was-was mengambil lebih sejam sehari, pakar klinikal yang merawat OCD boleh membantu." (20, 19); "Islam and OCD (IOCDF)" / "Islam dan OCD (IOCDF)" (4); "Ask your local imam or ustaz." / "Tanya imam atau ustaz setempat." (6, 5); chip "Irsyad Hukum 158 · draft" (4); "Close" / "Tutup" (1); draft line. Total EN 49 of 52.

Filmed build only (off until C3). In the default build the prayer roundel opens S12 directly: one tap from Home, no camera, no prompt.

| Screen, slug | What it shows | Strings (words) |
|---|---|---|
| S09 Prayer start, `prayer-start` | Camera off, door at rest. Dock: three stair stacks drawn like the roundel glyph (bars 12 px tall, no gap, left aligned, widths 48, 36, 24, 12 from the bottom; the bottom 2, 3 or 4 are used), each in a 56 x 56 hit area at x 44, 112, 180, and a hollow ring 56 px at (316, 744). Tapping a stack sets the hollow 3D steps on the plinth before the camera starts, then S18 on first use. The ring leads to S12 and never shows S18 or a permission prompt | "Film this prayer" / "Rakam solat ini" (3), "Already prayed" / "Sudah solat" (2). Total 5 of 6 |
| S10 Prayer framing, `prayer-framing` | Front camera under a 60% scrim. Hollow steps on the plinth for the chosen count. Four conditions (body visible, side-on, bright enough, still) each close the leaves by a quarter from 88°. All four held 1.0 s: leaves shut, then S11. Pose inference pauses during any leaf motion | "Stand side-on. Step back." / "Berdiri mengiring. Undur sedikit." (4); one hint at a time, "Turn sideways" / "Pusing mengiring" (2) acted by the door turning, or "More light" / "Lebih cahaya" (2); privacy words (5, 4). Total 11 of 12 |
| S11 Prayer in progress, `prayer-watch` | Solid `#000000`. Canvas hidden and not rendering. No count, no door. Privacy dot at 30% opacity at y 800. Wake lock held and requested again on `visibilitychange`. Any touch ends the session, stops the camera, counts the session, starts the prayer window and returns to S01 with no question and no readout (TR) | "Tap when done" / "Sentuh bila selesai" (3), shown for the first 4 s at y 760. Total 3 of 4 |
| S23 Prayer loading, `prayer-loading` | First prayer use downloads the pose runtime and model: about 9.2 MB if the host compresses the WASM, about 20.9 MB raw worst case (T G.1, U21). Door at rest; the leaves close from 88° as bytes arrive, a hinge move driven by a real quantity, no spinner. On failure, offline, or after 20 s (PROPOSAL) it falls back to S09 | "Getting ready" / "Sedang bersedia" (2). Total 2 of 3 |

The remaining states. S20 to S22 (TR) and S24 to S26 (BR) were missing from the first draft, and S17 gained a second title (BR):

| Screen, slug | What it shows | Strings (words) |
|---|---|---|
| S17 Camera unavailable, `denied` | Door shut at rest finish, the tapped roundel flush. Title at y 100 to 128, second line at y 134 to 154. Dock row: "Type the number" pill (food) or the "Already prayed" ring (filmed prayer), and "Back". The title follows the error name: `NotAllowedError` gets the first pair; `NotFoundError`, `NotReadableError`, `OverconstrainedError` and `AbortError` get the second (T D.1). Location or compass refused never lands here: qibla goes to S19 | "Camera is blocked." / "Kamera disekat." (3, 2) with "Allow it in browser settings." / "Benarkan dalam tetapan pelayar." (5, 4); or "Camera cannot start." / "Kamera tidak dapat dimulakan." (3, 4) with "Another app may be using it." / "Mungkin digunakan aplikasi lain." (6, 4); "Type the number" (3), "Back" / "Kembali" (1). Worst case 13 of 13 |
| S18 Consent, `consent` | First use of a camera or sensor: after the food or qibla roundel, and for prayer only after "Film this prayer". Door at rest. One sentence in the line zone (Lead, weight 600). One button 342 x 52 at y 748, Porcelain fill. Nothing is requested before this tap, and the tap handler itself opens the browser prompts (L24). A prompt left unanswered shows S25 | Food "Only the barcode number is sent, to Open Food Facts." / "Hanya nombor kod bar dihantar, kepada Open Food Facts." (10, 9); prayer "Video stays on this phone." / "Video kekal di telefon ini." (5); qibla "Location and compass stay on this phone." / "Lokasi dan kompas kekal di telefon ini." (7); buttons "Start camera" / "Mula kamera" (2), "Find qibla" / "Cari kiblat" (2). Worst case 12 of 12 |
| S19 Qibla question, `qibla-question` | Frame Q on the Ink stage, standard view, door at 24°, sensors stopped. Opening and leaving it counts as an opening (section 8) | `qibla.q.tried`: "Did you try to find it?" / "Sudah cuba mencarinya?" (6, 3), "Not yet" / "Belum" (2, 1), "I tried" / "Sudah cuba" (2), draft line. Total 16 of 24 |
| S20 Prayer ask, `prayer-ask` | Frame V. Ask pose on the Ink stage | `prayer.cannot`: "Ask in person." / "Tanya secara bersemuka." (3), "Your local imam or ustaz." / "Imam atau ustaz setempat." (5, 4), dock line "The app does not answer this." / "Aplikasi ini tidak menjawab hal ini." (6), chip "Mukhtasar Tuhfat al-Muhtaj · draft" (4), "Done" (1), draft line. Total 25 of 30 |
| S21 Qibla best estimate, `qibla-best` | Frame V. Proceed pose in the standard view, fired, with the Beyond plane, the spill and the backdrop change off (4.3) | `qibla.best-estimate`: "Pray" / "Solatlah" (1), "toward your best estimate." / "ke arah anggaran terbaik anda." (4, 5), chip "Irsyad Hukum 382 · draft" (4), "Done" (1), draft line. Total 16 of 30 |
| S22 Qibla ask, `qibla-ask` | Frame V. Ask pose on the Ink stage | `qibla.cannot`: "Ask someone" / "Tanya orang" (2), "here first." / "di sini dahulu." (2, 3), dock line "A sure informant outranks an estimate." / "Pemberitahu yang yakin mengatasi anggaran." (6, 5), chip "Irsyad Hukum 382 · draft" (4), "Done" (1), draft line. Total 21 of 30 |
| S24 Food lookup, `food-lookup` | Between the lock and the answer, at most 1500 ms. Leaves at 24° over the still. One line, so a slow network does not read as a hang | "Looking it up" / "Sedang menyemak" (3, 2). Total 3 of 4 |
| S25 Waiting for the browser, `waiting` | A permission prompt is pending or was ignored (the promise can stay pending forever, T D.1). Door at rest. One line and "Back" | "Answer the browser prompt" / "Jawab gesaan pelayar" (4, 3), "Back" (1). Total 5 of 6 |
| S26 Type the number, `food-type` | A numeric field in the line zone (`inputmode="numeric"`; 8, 12, 13 or 14 digits), focused in the tap that opened it. Leaves at 24°. A failed check digit shows the second line and keeps the field | "Type the barcode number" / "Taip nombor kod bar" (4), "That number is not valid." / "Nombor itu tidak sah." (5, 4), "Look up" / "Semak" (2, 1), "Back" (1). Total 12 of 12 |

Transitions that no screen owns: a tab hidden during S02, S10, S14, S24 or S25 emits `stopCamera`, `stopSensors` and an abort of the lookup, and returns to S01; during S11 it ends the session as a touch would (T D.3).

Shot harness (review build): the app reads `?shot=<slug>&t=<ms>`, builds the state from `src/shot/fixtures.ts`, draws poses with `poseAt(state, t)`, never calls `getUserMedia` (a procedural stand-in from `src/shot/standin.ts`, fixed at mean luminance 0.18 and recorded in `scripts/shots.config.json`, takes the place of the video) and sets `window.__shotReady = true` after `document.fonts.ready`. `scripts/shots.config.json` lists S01 to S26 at a settled `t`; the variants S06b `food-ask-pending`, S12b and S14b; the mid-fire frames F01 `food-stop`, F02 `prayer-result`, F03 `food-ask`; and the Malay stills `food-stop-ms` and `food-question-ms`: 34 shots. A layout pass renders all 26 states in Malay with `{item}` set to the longest phrase the fixtures hold and checks that every text node fits its box and line count. Motion is judged on strips and clips, not single frames: `--strip` renders 8 frames through `poseAt` into one contact sheet `cook/stills/rNN/strip-<slug>.png` for proceed, stop (t 0, 40, 60, 140, 220, 320, 420, 510), ask, look-to-lock and sealed; `--clip` renders `t` from 0 to 1000 in 16.7 ms steps and joins the frames with the installed ffmpeg.

Comparison shots for the visual loop, scored against R01 to R13 on the six criteria: S01, S02, S03, S04, S05, S06, S07, S08, S09, S12, S13, S14, S14b, S15. The others are rendered every round for layout and console errors.

## 6. The three checks

```ts
type Answer = 'hollow' | 'solid';   // ring | disc
type Reason = 'norecord' | 'nolookup' | 'incomplete' | 'pending';
type Decision = { type: 'question'; questionId: string }
              | { type: 'verdict'; entryId: string; preview: boolean; blockedEntryId?: string; reason?: Reason };
function decide(o: Observation, a: readonly Answer[], r: Ruleset, opts: { review: boolean }): Decision; // pure and total
```

`decide` reads the answers in order and ignores any answer after the row that produced a verdict, so it is defined for every sequence; the tests enumerate all sequences up to length 3. Before it asks a question it checks the question's `requires` list (L20). With `review: true` nothing is blocked and blocked entries come back with `preview: true`.

### 6.1 Food

Observation: the camera reads a barcode and nothing else. `classifyFood(lookup)` returns one fact, first match wins: (1) the lookup failed (abort, 502, non-JSON) gives `lookup_failed`; (2) not found or no product name gives `no_record` (reason `norecord`); (3) an ingredient that contains a whole word from `PORK_TERMS` gives `prohibited_listed(item)`, where an ingredient is one comma-separated entry of the ingredient text and `item` is that whole entry as the record prints it, not the matched word; (4) `states_tags` without `en:ingredients-completed` gives `no_record` (reason `incomplete`), because an empty list proves nothing (T B.3); (5) `labels_tags` with `en:halal` or a child gives `mark_recorded`; (6) an ingredient with gelatine, gelatin or gelatina and no word from `SOURCE_WORDS` in the same ingredient gives `unstated_source(item)`; (7) otherwise `nothing_flagged`.

Word lists live in `src/food/terms.ts`, hand-written, MIT. `PORK_TERMS`: pork, porcine, swine, lard, babi, lemak babi, khinzir. Each has one meaning. Ham and bacon are not in it: "chicken ham", "turkey ham" and "beef bacon" hold those words and no pork, and a match would put "Leave it." under a Quran chip on them (TR, BR). "pork ham" and "bacon (pork)" still match through the word pork. `SOURCE_WORDS`: bovine, beef, fish, halal, lembu, ikan, plus the pork terms. Fixtures in `src/food/classify.test.ts` that must not give `prohibited_listed`: "chicken ham", "turkey ham", "turkey bacon", "beef bacon", "graham flour", "ayam". Fixtures that must not give `unstated_source`: "beef gelatine", "gelatin (fish)". The list goes to the scholar (SQ8). That such products carry halal marks in Malaysia is TR's own knowledge and UNVERIFIED.

Gate (PROPOSAL): the same digits in two consecutive detector ticks (100 ms apart) inside 400 ms, with a valid check digit for an 8, 12, 13 or 14 digit code. `toGtin14` left-pads with zeros, and that one form is used for the doubt key, the digits index, the facts cache and the snapshot match, so a UPC-A typed with or without its leading zero is one product and one key (TR, BR). The lookup sends the 13 digit form, or the 8 digit form for a code that fits in it; how Open Food Facts normalises a 12 digit code is UNVERIFIED (U20). Lookup order: bundled snapshot, facts cache, `GET /api/food/<digits>` with a 1500 ms abort. `lookup_failed` is never cached, never sealed and never counted as a scan or a repeat, so a wifi timeout cannot become "Already answered." (BR).

| Row | Observation | Answers | Result with every entry signed | Today |
|---|---|---|---|---|
| F1 | `no_record` | none | verdict `food.cannot`, reason `norecord` or `incomplete` | reaches users |
| F2 | `lookup_failed` | none | verdict `food.cannot`, reason `nolookup`, not sealed | reaches users |
| F3 | `prohibited_listed` | none | question `food.q.listed` | asked |
| F4 | `prohibited_listed` | solid | verdict `food.listed-prohibited` (stop) | reaches users |
| F5 | `prohibited_listed` | hollow | question `food.q.doubt` | not asked: `food.cannot`, reason `pending` |
| F6 | `prohibited_listed` | hollow, solid | verdict `food.real-doubt` (stop) | **blocked**, not reachable |
| F7 | `prohibited_listed` | hollow, hollow | verdict `food.only-a-thought` (proceed) | **blocked**, not reachable |
| F8 | `mark_recorded` | none | question `food.q.logo` | not asked: `food.cannot`, reason `pending` |
| F9 | `mark_recorded` | solid | verdict `food.logo-seen` (proceed) | **blocked**, not reachable |
| F10 | `mark_recorded` | hollow | question `food.q.doubt` | not reachable |
| F11 | `mark_recorded` | hollow, solid | verdict `food.real-doubt` (stop) | **blocked**, not reachable |
| F12 | `mark_recorded` | hollow, hollow | verdict `food.only-a-thought` (proceed) | **blocked**, not reachable |
| F13 | `unstated_source` | none | question `food.q.doubt` | not asked: `food.cannot`, reason `pending` |
| F14 | `unstated_source` | solid | verdict `food.real-doubt` (stop) | **blocked**, not reachable |
| F15 | `unstated_source` | hollow | verdict `food.only-a-thought` (proceed) | **blocked**, not reachable |
| F16 | `nothing_flagged` | none | question `food.q.doubt` | not asked: `food.cannot`, reason `pending` |
| F17 | `nothing_flagged` | solid | verdict `food.real-doubt` (stop) | **blocked**, not reachable |
| F18 | `nothing_flagged` | hollow | verdict `food.only-a-thought` (proceed) | **blocked**, not reachable |

Why the Today column is so short: the earlier draft blocked the permissive half of the doubt branch and shipped the restrictive half, so every reachable food outcome was Stop or Ask, and a person who answered "Only a thought" or "I see it" was told to go and check (TR). Both halves are one unreviewed reading (F entry 10, scholar question 3), so both wait for SQ2 and SQ3, and no question is asked whose answers lead only to blocked entries.

### 6.2 Prayer

Observation: `{ check: 'prayer', filmed: boolean, intended: 2 | 3 | 4 | null, witness: 'confirmed' | 'unconfirmed' | 'none' }`. In the default build `filmed` is always false. Filmed build: MediaPipe pose landmarks (Lite model, CPU delegate on iOS, 12 inferences per second) to `classifyPosture` (thresholds of T A.7, PROPOSAL) to `reducePrayer` in the existing `src/prayer/counter.ts`.

Witness, matched to what `counter.ts` does: it has one counter, `prostrations`; a rak'ah completes on its second prostration; `certain` turns false for the rest of the prayer after 3000 ms without seeing the person; and any posture held 400 ms becomes the current posture, standing included. A gate read at the moment of the touch would almost never pass, because the person stands up and walks 2 to 3 m to the phone (BR). So `src/prayer/witness.ts` keeps a latch: `witnessOf` returns `confirmed` when at some sample `prostrations === 2 * intended`, `posture === 'sitting'` and `certain === true` all held, the framing check had passed, and no further prostration was entered before the session ended. `certain` is read at the latch, not at the touch. Tests: a full prayer, then `['standing', 1500]`, then `['unknown', 3500]` stays `confirmed`; a full prayer plus one more prostration is `unconfirmed` (so a correct sujud sahwi is `unconfirmed`, which shows nothing). No second counter is added in v1, and the README must not claim two independent counters. This gate is weaker than T A.8. That is acceptable only because the witness never changes a verdict and is never shown before one: after a verdict, the source view adds "The camera saw every rak'ah. The ruling does not rest on it." when the witness is `confirmed`, and nothing at all otherwise. A lower count is never displayed.

| Row | Observation | Answers | Result | Today |
|---|---|---|---|---|
| P1 | any (2 x 4 x 3 variants) | none | question `prayer.q.finished` | asked |
| P2 | any | hollow ("Still praying") | verdict `prayer.cannot` (ask) | reaches users |
| P3 | any | solid ("After salam") | question `prayer.q.sure` | asked |
| P4 | any | solid, hollow ("Not sure") | verdict `prayer.doubt-after-salam` (proceed) | reaches users |
| P5 | any | solid, solid ("Sure, or other") | verdict `prayer.cannot` (ask) | reaches users |

The old single question "A doubt about the count?" asked about the topic, not the person's state, so a person certain of a miss could reach "Do not repeat." and nothing established that the salam had been said (TR; the commentary excludes knowledge, "وخرج بالشك العلم", RAW TR and R). A filmed prayer never resolves by itself and never opens a question: it would let a device count stand in for the person's certainty (SQ1).

### 6.3 Qibla

Observation: `aligned` or `unsettled`. Phone flat, camera off. Bearing from `qiblaBearing`, heading from `headingFromOrientation`. Gate, all PROPOSALS built on T C.4: location obtained (`enableHighAccuracy: false`, 10 s timeout); on iOS `webkitCompassAccuracy` between 0 and 5, never larger than the alignment band, so the error the phone itself declares cannot be three times what the door shows (TR; whether iPhones report values that small indoors is UNVERIFIED, U19, and when they do not the person gets the question, not a wider gate); on Android a circular standard deviation of heading over the last second of at most 3, which measures steadiness and not accuracy, and the source view says the phone gives no accuracy figure; `posture === 'flat'` with beta and gamma inside 30; readings for at least 500 ms. Aligned: absolute difference at most 5 held for 800 ms, the hold breaks above 8. Unsettled: the gate fails for 12 s, or location or orientation is refused, or the position is outside Malaysia (latitude 0.5 to 7.5, longitude 99 to 120, PROPOSAL), because v1 ships no declination model. T C.4 found the correction ignorable in Malaysia (Kuala Lumpur 0.04 degrees, RAW T) and possibly large elsewhere.

| Row | Observation | Answers | Result | Today |
|---|---|---|---|---|
| Q1 | `aligned` | none | verdict `qibla.estimate` (proceed pose, `basis: 'app'`, unfired) | reaches users |
| Q2 | `unsettled` | none | question `qibla.q.tried` | asked |
| Q3 | `unsettled` | solid | verdict `qibla.best-estimate` (proceed) | reaches users |
| Q4 | `unsettled` | hollow | verdict `qibla.cannot` (ask) | reaches users |

Q1 is the one result with no answer from the person. It is allowed because it is not a ruling: it says what the phone estimates, cites the page that calls an app direction an estimate, carries the compass caveat every time and never fires a color (L4, L21).

27 rows. Each is one test case of `decide` in `src/ruleset/decide.test.ts`, run twice: `review: false` (the Today column) and `review: true` (the Result column with `preview: true` on blocked entries).

## 7. The ruleset

### 7.1 Schema (`src/ruleset/types.ts`)

```ts
export type Lang = 'en' | 'ms'; export type Check = 'food' | 'prayer' | 'qibla';
export type VerdictKind = 'proceed' | 'stop' | 'ask' | 'redo';            // redo is reserved; no v1 entry may use it
export type SourceLabel = 'RAW' | 'SUMMARY' | 'FILE' | 'UNVERIFIED';
export type Basis = 'published-ruling' | 'inference' | 'app';             // app: the app describing itself or its instrument, not a ruling
export interface Authored { text: string; author: string; approvedBy: string | null;   // null means draft
  translationSource?: { url: string; how: SourceLabel } }                 // required for Quran and hadith lines (L22)
export type L10n = Readonly<Record<Lang, Authored | null>>;               // null: that language has no approved-source line yet
export interface Evidence {
  short: string; shortMs?: string; label: string; url: string; grade?: string;        // short goes on the chip
  quote?: string; quoteLang?: 'ar' | 'ms' | 'en'; scope?: string;        // scope: what the source is about
  sourceSchool?: 'shafii' | 'hanafi' | 'maliki' | 'hanbali';             // shown in the source view when set
  how: SourceLabel; readIn: string; checked: string;                     // readIn: file or run that read it; checked: ISO date
}
export interface Maxim { ar: string | null; full: L10n; short: L10n; evidence: number;  // index into evidence
  maximBasis: 'source-states-it' | 'inference' }                         // inference: the pairing is this project's own (L5)
export interface Route { label: L10n; url: string | null; how: SourceLabel; checked: string }   // url null: a plain sentence
export interface Entry {
  id: string; check: Check | 'notice'; kind: VerdictKind; school: 'shafii' | null;
  key: L10n; rest: L10n | null; closing: L10n | null; maxim: Maxim | null;
  evidence: readonly Evidence[]; doNotAnswerWhen: readonly L10n[]; routes: readonly Route[];
  basis: Basis; basisNote: string; dependsOn: readonly ('PROPOSAL' | 'UNVERIFIED')[];
  review: { status: 'unreviewed' | 'signed'; reviewer: string | null; date: string | null };
}
export interface Question { id: string; check: Check; text: L10n; hollow: L10n; solid: L10n; requires: readonly string[] }
export interface Ruleset {
  version: string;                                                       // '2026.11.30-draft2'
  entries: readonly Entry[]; notices: readonly Entry[]; questions: readonly Question[];
  cannot: Readonly<Record<Check, string>>; reasons: Readonly<Record<Reason, L10n>>;
}
```

### 7.2 Entries

Today 10 entries ship. **7 reach a user, 3 are blocked** by L5. Two notices also reach users. Every entry has `review.status: 'unreviewed'` and every string has `approvedBy: null`, so every screen carries the word draft, the hollow token and, in the draft build, the draft line; the public build does not compile (G21). Authors: `ai:fiqh-research-agent` (F), `ai:concept-designer-B` (B), `ai:concept-designer-C` (C), `ai:spec-writer` (S), `ai:spec-reviser` (R). All Malay strings are by S or R unless a source is named.

**E1 `food.listed-prohibited`**, stop, school null, published-ruling. Reaches users.
- key "Leave it." / "Tinggalkan.", rest "Choose another." / "Pilih yang lain." (B). closing "It is listed on your pack." / "Ia tertulis pada bungkusan anda." (C). maxim null.
- evidence: Quran 2:173, https://quran.com/2/173 , RAW (S, F): "He has only forbidden you [to eat] carrion, blood, swine, and what is slaughtered in the name of any other than Allah." (The Clear Quran as displayed). The Malay quote is null until it is copied from a named published translation (N3).
- doNotAnswerWhen: the item is not on the pack in hand; the question is whether a named ingredient, E-number or brand is lawful (a certifier's fact). basisNote: the ruling is the verse; which words count as naming swine is the hand-written `PORK_TERMS` list (SQ8).

**E2 `food.real-doubt`**, stop, school null, **inference. Blocked.**
- key and rest as E1. maxim ar "دَعْ مَا يَرِيبُكَ إِلَى مَا لاَ يَرِيبُكَ" (RAW F), `maximBasis: 'source-states-it'`; full and short EN "Leave what makes you in doubt for what does not make you in doubt." (13 words, the first sentence as displayed on sunnah.com, RAW B, C, TR, R; the earlier 9-word shortening was written by S and is gone, L22); MS "Tinggallah apa yang menjadi keraguan kepadamu kepada yang tidak meragukan." (Mufti WP's rendering in Irsyad Hukum 441, RAW S, TR, R).
- evidence: (1) Jami` at-Tirmidhi 2518, https://sunnah.com/tirmidhi:2518 , grade "Sahih (Darussalam)", RAW (B, C, R). (2) Mufti WP Irsyad Hukum 441, https://muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/4272-irsyad-al-fatwa-siri-ke-441-produk-muslim-yang-tiada-status-halal , RAW (S, TR, R): "sekiranya ragu-ragu terhadap sebarang produk makanan Muslim yang tiada logo halal yang diiktiraf ... maka perlu ditinggalkan". Scope: products of Muslim small producers with no JAKIM logo. (3) Mufti WP Al-Kafi 2048, https://muftiwp.gov.my/ms/artikel/al-kafi-li-al-fatawi/6432-al-kafi-2048-hukum-makan-di-restoran-tiada-logo-halal , RAW (C, S, R): "Sekiranya terdapat keraguan berkenaan status halal makanan tersebut, maka perlu ditinggalkan". Scope: a restaurant with no halal logo.
- basisNote: Irsyad Hukum 441 states the permissive default first ("pengguna Muslim perlu berpegang pada prinsip yakini produk Muslim IKS halal sekiranya telah jelas produk tersebut bebas daripada unsur haram", RAW TR, R) and only then the instruction to leave a doubtful product. Showing the second half alone, for any packaged product, on a doubt a record raised, is this project's inference. doNotAnswerWhen: as E1.

**E3 `food.logo-seen`**, proceed, school null, **inference. Blocked.**
- key "Logo seen." / "Logo ada.", rest "The certifier vouches." / "Pensijil yang menjamin.", closing "This app has not checked the logo." / "Aplikasi ini tidak menyemak logo itu." (S).
- evidence: Al-Kafi 2048 (URL above), RAW (C, S, R): "dinasihatkan agar memilih restoran yang mempunyai logo halal yang diiktiraf oleh pihak berautoriti tempatan seperti ... (JAKIM) dan ... (JAIN)". Irsyad Hukum 441, RAW (S, TR, R): a JAKIM logo lets a Muslim buyer choose "tanpa syak dan ragu".
- basisNote: both sources speak of a logo recognised by JAKIM or JAIN. The app cannot tell a recognised logo from any other mark, so treating "I see it" as enough is this project's inference.

**E4 `food.only-a-thought`**, proceed, school null, **inference. Blocked.**
- key "Carry on." / "Teruskan.", rest "A whisper is not a doubt." / "Was-was bukan syak." (S). maxim ar "باب من لم ير الوساوس ونحوها من المشبهات" (RAW C, R), `maximBasis: 'inference'`; EN "Whoever does not consider dark suggestions" (chapter heading as displayed on sunnah.com, RAW C, R); MS null (the earlier Malay was written by S, L22).
- evidence: Sahih al-Bukhari 2056, chapter heading, https://sunnah.com/bukhari:2056 , RAW (C, R). Sahih al-Bukhari 2057, https://sunnah.com/bukhari:2057 , RAW (B, C).
- basisNote: the two-branch reading of F entry 10 is the fiqh research agent's own (scholar question 3 there).

**E5 `food.cannot`**, ask, school null, app. Reaches users. Named in `ruleset.cannot.food`.
- key "Not answered yet." / "Belum dijawab." (TR's wording). rest null: the rest line shows the reason from `ruleset.reasons`. closing "Product status is a certifier's call." / "Status produk ditentukan badan pensijilan." (C, reworded by S). The earlier "Check the pack. Or ask JAKIM." is gone: it told a person to perform a checking act and named an agency the app could not route to (TR).
- evidence: Al-Kafi 2048, RAW (C, S, R), the advice to choose JAKIM or JAIN certification. Tinta Mufti Bil. 64/2026 (URL under E7), RAW (F, C, TR, R), for why an answer waits for review. routes: "Halal Malaysia Portal", https://www.halal.gov.my/ , RAW (R, 2026-11-30: the page opens, is titled "Halal Malaysia Portal" and carries the words "Verify Halal Status"; the search itself was not used).

**E6 `prayer.doubt-after-salam`**, proceed, school shafii, published-ruling. Reaches users.
- key "Prayer is done." / "Solat sudah selesai.", rest "Do not repeat." / "Jangan ulang." (F). closing null. **maxim null.** The earlier line "Certainty is not removed by doubt." was the research agent's own pairing: the commentary gives hardship as the reason ("وإلا لعسر وشق"), and al-Suyuti puts under that maxim the hadith of building on the lower count ("فليطرح الشك وليبن على ما استيقن"), so a user who learned the line here and applied it mid-prayer would get the opposite of this verdict (RAW TR, R). The governing text in the source view is the Minhaj sentence itself. A scholar supplies any short form (SQ7).
- evidence: (1) Minhaj al-Talibin, the matn as printed on the page of (2): "ولو شك بعد السلام في ترك فرض لم يؤثر على المشهور". short "Minhaj al-Talibin". (2) Mukhtasar Tuhfat al-Muhtaj (Mustafa Sumayt), 1/235, https://shamela.ws/book/20/222 , RAW (F, C, TR, R): a modern abridged commentary, named as such on the row. It carries the limits below.
- doNotAnswerWhen: the person is certain, not doubtful, that something was missed; the doubt is about the intention or the opening takbir ("غير النية وتكبيرة الإحرام فيؤثر شكه فيهما"), including whether the intention was fard or nafl; the doubt is about the salam itself; the person returned to the prayer after the salam; a second person says the prayer was short; the doubt comes in every prayer (handover). All but the last two are on the same page (RAW TR, R).
- Sahih Muslim 571a and al-Suyuti p. 51 are not attached: both are about doubt during the prayer.

**E7 `prayer.cannot`**, ask, school null, app. Reaches users. Named in `ruleset.cannot.prayer`.
- key "Ask in person." / "Tanya secara bersemuka.", rest "Your local imam or ustaz." / "Imam atau ustaz setempat." (R, from TR's sentence). closing "The app does not answer this." / "Aplikasi ini tidak menjawab hal ini." (TR; the earlier "tidak menghukum hal ini" implied the app rules on other matters).
- evidence: the exclusions in Mukhtasar Tuhfat al-Muhtaj 1/235, RAW (F, C, TR, R). Tinta Mufti Bil. 64/2026, https://www.muftiwp.gov.my/ms/arkib/tinta-mufti/6494-tinta-mufti-bil-64-2026-autoriti-fatwa-keperluan-merujuk-mufti-dalam-era-artificial-intelligence-ai , RAW (F, C, TR, R). routes: "Published fatwas (Mufti WP)" / "Fatwa diterbitkan (Mufti WP)", https://efatwa.muftiwp.gov.my/ , RAW (TR, R: a searchable archive of 213 records with a login link and no question form, so it is labelled as an archive and not as a way to ask).
- Open: for a person certain of a miss right after the salam the source is time-sensitive (he builds on the prayer only "قبل طول الفصل", RAW TR, R), and "Ask in person" lets the gap grow (SQ13).

**E8 `qibla.estimate`**, proceed pose, school null, app. Never fires. Reaches users.
- key "About this way." / "Lebih kurang ke sini.", rest "A phone estimate." / "Anggaran telefon." (TR's wording). closing, shown on every verdict, "A phone compass can be off." / "Kompas telefon boleh tersasar." (C, shortened by S). maxim null.
- evidence: (1) Mufti WP Bayan Linnas 96, https://muftiwp.gov.my/ms/artikel/bayan-linnas/802-bayan-linnas-siri-ke-96-isu-kesalahan-penentuan-qiblat-dalam-solat , RAW (F, TR, R), quoting the JAKIM Director General: "Penggunaan aplikasi ini hanya boleh dikira sebagai arah anggaran dalam menentukan arah kiblat. Bagi penentuan arah kiblat yang lebih tepat, masyarakat Islam dinasihatkan supaya merujuk kepada pihak yang lebih berautoriti". short "Phone compass" / "Kompas telefon". (2) Quran 2:144, https://quran.com/2/144 , RAW (F, C, R), in the source view only: "wherever you are, turn your faces towards it." (The Clear Quran as displayed). Malay quote null: the rendering on the Bayan Linnas page has a typo and goes to SQ12.
- basisNote: the earlier "Face this way. Pray." under a Quran chip was an imperative religious instruction issued by a sensor, tagged published-ruling by the agent that wrote it, while its own evidence page calls an app direction an estimate (TR). The text now claims only that the phone's estimate points about this way. dependsOn: PROPOSAL (the 5 degree band and the accuracy gate, which are instrument settings and ground no ruling). The Shafi'i position on facing the Ka'ba itself is UNVERIFIED and is not relied on (SQ5). Source view sentence: "Compass and location, read on this phone. If you know better, follow what you know." (C).

**E9 `qibla.best-estimate`**, proceed, school null, published-ruling. Reaches users.
- key "Pray" / "Solatlah", rest "toward your best estimate." / "ke arah anggaran terbaik anda." (F). closing null. **maxim null.** The earlier maxim "الاجتهاد لا ينقض بالاجتهاد" is used on the cited page for a different point (an onlooker who is himself estimating may not turn a person who is praying) and in Bayan Linnas 96 it is the reasoning of the second Shafi'i view against the Minhaj's stronger one (RAW TR, R). Governing text in the source view: Irsyad Hukum 382 on a person far from the Ka'ba, "wajib menghadapnya dengan berpandukan petunjuk-petunjuk yang kukuh sekiranya tidak terdapat petunjuk yang pasti dan tepat" (citing al-Fiqh al-Manhaji 1/128, RAW R).
- evidence: Mufti WP Irsyad Hukum 382, https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/4070-irsyad-al-fatwa-siri-ke-382-tersalah-kiblat-ketika-solat , RAW (F, C, TR, R). Quran 2:286, https://quran.com/2/286 , RAW (F).
- doNotAnswerWhen: the person has not tried; the estimate rests on no sign at all; the question is about a prayer already prayed in a direction now known to be wrong (the schools differ, F entry 11).

**E10 `qibla.cannot`**, ask, school null, published-ruling. Reaches users. Named in `ruleset.cannot.qibla`.
- key "Ask someone" / "Tanya orang", rest "here first." / "di sini dahulu.", closing "A sure informant outranks an estimate." / "Pemberitahu yang yakin mengatasi anggaran." (C).
- evidence: Irsyad Hukum 382, RAW (C, TR, R): one told with certainty by a trustworthy informant follows that and leaves his own estimate, "[Lihat: Kasyaf al-Qanna' ; 1/312]". scope: a person already in prayer. `sourceSchool: 'hanbali'` (Kashshaf al-Qina' by al-Buhuti is listed under Hanbali fiqh on https://shamela.ws/book/21642 , RAW TR, R). Both are shown on the evidence row; whether the point carries to a Shafi'i reader before the prayer starts is part of SQ6.

**N1 `notice.sealed`** and **N2 `notice.handover`**, kind ask, app. Reach users. Their strings are on S07 and S16. They are full entries so L5, L10 and L11 apply to them (TR).
- N2 evidence: (1) Mufti WP Irsyad Hukum 158, https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/1038-irsyad-al-fatwa-ke-158-cara-mengubati-penyakit-was-was , RAW (F, R), quoting Ibn Hajar al-Haytami: "له دواء نافع وهو الإعراض عنها جملة كافية". The classical book itself was not opened. (2) IOCDF, Islam and OCD, https://iocdf.org/faith-ocd/living-with-ocd-religious-traditions/islam-and-ocd/ , RAW (C, TR, R). The one-hour marker is the DSM wording as quoted by Awad (RAW C). N1 evidence: Irsyad Hukum 158. routes: the IOCDF page (RAW) and the plain sentence "Ask your local imam or ustaz.".
- The earlier handover said "The ruling for it is to ignore the thought" with no source, and its Malay "Hukumnya ialah..." claimed the authority the app disclaims. It now reports what scholars advise and cites where (TR).

### 7.3 Questions, reasons and routes (same file, same authorship rule)

| Id | Text EN / MS (words) | Hollow ring | Solid disc | `requires` |
|---|---|---|---|---|
| `food.q.listed` | "Record lists {item}. On your pack?" (5) / "Rekod menyenaraikan {item}. Ada pada bungkusan anda?" (6) | "Not there" / "Tiada" | "I see it" / "Saya nampak" | E1 |
| `food.q.logo` | "Halal logo on your pack?" (5) / "Ada logo halal pada bungkusan?" (5) | "Not there" / "Tiada" | "I see it" / "Saya nampak" | E3 |
| `food.q.doubt` | "A real reason to doubt?" (5) / "Ada sebab sebenar untuk ragu?" (5) | "Only a thought" / "Hanya lintasan" | "A real reason" / "Ada sebab" | E2 and E4 |
| `prayer.q.finished` | "Salam said, then the doubt came?" (6) / "Sudah salam, kemudian datang syak?" (5) | "Still praying" / "Masih solat" | "After salam" / "Selepas salam" | none |
| `prayer.q.sure` | "Sure you missed something?" (4) / "Yakin ada yang tertinggal?" (4) | "Not sure" / "Tidak pasti" | "Sure, or other" / "Yakin, atau hal lain" | E6 |
| `qibla.q.tried` | "Did you try to find it?" (6) / "Sudah cuba mencarinya?" (3) | "Not yet" / "Belum" | "I tried" / "Sudah cuba" | E9 |

Hollow always means not there, not yet, or only in the mind. Solid always means something real in hand. `food.q.doubt` needs both of its entries because they are two halves of one reading. A person whose doubt is about the intention or the opening takbir must pick "Sure, or other"; whether two questions are enough to keep that case out of E6 is SQ7.

Reasons: the four strings on S06. The record's own claim ("Record lists {item}. Source not stated.") appears only in the source view after a verdict, never above a question. Routes: the clinician link (IOCDF, RAW C, TR, R); the fatwa archive (RAW TR, R); the halal portal (RAW R); the plain sentence "Ask your local imam or ustaz." / "Tanya imam atau ustaz setempat.", which is how a person reaches a scholar until a page that takes public questions is found (U16). The Mufti WP home page links a "Maklumbalas / Aduan" page (RAW R, link text only); what it accepts is UNVERIFIED and it is not linked.

Reviewer mode (D3): `?review=1` is honoured only in the review build and in dev (L19). It passes `opts.review = true` and shows blocked entries under the fixed reviewer line. Seals, counters and storage stay on. "Read the ruleset" lists all 10 entries and 2 notices, and opening one from that list shows it as a still preview with no firing and no vibration, so a reviewer can walk every entry without a seal in the way and without a rewarded verdict.

## 8. Guards against compulsive re-checking

Every number in this table is a **PROPOSAL awaiting a clinician**. The only sourced figure is the DSM wording "more than 1 hour per day" as quoted by Awad (RAW C), used in the handover text.

| Guard | Rule | Threshold (PROPOSAL) |
|---|---|---|
| Food doubt key | `'food:' + hash16([gtin14, factKind, item, ruleset.version].join(':'))`. Only the classified fact and the ruleset version go in, so an edit to an unrelated record field does not reopen the answer. `hash16` is a synchronous FNV-1a (two 32-bit passes) in `src/guard/hash.ts`: D6 fixes the key as a hash, and a synchronous one keeps `step` pure and works on a plain-HTTP dev page, which `crypto.subtle` does not (BR). It is not a security measure. `lookup_failed` has no key | Sealed until the fact or the version changes. Pruned after 30 days |
| Digits index | `gtin14` to key, for sealed keys and pending questions. Read on the first valid barcode read, before any leaf moves, together with the facts cache (S02), so the lock travel and its vibration never play for a sealed pack (TR) | |
| Prayer doubt key | Time window from the last prayer verdict or the end of a filmed session. Inside it the prayer check opens S07 with "Answered at <time>." and no camera starts. The key names neither the prayer nor the person, so the sealed text states only the time (TR) | 10 minutes |
| Qibla doubt key | Time window from the last qibla verdict; no location is stored. A direction cannot be shown from memory, so inside the window S14 allows one settle (the first `aligned`, or 12 s) and then shows the result in the sealed form: 150 ms dissolve, no camera travel, no vibration. If the kind of result differs from the earlier one, the new verdict is shown in the sealed form with its own time and without the words "Nothing has changed". Every opening counts, an abandoned S19 included | 20 minutes |
| Repeat count | A repeat is the opening of a sealed doubt, or any further verdict on the prayer or qibla check in the same local day, window or not. Asking at minute 11 is still a repeat (TR) | Handover at 3 repeats of one check in a local day, or repeats on 5 of the last 7 days |
| After a handover | Every further verdict of that check is shown in the sealed form: no travel, no firing, no vibration | 7 days |
| Prayer pattern | Every answered prayer question and every filmed session counts, answered or not | Handover after the 3rd in a local day |
| Stop pattern | Stop verdicts on distinct food keys in a local day. Avoidance is a named harm (L 3.1) | Handover at 5 (for C5) |
| Distinct food scans | Count of distinct food keys locked. A quiet cap, not a handover: past it verdicts render in the sealed form. Ten packs is an ordinary shop (TR) | 10 inside 30 minutes, or 30 in a local day |
| Abandoned question | Closing S03 stores the pending question for that key. A rescan returns to the same question with no leaf motion. Closing S12 or S19 counts as an opening | 3 abandons of one key in a day count as one repeat |
| Handover frequency | S16 is shown once, in place of the sealed screen or after "Done" | Not again for 7 days |
| Storage unavailable | When `localStorage` cannot be read or written (a private window), every verdict renders in the sealed form and no screen says "Already answered". The guards fail quiet, not open | |
| Verdict idle | Rest and dock lines go to 80%, then the app returns to S01 | 8 s, 30 s |
| No reward | L13. A sealed repeat is S07: one dissolve, no travel, no vibration, no sound | 150 ms |
| No pull-backs | No streaks, points, history list or notifications. A maxim's short form appears on the first verdict under that maxim and on S07 | once per maxim |

Storage is `localStorage` on the device only: `tawfiq.sealed.v1`, `tawfiq.index.v1`, `tawfiq.repeat.v1`, `tawfiq.scans.v1`, `tawfiq.maxims.v1`, `tawfiq.handover.v1`, `tawfiq.pending.v1`, `tawfiq.food.v1` (classified facts cache, 200 entries), `tawfiq.consent.v1`, `tawfiq.lang.v1`, `tawfiq.sound.v1`. No frames, no location, no free text. Residual routes a guard does not close, sent to the clinician in C1: a person can edit the product's ingredients on Open Food Facts and so change the key; the seals are per device.

Acceptance criteria in EARS form (first content of the Kiro spec if N7 says so):
- WHEN a check is opened for a doubt key that has a verdict inside its seal THE SYSTEM SHALL show the sealed state and SHALL NOT play the verdict motion, a sound or a vibration, at any point from the first read to the sealed screen.
- WHEN the repeat counter for one check reaches 3 in a local day THE SYSTEM SHALL show the handover notice once, SHALL NOT show it again for 7 days, and SHALL show every verdict of that check in the sealed form during those 7 days.
- WHEN an observation has no answer from the person THE SYSTEM SHALL NOT return a stop verdict.
- WHEN a product lookup fails THE SYSTEM SHALL NOT seal, cache or count the result.

## 9. Architecture

### 9.1 Layout by feature

```
src/contract/   types shared by every leaf (Observation, Answer, Decision, AppState, Event, Effect, ScreenModel, DoorPose) and stage.ts (pixel targets)
src/ruleset/    types.ts  ruleset.ts  decide.ts  validate.ts  + tests (laws, decide, block)
src/guard/      key.ts  hash.ts  index.ts  seal.ts  pattern.ts  storage.ts
src/food/       barcode.ts  terms.ts  classify.ts  normalize.ts  lookup.ts  detector.ts
src/prayer/     counter.ts (exists)  posture.ts  framing.ts  witness.ts  pose.ts
src/qibla/      bearing.ts  heading.ts (exist)  gate.ts  sensors.ts
src/camera/     stream.ts  wake.ts                    src/feedback/   haptics.ts  sound.ts
src/door/       geometry.ts  materials.ts  rig.ts  spring.ts  poses.ts  layout.ts  Door.tsx  Stage.tsx
src/i18n/       strings.ts  lang.ts  budget.ts  speak.ts
src/screens/    model.ts  Screen.tsx  parts/*.tsx  styles.css  laws.test.ts  budget.test.ts
src/app/        machine.ts  store.ts  effects.ts  boundaries.test.ts   (plus src/App.tsx, src/main.tsx)
src/shot/       shot.ts (exists)  fixtures.ts  standin.ts  perf.ts
worker/         index.ts  index.test.ts  tsconfig.json     public/  _headers (written at build)
data/off-snapshot/  products.json  LICENSE-ODbL.md  ATTRIBUTION.md  README.md
scripts/        shots.mjs  shots.config.json  frametime.mjs  value-check.mjs  live-net.mjs  size.mjs  headers.mjs  copy-assets.mjs  snapshot.mjs
```

### 9.2 Modules

| Module | Public functions | Pure |
|---|---|---|
| `ruleset/decide` | `decide(o, a, ruleset, opts)`, `isBlocked(entry)`, `canAsk(question, ruleset, opts)`, `cannotEntry(ruleset, check)` | yes |
| `ruleset/validate` | `validateRuleset(ruleset): string[]` (L5 to L7, L9 to L11, L20, L22, L23) | yes |
| `guard/key`, `guard/hash` | `foodKey(gtin14, fact, version)`, `windowKey(check)`; `hash16(text)` | yes |
| `guard/index` | `lookupDigits(store, gtin14): { sealedKey?, pendingQuestion? }` | yes |
| `guard/seal` | `checkSeal(store, key, now, windows)`, `seal(store, key, verdict, now)`, `prune(store, now)` | yes, clock passed in |
| `guard/pattern` | `recordRepeat(store, check, now)`, `recordScan(store, key, now)`, `recordStop(store, key, now)`, `recordOpening(store, check, now)`, `shouldHandover(store, now)`, `quiet(store, check, now)` | yes |
| `guard/storage` | `loadStore()`, `saveStore(store)`; both report `available: false` when storage throws | no |
| `food/barcode`, `food/classify`, `food/normalize` | `checkDigitOk(digits)`, `toGtin14(digits)`, `reduceGate(state, read, now)`; `classifyFood(lookup): FoodObservation`; `normalizeOff(json): FoodRecord \| null` (v3 and v2 shapes, shared with the Worker) | yes |
| `food/lookup` | `lookup(gtin14, signal): { status: 'found' \| 'missing' \| 'failed', record? }`: snapshot (a dynamic `import()` of a JS chunk), cache, then the Worker | no |
| `food/detector` | `createDetector()`: native `BarcodeDetector` when it lists `ean_13`, otherwise a dynamic import of the ponyfill with `locateFile` pointed at the self-hosted WASM. If the native `detect()` rejects or `getSupportedFormats()` resolves empty, it switches once to the ponyfill for the rest of the session and reports the active path in perf mode (BR) | no |
| `prayer/posture`, `prayer/framing`, `prayer/witness` | `classifyPosture(landmarks, calibration): PostureSample`; `reduceFraming(state, landmarks, luma, now)`; `reduceWitness(latch, prayerState, intended)`, `witnessOf(latch, framingPassed)` | yes |
| `prayer/pose` | `loadPose(onProgress)`, `detect(video, now)` | no |
| `qibla/gate` | `reduceQibla(state, reading, now): { state, observation \| null, deltaDeg }` | yes |
| `qibla/sensors` | `startSensors(onReading)`: its first statement is `requestPermission()` when the function exists, and geolocation is requested only after that resolves; `stopSensors()` | no |
| `camera/stream`, `camera/wake` | `startCamera(facing)`, `stopCamera()`, typed errors by name; `holdWake()`, `releaseWake()` | no |
| `door/geometry` | `buildFrame()`, `buildLeaf()`, `buildToken(hollow)`, `buildBolt()`, `buildSteps(n)`, `buildGrain()` and the rest of 4.1 | yes |
| `door/spring`, `door/layout` | `stepSpring(state, target, response, zeta, dt)`; `projectBounds(camera, rect)` (three math only) | yes |
| `door/poses` | `PHASES` (the one table of phase start offsets) and `poseAt(doorState, tMs): DoorPose`, which integrates `stepSpring` from the previous end pose. A test checks it against the live integrator at t = 100, 220, 400 and at settle | yes |
| `door/Door`, `door/Stage` | React components; `invalidate()` until the spring settles and on `webglcontextrestored` | no |
| `i18n/lang` | `detectLang(navigatorLanguage, stored)` (Malay when the tag starts with `ms`) | yes |
| `i18n/budget` | `BUDGET`, `countWords(model)` | yes |
| `i18n/speak` | `canSpeak(lang)` (true only for a voice with `localService === true`), `speak(texts, lang)` | no |
| `screens/model` | `describeScreen(appState, lang, ruleset): ScreenModel` (every visible string, the chip, the draft mark and line) | yes |
| `app/machine` | `step(state, event, ctx): { state, effects }` | yes, clock and store in `ctx` |
| `app/effects` | `runEffect(effect)`; a no-op for a feedback module that was cut | no |
| `shot/fixtures` | `stateForSlug(slug): AppState` | yes |
| `feedback/haptics`, `feedback/sound` | `vibrate(pattern)`: Android only, guarded by `'vibrate' in navigator`. It relies on sticky activation from the tap that opened the check, so it may be called from a detector tick, a lookup result or a sensor callback (BR; MDN wording FILE 3D section 7). Patterns: lock 8, proceed 18, stop [30, 40, 30], ask [12, 60, 24]. `cue(kind)`: three synthesized cues, off by default, toggle in the source view footer, first thing to cut | no |
| `worker/index` | `fetch(request, env, ctx)` | no |

### 9.3 Data flow

Camera frame (stays in the page) to `detector` to `reduceGate`. On the first valid read the machine calls `lookupDigits`: a sealed key with an unchanged cached fact gives the sealed state at once. Otherwise the lock, then `lookup` (digits only) to `normalizeOff` to `classifyFood` to an `Observation`, then `checkSeal` with the doubt key. If it is not sealed, `decide(o, [])` gives a question or a verdict; each release on the ring or disc appends an `Answer` and calls `decide` again. A verdict emits `stopCamera`, `seal` and `vibrate`. `describeScreen` turns the state into a `ScreenModel` for the DOM and `poseAt` turns it into a `DoorPose` for the canvas. Prayer and qibla follow the same path from their own reducers. Sensing modules never see the ruleset.

Effects and gestures (L24): `step` is called inside the DOM `click` handler and `runEffect` is called on its result in the same call stack, before any `await` and before React re-renders, for `startSensors`, `startCamera`, `speak`, `focusInput` and `vibrate`. If `runEffect` ran from a React effect or after an `await`, `DeviceOrientationEvent.requestPermission()` would reject with `NotAllowedError` (T C.3), section 6.3 would read that as a refusal, and every iPhone qibla attempt would land on S19 with no prompt shown. No laptop gate can see this, so a machine test uses a fake `runEffect` and asserts it is invoked synchronously, and U12 checks it on a phone. Handlers bind to `click` (R3F `onClick`), not `pointerup`; whether iOS counts a touch `pointerup` as a gesture is UNVERIFIED.

### 9.4 Pinned dependencies (verified versions only)

BR checked every row against the installed packages and the registry in its run and found no peer conflict: fiber 9.8.2 needs react `>=19 <19.4`, vite-plugin-pwa 2.0.0 needs vite `^8`, wrangler 4.169.1 needs workers-types `^5.20261127.1` (FILE BR).

| Package | Version | Verified in | Status |
|---|---|---|---|
| `react`, `react-dom` | 19.3.1 | 3D section 1, T G, BR | installed. Exact pin |
| `three` | 0.187.0 | 3D section 1, BR | installed. Exact pin: the `uFire` patch depends on it |
| `@react-three/fiber` | 9.8.2 | 3D section 1, BR | installed |
| `@react-three/drei` | 10.7.9 | 3D section 1 | installed, **to remove** (section 2) |
| `vite` 8.4.0, `@vitejs/plugin-react` 6.3.0, `typescript` 7.0.2 | | T G, BR | installed |
| `vitest` 5.1.2, `playwright-core` 1.65.1 | | `cook/ROUNDS.md`, run by S | installed |
| `@types/react` 19.3.3, `@types/react-dom` 19.3.0, `@types/three` 0.187.0 | | T G | installed with `^`, pin exact |
| `barcode-detector` (with `zxing-wasm` 3.1.8) | 3.2.5 | T B.2, BR | to add, needs Naim's yes |
| `@mediapipe/tasks-vision` | 1.2.3 | T A.1 | to add with the filmed build, needs a yes. Model file `pose_landmarker_lite.task`, 5,777,746 bytes, is a second download |
| `vite-plugin-pwa` | 2.0.0 | T D.5, BR | to add, needs a yes |
| `wrangler` 4.169.1, `@cloudflare/workers-types` 5.20261129.1 | | T G, BR | to add, needs a yes |
| `@fontsource-variable/plus-jakarta-sans`, `@fontsource-variable/noto-naskh-arabic` | 5.3.0 | B section 14, BR | to add, needs a yes before visual round 1 (3.2) |

Nothing else is added. The visual loop (door, screens, shots, tests) needs none of the packages marked "to add" except the fonts.

### 9.5 Offline cache

Precache (service worker from `vite-plugin-pwa`, which by default takes only css, js and html, T D.5): `globPatterns` for js, css, html, woff2 and the one file `zxing/3.1.8/zxing_reader.wasm` (946,307 bytes raw, 322,168 brotli, T B.2), on Android as well as iOS; `globIgnores` for `/mediapipe/` and `/models/`. The snapshot ships as a precached JS chunk, because L18 allows no second `fetch`. Runtime `CacheFirst` with their own cache names: `/mediapipe/1.2.3/` and `/models/` (about 9.2 MB on first prayer use if the host compresses the WASM, about 20.9 MB raw worst case; which one applies is UNVERIFIED, U21). Never cached by the service worker: `/api/`. The facts cache in `localStorage` covers repeat lookups.

### 9.6 Worker

The research shows the proxy is needed for two reasons: Open Food Facts requires a `User-Agent` of the form `AppName/Version (ContactEmail)` (T B.3), which a page cannot be relied on to send, and a direct call would break `connect-src 'self'`, the one privacy guarantee a judge can check in a header.

```jsonc
// wrangler.jsonc
{ "name": "tawfiq", "main": "./worker/index.ts", "compatibility_date": "2026-11-30",
  "assets": { "directory": "./dist", "not_found_handling": "single-page-application", "binding": "ASSETS", "run_worker_first": ["/api/*"] } }
```

`GET /api/food/:digits`: reject anything that is not 8, 12, 13 or 14 digits with a valid check digit (400). Look in the Cache API. Otherwise fetch `https://world.openfoodfacts.org/api/v3/product/<digits>?fields=code,product_name,brands,ingredients_text,ingredients_text_en,labels_tags,states_tags` with the User-Agent, pass the body through `normalizeOff`, answer `{ found, record? }` with `Cache-Control: public, max-age=86400`, and store it with `ctx.waitUntil(cache.put(...))`, so a client that aborts at 1500 ms still warms the cache for its next scan. A non-JSON or failed upstream answers 502 with `Cache-Control: no-store`. No AI binding, no logging of bodies, no other route. `worker/index.test.ts` calls the exported `fetch` with a stubbed global `fetch` and `caches`: bad digits 400, bad check digit 400, upstream HTML 502 with no long cache header, the found and not-found shapes, User-Agent present, no other route (G22). The custom domain route is added only at deploy time, which needs Naim's yes.

Headers: the two values live in one module, `scripts/headers.mjs`. It writes `public/_headers` at build and is imported by `vite.config.ts` as `preview.headers`, because `_headers` is a Cloudflare static-assets feature that Vite's preview server does not read (BR). So every gate that loads the app loads it under the policy, before any deploy. For `/*`: `Content-Security-Policy: default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: mediastream:; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; font-src 'self'; frame-ancestors 'none'` and `Permissions-Policy: camera=(self), geolocation=(self), accelerometer=(self), gyroscope=(self), magnetometer=(self)` (T F.1). The exact `script-src` and `style-src` values are UNVERIFIED until G11 and G12b load under them (U8). The policy does not govern the browser's speech service, which is why `canSpeak` accepts local voices only.

Licensing: code MIT (`package.json` already says so; add a `LICENSE` file). `data/off-snapshot/` is a derivative of the Open Food Facts database and carries the ODbL 1.0 text, a credit with a link, and a README stating the count of records and that a person compared each with the pack. It ships as `[]` until Naim approves the fetch. The source view credits Open Food Facts on every food verdict. Nothing is copied from the taxonomy file.

### 9.7 Getting the build onto a phone

Camera, orientation and geolocation need a secure context, and `http://192.168.x.x:5173` is not one (T D.4). Without a route no gate that names a phone can run (BR). Each route needs Naim's yes (N11).
- Android: `adb reverse tcp:5173 tcp:5173` (or 4173 for the preview), then open `http://localhost:5173` on the phone over USB. localhost is a secure context and adb is already installed on this machine (seen by BR and R). That Chrome on the phone then reaches the laptop's port is SUMMARY (BR, developer.chrome.com remote-debugging page).
- iPhone: Vite `server.https` with a self-signed certificate made by the installed openssl, opened over the LAN, or a preview deploy. Whether iOS Safari allows the camera and a service worker on a self-signed certificate is UNVERIFIED (U22). A preview deploy needs the deploy permission the brief withholds.

## 10. Acceptance gates

Scripts to add to `package.json`. `test` becomes `vitest run --mode review`, so the approval test of G21 fails only where it should, in the public build. The build flags are Vite modes (`.env.draft` sets `VITE_DRAFT=1`; `.env.review` sets `VITE_DRAFT=1` and `VITE_REVIEW=1`), so no cross-platform env package is needed. `typecheck` stays `tsc --noEmit && echo typecheck ok` and the root `tsconfig.json` drops `worker` from `include`; leaf A13 adds the Worker leg (`tsc --noEmit -p worker/tsconfig.json`) in the same step that installs wrangler and workers-types, so the visual loop never needs that download. `build` is `pnpm typecheck && vitest run src/ruleset/approval.test.ts && node scripts/headers.mjs && node scripts/copy-assets.mjs && vite build && echo build ok`; `build:draft` and `build:review` are the same with `--mode draft` or `--mode review` on both vitest and vite. `size` is `node scripts/size.mjs`. Vitest's `include` gains `worker/**/*.test.ts`. Vitest prints ` Test Files  N passed (N)` on success (seen by S). Gates that load the app run against `pnpm build:review && pnpm preview` on port 4173, under the header policy, never against `pnpm dev`.

| # | Outcome | Command | Success marker |
|---|---|---|---|
| G01 | All unit tests pass | `pnpm test` | `Test Files  N passed (N)`, no `failed`, exit 0 |
| G02 | Types are clean | `pnpm typecheck` | `typecheck ok` |
| G03 | The review build succeeds and its headers file carries the policy | `pnpm build:review`, then `node scripts/headers.mjs --check dist/_headers` | `build ok`, then `headers ok: connect-src 'self'` |
| G04 | Laws: L1 to L7, L9, L10, L20, L22, L23 on the ruleset; L8, L11, L12, L15, L21 on screen models; L18, L19 on boundaries (L13, L14, L16, L24 are in G08, L17 in G07) | `pnpm vitest run src/ruleset/laws.test.ts src/screens/laws.test.ts src/app/boundaries.test.ts` | `Test Files  3 passed (3)` |
| G05 | All 27 decision rows match, with and without review, the prayer rows hold for all 24 observation variants (the witness changes nothing), and every sequence up to length 3 returns a decision | `pnpm vitest run src/ruleset/decide.test.ts` | `decide rows ok: 27 x 2` |
| G06 | Block rule and counts | `pnpm vitest run src/ruleset/block.test.ts` | `ruleset: 10 entries, 7 reach users, 3 blocked, 2 notices` |
| G07 | Word budgets, both languages, no em dash. The test enumerates every entry x {first time, later, preview} on frame V, every question on frame Q, every reason on S06, S07 for every entry, and the fixed screens | `pnpm vitest run src/screens/budget.test.ts` | `words ok: <n> models x 2 languages, worst <state> <count>/<budget>` |
| G08 | Guards: sealed inside the window; the digits index checked before the lock; a second verdict at minute 11 counted as a repeat; sealed form for 7 days after a handover; one settle in a qibla window; the Stop pattern; the quiet cap; `lookup_failed` never sealed; storage unavailable; Home then Prayer reaches S12 with zero `startCamera` effects on a fresh store; gesture effects run synchronously | `pnpm vitest run src/guard src/app/machine.test.ts` | all files passed |
| G09 | The witness latch matches `counter.ts` | `pnpm vitest run src/prayer/witness.test.ts src/prayer/posture.test.ts src/prayer/framing.test.ts` | `Test Files  3 passed (3)` |
| G10 | Bundle budgets (PROPOSAL): initial JS plus CSS at most 450 KB gzip; precache total at most 1,500 KB in brotli bytes as computed by `scripts/size.mjs`; the ZXing WASM is in `dist`; no chunk from `@mediapipe` or `barcode-detector` in the initial graph | `pnpm build:review && pnpm size` | `size ok: initial <n> KB, precache <n> KB` |
| G11 | All 34 shots render with zero console errors, zero page errors and zero policy violations; the chosen font is loaded; every text node fits its box and line count in both languages | `pnpm shots --base http://localhost:4173 --out cook/stills/rNN` | `shots rendered: 34, clean`, `fonts ok`, `text fit ok: 26 states x 2 languages`, `csp violations: 0` |
| G12 | No request leaves the origin in any shot | same run (`shots.mjs` listens to `request`) | `cross-origin requests: 0` |
| G12b | No request leaves the origin with the real camera path loaded. `scripts/live-net.mjs` opens `/?live=food-look` (and `/?live=prayer-framing` in the filmed build) with the real `startCamera`, Chrome's fake camera device and `--use-file-for-fake-video-capture` on a generated barcode clip, and waits for the detector to load. On the Windows laptop this runs the ponyfill path an iPhone uses (T B.1) | `node scripts/live-net.mjs` | `live cross-origin requests: 0, detector=ponyfill decoded=<digits>` |
| G13 | The canvas draws nothing at rest | `node scripts/frametime.mjs --idle home` | `idle renders=0 over 5000ms` |
| G14 | Frame time and startup on the target phones. `src/shot/perf.ts` draws a result line on screen and exposes `window.__perf`; the line is read off the phone and pasted into `cook/ROUNDS.md` per device. Rows, on the Android phone and on the iPhone: `food-proceed` (first run after load reported apart from runs 2 to 5), `food-look` with the real detector for 5 s plus `decode_ms p95`, `qibla-find` for 5 s with a synthetic heading sweep, and in the filmed build `prayer-framing` with live pose plus `infer_ms p95`. Budgets: p95 16.7 ms and max 33 ms for resolves; durations stay correct at 30 fps (iOS Low Power Mode). Also `startup: geometry=<ms> env=<ms> compile=<ms> first_frame=<ms>` and `open_to_question_ms` for a snapshot product against the brief's 5 seconds. The laptop run (`node scripts/frametime.mjs --state food-proceed`) is a smoke check with no budget: headless Chrome there renders on SwiftShader | `/?perf=<state>` opened on each phone through section 9.7 | `frametime <state> <device> p95=<n> max=<n> frames=<n>` for every row, within budget |
| G15 | No shader program is created at the first verdict or at a DPR step, and tone mapping is Neutral | `node scripts/frametime.mjs --state food-proceed` | `programs before=<n> after=<n> ok` and `toneMapping=Neutral ok` |
| G16 | The projection of the 4.1 geometry through the 4.3 cameras matches `src/contract/stage.ts` within 6 px, and: the plinth top band is at least 16 px, each roundel at least 44 px, the S01 labels clear the plinth front, the dial view stays inside the canvas at every yaw, and in S03 the shade on the right leaf beside the jamb is at least 10 px wide on every tier (shadow map on High, baked shade below) | `pnpm vitest run src/door/layout.test.ts` | file passed |
| G17 | Scene value of the verdict stills (4.3): doorway rect of the proceed stills (S13, and S04, whose doorway shows the lit corridor since cook round 56) at least 2.5 x the held still and 4 x the stop still; plinth-top band in S13 and S15 at least 3 x rest; stop stage mean at most 0.6 x every other verdict | `node scripts/value-check.mjs cook/stills/rNN` | `value ok: doorway proceed/held=<n> proceed/stop=<n> spill=<n> stop<=0.6` |
| G18 | Verdict stills told apart without color: `value-check.mjs` on achromatopsia renders keeps the G17 order; a binary mask of the door per still differs pairwise by more than 0.1 between the verdicts a user can see (S05 stop, S06 ask, S13 proceed; S04 is the reviewer-only preview and is checked for value order only; changed 2 Dec 2026, cook round 3, when its open doorway showed the camera still, and kept since cook round 56, where it shows the lit corridor); the band 0 to 23 px under the bolts is at least 25% darker than the leaf 40 px above it on every tier; the glyph inlays and the washer hole are at least 3:1 against the face around them; the sealed door face is at most 55% of the first-verdict luminance for stop, proceed and ask | `pnpm shots --out cook/stills/rNN-cvd --only S04,S05,S06,S07,S13 --cvd achromatopsia`, then `node scripts/value-check.mjs --cvd cook/stills/rNN-cvd` | `cvd ok: value order kept, silhouettes differ` |
| G19 | Five people name each pose from a silent 1 s clip, text hidden (manual) | `pnpm shots --clip food-stop,prayer-result,food-ask --text off` | `clips written: 3`; proceed 5 of 5, stop 5 of 5, ask at least 4 of 5, written in `cook/ROUNDS.md` |
| G20 | Visual bar: each of the six criteria at 9.9 on the fourteen comparison shots, scored by an independent judge against R01 to R13, with no item from the ban list. Motion is scored on the strips and clips only (`pnpm shots --strip`), and the reference side of that criterion is UNVERIFIED until someone watches R05, R06 and R07 on a device (INDEX: every motion note there is inferred from stills). On the fallback font the typography criterion is recorded as not claimable | the cook loop | scores written in `cook/ROUNDS.md` |
| G21 | No unapproved string reaches the public. `approval.test.ts` fails in the default mode while any user-reaching entry, question or notice has `approvedBy: null`, and in draft and review modes asserts the draft line on every verdict, question and handover model | `pnpm build`; `pnpm build:draft` | `approval: <n> strings unapproved` and a failed build today; `build ok` for the draft build |
| G22 | The Worker validates, normalises and never caches a failure | `pnpm vitest run worker` | `Test Files  1 passed (1)` |

## 11. Build order

Before round 1: the font decision (N2). Leaf A0 comes first and is then frozen. All other leaves own disjoint globs and may run in parallel once their dependencies exist. No leaf's gate needs a file from a leaf that depends on it (the earlier table had three such cycles through test files, BR).

| Leaf | Owns | Depends on |
|---|---|---|
| A0 contract | `src/contract/**` | nothing |
| A1 infra | `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `vite.config.ts`, `.env.draft`, `.env.review`, `index.html`, `wrangler.jsonc`, `public/**`, `scripts/size.mjs`, `scripts/headers.mjs`, `scripts/copy-assets.mjs`, `LICENSE` | nothing |
| A2 ruleset | `src/ruleset/**` (laws that need only `decide` and `validateRuleset`) | A0 |
| A3 guard | `src/guard/**` | A0 |
| A4 food | `src/food/**`, `data/off-snapshot/**`, `scripts/snapshot.mjs` | A0 |
| A5 prayer | `src/prayer/**`. Also rewrites the header of `counter.ts` so it says only what is counted and when `certain` turns false, with no reference to a ruling, and renames its test to "marks the count uncertain after losing the person mid prayer": today the file states an uncited fiqh claim that contradicts E6 (BR) | A0 |
| A6 qibla | `src/qibla/**` | A0 |
| A7 camera | `src/camera/**` | A0 |
| A8 door | `src/door/**` | A0 |
| A9 i18n | `src/i18n/**` | A0 |
| A10 screens | `src/screens/**` (the ScreenModel laws and the budget test live here) | A0, A2, A9, A12a |
| A11 app | `src/app/**`, `src/App.tsx`, `src/main.tsx` | A2 to A10, A12a, A14 |
| A12a shot state | `src/shot/**` | A0 |
| A12b shot scripts | `scripts/shots.mjs`, `scripts/shots.config.json`, `scripts/frametime.mjs`, `scripts/value-check.mjs`, `scripts/live-net.mjs` | A11 |
| A13 worker | `worker/**` | A4 for `normalize.ts` and `barcode.ts` (imported, not edited); hands A1 the Worker typecheck leg |
| A14 feedback | `src/feedback/**` | A0 |
| A15 docs | `README.md`, `docs/**` except this file | everything |

Order for the visual loop: A0; then A1 to A9, A12a and A14 in parallel; then A10; then A11; then A12b. That set renders all 34 shots with no download except the fonts. A13 follows with its packages. Cut order if time runs out: A14, the filmed prayer path (already off by default), the Malay stills, the snapshot.

## 12. Open items

### 12.1 Decisions only Naim can make

| # | Decision |
|---|---|
| N1 | Confirm the three departures from the brief: food as stage hero, the madhhab switch cut, the hosted fallback cut |
| N2 | Yes or no on each download: the fonts first, before visual round 1; then the other packages in 9.4, the pose model file, the snapshot fetch |
| N3 | Name the human who approves each string, in English and in Malay. Owner: Naim. Needed before any deploy to tawfiq.io, which G21 enforces; for the event, a named reviewer by 12 December 2026 (PROPOSAL, one week before). Until then only the draft and review builds exist. The Quran lines need a published Malay translation |
| N4 | The contact address for the Open Food Facts User-Agent, and the API usage form they ask for (T B.3) |
| N5 | Ask the organisers whether code written before 19 December is allowed. Decide what the submitted repo contains and the event-day slice (`cook/` is already in `.gitignore`) |
| N6 | Track 2 or Track 3, now that the learning element is one maxim line shown once and no maxim line reaches a user today: those of E6 and E9 are null until a scholar supplies them (SQ7) and that of E2 is blocked |
| N7 | Whether the EARS criteria are written in Kiro. Say plainly that Nebius is unused |
| N8 | The pitch, given what the draft build shows today (section 2): the demo packs (one whose record lists a pork term is needed to show Stop), the default language, and what the pitch says when most packs, and any pack a judge hands over, answer "Not answered yet." Whether the review build is shown on stage, labelled as such |
| N9 | Confirm that the filmed prayer path stays off until a clinician answers C3 |
| N10 | Push, deploy and DNS each need a yes |
| N11 | A yes on the phone routes of 9.7: `adb reverse` for Android; a self-signed HTTPS dev server or a preview deploy for the iPhone |
| N12 | Have someone who knows the Federal Territories and state enactments confirm whether the app may publish these strings at all (L 2.1 raises it from a search snippet, UNVERIFIED) |

### 12.2 For a scholar (nothing here has been reviewed)

| # | Question |
|---|---|
| SQ1 | May a device's count of rak'ahs ever support or displace the person's own certainty? May the source view say "The camera saw every rak'ah"? |
| SQ2 | Is the food branching sound: leave it on a real reason for doubt (Tirmidhi 2518, Irsyad Hukum 441, Al-Kafi 2048), carry on when it is only a whisper (Bukhari 2056 heading and 2057)? Where is the line for packaged food with an unfamiliar ingredient and no logo? (F question 3) |
| SQ3 | Is it acceptable to cite Irsyad Hukum 441 (Muslim small producers) and Al-Kafi 2048 (a restaurant) for any packaged product? Should the app refuse the food scenario and point to JAKIM? |
| SQ4 | E3: is "Logo seen. The certifier vouches." acceptable, and what should the app say about logos JAKIM does not recognise? |
| SQ5 | E8: is "About this way. A phone estimate." an acceptable thing for an app to show, given Bayan Linnas 96? What tolerance, if any, makes an estimate usable in the Shafi'i school (its position on facing the Ka'ba itself was not opened)? |
| SQ6 | Qibla after an error becomes certain: turn and continue (Irsyad Hukum 382) or restart (Bayan Linnas 96's reading of the Minhaj)? Does the informant point in E10, sourced from a Hanbali text about a person in prayer, hold for a Shafi'i reader before the prayer? (F question 4) |
| SQ7 | Do "Salam said, then the doubt came?" and "Sure you missed something?" keep certainty of a miss, a doubt during the prayer, the intention, the opening takbir and the salam itself out of E6, or is a third question needed? What is the governing maxim or short text for E6, if any? (F question 2) |
| SQ8 | E1: is "Leave it. Choose another." right when the person sees a pork-derived item listed? Is the `PORK_TERMS` list right and complete? What should happen for alcohol named as an ingredient, for which no source was opened? |
| SQ9 | Is the line between "published ruling, ships as draft", "inference, blocked" and "app statement, never fired" drawn correctly, entry by entry? |
| SQ10 | Is a short imperative with one citation an acceptable form, given the Dar al-Ifta fatwa of 02 December 2025 and Tinta Mufti 64/2026? What attribution and escalation route must each screen carry? (F question 5) |
| SQ11 | The guards count a second prayer or qibla verdict in one day as a repeat. Is that wrong for combined prayers, for sunnah then fard, for a traveller, for several people on one phone? |
| SQ12 | Are the door, the bolts, the stairs and the token culturally suitable? Are the Malay strings correct? Which Malay rendering of the hadith should be shown: Irsyad Hukum 441's "Tinggallah apa yang menjadi keraguan kepadamu kepada yang tidak meragukan" or Al-Kafi 2048's "Tinggalkan apa yang kamu ragukan dengan mengambil apa yang kamu tidak ragukan" (both RAW TR, R)? Which published Malay translation of Quran 2:144 and 2:173? |
| SQ13 | For a person certain of a miss right after the salam, is "Ask in person" acceptable given that the source lets him build on the prayer only while the gap is short, or must the app stay silent or show a sourced line? |
| SQ14 | Is "Scholars advise ignoring such thoughts." a fair report of Ibn Hajar al-Haytami as quoted in Irsyad Hukum 158? |

### 12.3 For a clinician (nothing here has been reviewed)

| # | Question |
|---|---|
| C1 | Are the windows (10 and 20 minutes, 30 days) and thresholds (3 a day, 5 days of 7, the same-day repeat rule, the quiet cap at 10 scans in 30 minutes or 30 a day, the sealed form for 7 days after a handover) reasonable starting points? Two routes stay open: a person can edit a record on Open Food Facts to change the key, and seals are per device |
| C2 | Is the sealed wording validating without reassuring? Is the handover title and text right, and is one hour a day the right marker to print? |
| C3 | Should the filmed prayer path exist at all for a person with OCD? It is off until this is answered |
| C4 | The answer commits on release, cannot be changed, and a seal has no bypass (D4). TR proposed one undo for about 5 s before the seal is written, because a slip seals a wrong instruction for 30 days. Is a short undo safer than none for someone not in treatment? Is a kind sealed state better than a hard stop? |
| C5 | Should the app mark a pattern of Stop answers, and is 5 distinct packs in a day the right point? |
| C6 | Does a maxim line on the first verdict and on the sealed screen work as teaching or as reassurance? |
| C7 | Most food scans today end in "Not answered yet." Does a non-answer feed re-scanning? Does "Ask your local imam or ustaz." on the handover sit badly with response prevention, which IOCDF says can include "eliminating asking for reassurance from religious scholars" (RAW R)? |

### 12.4 UNVERIFIED technical claims and the cheapest check

| # | Claim | Cheapest check |
|---|---|---|
| U1 | Held-up compass heading on iOS (not used in v1) | iPhone against a known direction, flat and upright |
| U2 | Native `BarcodeDetector` on Android with no network, after a reboot ("Google Play Services are required", SUMMARY J) | Airplane mode on the demo phone, scan the three packs, record which detector path decoded each |
| U3 | The ponyfill on a real iPhone, and `ean_8` in its formats | Open food Looking on an iPhone; log `getSupportedFormats()` |
| U4 | A `<video>` under a black layer keeps delivering frames on iOS; wake lock holds for a whole prayer and in Low Power Mode (filmed build) | One filmed prayer on an iPhone with a frame counter in perf mode |
| U5 | Whether the `uFire` patch and the glaze grain add no program after the first frame. (Tone mapping, the shadow type and what `compile` covers are no longer open: read in the installed code, section 4.2) | G15 |
| U6 | Which `premultipliedAlpha` setting leaves no fringe over video on r187 | One still of the blob shadow over a white stand-in, both settings |
| U7 | A local Malay voice in `speechSynthesis` on the demo phones | Log `getVoices()` with `lang` and `localService` on each phone; if none, the speak control is hidden in Malay |
| U8 | CSP values needed for WASM and for fiber's inline styles | G11 and G12b, which load the preview under the header |
| U9 | Camera permission persistence across visits and after a reload | Reload the tab on both phones |
| U10 | Whether Android Chrome applies magnetic declination | Compare with the iPhone at one spot |
| U11 | Pose inference rate in a phone browser; rak'ah accuracy (filmed build) | Replay at least 20 recorded prayers (T A.10). No accuracy figure is stated anywhere until then |
| U12 | Two permission prompts (orientation, then location) from one tap on iOS; the prompt appearing from the roundel tap on a second visit; lock and verdict vibration on the Android phone with no touch since the roundel | Tap "Find qibla" on an iPhone twice across a reload; scan a pack on the Android phone |
| U13 | Open Food Facts behaviour toward a shared Worker egress IP at 15 reads a minute; whether the Cache API stores anything on the hostname used (a `workers.dev` preview may not, SUMMARY BR) | Ten lookups from the hostname the demo will use (needs a yes) |
| U14 | Tabular figures in Plus Jakarta Sans; full vowel marks in Noto Naskh Arabic | Render S07 and S08 and compare with the source pages |
| U15 | Chrome's vision deficiency emulation through playwright-core for G18 | Run the command once |
| U16 | A Mufti WP page that takes public questions (the e-Fatwa site is an archive, RAW; the "Maklumbalas / Aduan" page was not opened); how the halal portal's search works; wired video out from the demo phone; pitch length; judging criteria | Open the pages by hand; try the cable; ask the organisers |
| U17 | WCAG contrast pass thresholds (ratios are computed, thresholds were not opened) | Open the WCAG page once |
| U18 | Every timing, triangle count, frame cost and byte budget in this file | G10 and the G14 rows, startup and open-to-question included |
| U19 | Whether iPhones report `webkitCompassAccuracy` of 5 or less indoors often enough for the qibla gate to pass | Log the value for a minute on the iPhone, flat, in two rooms |
| U20 | How Open Food Facts normalises a 12 digit UPC-A | Look up one UPC-A product in its 12 and 13 digit forms |
| U21 | Whether Cloudflare applies brotli to `.wasm` static assets (9.2 MB or 20.9 MB on first prayer use) | Read `content-encoding` on a preview deploy |
| U22 | Whether iOS Safari allows the camera and a service worker on a self-signed certificate | Open the HTTPS dev server on the iPhone once |
| U23 | Lookup latency against the 1500 ms abort | Time 20 lookups through the Worker, record p50 and p95 |
| U24 | Whether "Solat sudah selesai." and "Lebih kurang ke sini." each fit one 34 px weight 800 line in 342 px (VR's estimate for the first is 330 to 390 px) | The text fit marker of G11 |
