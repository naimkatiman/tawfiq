/**
 * Curated daily Muslim adhkar and du'a with verified Arabic text from sunnah.com.
 *
 * Every Arabic quote and reference URL below was verified directly on sunnah.com.
 * Malay translations are AI drafts (`approvedBy: null`) awaiting native/scholar review.
 */
import type { Lang } from '../contract';

export const ADHKAR_GROUPS = ['morning', 'evening', 'afterPrayer', 'sleep', 'daily'] as const;
export type AdhkarGroup = (typeof ADHKAR_GROUPS)[number];

export interface DhikrItem {
  readonly id: string;
  readonly group: AdhkarGroup;
  readonly title: Readonly<Record<Lang, string>>;
  readonly arabic: string;
  readonly transliteration: string;
  readonly translation: Readonly<Record<Lang, string>>;
  readonly target: number;
  readonly sourceShort: string;
  readonly url: string;
}

export const ADHKAR_GROUP_LABELS: Readonly<Record<AdhkarGroup, Readonly<Record<Lang, string>>>> = {
  morning: { en: 'Morning', ms: 'Pagi' },
  evening: { en: 'Evening', ms: 'Petang' },
  afterPrayer: { en: 'After prayer', ms: 'Selepas solat' },
  sleep: { en: 'Sleep', ms: 'Tidur' },
  daily: { en: 'Daily acts', ms: 'Harian' },
};

export const ADHKAR_ITEMS: readonly DhikrItem[] = [
  // Morning
  {
    id: 'morning.sayyid',
    group: 'morning',
    title: { en: 'Master supplication for forgiveness', ms: 'Sayyidul Istighfar' },
    arabic:
      'اللَّهُمَّ أَنْتَ رَبِّي لاَ إِلَهَ إِلاَّ أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَىَّ وَأَبُوءُ لَكَ بِذَنْبِي، فَاغْفِرْ لِي، فَإِنَّهُ لاَ يَغْفِرُ الذُّنُوبَ إِلاَّ أَنْتَ',
    transliteration:
      "Allahumma Anta Rabbi la ilaha illa Anta, khalaqtani wa ana 'abduka, wa ana 'ala 'ahdika wa wa'dika mastata'tu, a'udhu bika min sharri ma sana'tu, abu'u laka bini'matika 'alayya wa abu'u laka bidhanbi, faghfir li fa innahu la yaghfirudh-dhunuba illa Anta.",
    translation: {
      en: 'O Allah, You are my Lord, none has the right to be worshipped except You. You created me and I am Your servant, faithful to Your covenant as best I can. I seek refuge in You from the evil I have done, acknowledge Your blessings and my sin, so forgive me, for none forgives sins except You.',
      ms: 'Ya Allah, Engkaulah Tuhanku, tiada Tuhan selain Engkau. Engkau menciptakanku dan aku hamba-Mu, aku berpegang pada janji-Mu sedaya upayaku. Aku berlindung dengan-Mu daripada kejahatan perbuatanku, aku mengakui nikmat-Mu dan dosaku, maka ampunilah aku kerana tiada yang mengampuni dosa melainkan Engkau.',
    },
    target: 1,
    sourceShort: 'Sahih al-Bukhari 6306',
    url: 'https://sunnah.com/bukhari:6306',
  },
  {
    id: 'morning.protection',
    group: 'morning',
    title: { en: 'Protection from sudden harm', ms: 'Perlindungan daripada mudarat' },
    arabic: 'بِسْمِ اللَّهِ الَّذِي لاَ يَضُرُّ مَعَ اسْمِهِ شَىْءٌ فِي الأَرْضِ وَلاَ فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
    transliteration: "Bismillahil-ladhi la yadurru ma'asmihi shay'un fil-ardi wa la fis-sama'i wa Huwas-Sami'ul-'Alim.",
    translation: {
      en: 'In the name of Allah, with Whose name nothing on earth or in heaven can cause harm, and He is the All-Hearing, All-Knowing.',
      ms: 'Dengan nama Allah yang bersama nama-Nya tiada sesuatu pun di bumi mahupun di langit dapat memudaratkan, dan Dialah Yang Maha Mendengar lagi Maha Mengetahui.',
    },
    target: 3,
    sourceShort: 'Sunan Abi Dawud 5088 · Sahih',
    url: 'https://sunnah.com/abudawud:5088',
  },
  {
    id: 'morning.tasbih100',
    group: 'morning',
    title: { en: 'Glory and praise to Allah', ms: 'Tasbih harian seratus kali' },
    arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    transliteration: 'SubhanAllahi wa bihamdihi.',
    translation: {
      en: 'Glory be to Allah and praise be to Him.',
      ms: 'Maha Suci Allah dan segala puji bagi-Nya.',
    },
    target: 100,
    sourceShort: 'Sahih al-Bukhari 6405',
    url: 'https://sunnah.com/bukhari:6405',
  },

  // Evening
  {
    id: 'evening.protection',
    group: 'evening',
    title: { en: 'Evening protection from harm', ms: 'Perlindungan waktu petang' },
    arabic: 'بِسْمِ اللَّهِ الَّذِي لاَ يَضُرُّ مَعَ اسْمِهِ شَىْءٌ فِي الأَرْضِ وَلاَ فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
    transliteration: "Bismillahil-ladhi la yadurru ma'asmihi shay'un fil-ardi wa la fis-sama'i wa Huwas-Sami'ul-'Alim.",
    translation: {
      en: 'In the name of Allah, with Whose name nothing on earth or in heaven can cause harm, and He is the All-Hearing, All-Knowing.',
      ms: 'Dengan nama Allah yang bersama nama-Nya tiada sesuatu pun di bumi atau di langit dapat memudaratkan, dan Dialah Yang Maha Mendengar lagi Maha Mengetahui.',
    },
    target: 3,
    sourceShort: 'Sunan Abi Dawud 5088 · Sahih',
    url: 'https://sunnah.com/abudawud:5088',
  },
  {
    id: 'evening.refuge',
    group: 'evening',
    title: { en: 'Refuge in the perfect words of Allah', ms: 'Mohon perlindungan kalimat sempurna Allah' },
    arabic: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',
    transliteration: "A'udhu bikalimatillahit-tammati min sharri ma khalaq.",
    translation: {
      en: 'I seek refuge in the perfect words of Allah from the evil of what He has created.',
      ms: 'Aku berlindung dengan kalimat-kalimat Allah yang sempurna daripada kejahatan makhluk yang diciptakan-Nya.',
    },
    target: 3,
    sourceShort: 'Sahih Muslim 2708b',
    url: 'https://sunnah.com/muslim:2708b',
  },
  {
    id: 'evening.sayyid',
    group: 'evening',
    title: { en: 'Sayyidul Istighfar before night', ms: 'Sayyidul Istighfar waktu petang' },
    arabic:
      'اللَّهُمَّ أَنْتَ رَبِّي لاَ إِلَهَ إِلاَّ أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَىَّ وَأَبُوءُ لَكَ بِذَنْبِي، فَاغْفِرْ لِي، فَإِنَّهُ لاَ يَغْفِرُ الذُّنُوبَ إِلاَّ أَنْتَ',
    transliteration:
      "Allahumma Anta Rabbi la ilaha illa Anta, khalaqtani wa ana 'abduka, wa ana 'ala 'ahdika wa wa'dika mastata'tu, a'udhu bika min sharri ma sana'tu, abu'u laka bini'matika 'alayya wa abu'u laka bidhanbi, faghfir li fa innahu la yaghfirudh-dhunuba illa Anta.",
    translation: {
      en: 'Recited with firm faith in the evening, asking Allah for forgiveness.',
      ms: 'Dibaca dengan penuh keyakinan pada waktu petang memohon keampunan Allah.',
    },
    target: 1,
    sourceShort: 'Sahih al-Bukhari 6306',
    url: 'https://sunnah.com/bukhari:6306',
  },

  // After Prayer
  {
    id: 'prayer.istighfar',
    group: 'afterPrayer',
    title: { en: 'Seeking forgiveness after salam', ms: 'Istighfar dan doa salam selepas solat' },
    arabic: 'أَسْتَغْفِرُ اللَّهَ (٣×). اللَّهُمَّ أَنْتَ السَّلاَمُ وَمِنْكَ السَّلاَمُ تَبَارَكْتَ يَا ذَا الْجَلاَلِ وَالإِكْرَامِ',
    transliteration: "Astaghfirullah (3x). Allahumma Antas-Salamu wa minkas-salamu, tabarakta ya Dhal-Jalali wal-Ikram.",
    translation: {
      en: 'I seek Allah forgiveness (3x). O Allah, You are Peace and from You comes peace; Blessed are You, O Possessor of Glory and Honour.',
      ms: 'Aku memohon ampun kepada Allah (3x). Ya Allah, Engkaulah Yang Maha Sejahtera dan daripada-Mu kesejahteraan, Maha Berkat Engkau wahai Pemilik Keagungan dan Kemuliaan.',
    },
    target: 1,
    sourceShort: 'Sahih Muslim 591',
    url: 'https://sunnah.com/muslim:591',
  },
  {
    id: 'prayer.subhanallah',
    group: 'afterPrayer',
    title: { en: 'SubhanAllah (33x)', ms: 'Tasbih SubhanAllah (33x)' },
    arabic: 'سُبْحَانَ اللَّهِ',
    transliteration: 'SubhanAllah.',
    translation: { en: 'Glory be to Allah.', ms: 'Maha Suci Allah.' },
    target: 33,
    sourceShort: 'Sahih Muslim 597a',
    url: 'https://sunnah.com/muslim:597a',
  },
  {
    id: 'prayer.alhamdulillah',
    group: 'afterPrayer',
    title: { en: 'Alhamdulillah (33x)', ms: 'Tahmid Alhamdulillah (33x)' },
    arabic: 'الْحَمْدُ لِلَّهِ',
    transliteration: 'Alhamdulillah.',
    translation: { en: 'All praise belongs to Allah.', ms: 'Segala puji bagi Allah.' },
    target: 33,
    sourceShort: 'Sahih Muslim 597a',
    url: 'https://sunnah.com/muslim:597a',
  },
  {
    id: 'prayer.allahuakbar',
    group: 'afterPrayer',
    title: { en: 'Allahu Akbar (33x)', ms: 'Takbir Allahu Akbar (33x)' },
    arabic: 'اللَّهُ أَكْبَرُ',
    transliteration: 'Allahu Akbar.',
    translation: { en: 'Allah is the Greatest.', ms: 'Allah Maha Besar.' },
    target: 33,
    sourceShort: 'Sahih Muslim 597a',
    url: 'https://sunnah.com/muslim:597a',
  },
  {
    id: 'prayer.tahlil',
    group: 'afterPrayer',
    title: { en: 'Completing the hundred (1x)', ms: 'Pelengkap seratus (1x)' },
    arabic: 'لاَ إِلَهَ إِلاَّ اللَّهُ وَحْدَهُ لاَ شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَىْءٍ قَدِيرٌ',
    transliteration: "La ilaha illAllahu wahdahu la sharika lahu, lahul-mulku wa lahul-hamdu wa Huwa 'ala kulli shay'in Qadir.",
    translation: {
      en: 'There is no god worthy of worship except Allah alone with no partner; to Him belongs dominion and praise, and He is capable of all things.',
      ms: 'Tiada Tuhan selain Allah Yang Maha Esa tanpa sekutu bagi-Nya, milik-Nya segala kerajaan dan pujian, dan Dia Maha Berkuasa atas segala sesuatu.',
    },
    target: 1,
    sourceShort: 'Sahih Muslim 597a',
    url: 'https://sunnah.com/muslim:597a',
  },

  // Sleep & Waking
  {
    id: 'sleep.before',
    group: 'sleep',
    title: { en: 'Before going to sleep', ms: 'Sebelum tidur' },
    arabic: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا',
    transliteration: 'Bismika Allahumma amutu wa ahya.',
    translation: {
      en: 'In Your name, O Allah, I die and I live.',
      ms: 'Dengan nama-Mu ya Allah, aku mati dan aku hidup.',
    },
    target: 1,
    sourceShort: 'Sahih al-Bukhari 6324',
    url: 'https://sunnah.com/bukhari:6324',
  },
  {
    id: 'sleep.waking',
    group: 'sleep',
    title: { en: 'Upon waking up', ms: 'Bangun daripada tidur' },
    arabic: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا، وَإِلَيْهِ النُّشُورُ',
    transliteration: "Al-hamdu lillahil-ladhi ahyana ba'da ma amatana, wa ilayhin-nushur.",
    translation: {
      en: 'All praise is for Allah Who gave us life after causing us to sleep, and unto Him is the resurrection.',
      ms: 'Segala puji bagi Allah yang menghidupkan kami selepas mematikan kami (tidur), dan kepada-Nya kami dibangkitkan.',
    },
    target: 1,
    sourceShort: 'Sahih al-Bukhari 6324',
    url: 'https://sunnah.com/bukhari:6324',
  },

  // Daily Acts
  {
    id: 'daily.wudu',
    group: 'daily',
    title: { en: 'After completing wudu', ms: 'Selepas berwuduk' },
    arabic: 'أَشْهَدُ أَنْ لاَ إِلَهَ إِلاَّ اللَّهُ وَحْدَهُ لاَ شَرِيكَ لَهُ وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ',
    transliteration: "Ash-hadu an la ilaha illAllahu wahdahu la sharika lahu wa ash-hadu anna Muhammadan 'abduhu wa rasuluhu.",
    translation: {
      en: 'I testify that there is no god worthy of worship except Allah alone with no partner, and Muhammad is His servant and Messenger.',
      ms: 'Aku bersaksi tiada Tuhan selain Allah Yang Maha Esa tanpa sekutu, dan aku bersaksi Muhammad itu hamba dan utusan-Nya.',
    },
    target: 1,
    sourceShort: 'Sahih Muslim 234a',
    url: 'https://sunnah.com/muslim:234a',
  },
  {
    id: 'daily.leave-home',
    group: 'daily',
    title: { en: 'Leaving home', ms: 'Keluar dari rumah' },
    arabic: 'بِسْمِ اللَّهِ تَوَكَّلْتُ عَلَى اللَّهِ، لاَ حَوْلَ وَلاَ قُوَّةَ إِلاَّ بِاللَّهِ',
    transliteration: "Bismillahi, tawakkaltu 'alAllah, la hawla wa la quwwata illa billah.",
    translation: {
      en: 'In the name of Allah, I place my trust in Allah; there is no might and no power except with Allah.',
      ms: 'Dengan nama Allah, aku bertawakal kepada Allah, tiada daya dan kekuatan melainkan dengan pertolongan Allah.',
    },
    target: 1,
    sourceShort: 'Sunan Abi Dawud 5095 · Sahih',
    url: 'https://sunnah.com/abudawud:5095',
  },
  {
    id: 'daily.eating',
    group: 'daily',
    title: { en: 'Before eating', ms: 'Sebelum makan' },
    arabic: 'بِسْمِ اللَّهِ',
    transliteration: 'Bismillah.',
    translation: {
      en: 'In the name of Allah (and eat with your right hand from what is nearest to you).',
      ms: 'Dengan nama Allah (dan makanlah dengan tangan kanan dari bahagian yang terdekat).',
    },
    target: 1,
    sourceShort: 'Sahih al-Bukhari 5376',
    url: 'https://sunnah.com/bukhari:5376',
  },
];
