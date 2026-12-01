/**
 * What every screen model shares: the language it is written in, the top bar, and the pieces
 * a verdict, a sealed repeat and a handover all carry (the draft line, the chip).
 */
import { otherLang, type AppState, type Backdrop, type Chip, type DoorState, type Entry, type Lang, type Ruleset, type SourceFocus, type TopBar } from '../contract';
import { toggleLabel } from '../i18n/lang';
import { appText } from '../i18n/strings';
import type { Token } from './doors';
import { word } from './words';

/** The three arguments of `describeScreen`, passed down as one. */
export interface Frame {
  readonly state: AppState;
  readonly lang: Lang;
  readonly ruleset: Ruleset;
}

export const INK: Backdrop = { kind: 'ink', glow: 'falloff' };

/** The wordmark is S01's. Every other screen has the close control, named for a screen reader. */
export function topBar(lang: Lang, privacy: TopBar['privacy'], lead: TopBar['lead']['kind'] = 'close'): TopBar {
  return {
    lead: lead === 'wordmark' ? { kind: 'wordmark' } : { kind: 'close', label: appText('action.close', lang) },
    privacy,
    toggle: { to: otherLang(lang), label: toggleLabel(lang) },
  };
}

export interface Shared {
  readonly lang: Lang;
  readonly top: TopBar | null;
  readonly backdrop: Backdrop;
  readonly door: DoorState;
  readonly announce: string | null;
}

/** The fields of `ModelBase`, with the usual top bar: close control, nothing live. */
export function shared(lang: Lang, door: DoorState, patch: Partial<Omit<Shared, 'lang' | 'door'>> = {}): Shared {
  return { lang, top: topBar(lang, 'off'), backdrop: INK, announce: null, ...patch, door };
}

/** The draft mark on the door (L11): a hollow washer until what is on screen is signed and approved. */
export const tokenOf = (draft: boolean): Token => (draft ? 'hollow' : 'solid');

/** The fixed draft line of every verdict, question, sealed and handover screen, or nothing once signed. */
export const draftLine = (draft: boolean, lang: Lang): string | null => (draft ? appText('draft.line', lang) : null);

/** L12: the short name of the entry's first source, a middle dot, and its status. */
export function chipOf(entry: Entry, lang: Lang, draft: boolean, opens: SourceFocus): Chip {
  const [first] = entry.evidence;
  if (first === undefined) throw new Error(`${entry.id} cites no source, so it has no chip (L10)`);
  const short = lang === 'ms' ? (first.shortMs ?? first.short) : first.short;
  return { text: `${short} · ${word(draft ? 'chip.draft' : 'chip.reviewed', lang)}`, opens };
}
