/**
 * `textsOf` is the one traversal the word budgets (L17) and the screen model laws (L8, L12,
 * L15) walk. Three independent checks: it returns every string a model holds (found here by
 * a blind walk of the object), it files each under the role the laws need, and the counted
 * words of each sample screen add up to the total the spec prints for that screen.
 */
import { describe, expect, it } from 'vitest';
import { assertNever } from './never';
import { ITEM_SLOT, TIME_SLOT, WORDMARK, type ScreenModel } from './model';
import { DRAFT_LINE, MODELS } from './samples.models';
import { LAYOUT, LAYOUTS, SCREEN_IDS, type ScreenId } from './screen';
import { TEXT_ROLES, isCounted, textsOf, type ScreenText } from './texts';

/** Fields of a model that hold an id, an enum value or an address, never words on screen. */
const NOT_TEXT = new Set([
  'layout', 'screen', 'lang', 'door', 'backdrop', 'questionId', 'entryId', 'topic', 'focus',
  'opens', 'script', 'url', 'act', 'id', 'kind', 'privacy', 'to',
]);

function stringsIn(value: unknown): readonly string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(stringsIn);
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) => (NOT_TEXT.has(key) ? [] : stringsIn(child)));
}

const sorted = (values: readonly string[]): readonly string[] => [...values].sort();
const roleOf = (texts: readonly ScreenText[], slot: string): string | undefined => texts.find((t) => t.slot === slot)?.role;

/** The spec's counting rule (section 5): whitespace tokens that hold a letter or a digit. */
function words(model: ScreenModel): number {
  return textsOf(model)
    .filter((t) => isCounted(t.role))
    .flatMap((t) => t.text.replaceAll(ITEM_SLOT, ' ').split(/\s+/))
    .filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

/** "Total n of m" as printed under each screen in section 5, English, with the draft line. */
const STATED_TOTALS: Readonly<Partial<Record<ScreenId, number>>> = {
  S01: 5, S02: 12, S03: 16, S04: 21, S05: 20, S06: 24, S07: 24, S09: 5, S10: 11, S11: 3, S12: 16, S13: 16,
  S14: 11, S15: 22, S16: 49, S17: 13, S18: 12, S19: 16, S20: 25, S21: 16, S22: 21, S23: 2, S24: 3, S25: 5, S26: 12,
};
/** A line the door acts out is not drawn and not counted (17 Dec 2026): what those samples total now. */
const ACTED_TOTALS: Readonly<Partial<Record<ScreenId, number>>> = {
  S10: 9,
  S23: 0,
  S24: 0,
};
const SOURCE_BUDGET = 90;

describe('sample models', () => {
  it('cover the 26 screens, each on its own layout', () => {
    for (const id of SCREEN_IDS) {
      expect(MODELS[id].screen, id).toBe(id);
      expect(MODELS[id].layout, id).toBe(LAYOUT[id]);
    }
    expect(sorted([...new Set(SCREEN_IDS.map((id) => MODELS[id].layout))])).toEqual(sorted(LAYOUTS));
  });
});

describe('textsOf', () => {
  it('returns every string of the model, each once, and nothing else', () => {
    for (const id of SCREEN_IDS) {
      const model = MODELS[id];
      expect(sorted(textsOf(model).map((t) => t.text)), id).toEqual(sorted(stringsIn(model)));
    }
  });

  it('names each slot once per model and never returns an empty string', () => {
    for (const id of SCREEN_IDS) {
      const texts = textsOf(MODELS[id]);
      expect(new Set(texts.map((t) => t.slot)).size, id).toBe(texts.length);
      for (const t of texts) {
        expect(t.text.length, `${id} ${t.slot}`).toBeGreaterThan(0);
        expect(TEXT_ROLES, `${id} ${t.slot}`).toContain(t.role);
      }
    }
  });

  it('leaves the wordmark out: it is a constant of the frame, not model text', () => {
    expect(WORDMARK).toBe('tawfiq');
    for (const id of SCREEN_IDS) expect(textsOf(MODELS[id]).map((t) => t.text)).not.toContain(WORDMARK);
  });

  it('files verdict, question, sealed and handover wording as ruleset text (L8)', () => {
    const verdict = textsOf(MODELS.S05);
    expect([roleOf(verdict, 'key'), roleOf(verdict, 'rest'), roleOf(verdict, 'dock')]).toEqual(['ruleset', 'ruleset', 'ruleset']);
    const question = textsOf(MODELS.S03);
    expect([roleOf(question, 'question'), roleOf(question, 'hollow'), roleOf(question, 'solid')]).toEqual([
      'ruleset', 'ruleset', 'ruleset',
    ]);
    expect(roleOf(textsOf(MODELS.S07), 'title')).toBe('ruleset');
    const handover = textsOf(MODELS.S16);
    expect([roleOf(handover, 'title'), roleOf(handover, 'body'), roleOf(handover, 'routes.0.label')]).toEqual([
      'ruleset', 'ruleset', 'ruleset',
    ]);
  });

  it('files the reviewer line as app text, since no ruleset string says it', () => {
    expect(MODELS.S04.layout === 'verdict' && MODELS.S04.dock?.kind).toBe('reviewer');
    expect(roleOf(textsOf(MODELS.S04), 'dock')).toBe('app');
    expect(roleOf(textsOf(MODELS.S05), 'draft')).toBe('app');
    expect(roleOf(textsOf(MODELS.S05), 'done')).toBe('app');
  });

  it('files the chip and evidence labels where a digit is allowed, and the sealed time on its own (L15)', () => {
    expect(roleOf(textsOf(MODELS.S05), 'chip')).toBe('evidence');
    expect(roleOf(textsOf(MODELS.S16), 'chip')).toBe('evidence');
    expect(roleOf(textsOf(MODELS.S08), 'evidence.0.short')).toBe('evidence');
    expect(roleOf(textsOf(MODELS.S08), 'evidence.0.label')).toBe('evidence');
    expect(roleOf(textsOf(MODELS.S08), 'governing')).toBe('quote');
    expect(roleOf(textsOf(MODELS.S07), 'time')).toBe('time');
    const digitRoles = new Set(['evidence', 'quote', 'time', 'record']);
    for (const id of SCREEN_IDS) {
      for (const t of textsOf(MODELS[id])) {
        if (/\d/.test(t.text)) expect(digitRoles.has(t.role), `${id} ${t.slot}: ${t.text}`).toBe(true);
      }
    }
  });

  it('files record data, the language toggle and the hidden live line as uncounted', () => {
    const question = textsOf(MODELS.S03);
    expect([roleOf(question, 'subject'), roleOf(question, 'question.item')]).toEqual(['record', 'record']);
    expect(roleOf(question, 'toggle')).toBe('nav');
    expect(roleOf(textsOf(MODELS.S05), 'announce')).toBe('aria');
    expect(TEXT_ROLES.filter((role) => !isCounted(role)).sort()).toEqual(['aria', 'nav', 'record']);
  });

  it('files the name of a control that is only a glyph as read aloud, not drawn', () => {
    const question = textsOf(MODELS.S03);
    expect([roleOf(question, 'top.close'), roleOf(question, 'speak')]).toEqual(['aria', 'aria']);
    expect(roleOf(textsOf(MODELS.S08), 'sound')).toBe('aria');
    // The wordmark stands where the close control would be, and a hidden ear has no name to say.
    expect(roleOf(textsOf(MODELS.S01), 'top.close')).toBeUndefined();
    expect(roleOf(textsOf(MODELS.S12), 'speak')).toBeUndefined();
    expect(roleOf(textsOf(MODELS.S11), 'top.close')).toBeUndefined();
    // The handover has a Close pill of its own, which is drawn and counted.
    const handover = textsOf(MODELS.S16);
    expect([roleOf(handover, 'top.close'), roleOf(handover, 'close')]).toEqual(['aria', 'app']);
  });

  it('files a line the door acts out as read aloud, not drawn, so it leaves the count and stays in the model', () => {
    const dial = MODELS.S14;
    if (dial.layout !== 'sense' || dial.hint === null) throw new Error('S14 is an instrument screen with a hint');
    expect([roleOf(textsOf(dial), 'instruction'), roleOf(textsOf(dial), 'hint')]).toEqual(['app', 'app']);
    const acted: ScreenModel = { ...dial, acted: { instruction: true, hint: true } };
    expect([roleOf(textsOf(acted), 'instruction'), roleOf(textsOf(acted), 'hint')]).toEqual(['aria', 'aria']);
    expect(textsOf(acted).map((t) => t.text)).toEqual(textsOf(dial).map((t) => t.text));
    const spoken = (dial.instruction + ' ' + dial.hint).split(' ').length;
    expect(words(dial) - words(acted)).toBe(spoken);
  });

  it('fills the time slot of the sealed line and leaves no slot marker on screen', () => {
    const time = textsOf(MODELS.S07).find((t) => t.slot === 'time');
    expect(time?.text).toMatch(/d/);
    for (const id of SCREEN_IDS) {
      for (const t of textsOf(MODELS[id])) expect(t.text.includes(TIME_SLOT), `${id} ${t.slot}`).toBe(false);
    }
    expect(TIME_SLOT).not.toBe(ITEM_SLOT);
  });

  it('keeps the item out of the question text, which stays the ruleset template', () => {
    const question = textsOf(MODELS.S03).find((t) => t.slot === 'question');
    expect(question?.text).toContain(ITEM_SLOT);
    expect(question?.text).not.toContain('lard');
  });

  it('adds up to the word total the spec prints under each screen, less the lines the door acts out', () => {
    for (const id of SCREEN_IDS) {
      const stated = ACTED_TOTALS[id] ?? STATED_TOTALS[id];
      if (stated === undefined) continue;
      expect(words(MODELS[id]), id).toBe(stated);
    }
    expect(Object.keys(STATED_TOTALS)).toHaveLength(SCREEN_IDS.length - 1);
    expect(words(MODELS.S08)).toBeLessThanOrEqual(SOURCE_BUDGET);
    expect(words(MODELS.S08)).toBeGreaterThan(0);
  });

  it('counts a draft line where the model has one and nothing where it does not', () => {
    const withDraft = MODELS.S13;
    if (withDraft.layout !== 'verdict') throw new Error('S13 is a verdict screen');
    const without: ScreenModel = { ...withDraft, draft: null };
    const draftWords = DRAFT_LINE.split(' ').length;
    expect(words(withDraft) - words(without)).toBe(draftWords);
    expect(textsOf(without).some((t) => t.slot === 'draft')).toBe(false);
  });

  it('holds no em dash in any sample string (L17)', () => {
    const emDash = String.fromCharCode(0x2014);
    for (const id of SCREEN_IDS) {
      for (const t of textsOf(MODELS[id])) expect(t.text.includes(emDash), `${id} ${t.slot}`).toBe(false);
    }
  });

  it('handles every layout', () => {
    const seen = (model: ScreenModel): number => {
      switch (model.layout) {
        case 'home': case 'sense': case 'question': case 'verdict': case 'sealed': case 'source':
        case 'start': case 'watch': case 'handover': case 'gate': case 'type':
          return textsOf(model).length;
        default:
          return assertNever(model);
      }
    };
    for (const id of SCREEN_IDS) expect(seen(MODELS[id]), id).toBeGreaterThan(0);
  });
});
