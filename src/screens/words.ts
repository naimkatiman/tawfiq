/**
 * The few interface words a screen model needs that `src/i18n/strings.ts` does not hold yet:
 * the status on the citation chip, the part of the day after a clock time, the name of a
 * source's school, and the sentence the source view owes a phone that states no compass
 * accuracy (spec 6.3).
 *
 * They live here only so the screens are complete. They belong with the other fixed strings,
 * and each is an `Authored` in the same shape so the i18n leaf can take them over unchanged.
 * EVERY ONE IS AN AI DRAFT: `approvedBy` is null, and the Malay needs a native check.
 */
import type { Authored, L10n, School } from '../contract';

/** Words the spec itself prints: "Al-Kafi 2048 · draft", "Kompas telefon · draf", "4:41 pm", "4:41 petang". */
const SPEC = 'ai:spec-reviser';
/** Words the spec leaves out and this leaf had to choose. */
const OWN = 'ai:screens-builder';

const draft = (text: string, author: string): Authored => ({ text, author, approvedBy: null });
const both = (en: string, ms: string, author: string, msAuthor: string = author): L10n => ({ en: draft(en, author), ms: draft(ms, msAuthor) });

export const WORDS = {
  // The chip is `short · status` (L12). The spec shows the draft status only.
  'chip.draft': both('draft', 'draf', SPEC),
  'chip.reviewed': both('reviewed', 'disemak', OWN),

  // The 12 hour clock of the sealed line. English halves the day, Malay names four parts of it.
  'time.am': both('am', 'pagi', OWN),
  'time.pm': both('pm', 'petang', SPEC),
  'time.midday': both('pm', 'tengah hari', SPEC, OWN),
  'time.night': both('pm', 'malam', SPEC, OWN),

  // A source row names the school of its text when that is not the entry's own (E10).
  'school.hanafi': both('Hanafi school', 'Mazhab Hanafi', OWN),
  'school.maliki': both('Maliki school', 'Mazhab Maliki', OWN),
  'school.hanbali': both('Hanbali school', 'Mazhab Hanbali', OWN),

  // Section 6.3: on a phone that states no accuracy, "the source view says the phone gives no accuracy figure".
  'source.noAccuracy': { en: draft('This phone gives no accuracy figure.', OWN), ms: null },
} as const satisfies Readonly<Record<string, L10n>>;

export type WordKey = keyof typeof WORDS;

/** The text of one word. A line with no Malay falls back to English, as `appText` does. */
export function word(key: WordKey, lang: keyof L10n): string {
  const line: L10n = WORDS[key];
  const authored = line[lang] ?? line.en;
  if (authored === null) throw new Error(`The word ${key} has no text in any language`);
  return authored.text;
}

/** The schools a source row can name beyond the one `src/i18n` already has a string for. */
export const OTHER_SCHOOL: Readonly<Record<Exclude<School, 'shafii'>, WordKey>> = {
  hanafi: 'school.hanafi',
  maliki: 'school.maliki',
  hanbali: 'school.hanbali',
};
