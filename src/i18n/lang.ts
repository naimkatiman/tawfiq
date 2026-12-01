import { isLang, otherLang, type Lang } from '../contract';
import { appText } from './strings';

const MALAY_PREFIX = 'ms';

/**
 * The interface language at startup. A stored choice wins, because a person who switched
 * once should not be switched back by the phone's setting. Without one, Malay when the
 * browser's tag starts with `ms` ("ms", "ms-MY", "MS_my"), English for everything else,
 * including a missing or empty tag.
 */
export function detectLang(navigatorLanguage: string | null | undefined, stored: string | null | undefined): Lang {
  if (typeof stored === 'string' && isLang(stored)) return stored;
  const tag = typeof navigatorLanguage === 'string' ? navigatorLanguage.trim().toLowerCase() : '';
  return tag.startsWith(MALAY_PREFIX) ? 'ms' : 'en';
}

/** The toggle's label: it names the language it switches to, never the current one (section 5). */
export function toggleLabel(current: Lang): string {
  return appText(otherLang(current) === 'ms' ? 'toggle.toMs' : 'toggle.toEn', current);
}
