/**
 * Fixed, RAW-cited daily Muslim worship and anti-waswas checks (draft, approvedBy: null).
 *
 * Every primary source URL and ruling summary here comes directly from verified readings in
 * `cook/research/fiqh-ruleset.md` (Entries 1-4, 6-9, 12) and verified sunnah.com / Mufti WP
 * fasting articles. Nothing is generated at runtime and every entry remains a draft pending
 * qualified scholarly sign-off.
 */
import type { CompanionOutcome, Lang } from '../contract';

export type DailyRulingDomain = 'purity' | 'prayer' | 'fasting';

export interface DailyEvidence {
  readonly short: string;
  readonly shortMs?: string;
  readonly label: Readonly<Record<Lang, string>>;
  readonly grade: string | null;
  readonly url: string;
}

export interface DailyBranch {
  readonly outcome: CompanionOutcome;
  readonly answerLabel: Readonly<Record<Lang, string>>;
  readonly key: Readonly<Record<Lang, string>>;
  readonly rest: Readonly<Record<Lang, string>>;
}

export interface DailyRuling {
  readonly id: string;
  readonly domain: DailyRulingDomain;
  readonly title: Readonly<Record<Lang, string>>;
  readonly question: Readonly<Record<Lang, string>>;
  readonly hollow: DailyBranch;
  readonly solid: DailyBranch;
  readonly maximArabic: string | null;
  readonly maximText: Readonly<Record<Lang, string>> | null;
  readonly schoolNote: Readonly<Record<Lang, string>> | null;
  readonly limits: readonly Readonly<Record<Lang, string>>[];
  readonly evidence: readonly DailyEvidence[];
  readonly approvedBy: null;
}

export const DAILY_RULINGS: readonly DailyRuling[] = [
  // --- Purity / Taharah (6 checks from cook/research/fiqh-ruleset.md) ---
  {
    id: 'purity.wudu-broken',
    domain: 'purity',
    title: { en: 'Did my wudu break?', ms: 'Adakah wuduk terbatal?' },
    question: {
      en: 'You know you made wudu. Are you sure anything broke it?',
      ms: 'Anda pasti telah berwuduk. Adakah anda yakin sesuatu membatalkannya?',
    },
    hollow: {
      outcome: 'proceed',
      answerLabel: { en: 'Not sure, only a doubt', ms: 'Tidak pasti, sekadar ragu' },
      key: { en: 'You still have wudu.', ms: 'Wuduk masih ada.' },
      rest: { en: 'Go and pray. Certainty is not lifted by doubt.', ms: 'Teruskan solat. Keyakinan tidak hilang dengan syak.' },
    },
    solid: {
      outcome: 'ask',
      answerLabel: { en: 'Sure both happened, unsure of order', ms: 'Pasti kedua-duanya, lupa urutan' },
      key: { en: 'Renew wudu or ask a scholar.', ms: 'Perbaharui wuduk atau tanya ustaz.' },
      rest: { en: 'Scholars advise renewing wudu when the order is unknown.', ms: 'Ulama mengesyorkan perbaharui wuduk apabila urutan tidak diketahui.' },
    },
    maximArabic: 'اليَقِينُ لَا يُزَالُ بِالشَّكِّ',
    maximText: { en: 'Certainty is not removed by doubt.', ms: 'Keyakinan tidak hilang dengan syak.' },
    schoolNote: {
      en: "Default follows Shafi'i school (also Hanafi/Hanbali). In the Maliki school, doubt before prayer requires renewing wudu.",
      ms: "Asas mengikut mazhab Syafi'i. Dalam mazhab Maliki, syak sebelum solat memerlukan wuduk semula.",
    },
    limits: [
      { en: 'Do not apply if you are certain an invalidator occurred.', ms: 'Jangan guna jika anda pasti perkara membatalkan telah berlaku.' },
      { en: 'Questions on whether a specific event (sleep, touch, discharge) breaks wudu belong to a scholar.', ms: 'Soalan sama ada peristiwa tertentu membatalkan wuduk perlu dirujuk kepada ustaz.' },
    ],
    evidence: [
      { short: 'Sahih Muslim 361', label: { en: 'Certain of purity, then doubt', ms: 'Yakin suci kemudian syak' }, grade: null, url: 'https://sunnah.com/muslim:361' },
      { short: 'Sahih al-Bukhari 137', label: { en: 'Do not leave unless sound or smell', ms: 'Jangan keluar kecuali bunyi atau bau' }, grade: null, url: 'https://sunnah.com/bukhari:137' },
      { short: 'Mufti WP Usul al-Feqh #43', label: { en: 'Certainty is not removed by doubt', ms: 'Aplikasi kaedah keyakinan tidak hilang dengan syak' }, grade: null, url: 'https://www.muftiwp.gov.my/ms/artikel/irsyad-usul-fiqh/3917-irsyad-usul-al-feqh-siri-ke-43-makna-dan-aplikasi-kaedah-keyakinan-tidak-hilang-dengan-syak' },
      { short: 'Mufti WP Irsyad #787', label: { en: 'Doubt over order of wudu and hadath', ms: 'Syak berhadas sebelum atau selepas wuduk' }, grade: null, url: 'https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/5689-irsyad-al-fatwa-siri-ke-787-hukum-syak-sama-ada-berhadas-sebelum-atau-selepas-berwuduk' },
    ],
    approvedBy: null,
  },
  {
    id: 'purity.wudu-made',
    domain: 'purity',
    title: { en: 'Unsure if I made wudu', ms: 'Ragu sudah ambil wuduk atau belum' },
    question: {
      en: 'You know you were without wudu. Can you use water now?',
      ms: 'Anda tahu anda berhadas sebelum ini. Boleh gunakan air sekarang?',
    },
    hollow: {
      outcome: 'stop',
      answerLabel: { en: 'Yes, water is available', ms: 'Ya, air ada dan selamat' },
      key: { en: 'Make wudu now, then pray.', ms: 'Ambil wuduk dahulu, kemudian solat.' },
      rest: { en: 'The certain state was no wudu. Wash once cleanly.', ms: 'Keadaan yakin ialah berhadas. Berwuduk sekali dengan tenang.' },
    },
    solid: {
      outcome: 'ask',
      answerLabel: { en: 'No water, or water causes harm', ms: 'Tiada air atau air memudaratkan' },
      key: { en: 'Ask a scholar about tayammum.', ms: 'Tanya ustaz tentang tayamum.' },
      rest: { en: 'Dry purification has its own conditions.', ms: 'Tayamum mempunyai syarat-syarat khusus.' },
    },
    maximArabic: 'اليَقِينُ لَا يُزَالُ بِالشَّكِّ',
    maximText: { en: 'You stay on what you were certain of (needing wudu).', ms: 'Anda kekal atas keadaan yang diyakini (berhadas).' },
    schoolNote: null,
    limits: [
      { en: 'If you keep repeating wudu multiple times for one prayer, stop and seek guidance for waswas.', ms: 'Jika anda mengulang wuduk berkali-kali untuk satu solat, berhenti dan dapatkan bimbingan waswas.' },
    ],
    evidence: [
      { short: 'Quran 5:6', label: { en: 'When you rise up for prayer, perform wudu', ms: 'Apabila hendak mendirikan solat, basuhlah anggota wuduk' }, grade: null, url: 'https://quran.com/5/6' },
      { short: 'Al-Suyuti, al-Ashbah p. 51', label: { en: 'Certain of hadath and doubts purity: he is in hadath', ms: 'Yakin berhadas dan ragu suci: dia masih berhadas' }, grade: null, url: 'https://shamela.ws/book/21719/49' },
      { short: 'Mufti WP Irsyad #787', label: { en: 'When unsure of state, make wudu', ms: 'Jika tidak tahu keadaan, hendaklah berwuduk' }, grade: null, url: 'https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/5689-irsyad-al-fatwa-siri-ke-787-hukum-syak-sama-ada-berhadas-sebelum-atau-selepas-berwuduk' },
    ],
    approvedBy: null,
  },
  {
    id: 'purity.rewash-three',
    domain: 'purity',
    title: { en: 'Washing a limb past three times', ms: 'Membasuh anggota wuduk melebihi tiga kali' },
    question: {
      en: 'Has water already covered the limb three times?',
      ms: 'Adakah air sudah meratai anggota itu sebanyak tiga kali?',
    },
    hollow: {
      outcome: 'stop',
      answerLabel: { en: 'Yes, three times done', ms: 'Ya, sudah tiga kali' },
      key: { en: 'Three is the limit. Stop washing.', ms: 'Tiga kali hadnya. Berhenti membasuh.' },
      rest: { en: 'Turn off the tap. Your wudu is complete.', ms: 'Tutup paip. Wuduk anda telah sempurna.' },
    },
    solid: {
      outcome: 'ask',
      answerLabel: { en: 'Real barrier on skin (paint, glue)', ms: 'Ada penghalang nyata (cat, gam)' },
      key: { en: 'Remove the barrier first.', ms: 'Tanggalkan penghalang dahulu.' },
      rest: { en: 'Ask a scholar if you are unsure whether a substance blocks water.', ms: 'Rujuk ustaz jika ragu sama ada bahan itu menghalang air.' },
    },
    maximArabic: 'اليَقِينُ لَا يُزَالُ بِالشَّكِّ',
    maximText: { en: 'Once water covers the limb, the obligation is met.', ms: 'Setelah air meratai anggota, kewajipan telah tertunai.' },
    schoolNote: {
      en: "In the Shafi'i school, exceeding three washes is disliked (makruh) while the wudu remains valid.",
      ms: "Dalam mazhab Syafi'i, melebihi tiga basuhan adalah makruh namun wuduk tetap sah.",
    },
    limits: [
      { en: 'Do not ignore a visible waterproof barrier such as paint, glue or thick glitter.', ms: 'Jangan abaikan penghalang kalis air yang nyata seperti cat atau gam.' },
    ],
    evidence: [
      { short: "Sunan an-Nasa'i 140", label: { en: 'Whoever does more than three has gone to extremes', ms: 'Sesiapa melebihi tiga kali telah melampaui batas' }, grade: 'Hasan (Darussalam)', url: 'https://sunnah.com/nasai:140' },
      { short: 'Sunan Abi Dawud 96', label: { en: 'People who exceed the limits in purification', ms: 'Golongan yang melampaui batas dalam bersuci' }, grade: 'Sahih (Al-Albani)', url: 'https://sunnah.com/abudawud:96' },
      { short: 'Mufti WP Irsyad #417', label: { en: 'Ruling on washing wudu limbs more than three times', ms: 'Hukum membasuh anggota wuduk lebih tiga kali' }, grade: null, url: 'https://muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/4175-irsyad-fatwa-siri-ke-417-hukum-membasuh-anggota-wuduk-lebih-tiga-kali' },
    ],
    approvedBy: null,
  },
  {
    id: 'purity.istinja-drops',
    domain: 'purity',
    title: { en: 'Uncertain drops after toilet', ms: 'Waswas titisan selepas ke tandas' },
    question: {
      en: 'Did you confirm urine exited, or is it only a feeling?',
      ms: 'Adakah anda pasti air kencing keluar, atau sekadar rasa?',
    },
    hollow: {
      outcome: 'proceed',
      answerLabel: { en: 'Only a feeling, not certain', ms: 'Sekadar rasa, tidak pasti' },
      key: { en: 'Not certain? Ignore it. Wudu stands.', ms: 'Tidak pasti? Abaikan. Wuduk kekal sah.' },
      rest: { en: 'Sprinkling water after istinja is Sunnah to repel this doubt.', ms: 'Merinjis air selepas istinjak ialah sunnah untuk menolak waswas.' },
    },
    solid: {
      outcome: 'ask',
      answerLabel: { en: 'Confirmed wetness or chronic leakage', ms: 'Pasti basah atau kencing tidak lawas' },
      key: { en: 'Wash it, or ask a scholar and doctor.', ms: 'Basuh, atau rujuk ustaz dan doktor.' },
      rest: { en: 'Chronic leakage (salis al-bawl) has easier excused-person rules.', ms: 'Kencing tidak lawas mempunyai hukum rukhsah tersendiri.' },
    },
    maximArabic: 'اليَقِينُ لَا يُزَالُ بِالشَّكِّ',
    maximText: { en: 'Doubt and illusion do not break wudu.', ms: 'Syak dan sangkaan tidak membatalkan wuduk.' },
    schoolNote: null,
    limits: [
      { en: 'If you actually see and know wetness is urine, wash it and renew wudu.', ms: 'Jika anda benar-benar melihat dan pasti ia air kencing, basuh dan berwuduk semula.' },
      { en: 'Recurring medical leakage should be reviewed with a scholar and doctor.', ms: 'Kebocoran berterusan perlu dirujuk kepada ustaz dan doktor.' },
    ],
    evidence: [
      { short: 'Sunan Abi Dawud 166', label: { en: 'Sprinkling water after wudu', ms: 'Merinjis air selepas berwuduk' }, grade: 'Sahih (Al-Albani)', url: 'https://sunnah.com/abudawud:166' },
      { short: 'Mufti WP Irsyad #200', label: { en: 'Sprinkling water after istinja to repel waswas', ms: 'Merinjis air selepas istinjak untuk menolak waswas' }, grade: null, url: 'https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/806-irsyad-al-fatwa-siri-ke-200-cara-menyucikan-telefon-bimbit-yang-ditimpa-najis' },
      { short: 'Mufti WP Irsyad #148', label: { en: 'Rules for urinary incontinence (salis al-bawl)', ms: 'Hukum wuduk bagi kencing tidak lawas' }, grade: null, url: 'https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/1841-irsyad-al-fatwa-ke-148-wudhu-bagi-mereka-yang-kencing-tidak-lawas-salisi-al-baul-dan-hukum-berimamkan-mereka' },
    ],
    approvedBy: null,
  },
  {
    id: 'purity.ghusl-done',
    domain: 'purity',
    title: { en: 'Did ghusl reach everywhere?', ms: 'Adakah mandi wajib sudah rata?' },
    question: {
      en: 'Did you finish pouring water over your whole body with intention?',
      ms: 'Adakah anda selesai meratakan air ke seluruh badan dengan niat?',
    },
    hollow: {
      outcome: 'proceed',
      answerLabel: { en: 'Yes, just doubting afterwards', ms: 'Ya, cuma ragu selepas selesai' },
      key: { en: 'Water ran over you. Ghusl done.', ms: 'Air sudah rata. Mandi wajib selesai.' },
      rest: { en: 'Do not repeat the bath. Move on calmly.', ms: 'Jangan ulang mandi. Teruskan ibadah dengan tenang.' },
    },
    solid: {
      outcome: 'ask',
      answerLabel: { en: 'Certain a specific spot stayed dry', ms: 'Pasti satu tempat kekal kering' },
      key: { en: 'Wash that dry spot only.', ms: 'Basuh bahagian kering itu sahaja.' },
      rest: { en: 'Ask a scholar if you are unsure whether ghusl was required.', ms: 'Tanya ustaz jika ragu sama ada mandi wajib diperlukan.' },
    },
    maximArabic: 'اليَقِينُ لَا يَزُولُ بِالشَّكِّ',
    maximText: { en: 'Later doubt does not lift a completed ghusl.', ms: 'Syak selepas selesai tidak membatalkan mandi yang sah.' },
    schoolNote: {
      en: "Shafi'i obligatory pillars: intention, removing any najis, and water reaching all hair and skin. Hanafi/Hanbali schools also require rinsing mouth and nose.",
      ms: "Rukun mandi wajib Syafi'i: niat, buang najis, dan meratakan air ke seluruh rambut dan kulit.",
    },
    limits: [
      { en: 'If you know for sure a spot stayed dry or covered by a barrier, simply wash that spot.', ms: 'Jika pasti satu kawasan kekal kering atau berhalang, basuh kawasan itu.' },
    ],
    evidence: [
      { short: 'Quran 5:6', label: { en: 'If in full impurity, purify yourselves', ms: 'Jika berjunub, maka bersucilah dengan mandi' }, grade: null, url: 'https://quran.com/5/6' },
      { short: 'Sahih al-Bukhari 248', label: { en: "The Prophet's ghusl over head and whole body", ms: 'Cara mandi wajib Nabi SAW ke kepala dan seluruh badan' }, grade: null, url: 'https://sunnah.com/bukhari:248' },
      { short: 'Sahih Muslim 330a', label: { en: 'Three handfuls over the head then water over body', ms: 'Tiga cedokan ke kepala kemudian ratakan air ke badan' }, grade: null, url: 'https://sunnah.com/muslim:330a' },
      { short: 'Mufti WP Al-Kafi #1339', label: { en: 'Ruling on repeating ghusl out of doubt', ms: 'Hukum mengulangi mandi wajib kerana waswas' }, grade: null, url: 'https://muftiwp.gov.my/ms/artikel/al-kafi-li-al-fatawi/3620-al-kafi-1339-hukum-mengulangi-mandi-wajib-yang-dilakukan-secara-ala-kadar' },
    ],
    approvedBy: null,
  },
  {
    id: 'purity.najis-spot',
    domain: 'purity',
    title: { en: 'Uncertain spot on clothes or floor', ms: 'Kesan diragui pada pakaian atau lantai' },
    question: {
      en: 'Do you see a clear sign of impurity (smell, colour) or know its impure source?',
      ms: 'Adakah wujud bau atau warna najis yang jelas, atau anda melihat sumbernya?',
    },
    hollow: {
      outcome: 'proceed',
      answerLabel: { en: 'No clear proof, only guessing', ms: 'Tiada bukti jelas, sekadar sangkaan' },
      key: { en: 'It is pure. Move on.', ms: 'Ia suci. Teruskan urusan.' },
      rest: { en: 'Things remain pure until impurity is clearly established.', ms: 'Hukum asal sesuatu adalah suci sehingga terbukti bernajis.' },
    },
    solid: {
      outcome: 'ask',
      answerLabel: { en: 'Yes, clear sign or saw the source', ms: 'Ya, tanda jelas atau nampak sumber' },
      key: { en: 'Wash it cleanly, or ask a scholar.', ms: 'Basuh dengan bersih, atau tanya ustaz.' },
      rest: { en: 'Ask a local scholar if you need guidance on severe impurity (sertu).', ms: 'Rujuk ustaz setempat untuk panduan sertu jika berkaitan najis mughallazah.' },
    },
    maximArabic: 'الأَصْلُ بَقَاءُ مَا كَانَ عَلَى مَا كَانَ',
    maximText: { en: 'The default is that a thing stays on its original state of purity.', ms: 'Asalnya sesuatu kekal atas keadaannya yang suci.' },
    schoolNote: null,
    limits: [
      { en: 'Do not apply if you saw an impure source (e.g., an animal urinating in the puddle) or detect clear smell/colour.', ms: 'Jangan guna jika anda melihat sumber najis atau mengesan bau dan warna najis yang jelas.' },
    ],
    evidence: [
      { short: 'Mufti WP Irsyad #391', label: { en: 'Severe waswas on stepping in possible filth: pure without proof', ms: 'Waswas tahap teruk: kekal suci tanpa bukti jelas' }, grade: null, url: 'https://muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/4086-irsyad-al-fatwa-siri-ke-391-was-was-tahap-teruk' },
      { short: 'Mufti WP Al-Kafi #1458', label: { en: 'Doubtful water splash on clothes is treated as pure', ms: 'Percikan air diragui kesuciannya dihukum suci' }, grade: null, url: 'https://muftiwp.gov.my/ms/artikel/al-kafi-li-al-fatawi/3851-al-kafi-1458-terkena-percikan-air-diragui-kesuciannya' },
    ],
    approvedBy: null,
  },

  // --- In-Prayer Doubts (3 checks from cook/research/fiqh-ruleset.md) ---
  {
    id: 'prayer.in-wind',
    domain: 'prayer',
    title: { en: 'Felt movement during prayer (wind)', ms: 'Terasa sesuatu dalam solat (angin)' },
    question: {
      en: 'Are you certain wind exited, or was there no sound and no smell?',
      ms: 'Adakah anda pasti angin keluar, atau tiada bunyi dan tiada bau?',
    },
    hollow: {
      outcome: 'proceed',
      answerLabel: { en: 'No sound, no smell, not sure', ms: 'Tiada bunyi, tiada bau, ragu' },
      key: { en: 'Stay in prayer. No sound, no smell.', ms: 'Teruskan solat. Tiada bunyi, tiada bau.' },
      rest: { en: 'Treat muscle movement as nothing without certainty.', ms: 'Gerakan otot tanpa keyakinan tidak membatalkan solat.' },
    },
    solid: {
      outcome: 'ask',
      answerLabel: { en: 'Certain wind passed, or medical condition', ms: 'Pasti kentut, atau masalah kesihatan' },
      key: { en: 'Renew wudu, or ask a scholar.', ms: 'Ambil wuduk semula, atau tanya ustaz.' },
      rest: { en: 'If passing wind is continuous medically, ask a scholar about excused-person rules.', ms: 'Jika angin keluar berterusan kerana penyakit, rujuk ustaz tentang hukum daim al-hadath.' },
    },
    maximArabic: 'لاَ يَنْصَرِفْ حَتَّى يَسْمَعَ صَوْتًا أَوْ يَجِدَ رِيحًا',
    maximText: { en: 'He should not leave his prayer unless he hears a sound or notices a smell.', ms: 'Jangan keluar dari solat sehingga mendengar bunyi atau menghidu bau.' },
    schoolNote: null,
    limits: [
      { en: 'Sound and smell represent certainty: if you are certain wind passed even silently, wudu is broken.', ms: 'Bunyi dan bau mewakili keyakinan: jika anda pasti angin keluar walaupun senyap, wuduk batal.' },
    ],
    evidence: [
      { short: 'Sahih al-Bukhari 137', label: { en: 'Imagined passing wind during prayer', ms: 'Terasa seolah keluar angin ketika solat' }, grade: null, url: 'https://sunnah.com/bukhari:137' },
      { short: 'Sahih Muslim 362', label: { en: 'Pain in abdomen with doubt inside mosque', ms: 'Sakit perut dan syak keluar angin di masjid' }, grade: null, url: 'https://sunnah.com/muslim:362' },
      { short: 'Mufti WP Al-Kafi #415', label: { en: 'Waswas about passing wind in prayer', ms: 'Waswas kentut dalam solat' }, grade: null, url: 'https://muftiwp.gov.my/ms/artikel/al-kafi-li-al-fatawi/1254-al-kafi-415-was-was-kentut-dalam-solat' },
    ],
    approvedBy: null,
  },
  {
    id: 'prayer.mid-rakaat',
    domain: 'prayer',
    title: { en: "Unsure of rak'ah count mid-prayer", ms: 'Lupa bilangan rakaat semasa solat' },
    question: {
      en: 'Are you praying alone right now and genuinely unsure (e.g. 3rd or 4th)?',
      ms: 'Adakah anda solat sendirian dan keliru antara dua bilangan (cth. 3 atau 4)?',
    },
    hollow: {
      outcome: 'proceed',
      answerLabel: { en: 'Yes, praying alone', ms: 'Ya, solat sendirian' },
      key: { en: 'Take the lower count. Add sujud sahwi.', ms: 'Ambil bilangan kurang. Tambah sujud sahwi.' },
      rest: { en: 'Build on the certain number and make two prostrations before salam.', ms: 'Bina atas bilangan yang diyakini dan sujud sahwi sebelum salam.' },
    },
    solid: {
      outcome: 'ask',
      answerLabel: { en: 'Following an imam, or happens every prayer', ms: 'Mengikut imam, atau berlaku setiap solat' },
      key: { en: 'Ask your imam or local scholar.', ms: 'Tanya imam atau ustaz setempat.' },
      rest: { en: 'Following an imam and chronic doubt carry different rules.', ms: 'Solat berjemaah dan waswas berterusan mempunyai hukum berbeza.' },
    },
    maximArabic: 'فَلْيَطْرَحِ الشَّكَّ وَلْيَبْنِ عَلَى مَا اسْتَيْقَنَ',
    maximText: { en: 'Cast aside doubt and build on what you are sure of.', ms: 'Buang syak dan bina atas bilangan yang diyakini.' },
    schoolNote: {
      en: "Default follows Shafi'i school (take the lower count, sujud sahwi before salam). In the Hanafi school, recurring doubt follows the stronger inclination.",
      ms: "Asas mengikut mazhab Syafi'i (ambil bilangan kurang, sujud sahwi sebelum salam). Mazhab Hanafi mengikut sangkaan kuat jika pernah berlaku.",
    },
    limits: [
      { en: 'Different rules apply when praying behind an imam.', ms: 'Hukum berbeza apabila solat sebagai makmum di belakang imam.' },
    ],
    evidence: [
      { short: 'Sahih Muslim 571a', label: { en: 'Cast aside doubt, build on certainty, two prostrations before salam', ms: 'Buang syak, bina atas yakin, dua sujud sebelum salam' }, grade: null, url: 'https://sunnah.com/muslim:571a' },
      { short: "Jami' at-Tirmidhi 398", label: { en: 'Count one or two as one; three or four as three', ms: 'Ragu satu atau dua, kira satu; tiga atau empat, kira tiga' }, grade: 'Hasan (Darussalam)', url: 'https://sunnah.com/tirmidhi:398' },
      { short: 'Mufti WP Al-Kafi #235', label: { en: 'Dealing with waswas in worship', ms: 'Menangani waswas dalam ibadat' }, grade: null, url: 'https://muftiwp.gov.my/ms/artikel/al-kafi-li-al-fatawi/1757-was-was-dalam-ibadat' },
    ],
    approvedBy: null,
  },
  {
    id: 'prayer.takbir-niyyah',
    domain: 'prayer',
    title: { en: 'Repeating opening takbir or intention', ms: 'Mengulang takbiratul ihram atau niat' },
    question: {
      en: 'Did you say Allahu Akbar once intending this prayer, and now feel an urge to restart?',
      ms: 'Adakah anda sudah melafaz Allahu Akbar sekali dengan niat solat ini, lalu rasa mahu ulang?',
    },
    hollow: {
      outcome: 'proceed',
      answerLabel: { en: 'Yes, already said it once', ms: 'Ya, sudah lafaz sekali' },
      key: { en: 'One takbir is enough. Keep praying.', ms: 'Satu takbir memadai. Teruskan solat.' },
      rest: { en: 'Repeating opening takbirs can itself break the prayer.', ms: 'Mengulang takbiratul ihram boleh membatalkan solat.' },
    },
    solid: {
      outcome: 'ask',
      answerLabel: { en: 'Intended the wrong prayer, or never said takbir', ms: 'Tersalah niat solat atau belum bertakbir' },
      key: { en: 'Start cleanly once, or ask a scholar.', ms: 'Mulakan sekali dengan tenang, atau tanya ustaz.' },
      rest: { en: 'If you started the wrong obligatory prayer, begin the intended prayer cleanly.', ms: 'Jika tersalah niat solat fardu, mulakan solat yang betul dengan tenang.' },
    },
    maximArabic: 'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ',
    maximText: { en: 'Actions are judged by intentions. Intention lives in the heart.', ms: 'Segala amalan bergantung pada niat di dalam hati.' },
    schoolNote: {
      en: "Mufti WP Irsyad #512 quotes al-Nawawi (al-Majmu' 3/298): saying multiple opening takbirs with opening intention enters on odd counts and voids on even counts.",
      ms: "Mufti WP Irsyad #512 memetik al-Nawawi: mengulang takbir dengan niat ihram menjadikan takbir ganjil sah dan genap terbatal.",
    },
    limits: [
      { en: 'Does not apply if you genuinely intended the wrong prayer (e.g. Asr instead of Dhuhr).', ms: 'Tidak terpakai jika benar-benar tersalah niat waktu solat.' },
    ],
    evidence: [
      { short: 'Sahih al-Bukhari 1', label: { en: 'Actions are by intentions', ms: 'Sesungguhnya amalan bergantung kepada niat' }, grade: null, url: 'https://sunnah.com/bukhari:1' },
      { short: 'Sahih Muslim 2203a', label: { en: 'Seek refuge from whispers interfering in prayer', ms: 'Mohon perlindungan daripada gangguan syaitan dalam solat' }, grade: null, url: 'https://sunnah.com/muslim:2203a' },
      { short: 'Mufti WP Irsyad #512', label: { en: 'Ruling on saying takbiratul ihram twice', ms: 'Hukum melakukan takbiratul ihram sebanyak dua kali' }, grade: null, url: 'https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/4507-irsyad-al-fatwa-siri-ke-512-hukum-melakukan-takbiratul-ihram-sebanyak-dua-kali' },
      { short: 'Mufti WP Al-Kafi #1009', label: { en: 'Doubt about intention during prayer', ms: 'Semasa solat datang syak tentang niat' }, grade: null, url: 'https://www.muftiwp.gov.my/ms/artikel/al-kafi-li-al-fatawi/2961-al-kafi-1009-semasa-solat-datang-syak-tentang-niat-solat' },
    ],
    approvedBy: null,
  },

  // --- Fasting / Puasa (2 RAW-verified checks) ---
  {
    id: 'fasting.forgot-ate',
    domain: 'fasting',
    title: { en: 'Ate or drank forgetfully while fasting', ms: 'Termakan atau terminum kerana lupa' },
    question: {
      en: 'Did you genuinely forget you were fasting, and stop as soon as you remembered?',
      ms: 'Adakah anda benar-benar terlupa sedang berpuasa, dan berhenti sebaik teringat?',
    },
    hollow: {
      outcome: 'proceed',
      answerLabel: { en: 'Yes, genuinely forgot and stopped', ms: 'Ya, benar-benar lupa dan terus berhenti' },
      key: { en: 'Complete your fast. Allah fed you.', ms: 'Teruskan puasa. Allah memberi rezeki.' },
      rest: { en: 'Your fast is still valid. No qada is needed.', ms: 'Puasa anda tetap sah dan tidak perlu qada.' },
    },
    solid: {
      outcome: 'ask',
      answerLabel: { en: 'Swallowed after remembering, or unsure', ms: 'Menelan selepas teringat, atau ragu' },
      key: { en: 'Stop immediately and ask a scholar.', ms: 'Berhenti segera dan rujuk ustaz.' },
      rest: { en: 'Deliberately swallowing after remembering affects validity.', ms: 'Menelan dengan sengaja selepas teringat memberi kesan kepada sah puasa.' },
    },
    maximArabic: 'إِذَا نَسِيَ فَأَكَلَ وَشَرِبَ فَلْيُتِمَّ صَوْمَهُ، فَإِنَّمَا أَطْعَمَهُ اللَّهُ وَسَقَاهُ',
    maximText: {
      en: 'If somebody eats or drinks forgetfully, he should complete his fast, for Allah fed him and gave him drink.',
      ms: 'Sesiapa terlupa lalu makan atau minum, hendaklah dia menyempurnakan puasanya kerana Allah telah memberinya makan dan minum.',
    },
    schoolNote: null,
    limits: [
      { en: 'Spit out any food still in the mouth the moment you remember you are fasting.', ms: 'Keluarkan makanan yang masih di dalam mulut sebaik sahaja teringat sedang berpuasa.' },
    ],
    evidence: [
      { short: 'Sahih al-Bukhari 1933', label: { en: 'If a fasting person eats or drinks forgetfully, complete the fast', ms: 'Orang berpuasa makan atau minum kerana lupa hendaklah teruskan puasa' }, grade: null, url: 'https://sunnah.com/bukhari:1933' },
    ],
    approvedBy: null,
  },
  {
    id: 'fasting.saliva',
    domain: 'fasting',
    title: { en: 'Swallowing natural saliva while fasting', ms: 'Menelan air liur ketika berpuasa' },
    question: {
      en: 'Is it clean natural saliva inside your mouth, unmixed with anything else?',
      ms: 'Adakah ia air liur semula jadi yang bersih di dalam mulut tanpa bercampur benda lain?',
    },
    hollow: {
      outcome: 'proceed',
      answerLabel: { en: 'Yes, ordinary clean saliva', ms: 'Ya, air liur biasa yang bersih' },
      key: { en: 'Saliva does not break your fast.', ms: 'Air liur biasa tidak membatalkan puasa.' },
      rest: { en: 'Do not keep spitting compulsively. Your fast stands.', ms: 'Tidak perlu meludah berkali-kali. Puasa anda sah.' },
    },
    solid: {
      outcome: 'ask',
      answerLabel: { en: 'Mixed with blood, phlegm or food bits', ms: 'Bercampur darah, kahak atau sisa makanan' },
      key: { en: 'Spit it out, or ask a scholar.', ms: 'Ludahkan keluar, atau rujuk ustaz.' },
      rest: { en: 'Swallowing foreign substances or blood deliberately can affect the fast.', ms: 'Menelan bahan asing atau darah dengan sengaja boleh menjejaskan puasa.' },
    },
    maximArabic: null,
    maximText: null,
    schoolNote: {
      en: "Mufti WP Irsyad Ramadhan #144 cites al-Nawawi (Raudhah al-Thalibin): clean natural saliva inside the mouth never breaks the fast.",
      ms: "Mufti WP Irsyad Ramadhan #144 memetik Imam al-Nawawi: air liur asli dan bersih yang kekal di tempatnya dalam mulut tidak membatalkan puasa.",
    },
    limits: [
      { en: 'Does not apply if saliva left the lips and was swallowed back, or is mixed with blood or food residue.', ms: 'Tidak terpakai jika air liur sudah keluar dari bibir atau bercampur darah dan sisa makanan.' },
    ],
    evidence: [
      { short: 'Mufti WP Ramadhan #144', label: { en: 'Does swallowing saliva invalidate fasting?', ms: 'Adakah menelan air liur membatalkan puasa?' }, grade: null, url: 'https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/edisi-ramadhan/3438-irsyad-al-fatwa-khas-ramadhan-siri-ke-144-adakah-menelan-air-liur-membatalkan-puasa' },
    ],
    approvedBy: null,
  },
];

export function rulingsByDomain(domain: DailyRulingDomain): readonly DailyRuling[] {
  return DAILY_RULINGS.filter((ruling) => ruling.domain === domain);
}
