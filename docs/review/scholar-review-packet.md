# Tawfiq Scholar Review Packet (English / Bahasa Melayu)

Ruleset version under review: `2026.11.30-draft2` (`src/ruleset/ruleset.ts` and `src/i18n/strings.ts`).
Current status: **UNREVIEWED AI DRAFT** (0 of 10 entries reviewed, 103 reachable ruleset strings have `approvedBy: null`, 105 UI strings in `src/i18n/strings.ts` have `approvedBy: null`).

Nothing in this document claims scholar approval. A named qualified reviewer must verify and sign before any public (non-draft) build can compile. The build system enforces this automatically (Gate G21: `pnpm build` fails while any reachable string has `approvedBy: null`).

---

## Ringkasan Untuk Ustaz / Summary for the Reviewer

**Bahasa Melayu:**
Tawfiq ialah aplikasi sumber terbuka untuk membantu Muslim yang mengalami was-was (keraguan berulang selepas solat, ketika menyemak makanan berbungkus, atau mencari arah kiblat). Aplikasi ini **tidak** menggunakan AI untuk menjana fatwa atau hukum secara langsung. Setiap jawapan ialah teks tetap yang dipetik daripada rujukan bertulis dan dikawal oleh 24 peraturan ujian automatik. Apabila pengguna bertanya soalan yang sama buat kali kedua, aplikasi hanya memaparkan masa jawapan pertama ("Sudah dijawab.") supaya pengguna tidak terus menyemak berulang kali.

Semua ayat di bawah ialah draf awal oleh AI. Kami memohon semakan Ustaz bagi memastikan ayat, had pemakaian, dan rujukan adalah tepat dan selamat sebelum digunakan secara terbuka. Jika masa terhad, sila semak **Bahagian 1 (Keutamaan 1: Solat, 5 minit)** terlebih dahulu.

**English:**
Tawfiq is an open-source app designed for Muslims dealing with waswas (recurring doubts after prayer, when checking packaged food, or when finding qibla). The app **never** uses an AI model to generate rulings at runtime. Every verdict is a fixed string copied from one ruleset file and governed by 24 automated engine laws. On a repeat question, the app shows the original answer time ("Already answered.") to discourage compulsive re-checking.

Every line below is an AI draft awaiting human scholarly review. Nothing here is presented as a fatwa or halal certification. If time is limited, please complete **Part 1 (Priority 1: Prayer Hero, ~5 minutes)** first.

### Hard Safety Guarantees Already Enforced in Code

- **L1:** For prayer and qibla, the app can never tell a user to stop or redo a prayer.
- **L2 / L4:** No camera reading or database record produces a ruling on its own; the person always answers first.
- **L5:** Three inferred food entries (E2, E3, E4) are blocked in user builds until signed by a scholar.
- **L8 / L11:** Verdicts come only from `src/ruleset/ruleset.ts`; every unapproved screen prints the fixed draft warning (`Draft. No scholar has reviewed this.` / `Draf. Belum disemak ulama.`).
- **L9:** No verdict text contains the words `eat`, `makan`, `halal`, or `haram`.
- **L15:** The app never displays a rak'ah count to the user. The filmed-prayer mode stays disabled by default until clinical review (C3) and scholar review (SQ1).

---

## Part 1 (Priority 1): 5-Minute Prayer Hero Sign-Off

**Bahagian 1 (Keutamaan 1): Semakan Pantas Aliran Solat (~5 minit)**

This is the core flow demonstrated in the hackathon pitch: doubt after salam, referral for certainty or excluded cases, the second-tap sealed screen, and the repeat-checking handover notice.

### 1.1 Questions Asked Before Any Prayer Answer (S12 and S12b)

| ID | Role | English (`en`) | Bahasa Melayu (`ms`) | Notes |
|---|---|---|---|---|
| `prayer.q.finished` | Question | `Salam said, then the doubt came?` | `Sudah salam, kemudian datang syak?` | Establishes doubt occurred after salam |
| `prayer.q.finished` | Hollow (left/ring) -> `prayer.cannot` | `Still praying` | `Masih solat` | Routes to `Ask in person.` (never E6) |
| `prayer.q.finished` | Solid (right/disc) -> next question | `After salam` | `Selepas salam` | Proceeds to `prayer.q.sure` |
| `prayer.q.sure` | Question | `Sure you missed something?` | `Yakin ada yang tertinggal?` | Excludes certainty (`وخرج بالشك العلم`) |
| `prayer.q.sure` | Hollow (left/ring) -> E6 | `Not sure` | `Tidak pasti` | Routes to E6 (`Prayer is done.`) |
| `prayer.q.sure` | Solid (right/disc) -> `prayer.cannot` | `Sure, or other` | `Yakin, atau hal lain` | Routes to `Ask in person.` (never E6) |

### 1.2 Entry E6: `prayer.doubt-after-salam` (Reaches Users, Shafi'i School)

- **Kind / Basis:** `proceed` / `published-ruling` (`school: 'shafii'`)
- **Key (EN / BM):** `Prayer is done.` / `Solat sudah selesai.`
- **Rest (EN / BM):** `Do not repeat.` / `Jangan ulang.`
- **Closing / Maxim:** None (a scholar supplies any short maxim if appropriate; see SQ7).
- **Primary Sources Cited:**
  1. **Minhaj al-Talibin** (matn as printed in *Mukhtasar Tuhfat al-Muhtaj* 1/235): `https://shamela.ws/book/20/222`
     Arabic quote shown in source view:
     > ولو شك بعد السلام في ترك فرض لم يؤثر على المشهور
  2. **Mukhtasar Tuhfat al-Muhtaj** (Mustafa Sumayt, 1/235, modern abridged commentary): `https://shamela.ws/book/20/222`
     Arabic quote shown in source view:
     > غير النية وتكبيرة الإحرام فيؤثر شكه فيهما
- **Limits Shown in Source View (`doNotAnswerWhen`, English only today; BM needed):**
  1. `The person is certain, not doubtful, that something was missed.`
  2. `The doubt is about the intention or the opening takbir, including whether the intention was fard or nafl.`
  3. `The doubt is about the salam itself.`
  4. `The person returned to the prayer after the salam.`
  5. `A second person says the prayer was short.`
  6. `The doubt comes in every prayer.`

### 1.3 Entry E7: `prayer.cannot` (Referral Screen for Certainty / Still Praying / Other)

- **Kind / Basis:** `ask` / `app` (`school: null`)
- **Key (EN / BM):** `Ask in person.` / `Tanya secara bersemuka.`
- **Rest (EN / BM):** `Your local imam or ustaz.` / `Imam atau ustaz setempat.`
- **Closing (EN / BM):** `The app does not answer this.` / `Aplikasi ini tidak menjawab hal ini.`
- **Sources Cited:**
  1. `Mukhtasar Tuhfat al-Muhtaj` 1/235 (`https://shamela.ws/book/20/222`)
  2. `Mufti WP Tinta Mufti Bil. 64/2026` (`https://www.muftiwp.gov.my/ms/arkib/tinta-mufti/6494-tinta-mufti-bil-64-2026-autoriti-fatwa-keperluan-merujuk-mufti-dalam-era-artificial-intelligence-ai`)
- **Route Shown:** `Published fatwas (Mufti WP)` / `Fatwa diterbitkan (Mufti WP)` (`https://efatwa.muftiwp.gov.my/`)

### 1.4 Notice N1: `notice.sealed` (The Second Tap, S07)

- **Trigger:** Asking Prayer again within 10 minutes of a previous prayer answer (no camera, no animation over 150 ms, no vibration, no sound).
- **Key (EN / BM):** `Already answered.` / `Sudah dijawab.`
- **Rest (food key, EN / BM):** `{time}. Nothing has changed.` / `{time}. Tiada yang berubah.`
- **Closing (prayer/qibla time-window key, EN / BM):** `Answered at {time}.` / `Dijawab pada {time}.`
- **Source Cited:** `Mufti WP Irsyad Hukum 158`, quoting Ibn Hajar al-Haytami (`https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/1038-irsyad-al-fatwa-ke-158-cara-mengubati-penyakit-was-was`):
  > له دواء نافع وهو الإعراض عنها جملة كافية
- **Routes Shown:**
  - `Islam and OCD (IOCDF)` / `Islam dan OCD (IOCDF)` (`https://iocdf.org/faith-ocd/living-with-ocd-religious-traditions/islam-and-ocd/`)
  - `Ask your local imam or ustaz.` / `Tanya imam atau ustaz setempat.` (plain text, no link)

### 1.5 Notice N2: `notice.handover` (Repeated Checking Handover, S16)

- **Trigger:** 3 repeats of one check in a local day, or repeats on 5 of the last 7 days.
- **Key (EN / BM):** `The app has answered this several times today.` / `Aplikasi sudah menjawab hal ini beberapa kali hari ini.`
- **Rest (EN / BM):**
  - EN: `Scholars advise ignoring such thoughts. If doubts take over an hour a day, a clinician who treats OCD can help.`
  - BM: `Ulama menasihatkan supaya lintasan itu diabaikan. Jika was-was mengambil lebih sejam sehari, pakar klinikal yang merawat OCD boleh membantu.`
- **Sources Cited:** `Mufti WP Irsyad Hukum 158` and `IOCDF, Islam and OCD`.

### 1.6 Priority 1 Questions for the Ustaz (Check One Per Row)

| Code | Question (EN) | Soalan (BM) | Decision |
|---|---|---|---|
| **SQ7** | Do "Salam said, then the doubt came?" and "Sure you missed something?" keep certainty of a miss, doubt during prayer, intention, opening takbir, and salam out of E6, or is a third question needed? Should E6 stay without a short maxim, or do you recommend one? | Adakah dua soalan ini mencukupi untuk mengecualikan yakin tertinggal rukun, syak ketika solat, niat, takbiratul ihram, dan salam daripada E6, atau perlu soalan ketiga? Perlukah E6 kekal tanpa kaedah ringkas? | `[ ] Approve` `[ ] Edit` `[ ] Hold` |
| **SQ13** | For a person certain of a miss right after salam, the source allows building on the prayer only while the gap is short (`قبل طول الفصل`). Is "Ask in person." acceptable, or must the app stay silent or show a sourced line? | Bagi orang yang yakin tertinggal rukun sejurus selepas salam (syarat `قبل طول الفصل`), adakah arahan "Tanya secara bersemuka." sesuai, atau aplikasi wajar memaparkan teks rujukan khusus? | `[ ] Approve` `[ ] Edit` `[ ] Hold` |
| **SQ14** | Is "Scholars advise ignoring such thoughts." / "Ulama menasihatkan supaya lintasan itu diabaikan." a fair summary of Ibn Hajar al-Haytami as quoted in Irsyad Hukum 158? | Adakah ayat "Ulama menasihatkan supaya lintasan itu diabaikan." tepat mewakili nukilan Ibn Hajar al-Haytami dalam Irsyad Hukum 158? | `[ ] Approve` `[ ] Edit` `[ ] Hold` |
| **SQ10** | Is a short imperative ("Prayer is done. Do not repeat.") with a visible citation chip and source view acceptable under Mufti WP Tinta Mufti 64/2026 and contemporary guidance against AI fatwas? What attribution or escalation route must appear on screen? | Adakah jawapan ringkas ("Solat sudah selesai. Jangan ulang.") beserta cip rujukan dan paparan sumber dibenarkan menurut Tinta Mufti 64/2026? Apakah atribusi atau saluran rujukan wajib dipaparkan? | `[ ] Approve` `[ ] Edit` `[ ] Hold` |
| **SQ11** | The guard counts a second prayer or qibla check on the same day as a repeat. Is that inappropriate for jama' (combined prayers), sunnah followed by fard, travellers, or multiple family members sharing one phone? | Pengawal mengira semakan solat atau kiblat kedua pada hari yang sama sebagai ulangan. Adakah ini bermasalah untuk solat jamak, sunat kemudian fardu, musafir, atau perkongsian telefon? | `[ ] Approve` `[ ] Edit` `[ ] Hold` |
| **SQ12 (Prayer)** | Are the 3D ceramic door, bolts, steps, and token culturally and religiously appropriate (no human figures, no animals, no Kaaba, no mushaf, no calligraphy)? Are the Bahasa Melayu prayer strings accurate? | Adakah simbol pintu seramik 3D, selak, tangga, dan token sesuai dari sudut adab Islam (tiada figura manusia, haiwan, Kaabah, mushaf, atau kaligrafi)? Adakah teks Bahasa Melayu solat tepat? | `[ ] Approve` `[ ] Edit` `[ ] Hold` |
| **SQ1** | (Filmed prayer is currently OFF by default.) May a device's rak'ah count ever support or replace a person's own certainty? May the source view say "The camera saw every rak'ah. The ruling does not rest on it."? | (Mod rakam solat dimatikan secara lalai.) Bolehkah kiraan rakaat peranti menyokong keyakinan seseorang? Wajarkah ayat "The camera saw every rak'ah" wujud? | `[ ] Keep OFF` `[ ] Allow w/ note` |

---

## Part 2 (Priority 2): Full Ruleset Review (Food E1-E5 and Qibla E8-E10)

**Bahagian 2 (Keutamaan 2): Semakan Penuh Makanan dan Kiblat**

### 2.1 Food Entries (E1 to E5)

| ID | User Status Today | Kind / Basis | EN (`key` / `rest` / `closing`) | BM (`key` / `rest` / `closing`) | Sources |
|---|---|---|---|---|---|
| **E1** `food.listed-prohibited` | Reaches users (draft) | `stop` / `published-ruling` | `Leave it.` / `Choose another.` / `It is listed on your pack.` | `Tinggalkan.` / `Pilih yang lain.` / `Ia tertulis pada bungkusan anda.` | `Quran 2:173` (`https://quran.com/2/173`) |
| **E2** `food.real-doubt` | **BLOCKED** (reviewer preview only) | `stop` / `inference` | `Leave it.` / `Choose another.` + Maxim: `Leave what makes you in doubt for what does not make you in doubt.` | `Tinggalkan.` / `Pilih yang lain.` + Maxim: `Tinggallah apa yang menjadi keraguan kepadamu kepada yang tidak meragukan.` | `Tirmidhi 2518`, `Irsyad Hukum 441`, `Al-Kafi 2048` |
| **E3** `food.logo-seen` | **BLOCKED** (reviewer preview only) | `proceed` / `inference` | `Logo seen.` / `The certifier vouches.` / `This app has not checked the logo.` | `Logo ada.` / `Pensijil yang menjamin.` / `Aplikasi ini tidak menyemak logo itu.` | `Al-Kafi 2048`, `Irsyad Hukum 441` |
| **E4** `food.only-a-thought` | **BLOCKED** (reviewer preview only) | `proceed` / `inference` | `Carry on.` / `A whisper is not a doubt.` (Maxim `Bukhari 2056` never shown, `inference`) | `Teruskan.` / `Was-was bukan syak.` | `Bukhari 2056` heading, `Bukhari 2057` |
| **E5** `food.cannot` | Reaches users (draft) | `ask` / `app` | `Not answered yet.` / `[reason line]` / `Product status is a certifier's call.` | `Belum dijawab.` / `[baris sebab]` / `Status produk ditentukan badan pensijilan.` | `Al-Kafi 2048`, `Tinta Mufti 64/2026`, Route: `Halal Malaysia Portal` (`https://www.halal.gov.my/`) |

**Food Questions:**
- `food.q.listed`: `Record lists {item}. On your pack?` / `Rekod menyenaraikan {item}. Ada pada bungkusan anda?` (`Not there` / `Tiada`, `I see it` / `Saya nampak`)
- `food.q.logo` (blocked): `Halal logo on your pack?` / `Ada logo halal pada bungkusan?` (`Not there` / `Tiada`, `I see it` / `Saya nampak`)
- `food.q.doubt` (blocked): `A real reason to doubt?` / `Ada sebab sebenar untuk ragu?` (`Only a thought` / `Hanya lintasan`, `A real reason` / `Ada sebab`)

**Food Reason Lines (`food.cannot` rest line):**
- `norecord`: `Not on record.` / `Tiada dalam rekod.`
- `nolookup`: `Could not look it up.` / `Tidak dapat disemak.`
- `incomplete`: `Record is incomplete.` / `Rekod tidak lengkap.`
- `pending`: `This answer awaits review.` / `Jawapan ini menunggu semakan.`

**Hand-Written Food Term Lists (`src/food/terms.ts`, for SQ8):**
- `PORK_TERMS`: `pork`, `porcine`, `swine`, `lard`, `babi`, `lemak babi`, `khinzir` (intentionally omits `ham` and `bacon` to avoid false positives on chicken ham / beef bacon; no alcohol terms listed because no primary source was opened yet).
- `GELATINE_TERMS`: `gelatine`, `gelatin`, `gelatina`.
- `SOURCE_WORDS` (qualifying gelatine source): `bovine`, `beef`, `fish`, `halal`, `lembu`, `ikan`, plus `PORK_TERMS`.

### 2.2 Qibla Entries (E8 to E10)

| ID | User Status Today | Kind / Basis | EN (`key` / `rest` / `closing`) | BM (`key` / `rest` / `closing`) | Sources |
|---|---|---|---|---|---|
| **E8** `qibla.estimate` | Reaches users (draft, unfired) | `proceed` / `app` | `About this way.` / `A phone estimate.` / `A phone compass can be off.` | `Lebih kurang ke sini.` / `Anggaran telefon.` / `Kompas telefon boleh tersasar.` | `Bayan Linnas 96`, `Quran 2:144` |
| **E9** `qibla.best-estimate` | Reaches users (draft) | `proceed` / `published-ruling` | `Pray` / `toward your best estimate.` | `Solatlah` / `ke arah anggaran terbaik anda.` | `Irsyad Hukum 382` (`al-Fiqh al-Manhaji` 1/128), `Quran 2:286` |
| **E10** `qibla.cannot` | Reaches users (draft) | `ask` / `published-ruling` | `Ask someone` / `here first.` / `A sure informant outranks an estimate.` | `Tanya orang` / `di sini dahulu.` / `Pemberitahu yang yakin mengatasi anggaran.` | `Irsyad Hukum 382` (`Kashshaf al-Qina'` 1/312, Hanbali source flagged in SQ6), Route: local imam/ustaz |

**Qibla Question (`qibla.q.tried`):**
`Did you try to find it?` / `Sudah cuba mencarinya?` (`Not yet` / `Belum`, `I tried` / `Sudah cuba`)

**Qibla Limits (`qibla.best-estimate`, English only today):**
1. `The person has not tried.`
2. `The estimate rests on no sign at all.`
3. `The question is about a prayer already prayed in a direction now known to be wrong (the schools differ).`

### 2.3 Priority 2 Questions for the Ustaz (SQ2-SQ6, SQ8, SQ9, SQ12-Full)

| Code | Question (EN) | Soalan (BM) | Decision |
|---|---|---|---|
| **SQ2** | Is the food two-branch split sound: leave it on a real reason for doubt (Tirmidhi 2518, Irsyad 441, Al-Kafi 2048), carry on when it is only a whisper (Bukhari 2056/2057)? Where is the boundary for an unfamiliar ingredient with no halal logo? | Adakah pembahagian dua cabang makanan (syak sebenar vs lintasan was-was) tepat? Di manakah sempadan bagi bahan tidak dikenali tanpa logo halal? | `[ ] Approve` `[ ] Keep blocked` `[ ] Edit` |
| **SQ3** | Is it acceptable to cite Irsyad Hukum 441 (Muslim small producers) and Al-Kafi 2048 (restaurants) for general packaged products, or should the app decline food rulings and point only to JAKIM? | Adakah wajar memetik Irsyad 441 dan Al-Kafi 2048 untuk produk berbungkus umum, atau aplikasi patut hanya merujuk kepada JAKIM? | `[ ] Approve` `[ ] Decline & link JAKIM` |
| **SQ4** | E3: Is "Logo seen. The certifier vouches." acceptable when the app cannot distinguish JAKIM-recognised logos from unrecognised marks? | E3: Adakah "Logo ada. Pensijil yang menjamin." dibenarkan sedangkan aplikasi tidak mengesahkan kesahihan logo tersebut? | `[ ] Approve` `[ ] Keep blocked` `[ ] Edit` |
| **SQ5** | E8: Is "About this way. A phone estimate." acceptable given Bayan Linnas 96? What compass tolerance applies in the Shafi'i school? | E8: Adakah "Lebih kurang ke sini. Anggaran telefon." wajar menurut Bayan Linnas 96? Apakah julat toleransi arah kiblat dalam mazhab Syafi'i? | `[ ] Approve` `[ ] Edit` `[ ] Hold` |
| **SQ6** | Does E10's informant point (cited from Hanbali *Kashshaf al-Qina'* 1/312 about a person in prayer) hold for a Shafi'i reader before prayer starts? | Adakah prinsip pemberitahu yang yakin dalam E10 (sumber Hanbali bagi orang sedang solat) terpakai bagi pengikut Syafi'i sebelum solat dimulakan? | `[ ] Approve` `[ ] Edit` `[ ] Hold` |
| **SQ8** | E1: Is "Leave it. Choose another." right when a pork-derived item is on the pack? Is `PORK_TERMS` accurate and complete? How should alcohol listed as an ingredient be handled? | E1: Adakah senarai `PORK_TERMS` lengkap dan tepat? Bagaimana pula dengan alkohol yang tercatat sebagai bahan? | `[ ] Approve` `[ ] Edit list` |
| **SQ9** | Is the classification between `published-ruling` (ships as draft), `inference` (blocked), and `app` (unfired statement) accurate entry by entry? | Adakah pembahagian antara `published-ruling`, `inference` (disekat), dan `app` tepat bagi setiap entri? | `[ ] Approve` `[ ] Reclassify` |
| **SQ12 (Full)** | Which Malay rendering of Tirmidhi 2518 should be used: Irsyad 441 (`Tinggallah apa yang menjadi keraguan kepadamu kepada yang tidak meragukan.`) or Al-Kafi 2048 (`Tinggalkan apa yang kamu ragukan dengan mengambil apa yang kamu tidak ragukan.`)? Which published Malay translation should be used for Quran 2:173 and 2:144? Please also review the 3 English-only UI notes in `src/i18n/strings.ts`: `source.seenListed`, `source.seenQibla`, `source.witness`. | Terjemahan Melayu manakah yang dipilih bagi hadis Tirmidhi 2518, Quran 2:173, dan Quran 2:144? Sila semak juga terjemahan Melayu bagi semua baris antaramuka. | `[ ] Irsyad 441` `[ ] Al-Kafi 2048` `[ ] Notes below` |

---

## Part 3: Legal & Enactment Check (Owner Item N12)

Before removing the draft marker or deploying a public build in Malaysia, confirm with a qualified Malaysian syariah / legal advisor whether publishing fixed cited religious guidance in an app requires clearance under the Federal Territories Administration of Islamic Law Act or state enactments (Spec Section 12.1, N12). Until confirmed, Tawfiq stays strictly in **Draft** mode with `Draft. Not a fatwa.` displayed.

---

## Part 4: Reviewer Sign-Off Record

| Field | Entry |
|---|---|
| Reviewer Full Name | _(pending)_ |
| Credentials / Tauliah / Institution | _(pending)_ |
| Scope Reviewed | `[ ] Part 1: Priority 1 Prayer Hero only`  `[ ] Part 1 + Part 2: Full Ruleset` |
| Review Date | _(pending)_ |
| Verdict | `[ ] Approved as written`  `[ ] Approved subject to edits below`  `[ ] Not approved` |
| Required Edits / Notes | _(none recorded yet)_ |
| Confirmation Method (Written / Email / Signed PDF) | _(pending)_ |

### Code-Update Procedure After Sign-Off (Maintainer Checklist)

1. Apply any wording edits first to `docs/plans/2026-11-30-tawfiq-v1-spec.md`, then copy character-for-character into `src/ruleset/ruleset.ts` (`spec.test.ts` enforces exact parity).
2. Set `approvedBy: '<Reviewer Name>, <Credential>, <YYYY-MM-DD>'` on each approved `Authored` string (never an `ai:` prefix, L11).
3. Update `review: { status: 'reviewed', reviewer: '<Name>', date: '<YYYY-MM-DD>' }` on each reviewed entry. If any blocked entry (E2, E3, E4) is signed, add it to `RULESET_FOR_USERS` (`block.test.ts` enforces this).
4. Run `node scripts/review-status.mjs` and `pnpm test` to verify remaining unapproved count and zero law regressions.

---

## Part 5: Ready-to-Send Outreach Templates

### WhatsApp / Email (Bahasa Melayu)

> Assalamualaikum Ustaz,
>
> Nama saya Naim. Saya sedang membangunkan sebuah aplikasi sumber terbuka bernama **Tawfiq** untuk membantu Muslim yang menghadapi masalah was-was selepas solat (contohnya ragu sama ada rakaat cukup atau tidak selepas memberi salam).
>
> Aplikasi ini tidak menggunakan AI untuk mengeluarkan fatwa. Ia hanya memaparkan satu jawapan tetap berasaskan *Minhaj al-Talibin* / *Mukhtasar Tuhfat al-Muhtaj* 1/235 bagi syak selepas salam, merujuk kes yakin tertinggal rukun kepada imam atau ustaz secara bersemuka, dan apabila ditanya kali kedua dalam tempoh 10 minit ia hanya menunjukkan masa jawapan pertama ("Sudah dijawab.") supaya pengguna tidak terus menyemak berulang kali.
>
> Setakat ini semua ayat masih bertanda "Draf. Belum disemak ulama." Bolehkah saya memohon masa Ustaz sekitar 5 hingga 10 minit untuk menyemak 2 soalan dan 2 jawapan ringkas solat (Bahagian 1 dokumen semakan ini) sebelum pembentangan hackathon pada hari Sabtu, 19 Disember? Saya sangat menghargai teguran atau pembetulan Ustaz. Terima kasih banyak.

### WhatsApp / Email (English)

> Assalamualaikum Ustaz,
>
> My name is Naim. I am building an open-source mobile web app called **Tawfiq** to help Muslims struggling with waswas (recurring doubts after prayer, such as wondering after salam whether a rak'ah was missed).
>
> The app does not use AI to generate rulings. Every line is fixed and cited from *Minhaj al-Talibin* / *Mukhtasar Tuhfat al-Muhtaj* 1/235 (Shafi'i school) and Mufti WP articles. Cases where the user is certain something was missed are referred to a local imam or ustaz. Asking again within 10 minutes returns only the original timestamp ("Already answered.") to interrupt repeated checking.
>
> Every screen currently carries a visible "Draft. No scholar has reviewed this." label. Could I ask for 5 to 10 minutes of your time to review the short Prayer section (Part 1 of the attached packet: 2 questions, 2 verdict screens, and 2 notices) before our hackathon submission on Saturday, 19 December? Any corrections or guidance would be deeply appreciated.
