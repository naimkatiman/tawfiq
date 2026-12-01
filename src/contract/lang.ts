import { memberOf } from './member';

/** Interface languages of v1 (spec section 2). Arabic appears only as quoted source text. */
export const LANGS = ['en', 'ms'] as const;
export type Lang = (typeof LANGS)[number];

export const isLang = memberOf(LANGS);

/** One value per interface language. */
export type Localized<T> = Readonly<Record<Lang, T>>;

/** The language toggle names the language it switches to, never the current one (section 5). */
export function otherLang(lang: Lang): Lang {
  return lang === 'en' ? 'ms' : 'en';
}
