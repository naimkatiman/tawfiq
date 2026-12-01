/**
 * The source view (S08) against its 90 word budget. An entry can hold more words than the
 * view may show, so `source.ts` adds rows in a fixed order while the budget holds. These tests
 * state the rule from outside: what is never dropped, what order the rest goes in, and that
 * nothing is left out while it would still have fitted.
 */
import { describe, expect, it } from 'vitest';
import { type Entry, type Lang, type ModelOf, type Phase, type Ruleset, type ScreenModel } from '../contract';
import { QIBLA_ALIGNED, STOP_DOUBT, STOP_VERDICT } from '../contract/samples';
import { BUDGET, countWords, countWordsIn } from '../i18n/budget';
import { RULESET } from '../ruleset/ruleset';
import { describeScreen } from './model';
import { BOTH, entryOf, stateAt, withEntry } from './support';

type Source = ModelOf<'source'>;

const HOME: Phase = { at: 'home' };

function view(id: Entry['id'], lang: Lang, ruleset: Ruleset = RULESET, under: Phase = HOME): Source {
  if (under.at !== 'home' && under.at !== 'verdict' && under.at !== 'sealed' && under.at !== 'handover') throw new Error('Not a host of the source view');
  const model: ScreenModel = describeScreen(stateAt({ at: 'source', topic: { kind: 'entry', id, focus: 'top' }, under }, true), lang, ruleset);
  if (model.layout !== 'source' || model.topic !== 'entry') throw new Error(`${id} did not open as an entry`);
  return model;
}

const EVERY: readonly Entry['id'][] = [...RULESET.entries, ...RULESET.notices].map((entry) => entry.id);
const limitsOf = (entry: Entry): readonly string[] => entry.doNotAnswerWhen.map((limit) => limit.en?.text ?? '');

describe('rows that are never dropped', () => {
  it.each(EVERY)('%s keeps its status, its source rows, its school and its routes', (id) => {
    const entry = entryOf(RULESET, id);
    for (const lang of BOTH) {
      const model = view(id, lang);
      expect(model.status).toHaveLength(2);
      expect(model.evidence.map((row) => row.url)).toEqual(entry.evidence.slice(0, 3).map((item) => item.url));
      expect(model.evidence.every((row) => row.how.length > 0)).toBe(true);
      expect(model.routes.map((row) => row.url)).toEqual(entry.routes.map((route) => route.url));
      expect(model.school === null).toBe(entry.school === null);
    }
  });

  it('a source row carries the grade, the scope and the school its entry states', () => {
    const real = view('food.real-doubt', 'en');
    expect(real.evidence.map((row) => [row.short, row.grade, row.scope])).toEqual([
      ['Tirmidhi 2518', 'Sahih (Darussalam)', null],
      ['Irsyad Hukum 441', null, 'Products of Muslim small producers with no JAKIM logo.'],
      ['Al-Kafi 2048', null, 'A restaurant with no halal logo.'],
    ]);
    const informant = view('qibla.cannot', 'ms');
    expect(informant.evidence[0]).toMatchObject({ scope: 'A person already in prayer.', sourceSchool: 'Mazhab Hanbali', how: 'Dibaca penuh' });
    expect(view('qibla.cannot', 'en').evidence[0]?.sourceSchool).toBe('Hanbali school');
  });

  it("does not name a source's school when it is the entry's own: the school row already says it", () => {
    const own = withEntry(RULESET, 'prayer.doubt-after-salam', (entry) => ({ ...entry, evidence: entry.evidence.map((item) => ({ ...item, sourceSchool: 'shafii' as const })) }));
    const model = view('prayer.doubt-after-salam', 'en', own);
    expect(model.evidence.map((row) => row.sourceSchool)).toEqual([null, null]);
    expect(model.school).toBe("Shafi'i school");
  });

  it('a source nobody opened is not shown as evidence', () => {
    const unread = withEntry(RULESET, 'food.cannot', (entry) => ({ ...entry, evidence: entry.evidence.map((item, i) => (i === 1 ? { ...item, how: 'UNVERIFIED' } : item)) }));
    expect(view('food.cannot', 'en', unread).evidence.map((row) => row.short)).toEqual(['Al-Kafi 2048']);
  });

  it('every food verdict credits the record it read', () => {
    const under: Phase = { at: 'verdict', doubt: STOP_DOUBT, decision: STOP_VERDICT, form: 'first', firstMaxim: false, dimmed: false };
    expect(view('food.listed-prohibited', 'en', RULESET, under).seen[0]).toEqual({ text: "Open Food Facts record. Not checked against JAKIM's register.", item: null });
    expect(view('food.listed-prohibited', 'ms', RULESET, under).seen[0]?.text).toBe('Rekod Open Food Facts. Tidak disemak dengan daftar JAKIM.');
    // From the ruleset list nothing was read, so nothing is credited.
    expect(view('food.listed-prohibited', 'en').seen).toEqual([]);
  });
});

describe('the stage behind the half-size door', () => {
  it('is never the camera: a scanned verdict opens its view on the Ink stage, and the door knows it', () => {
    const stop: Phase = { at: 'verdict', doubt: STOP_DOUBT, decision: STOP_VERDICT, form: 'first', firstMaxim: false, dimmed: false };
    const host = describeScreen(stateAt(stop, true), 'en', RULESET);
    expect(host.backdrop.kind).toBe('camera');
    const model = view('food.listed-prohibited', 'en', RULESET, stop);
    expect(model.backdrop).toEqual({ kind: 'ink', glow: 'flat' });
    expect(model.door.backing).toBe('ink');
    expect(model.door.stance).toEqual(host.door.stance);
  });
});

describe('the governing text', () => {
  it('is the passage the first source is cited for, in its own script', () => {
    expect(view('prayer.doubt-after-salam', 'ms').governing?.script).toBe('ar');
    expect(view('qibla.best-estimate', 'en').governing).toEqual({
      text: 'wajib menghadapnya dengan berpandukan petunjuk-petunjuk yang kukuh sekiranya tidak terdapat petunjuk yang pasti dan tepat',
      script: 'ms',
    });
    expect(view('qibla.cannot', 'en').governing).toBeNull();
  });

  it('is the Arabic maxim with its copied translation where the entry has one a screen may show', () => {
    const real = view('food.real-doubt', 'en');
    expect(real.governing).toEqual({ text: 'دَعْ مَا يَرِيبُكَ إِلَى مَا لاَ يَرِيبُكَ', script: 'ar' });
    expect(real.translation).toBe('Leave what makes you in doubt for what does not make you in doubt.');
    expect(view('food.real-doubt', 'ms').translation).toBe('Tinggallah apa yang menjadi keraguan kepadamu kepada yang tidak meragukan.');
  });

  it("never shows a maxim that is the project's own pairing", () => {
    const thought = view('food.only-a-thought', 'en');
    expect(thought.governing).toBeNull();
    expect(thought.translation).toBeNull();
  });
});

describe('what the app saw', () => {
  it('tells a phone that states no compass accuracy from one that does', () => {
    const under = (accuracy: 'declared' | 'undeclared'): Phase => ({
      at: 'verdict',
      doubt: { ...QIBLA_ALIGNED, accuracy },
      decision: { type: 'verdict', entryId: 'qibla.estimate', preview: false },
      form: 'first',
      firstMaxim: false,
      dimmed: false,
    });
    const read = 'Compass and location, read on this phone. If you know better, follow what you know.';
    expect(view('qibla.estimate', 'en', RULESET, under('declared')).seen.map((sentence) => sentence.text)).toEqual([read]);
    expect(view('qibla.estimate', 'en', RULESET, under('undeclared')).seen.map((sentence) => sentence.text)).toEqual([read, 'This phone gives no accuracy figure.']);
  });
});

describe('the limits, within the budget', () => {
  it('are shown as the ruleset writes them, in English where no Malay exists', () => {
    for (const lang of BOTH) {
      expect(view('qibla.best-estimate', lang).limits).toEqual([
        'The person has not tried.',
        'The estimate rests on no sign at all.',
        'The question is about a prayer already prayed in a direction now known to be wrong (the schools differ).',
      ]);
    }
  });

  it.each(EVERY)('%s shows the head of its list, and stops only where the next limit would not fit', (id) => {
    const all = limitsOf(entryOf(RULESET, id));
    for (const lang of BOTH) {
      const model = view(id, lang);
      const shown = model.limits;
      expect(shown).toEqual(all.slice(0, shown.length));
      const next = all[shown.length];
      if (next === undefined) continue;
      // Rows added after the limits are the long labels and the ruleset link. Without them the next limit still does not fit.
      const bare: Source = { ...model, evidence: model.evidence.map((row) => ({ ...row, label: null })), ruleset: null };
      expect(countWords(bare) + countWordsIn(next)).toBeGreaterThan(BUDGET.S08);
    }
  });

  it('today two entries hold more than fits, and the one that reaches users keeps every limit its cited page carries', () => {
    const cut = EVERY.filter((id) => view(id, 'en').limits.length < entryOf(RULESET, id).doNotAnswerWhen.length);
    // `food.real-doubt` is withheld today: three scoped sources and the hadith leave room for one of its two limits.
    expect(cut).toEqual(['food.real-doubt', 'prayer.doubt-after-salam']);
    expect(view('food.real-doubt', 'en').limits).toEqual(limitsOf(entryOf(RULESET, 'food.real-doubt')).slice(0, 1));
    // Section 7.2: "All but the last two are on the same page." Status 16, two source rows 11,
    // school 2 and the Arabic matn 11 leave 50 of the 90 words, and the first four limits take 44.
    expect(view('prayer.doubt-after-salam', 'en').limits).toEqual(limitsOf(entryOf(RULESET, 'prayer.doubt-after-salam')).slice(0, 4));
  });

  it('a longer budget would show the rest: nothing is dropped that fits', () => {
    for (const id of EVERY) {
      for (const lang of BOTH) {
        const model = view(id, lang);
        const entry = entryOf(RULESET, id);
        const spare = BUDGET.S08 - countWords(model);
        expect(spare).toBeGreaterThanOrEqual(0);
        const missingLabels = model.evidence.flatMap((row, i) => (row.label === null ? [entry.evidence[i]?.label ?? ''] : []));
        for (const label of missingLabels) expect(countWordsIn(label), `${id} ${lang}: ${label}`).toBeGreaterThan(spare);
        if (model.ruleset === null) expect(countWordsIn('Read the ruleset'), `${id} ${lang}`).toBeGreaterThan(spare);
      }
    }
  });
});
