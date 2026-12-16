/**
 * `describeScreen` against spec section 5. The expected models are the contract's hand-written
 * samples (`samples.models.ts`) and strings typed here from the spec, never values read back
 * from `model.ts`.
 */
import { describe, expect, it } from 'vitest';
import { SCREEN_IDS, initialState, textsOf, type AppState, type Phase, type PhaseOf, type ScreenId, type ScreenModel } from '../contract';
import { FOOD_FAILED, FOOD_LISTED, FOOD_MARKED, PHASES, PRAYER_DOUBT, QIBLA_UNSETTLED, STATES, STOP_DOUBT, STOP_VERDICT } from '../contract/samples';
import { MODELS } from '../contract/samples.models';
import { RULESET, RULESET_FOR_USERS } from '../ruleset/ruleset';
import { describeScreen } from './model';
import { BOTH, everyState, finished, signAll, withEntry } from './support';

const at = (phase: Phase, patch: Partial<AppState> = {}): AppState => ({ ...initialState('en'), ...patch, phase });
const en = (phase: Phase, patch: Partial<AppState> = {}): ScreenModel => describeScreen(at(phase, patch), 'en', RULESET);
const ms = (phase: Phase, patch: Partial<AppState> = {}): ScreenModel => describeScreen(at(phase, patch), 'ms', RULESET);

function as<L extends ScreenModel['layout']>(model: ScreenModel, layout: L): Extract<ScreenModel, { layout: L }> {
  if (model.layout !== layout) throw new Error(`Expected the ${layout} layout and got ${model.layout}`);
  return model as Extract<ScreenModel, { layout: L }>;
}

const verdict = (doubt: PhaseOf<'verdict'>['doubt'], decision: PhaseOf<'verdict'>['decision'], patch: Partial<PhaseOf<'verdict'>> = {}): PhaseOf<'verdict'> => ({
  at: 'verdict',
  doubt,
  decision,
  form: 'first',
  firstMaxim: false,
  dimmed: false,
  ...patch,
});

/** What the samples leave open: the ear control (a phone fact), and where a handover came from. */
function comparable(model: ScreenModel): unknown {
  const door = model.screen === 'S16' ? { ...model.door, from: null } : model.door;
  return model.layout === 'question' ? { ...model, door, speak: null } : { ...model, door };
}

describe('the 26 screen states of section 5, in English', () => {
  // S08 is checked on its own below: the sample fills its rows with placeholders the types allow.
  const stated: readonly ScreenId[] = SCREEN_IDS.filter((id) => id !== 'S08');

  it.each(stated)('%s is the model the contract sample writes down', (id) => {
    expect(comparable(describeScreen(STATES[id], 'en', RULESET))).toEqual(comparable(MODELS[id]));
  });

  it('S08 stands the stopped door at half size on the flat Ink stage, with the rows of the entry', () => {
    const model = as(describeScreen(STATES.S08, 'en', RULESET), 'source');
    const sample = as(MODELS.S08, 'source');
    // Round 2 lead decision (defect 6): the view never shows the camera still, which framed the
    // half-size door. The contract sample still writes the still and a camera backing; only
    // those two fields differ from it until the contract owner updates the sample.
    expect(model.door).toEqual({ ...sample.door, backing: 'ink' });
    expect(model.backdrop).toEqual({ kind: 'ink', glow: 'flat' });
    expect(sample.backdrop.kind).toBe('camera');
    expect(model.top).toEqual(sample.top);
    expect(model.topic).toBe('entry');
    expect(model.focus).toBe('top');
    expect(model.status).toEqual(['Draft. Not a fatwa. No scholar has reviewed it.', 'Wording drafted by AI. Not yet approved.']);
    expect(model.governing).toEqual(sample.governing);
    expect(model.translation).toBeNull();
    expect(model.evidence).toHaveLength(1);
    expect(model.evidence[0]).toEqual({
      short: 'Quran 2:173',
      // The row says whose rendering of the verse is quoted.
      label: 'Quran 2:173 (The Clear Quran as displayed)',
      grade: null,
      scope: null,
      sourceSchool: null,
      how: 'Read in full',
      url: 'https://quran.com/2/173',
    });
    expect(model.seen).toEqual(sample.seen);
    expect(model.limits).toEqual([
      'The item is not on the pack in hand.',
      "The question is whether a named ingredient, E-number or brand is lawful (a certifier's fact).",
    ]);
    expect(model.school).toBeNull();
    expect(model.routes).toEqual([]);
    expect(model.about).toBeNull();
    expect(model.sound).toEqual({ on: false, label: 'Sound' });
  });
});

describe('frame V', () => {
  it('S06 shows the reason as its rest line, one line per reason', () => {
    const lines = {
      norecord: 'Not on record.',
      nolookup: 'Could not look it up.',
      incomplete: 'Record is incomplete.',
      pending: 'This answer awaits review.',
    } as const;
    for (const reason of ['norecord', 'nolookup', 'incomplete', 'pending'] as const) {
      const model = as(en(verdict(FOOD_FAILED, { type: 'verdict', entryId: 'food.cannot', preview: false, reason })), 'verdict');
      expect(model.rest).toBe(lines[reason]);
      expect(model.key).toBe('Not answered yet.');
      expect(model.announce).toBe(`Not answered yet. ${lines[reason]}`);
    }
  });

  it('a window cannot entry keeps its own rest line even when it stands in for a withheld answer', () => {
    const model = as(en(verdict(PRAYER_DOUBT, { type: 'verdict', entryId: 'prayer.cannot', preview: false, reason: 'pending' })), 'verdict');
    expect(model.rest).toBe('Your local imam or ustaz.');
  });

  it('over a scan the scrim follows the pose, and the ask pose leaves it as the question had it', () => {
    const scanned = { ...FOOD_LISTED, answers: ['hollow'] as const };
    const model = en(verdict(scanned, { type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'pending' }));
    expect(model.backdrop).toEqual({ kind: 'camera', feed: 'still', scrim: 'held' });
    expect(model.door.backing).toBe('camera');
    expect(model.door.stance).toEqual({ pose: 'ask', fired: true });
  });

  // Cook round 56: the open doorway shows the lit corridor, where the still showed the scanned code again.
  it('a proceed over a scanned still opens on the lit corridor on the Ink stage, its door still backed by the camera', () => {
    const model = describeScreen(STATES.S04, 'en', RULESET);
    expect(model.backdrop).toEqual({ kind: 'ink', glow: 'falloff' });
    expect(model.door.stance).toEqual({ pose: 'proceed', fired: false, light: true });
    expect([model.door.backing, model.door.corridor]).toEqual(['camera', true]);
    expect([model.door.from?.backing, model.door.from?.corridor]).toEqual(['camera', false]);
  });

  it('a stop over a scanned still keeps the still behind it and no light through the doorway', () => {
    const model = describeScreen(STATES.S05, 'en', RULESET);
    expect(model.backdrop).toEqual({ kind: 'camera', feed: 'still', scrim: 'stop' });
    expect([model.door.backing, model.door.corridor]).toEqual(['camera', false]);
    expect(model.door.stance).toEqual({ pose: 'stop', fired: true });
  });

  // Cook round 56 lit the proceed of a ruling only: the estimate of an `app` entry over a scan stays as it was.
  it('an estimate over a scanned still keeps the still behind it, held, and shows no corridor', () => {
    const described = finished(withEntry(RULESET, 'food.logo-seen', (entry) => ({ ...entry, basis: 'app' })));
    const scan = { ...FOOD_MARKED, via: 'scan' as const, answers: ['solid'] as const };
    const model = describeScreen(at(verdict(scan, { type: 'verdict', entryId: 'food.logo-seen', preview: false })), 'en', described);
    expect(model.door.stance).toEqual({ pose: 'estimate' });
    expect(model.backdrop).toEqual({ kind: 'camera', feed: 'still', scrim: 'held' });
    expect([model.door.backing, model.door.corridor]).toEqual(['camera', false]);
  });

  it('a typed number leaves no still, so a stop stands on the flat Ink stage', () => {
    const typed = { ...STOP_DOUBT, via: 'typed' as const };
    const model = en(verdict(typed, STOP_VERDICT));
    expect(model.backdrop).toEqual({ kind: 'ink', glow: 'flat' });
    expect(model.door.backing).toBe('ink');
  });

  it('the sealed form moves no part and shows the Ink stage', () => {
    const model = en(verdict(STOP_DOUBT, STOP_VERDICT, { form: 'sealed' }));
    expect(model.door.arrival).toBe('dissolve');
    expect(model.door.form).toBe('sealed');
    expect(model.backdrop).toEqual({ kind: 'ink', glow: 'falloff' });
    expect(model.door.backing).toBe('ink');
  });

  it('the dock line is the maxim once, then the closing, and the reviewer line on a preview', () => {
    const signed = finished(RULESET);
    const doubt = { ...FOOD_MARKED, answers: ['hollow', 'solid'] as const };
    const decision = { type: 'verdict', entryId: 'food.real-doubt', preview: false } as const;
    const first = as(describeScreen(at(verdict(doubt, decision, { firstMaxim: true })), 'en', signed), 'verdict');
    expect(first.dock).toEqual({ kind: 'maxim', text: 'Leave what makes you in doubt for what does not make you in doubt.' });
    const later = as(describeScreen(at(verdict(doubt, decision)), 'en', signed), 'verdict');
    expect(later.dock).toBeNull();
    const preview = as(en(verdict(doubt, { ...decision, preview: true }, { firstMaxim: true }), { review: true }), 'verdict');
    expect(preview.dock).toEqual({ kind: 'reviewer', text: 'Reviewer preview. Not shown to users.' });
    expect(preview.preview).toBe(true);
    // The first verdict under an entry with no maxim still shows its closing.
    const closing = as(en(verdict(STOP_DOUBT, STOP_VERDICT, { firstMaxim: true })), 'verdict');
    expect(closing.dock).toEqual({ kind: 'closing', text: 'It is listed on your pack.' });
  });

  it('never shows a maxim that is the project own pairing (L5)', () => {
    const signed = finished(RULESET);
    const doubt = { ...FOOD_MARKED, answers: ['hollow', 'hollow'] as const };
    const model = as(describeScreen(at(verdict(doubt, { type: 'verdict', entryId: 'food.only-a-thought', preview: false }, { firstMaxim: true })), 'en', signed), 'verdict');
    expect(model.dock).toBeNull();
  });
});

/** A marked food doubt answered solid, reached by scanning the pack or typing its number. */
const markedVia = (via: 'scan' | 'typed') => ({ ...FOOD_MARKED, via, answers: ['solid'] as const });

describe('color on a verdict (L21)', () => {
  it('an entry of basis app takes no ruling color, whatever its kind and whoever signed it', () => {
    // No shipped entry is an app entry of kind stop. The rule has to hold for one all the same.
    const described = finished(withEntry(RULESET, 'food.listed-prohibited', (entry) => ({ ...entry, basis: 'app' })));
    const model = describeScreen(at(verdict(STOP_DOUBT, STOP_VERDICT)), 'en', described);
    expect(model.door.stance).toEqual({ pose: 'stop', fired: false });
  });

  it('a sealed repeat keeps the light the first answer had, after a scan as after a typed number', () => {
    const signed = finished(RULESET);
    const decision = { type: 'verdict', entryId: 'food.logo-seen', preview: false } as const;
    const first = (via: 'scan' | 'typed'): ScreenModel => describeScreen(at(verdict(markedVia(via), decision)), 'en', signed);
    const sealed = (via: 'scan' | 'typed'): ScreenModel => describeScreen(at({ at: 'sealed', doubt: markedVia(via), decision, time: { hour: 8, minute: 0 } }), 'en', signed);
    for (const via of ['scan', 'typed'] as const) {
      expect(sealed(via).door.stance, via).toEqual(first(via).door.stance);
      expect(sealed(via).door.stance, via).toEqual({ pose: 'proceed', fired: true, light: true });
      // The repeat dissolves in place (L13), on the Ink floor every repeat stands on, with no corridor.
      expect([sealed(via).door.arrival, sealed(via).door.backing, sealed(via).door.corridor], via).toEqual(['dissolve', 'ink', false]);
    }
  });
});

describe('the block rule on a screen (L5)', () => {
  const blocked = verdict({ ...FOOD_MARKED, answers: ['solid'] }, { type: 'verdict', entryId: 'food.logo-seen', preview: false });

  it('a withheld entry that is not marked as a preview is shown as the cannot entry', () => {
    const model = as(en(blocked), 'verdict');
    expect(model.entryId).toBe('food.cannot');
    expect(model.key).toBe('Not answered yet.');
    expect(model.rest).toBe('This answer awaits review.');
    expect(model.door.stance).toEqual({ pose: 'ask', fired: true });
    expect(textsOf(model).map((entry) => entry.text)).not.toContain('Logo seen.');
  });

  it('an entry the ruleset in hand does not hold is shown as the cannot entry', () => {
    const preview = { ...blocked, decision: { ...blocked.decision, preview: true } };
    const model = as(describeScreen(at(preview, { review: true }), 'en', RULESET_FOR_USERS), 'verdict');
    expect(model.entryId).toBe('food.cannot');
    expect(model.preview).toBe(false);
  });

  it('the source view of a withheld entry falls back to the about form without review', () => {
    const phase: Phase = { at: 'source', topic: { kind: 'entry', id: 'food.logo-seen', focus: 'top' }, under: { at: 'home' } };
    const model = as(en(phase), 'source');
    expect(model.topic).toBe('about');
    expect(textsOf(model).map((entry) => entry.text).join(' ')).not.toMatch(/Logo seen|certifier vouches/);
    expect(as(en(phase, { review: true }), 'source').topic).toBe('entry');
  });

  it('the ruleset list leaves out withheld entries unless a reviewer is reading', () => {
    const phase: Phase = { at: 'source', topic: { kind: 'ruleset' }, under: { at: 'home' } };
    const ids = (model: ScreenModel): readonly string[] => as(model, 'source').ruleset?.entries.map((row) => row.id) ?? [];
    expect(ids(en(phase))).toEqual([
      'food.listed-prohibited', 'food.cannot', 'prayer.doubt-after-salam', 'prayer.cannot',
      'qibla.estimate', 'qibla.best-estimate', 'qibla.cannot', 'notice.sealed', 'notice.handover',
    ]);
    expect(ids(en(phase, { review: true }))).toHaveLength(12);
  });
});

describe('S07 sealed', () => {
  it('a time-window key states only the time', () => {
    const model = as(en({ at: 'sealed', doubt: { ...PRAYER_DOUBT, answers: ['solid', 'hollow'] }, decision: { type: 'verdict', entryId: 'prayer.doubt-after-salam', preview: false }, time: { hour: 16, minute: 41 } }), 'sealed');
    expect(model.time).toBe('Answered at 4:41 pm.');
    expect(model.title).toBe('Already answered.');
    expect(model.leave).toBe('Walk away');
    expect(model.chip).toEqual({ text: 'Minhaj al-Talibin · draft', opens: 'top' });
    expect(model.door.stance).toEqual({ pose: 'proceed', fired: true, light: true });
    expect(model.door.form).toBe('sealed');
    expect(model.door.arrival).toBe('dissolve');
    expect(model.backdrop).toEqual({ kind: 'ink', glow: 'falloff' });
  });

  it('in Malay the time takes the Malay part of the day', () => {
    const model = as(ms(PHASES.sealed), 'sealed');
    expect(model.time).toBe('4:41 petang. Tiada yang berubah.');
    expect(model.title).toBe('Sudah dijawab.');
    expect(model.leave).toBe('Tinggalkan');
  });

  it('a window a filmed session started has no verdict to cite', () => {
    const model = as(en({ at: 'sealed', doubt: PRAYER_DOUBT, decision: null, time: { hour: 9, minute: 5 } }), 'sealed');
    expect(model.chip).toBeNull();
    expect(model.dock).toBeNull();
    expect(model.time).toBe('Answered at 9:05 am.');
    expect(model.door.stance).toEqual({ pose: 'rest' });
  });

  it('opens the source of an ask entry at its routes', () => {
    const model = as(en({ at: 'sealed', doubt: { ...QIBLA_UNSETTLED, answers: ['hollow'] }, decision: { type: 'verdict', entryId: 'qibla.cannot', preview: false }, time: { hour: 16, minute: 41 } }), 'sealed');
    expect(model.chip?.opens).toBe('routes');
    expect(model.dock).toEqual({ kind: 'closing', text: 'A sure informant outranks an estimate.' });
  });
});

describe('instrument screens', () => {
  it('drop the privacy words once the first seconds are over', () => {
    expect(as(en({ at: 'foodLook', read: 'none', fresh: false }), 'sense').note).toBeNull();
    expect(as(en({ at: 'prayerWatch', intended: 4, fresh: false }), 'watch').note).toBeNull();
  });

  it('keeps the privacy words on the qibla dial while the sensors run: the dock has nothing else (S14b)', () => {
    expect(as(en({ at: 'qiblaFind', deltaDeg: 3, trusted: true, windowed: false, fresh: false }), 'sense').note).toBe('Stays on this phone');
    expect(as(ms({ at: 'qiblaFind', deltaDeg: 3, trusted: true, windowed: false, fresh: true }), 'sense').note).toBe('Kekal di telefon');
  });

  it('S02 moves the leaves on the first read and keeps its words', () => {
    const model = as(en({ at: 'foodLook', read: 'first', fresh: false }), 'sense');
    expect(model.door.stance).toEqual({ pose: 'looking', read: 'first' });
    expect(model.door.from?.stance).toEqual({ pose: 'looking', read: 'none' });
    expect(model.instruction).toBe('Barcode through the door');
    expect(model.link).toBe('Type the number');
  });

  it('S14 shows the hint only while the compass is not trusted, and turns the dial by the reading', () => {
    const trusted = as(en({ at: 'qiblaFind', deltaDeg: -12, trusted: true, windowed: false, fresh: true }), 'sense');
    expect(trusted.hint).toBeNull();
    expect(trusted.door.stance).toEqual({ pose: 'dial', deltaDeg: -12, hint: false });
    expect(as(ms({ at: 'qiblaFind', deltaDeg: null, trusted: false, windowed: false, fresh: true }), 'sense').hint).toBe('Gerak begini');
  });

  it('S10 shows one hint at a time and closes the leaves a quarter per condition', () => {
    const light = as(en({ at: 'prayerFraming', intended: 3, met: 3, hint: 'light', fresh: false }), 'sense');
    expect(light.hint).toBe('More light');
    expect(light.door.stance).toEqual({ pose: 'closing', progress: 0.75, hint: false });
    expect(light.door.steps).toEqual({ count: 3, hollow: true });
    expect(as(en({ at: 'prayerFraming', intended: 3, met: 4, hint: null, fresh: false }), 'sense').hint).toBeNull();
  });

  it('S10 leaves "Turn sideways" to the door that acts it, and keeps "More light" in words', () => {
    const sideways = as(en({ at: 'prayerFraming', intended: 3, met: 1, hint: 'sideways', fresh: false }), 'sense');
    expect(sideways.hint).toBe('Turn sideways');
    expect(sideways.door.stance).toEqual({ pose: 'closing', progress: 0.25, hint: true });
    expect(sideways.acted).toEqual({ instruction: false, hint: true });
    expect(as(ms({ at: 'prayerFraming', intended: 3, met: 1, hint: 'sideways', fresh: false }), 'sense').acted.hint).toBe(true);
    const light = as(en({ at: 'prayerFraming', intended: 3, met: 3, hint: 'light', fresh: false }), 'sense');
    expect(light.acted).toEqual({ instruction: false, hint: false });
  });

  it('never leaves a hint to a door that is not acting it out', () => {
    let acting = 0;
    for (const state of everyState(RULESET)) {
      for (const lang of BOTH) {
        const model = describeScreen(state, lang, RULESET);
        if (model.layout !== 'sense' || !model.acted.hint) continue;
        const { stance } = model.door;
        expect('hint' in stance && stance.hint, `${model.screen} ${lang} ${JSON.stringify(state.phase)}`).toBe(true);
        acting += 1;
      }
    }
    expect(acting).toBeGreaterThan(0);
  });

  it('S24 after a typed number has no still behind it', () => {
    const model = en({ at: 'foodLookup', gtin14: '00012345678905', via: 'typed' });
    expect(model.backdrop).toEqual({ kind: 'ink', glow: 'falloff' });
    expect(model.door.backing).toBe('ink');
    expect(model.door.stance).toEqual({ pose: 'held' });
  });

  it('S09 carries hollow steps only once a count is tapped', () => {
    expect(en({ at: 'prayerStart', intended: null }).door.steps).toBeNull();
    expect(en({ at: 'prayerStart', intended: 2 }).door.steps).toEqual({ count: 2, hollow: true });
  });
});

describe('gates', () => {
  it('S17 follows the fault for its words and the opening for its way out', () => {
    const blocked = as(en({ at: 'denied', opening: { check: 'food' }, fault: 'blocked' }), 'gate');
    expect([blocked.title, blocked.detail]).toEqual(['Camera is blocked.', 'Allow it in browser settings.']);
    expect(blocked.action).toEqual({ act: 'typeNumber', label: 'Type the number' });
    expect(blocked.back).toBe('Back');
    const prayer = as(ms({ at: 'denied', opening: { check: 'prayer', intended: 4 }, fault: 'unavailable' }), 'gate');
    expect([prayer.title, prayer.detail]).toEqual(['Kamera tidak dapat dimulakan.', 'Mungkin digunakan aplikasi lain.']);
    expect(prayer.action).toEqual({ act: 'alreadyPrayed', label: 'Sudah solat' });
    expect(prayer.door.roundel).toBe('prayer');
  });

  it('S18 says one sentence per check and names its one button', () => {
    const prayer = as(en({ at: 'consent', opening: { check: 'prayer', intended: 4 } }), 'gate');
    expect(prayer.title).toBe('Video stays on this phone.');
    expect(prayer.action).toEqual({ act: 'consent', label: 'Start camera' });
    // The count is on S09 and S10 only (L15).
    expect(prayer.door.steps).toBeNull();
    const qibla = as(en({ at: 'consent', opening: { check: 'qibla' } }), 'gate');
    expect(qibla.title).toBe('Location and compass stay on this phone.');
    expect(qibla.action).toEqual({ act: 'consent', label: 'Find qibla' });
    expect(qibla.back).toBeNull();
  });

  it('S26 shows its second line only after a failed check digit', () => {
    expect(as(en({ at: 'foodType', invalid: false }), 'type').error).toBeNull();
    expect(as(ms({ at: 'foodType', invalid: true }), 'type').error).toBe('Nombor itu tidak sah.');
  });
});

describe('frame Q', () => {
  it('hides the ear control when the phone has no local voice for the language', () => {
    const voiced = { voice: { en: true, ms: false } };
    expect(as(en(PHASES.question, voiced), 'question').speak).toBe('Listen');
    expect(as(ms(PHASES.question, voiced), 'question').speak).toBeNull();
  });

  it('a question met again on a rescan arrives with no leaf motion', () => {
    const model = en({ ...PHASES.question, resumed: true });
    expect(model.door.arrival).toBe('dissolve');
    expect(model.door.stance).toEqual({ pose: 'held' });
  });

  it('carries the record phrase only for a question that has a slot for it', () => {
    const gelatine = { ...FOOD_LISTED, observation: { check: 'food', kind: 'unstated_source', item: 'gelatine' } } as const;
    const model = as(en({ at: 'question', doubt: gelatine, questionId: 'food.q.doubt', resumed: false }, { review: true }), 'question');
    expect(model.question).toEqual({ text: 'A real reason to doubt?', item: null });
    expect(model.subject).toBe('Kaya spread');
  });

  it('the second prayer question follows the first with the door already held', () => {
    const model = as(en({ at: 'question', doubt: { ...PRAYER_DOUBT, answers: ['solid'] }, questionId: 'prayer.q.sure', resumed: false }), 'question');
    expect([model.question.text, model.hollow, model.solid]).toEqual(['Sure you missed something?', 'Not sure', 'Sure, or other']);
    expect(model.question.item).toBeNull();
    expect(model.subject).toBeNull();
    expect(model.door.from?.stance).toEqual({ pose: 'held' });
  });
});

describe('S08 from home', () => {
  it('the about form carries the scoped sentence and the way to the ruleset', () => {
    const model = as(en({ at: 'source', topic: { kind: 'about' }, under: { at: 'home' } }), 'source');
    expect(model.topic).toBe('about');
    expect(model.about).toBe("Prayer entry: Shafi'i school. Other entries cite hadith and Mufti WP articles.");
    expect(model.ruleset).toEqual({ label: 'Read the ruleset', entries: [] });
    expect(model.evidence).toEqual([]);
    expect(model.door.view).toBe('source');
    expect(model.door.stance).toEqual({ pose: 'rest' });
  });

  it('an entry opened from the ruleset list is a still preview: its pose, no color, no travel', () => {
    const model = as(en({ at: 'source', topic: { kind: 'entry', id: 'prayer.doubt-after-salam', focus: 'top' }, under: { at: 'home' } }), 'source');
    expect(model.door.stance).toEqual({ pose: 'proceed', fired: false, light: false });
    expect(model.door.arrival).toBe('dissolve');
    expect(model.school).toBe("Shafi'i school");
    expect(model.governing).toEqual({ text: 'ولو شك بعد السلام في ترك فرض لم يؤثر على المشهور', script: 'ar' });
    expect(model.seen).toEqual([]);
  });
});

describe('the draft mark follows the data (L11)', () => {
  it('a signed and approved ruleset has a solid token, no draft line and no draft on the chip', () => {
    const model = as(describeScreen(at(PHASES.verdict), 'en', finished(RULESET)), 'verdict');
    expect(model.draft).toBeNull();
    expect(model.door.token).toBe('solid');
    expect(model.chip.text).toBe('Quran 2:173 · reviewed');
  });

  it('a signature alone does not lift the mark while a string on screen is unapproved', () => {
    const model = as(describeScreen(at(PHASES.verdict), 'en', signAll(RULESET)), 'verdict');
    expect(model.draft).toBe('Draft. No scholar has reviewed this.');
    expect(model.door.token).toBe('hollow');
    expect(model.chip.text).toBe('Quran 2:173 · draft');
  });
});
