/**
 * What every screen model shares, whatever it shows: its language, its top bar, the privacy
 * mark, the line a screen reader hears, and that describing a state changes nothing.
 */
import { describe, expect, it } from 'vitest';
import { initialState, isCounted, type AppState, type Phase, type ScreenModel } from '../contract';
import { PHASES, QIBLA_ALIGNED } from '../contract/samples';
import { RULESET } from '../ruleset/ruleset';
import { describeScreen } from './model';
import { casesOf, stateAt, where } from './support';

const SHIPPED = casesOf(RULESET);

const at = (phase: Phase, patch: Partial<AppState> = {}): AppState => ({ ...initialState('en'), ...patch, phase });
const ms = (phase: Phase): ScreenModel => describeScreen(at(phase), 'ms', RULESET);

function as<L extends ScreenModel['layout']>(model: ScreenModel, layout: L): Extract<ScreenModel, { layout: L }> {
  if (model.layout !== layout) throw new Error(`Expected the ${layout} layout and got ${model.layout}`);
  return model as Extract<ScreenModel, { layout: L }>;
}

const ascending = (values: readonly string[]): readonly string[] => [...values].sort((a, b) => a.localeCompare(b));

describe('the enumeration', () => {
  it('reaches every layout and every screen state', () => {
    expect(new Set(SHIPPED.map(({ model }) => model.screen)).size).toBe(26);
    expect(new Set(SHIPPED.map(({ model }) => model.layout)).size).toBe(11);
  });

  it('shows every entry and every question of the ruleset on some screen', () => {
    const verdicts = new Set(SHIPPED.flatMap(({ model }) => (model.layout === 'verdict' ? [model.entryId] : [])));
    expect(ascending([...verdicts])).toEqual(ascending(RULESET.entries.map((entry) => entry.id)));
    const questions = new Set(SHIPPED.flatMap(({ model }) => (model.layout === 'question' ? [model.questionId] : [])));
    expect(ascending([...questions])).toEqual(ascending(RULESET.questions.map((question) => question.id)));
  });
});

describe('language', () => {
  it('follows the lang argument, not the state, so one state renders in both', () => {
    const state = at(PHASES.verdict);
    expect(describeScreen(state, 'ms', RULESET).lang).toBe('ms');
    expect(describeScreen({ ...state, lang: 'ms' }, 'en', RULESET)).toEqual(describeScreen(state, 'en', RULESET));
  });

  it('S05 in Malay carries the strings of section 5', () => {
    const model = as(ms(PHASES.verdict), 'verdict');
    expect(model.key).toBe('Tinggalkan.');
    expect(model.rest).toBe('Pilih yang lain.');
    expect(model.dock).toEqual({ kind: 'closing', text: 'Ia tertulis pada bungkusan anda.' });
    expect(model.chip.text).toBe('Quran 2:173 · draf');
    expect(model.done).toBe('Selesai');
    expect(model.draft).toBe('Draf. Belum disemak ulama.');
    expect(model.top?.toggle).toEqual({ to: 'en', label: 'English' });
    expect(model.top?.lead).toEqual({ kind: 'close', label: 'Tutup' });
  });

  it('S15 puts the Malay short name on the chip', () => {
    const model = as(ms({ at: 'verdict', doubt: QIBLA_ALIGNED, decision: { type: 'verdict', entryId: 'qibla.estimate', preview: false }, form: 'first', firstMaxim: false, dimmed: false }), 'verdict');
    expect(model.chip.text).toBe('Kompas telefon · draf');
    expect(model.key).toBe('Lebih kurang ke sini.');
  });

  it('S03 in Malay keeps the record phrase apart from the fixed words', () => {
    const model = as(ms(PHASES.question), 'question');
    expect(model.question).toEqual({ text: 'Rekod menyenaraikan {item}. Ada pada bungkusan anda?', item: 'lard (pork fat)' });
    expect(model.hollow).toBe('Tiada');
    expect(model.solid).toBe('Saya nampak');
  });
});

describe('what every model must hold', () => {
  it('names the other language on its toggle and counts no word a screen reader alone hears', () => {
    for (const item of SHIPPED) {
      if (item.model.top === null) {
        expect(item.model.screen, where(item)).toBe('S11');
        continue;
      }
      expect(item.model.top.toggle, where(item)).toEqual(item.lang === 'en' ? { to: 'ms', label: 'Melayu' } : { to: 'en', label: 'English' });
      expect(item.model.top.lead.kind, where(item)).toBe(item.model.screen === 'S01' ? 'wordmark' : 'close');
    }
    expect(isCounted('aria')).toBe(false);
  });

  it('shows the privacy dot solid exactly while a camera or a sensor is live', () => {
    const live = new Set(['S02', 'S10', 'S14']);
    for (const item of SHIPPED) {
      if (item.model.top !== null) expect(item.model.top.privacy, where(item)).toBe(live.has(item.model.screen) ? 'live' : 'off');
      expect(item.model.backdrop.kind === 'camera' && item.model.backdrop.feed === 'live', where(item)).toBe(item.model.screen === 'S02' || item.model.screen === 'S10');
    }
  });

  it('mirrors a verdict, a sealed title and a handover title on the live line, and nothing else', () => {
    for (const item of SHIPPED) {
      const { model } = item;
      if (model.layout === 'verdict') expect(model.announce, where(item)).toBe([model.key, model.rest].filter((part) => part !== null).join(' '));
      else if (model.layout === 'sealed' || model.layout === 'handover') expect(model.announce, where(item)).toBe(model.title);
      else expect(model.announce, where(item)).toBeNull();
    }
  });
});

describe('purity', () => {
  it('returns equal models for equal input and leaves a frozen state alone', () => {
    const state = Object.freeze(stateAt(Object.freeze({ ...PHASES.verdict })));
    const first = describeScreen(state, 'en', RULESET);
    expect(describeScreen(state, 'en', RULESET)).toEqual(first);
    expect(first).not.toBe(describeScreen(state, 'en', RULESET));
  });
});
