/**
 * The machine screen by screen: every way through the three checks of spec section 5, the
 * transitions no screen owns (a hidden tab, the idle timer), and the properties that hold for
 * every state and event: `step` is total and never writes to what it is given.
 */
import { describe, expect, it } from 'vitest';
import { hueOf, type AppEvent, type AppState, type Phase } from '../contract';
import { ALL_EVENTS, PHASES, STATES } from '../contract/samples';
import { emptyStore } from '../guard/types';
import { RULESET, RULESET_FOR_USERS } from '../ruleset/ruleset';
import { describeScreen } from '../screens/model';
import { applyEffects } from './guardEffects';
import { hasDeadline, step, type StepCtx } from './machine';
import { LEAVE, LISTED, look } from './machine.testkit';
import { GTIN, T0, UPC, frozen, ofType, rig, typesOf, utcWall, type Rig } from './testkit';

const ALIGNED: AppEvent = { type: 'qiblaReading', deltaDeg: 2, trusted: true, accuracy: 'undeclared', observation: { check: 'qibla', kind: 'aligned' } };

const ctxAt = (phaseMs: number, patch: Partial<StepCtx> = {}): StepCtx => ({ now: T0, phaseMs, store: emptyStore(), ruleset: RULESET, filmed: false, wallTime: utcWall, ...patch });
const at = (phase: Phase, patch: Partial<AppState> = {}): AppState => ({ ...STATES.S01, ...patch, phase });
const phaseOf = (r: Rig): Phase => r.state().phase;

describe('food', () => {
  it('asks once before the first use of the camera, and starts it inside that tap', () => {
    const r = rig();
    expect(r.send({ type: 'openCheck', check: 'food' })).toEqual([]);
    expect(phaseOf(r)).toEqual({ at: 'consent', opening: { check: 'food' } });
    const tapped = r.send({ type: 'consent' });
    expect(tapped).toEqual(expect.arrayContaining([{ type: 'startCamera', facing: 'rear' }, { type: 'saveConsent', check: 'food' }]));
    expect(phaseOf(r)).toEqual({ at: 'waiting', opening: { check: 'food' } });
    r.send({ type: 'cameraStarted' });
    expect(phaseOf(r)).toEqual({ at: 'foodLook', read: 'none', fresh: true });

    // A second visit starts the camera from the roundel tap itself.
    r.send(LEAVE);
    const again = r.send({ type: 'openCheck', check: 'food' });
    expect(ofType(again, 'startCamera')).toEqual([{ type: 'startCamera', facing: 'rear' }]);
    expect(phaseOf(r).at).toBe('waiting');
  });

  it('moves the leaves with the reads, then locks, stops the camera and looks the digits up', () => {
    const r = rig();
    look(r);
    expect(ofType(r.send({ type: 'barcodeRead', gtin14: GTIN }), 'animate').map((effect) => effect.motion)).toEqual(['read']);
    expect(phaseOf(r)).toMatchObject({ at: 'foodLook', read: 'first' });
    expect(ofType(r.send({ type: 'barcodeLost' }), 'animate').map((effect) => effect.motion)).toEqual(['lost']);
    expect(phaseOf(r)).toMatchObject({ at: 'foodLook', read: 'none' });

    r.send({ type: 'barcodeRead', gtin14: GTIN });
    const locked = r.send({ type: 'barcodeLocked', gtin14: GTIN });
    expect(phaseOf(r)).toEqual({ at: 'foodLookup', gtin14: GTIN, via: 'scan' });
    expect(locked).toEqual(expect.arrayContaining([{ type: 'vibrate', cue: 'lock' }, { type: 'stopCamera' }, { type: 'lookup', gtin14: GTIN }]));
    expect(ofType(locked, 'animate').map((effect) => effect.motion)).toEqual(['lock']);
  });

  it('asks the one question a record that lists a pork term leads to, and bolts on "I see it" (rows F3, F4)', () => {
    const r = rig();
    look(r);
    r.send({ type: 'barcodeRead', gtin14: GTIN }, { type: 'barcodeLocked', gtin14: GTIN });
    const found = r.send({ type: 'lookupDone', gtin14: GTIN, observation: LISTED, name: 'Kaya spread' });
    expect(phaseOf(r)).toMatchObject({ at: 'question', questionId: 'food.q.listed', doubt: { name: 'Kaya spread', via: 'scan', answers: [] } });
    expect(typesOf(found)).toEqual(expect.arrayContaining(['cacheFact', 'recordScan']));
    // The door was already held for the lookup: nothing moves for the question.
    expect(ofType(found, 'animate')).toEqual([]);

    const answered = r.send({ type: 'answer', questionId: 'food.q.listed', answer: 'solid' });
    expect(phaseOf(r)).toMatchObject({ at: 'verdict', form: 'first', dimmed: false, decision: { entryId: 'food.listed-prohibited', preview: false } });
    // The door speaks first: the cue names the beat of the move it follows, and the runner holds it for the lock.
    expect(ofType(answered, 'vibrate')).toEqual([{ type: 'vibrate', cue: 'stop', beat: 'stop' }]);
    expect(typesOf(answered).indexOf('animate')).toBeLessThan(typesOf(answered).indexOf('vibrate'));
    expect(ofType(answered, 'fire')).toEqual([{ type: 'fire', hue: 'stop' }]);
    expect(ofType(answered, 'animate').map((effect) => effect.motion)).toEqual(['stop']);
    expect(ofType(answered, 'sound')).toEqual([]);
    expect(typesOf(answered)).toEqual(expect.arrayContaining(['seal', 'recordStop']));
    // The seal the effect asked for is the one a rescan meets.
    const sealed = Object.values(r.guard().sealed);
    expect(sealed).toHaveLength(1);
    expect(sealed[0]?.record.decision).toEqual({ type: 'verdict', entryId: 'food.listed-prohibited', preview: false });
  });

  it('does not ask a question whose answers lead nowhere yet: "Not there" gets the cannot entry, pending (row F5, L20)', () => {
    const r = rig({ ruleset: RULESET_FOR_USERS });
    look(r);
    r.send({ type: 'barcodeRead', gtin14: GTIN }, { type: 'barcodeLocked', gtin14: GTIN }, { type: 'lookupDone', gtin14: GTIN, observation: LISTED, name: null });
    const answered = r.send({ type: 'answer', questionId: 'food.q.listed', answer: 'hollow' });
    expect(phaseOf(r)).toMatchObject({ at: 'verdict', decision: { entryId: 'food.cannot', reason: 'pending' } });
    expect(ofType(answered, 'fire')).toEqual([{ type: 'fire', hue: 'ask' }]);
    expect(ofType(answered, 'recordStop')).toEqual([]);
  });

  it('shows a blocked entry to a reviewer as a preview, and plays the cue when sound is on', () => {
    const r = rig({ review: true, sound: true });
    look(r);
    r.send({ type: 'barcodeRead', gtin14: GTIN }, { type: 'barcodeLocked', gtin14: GTIN }, { type: 'lookupDone', gtin14: GTIN, observation: { check: 'food', kind: 'mark_recorded' }, name: null });
    expect(phaseOf(r)).toMatchObject({ at: 'question', questionId: 'food.q.logo' });
    const answered = r.send({ type: 'answer', questionId: 'food.q.logo', answer: 'solid' });
    expect(phaseOf(r)).toMatchObject({ at: 'verdict', decision: { entryId: 'food.logo-seen', preview: true } });
    // An unreviewed inference takes the pose and no color (L21), so it has no cue either.
    expect(ofType(answered, 'fire')).toEqual([]);
    expect(ofType(answered, 'sound')).toEqual([]);
  });

  it('names the beat of the door on the sound of a first verdict as on its vibration, so neither is given before the door answers', () => {
    const r = rig({ sound: true });
    look(r);
    r.send({ type: 'barcodeRead', gtin14: GTIN }, { type: 'barcodeLocked', gtin14: GTIN }, { type: 'lookupDone', gtin14: GTIN, observation: LISTED, name: 'Kaya spread' });
    const answered = r.send({ type: 'answer', questionId: 'food.q.listed', answer: 'solid' });
    expect(ofType(answered, 'sound')).toEqual([{ type: 'sound', cue: 'stop', beat: 'stop' }]);
    expect(ofType(answered, 'vibrate')).toEqual([{ type: 'vibrate', cue: 'stop', beat: 'stop' }]);
    expect(typesOf(answered).indexOf('animate')).toBeLessThan(typesOf(answered).indexOf('sound'));
  });

  it('takes a typed number: a failed check digit keeps the field, a valid one is looked up in its one form', () => {
    const r = rig();
    look(r);
    const opened = r.send({ type: 'typeNumber' });
    expect(opened).toEqual(expect.arrayContaining([{ type: 'focusInput' }, { type: 'stopCamera' }]));
    expect(phaseOf(r)).toEqual({ at: 'foodType', invalid: false });
    expect(r.send({ type: 'submitDigits', digits: '012345678906' })).toEqual([]);
    expect(phaseOf(r)).toEqual({ at: 'foodType', invalid: true });
    expect(r.send({ type: 'submitDigits', digits: 'abc' })).toEqual([]);
    const sent = r.send({ type: 'submitDigits', digits: ` ${UPC} ` });
    expect(phaseOf(r)).toEqual({ at: 'foodLookup', gtin14: GTIN, via: 'typed' });
    expect(ofType(sent, 'lookup')).toEqual([{ type: 'lookup', gtin14: GTIN }]);
    // An answer for other digits belongs to a lookup that was left behind.
    expect(r.send({ type: 'lookupDone', gtin14: '04006381333931', observation: LISTED, name: null })).toEqual([]);
  });

  it('shows the camera screens by the name of the error, and offers the typed number', () => {
    for (const [name, fault] of [['NotAllowedError', 'blocked'], ['NotReadableError', 'unavailable'], ['AbortError', 'unavailable']] as const) {
      const r = rig();
      r.send({ type: 'openCheck', check: 'food' }, { type: 'consent' });
      expect(typesOf(r.send({ type: 'cameraFailed', name }))).toContain('stopCamera');
      expect(phaseOf(r)).toEqual({ at: 'denied', opening: { check: 'food' }, fault });
      expect(r.send({ type: 'typeNumber' })).toContainEqual({ type: 'focusInput' });
      expect(phaseOf(r).at).toBe('foodType');
    }
  });

  it('counts a lookup whose answer never comes as failed', () => {
    const state = at(PHASES.foodLookup);
    expect(step(state, { type: 'idleTick' }, ctxAt(1500)).state).toBe(state);
    const out = step(state, { type: 'idleTick' }, ctxAt(60_000));
    expect(out.state.phase).toMatchObject({ at: 'verdict', decision: { entryId: 'food.cannot', reason: 'nolookup' } });
    expect(ofType(out.effects, 'seal')).toEqual([]);
  });
});

describe('qibla', () => {
  it('asks for the sensors inside the consent tap and counts the opening', () => {
    const r = rig();
    r.send({ type: 'openCheck', check: 'qibla' });
    expect(phaseOf(r)).toEqual({ at: 'consent', opening: { check: 'qibla' } });
    const tapped = r.send({ type: 'consent' });
    expect(tapped).toEqual(expect.arrayContaining([{ type: 'startSensors' }, { type: 'saveConsent', check: 'qibla' }, { type: 'recordOpening', check: 'qibla', at: T0 }]));
    expect(ofType(tapped, 'startCamera')).toEqual([]);
    r.send({ type: 'sensorsStarted' });
    expect(phaseOf(r)).toEqual({ at: 'qiblaFind', deltaDeg: null, trusted: true, windowed: false, fresh: true });
  });

  it('follows the readings, then shows the estimate unfired (row Q1, L21)', () => {
    const r = rig();
    r.send({ type: 'openCheck', check: 'qibla' }, { type: 'consent' }, { type: 'sensorsStarted' });
    r.send({ type: 'qiblaReading', deltaDeg: 40, trusted: false, accuracy: 'undeclared', observation: null });
    expect(phaseOf(r)).toMatchObject({ at: 'qiblaFind', deltaDeg: 40, trusted: false });
    // The same reading again changes nothing, so nothing is drawn again.
    const before = r.state();
    r.send({ type: 'qiblaReading', deltaDeg: 40, trusted: false, accuracy: 'undeclared', observation: null });
    expect(r.state()).toBe(before);

    const settled = r.send(ALIGNED);
    expect(phaseOf(r)).toMatchObject({ at: 'verdict', form: 'first', doubt: { accuracy: 'undeclared', answers: [] }, decision: { entryId: 'qibla.estimate' } });
    expect(ofType(settled, 'fire')).toEqual([]);
    expect(ofType(settled, 'animate').map((effect) => effect.motion)).toEqual(['estimate']);
    expect(typesOf(settled)).toEqual(expect.arrayContaining(['stopSensors', 'seal']));
  });

  it('turns a refusal into the question, never into the camera screen (rows Q2 to Q4)', () => {
    for (const [answer, entryId, hue] of [['solid', 'qibla.best-estimate', 'proceed'], ['hollow', 'qibla.cannot', 'ask']] as const) {
      const r = rig();
      r.send({ type: 'openCheck', check: 'qibla' }, { type: 'consent' });
      expect(typesOf(r.send({ type: 'sensorsRefused' }))).toContain('stopSensors');
      expect(phaseOf(r)).toMatchObject({ at: 'question', questionId: 'qibla.q.tried', doubt: { observation: { kind: 'unsettled' }, accuracy: 'unread' } });
      const answered = r.send({ type: 'answer', questionId: 'qibla.q.tried', answer });
      expect(phaseOf(r)).toMatchObject({ at: 'verdict', decision: { entryId } });
      expect(ofType(answered, 'fire')).toEqual([{ type: 'fire', hue }]);
    }
  });
});

describe('the filmed prayer path', () => {
  it('does not exist in the default build', () => {
    const r = rig();
    r.send({ type: 'openCheck', check: 'prayer' });
    expect(phaseOf(r).at).toBe('question');
    const start = at(PHASES.prayerStart);
    expect(step(start, { type: 'chooseCount', intended: 4 }, ctxAt(0)).state).toBe(start);
  });

  it('films a prayer and ends it with no question and no readout', () => {
    const r = rig({ filmed: true });
    r.send({ type: 'openCheck', check: 'prayer' });
    expect(phaseOf(r)).toEqual({ at: 'prayerStart', intended: null });
    r.send({ type: 'chooseCount', intended: 3 });
    expect(phaseOf(r)).toEqual({ at: 'consent', opening: { check: 'prayer', intended: 3 } });
    expect(r.send({ type: 'consent' })).toContainEqual({ type: 'startCamera', facing: 'front' });
    expect(r.send({ type: 'cameraStarted' })).toContainEqual({ type: 'loadPose' });
    expect(phaseOf(r)).toEqual({ at: 'prayerLoading', intended: 3, progress: 0 });
    r.send({ type: 'poseProgress', fraction: 0.6 }, { type: 'poseProgress', fraction: 0.2 });
    expect(phaseOf(r)).toMatchObject({ progress: 0.6 });
    r.send({ type: 'poseReady' }, { type: 'framing', met: 3, hint: 'light', ready: false });
    expect(phaseOf(r)).toEqual({ at: 'prayerFraming', intended: 3, met: 3, hint: 'light', fresh: true });
    expect(r.send({ type: 'framing', met: 4, hint: null, ready: true })).toContainEqual({ type: 'holdWake' });
    expect(phaseOf(r)).toEqual({ at: 'prayerWatch', intended: 3, fresh: true });

    const ended = r.send({ type: 'endSession', witness: 'confirmed' });
    expect(phaseOf(r)).toEqual({ at: 'home' });
    expect(typesOf(ended)).toEqual(expect.arrayContaining(['stopCamera', 'releaseWake', 'recordOpening', 'seal']));
    expect(ofType(ended, 'seal')[0]).toMatchObject({ decision: null, doubt: { observation: { filmed: true, intended: 3, witness: 'confirmed' } } });
    expect(r.state().lastPrayer).toEqual({ check: 'prayer', filmed: true, intended: 3, witness: 'confirmed' });

    // Inside the window the check opens the sealed screen, with no verdict to cite and no camera.
    const again = r.send({ type: 'openCheck', check: 'prayer' });
    expect(phaseOf(r)).toMatchObject({ at: 'sealed', decision: null });
    expect(ofType(again, 'startCamera')).toEqual([]);
  });

  it('falls back to the start when the model does not load, and to "Already prayed" when the camera is refused', () => {
    const r = rig({ filmed: true });
    r.send({ type: 'openCheck', check: 'prayer' }, { type: 'chooseCount', intended: 2 }, { type: 'consent' }, { type: 'cameraStarted' });
    expect(r.send({ type: 'poseFailed' })).toContainEqual({ type: 'stopCamera' });
    expect(phaseOf(r)).toEqual({ at: 'prayerStart', intended: null });
    r.send({ type: 'chooseCount', intended: 2 }, { type: 'cameraFailed', name: 'NotAllowedError' });
    expect(phaseOf(r)).toEqual({ at: 'denied', opening: { check: 'prayer', intended: 2 }, fault: 'blocked' });
    const effects = r.send({ type: 'alreadyPrayed' });
    expect(phaseOf(r)).toMatchObject({ at: 'question', questionId: 'prayer.q.finished' });
    expect(ofType(effects, 'startCamera')).toEqual([]);
  });
});

describe('the source view, the language and the sound', () => {
  it('opens over the screen it was asked from and closes back onto it', () => {
    const r = rig();
    r.send({ type: 'openSource', focus: 'top' });
    expect(phaseOf(r)).toEqual({ at: 'source', topic: { kind: 'about' }, under: { at: 'home' } });
    r.send({ type: 'showTopic', topic: { kind: 'ruleset' } });
    expect(phaseOf(r)).toMatchObject({ at: 'source', topic: { kind: 'ruleset' } });
    expect(r.send({ type: 'setSound', on: true })).toEqual([{ type: 'saveSound', on: true }]);
    expect(r.state().sound).toBe(true);
    expect(r.guard().sound).toBe(true);
    r.send({ type: 'closeSource' });
    expect(phaseOf(r)).toEqual({ at: 'home' });
  });

  it('opens a verdict at the entry it shows, and leaves through it as Done does', () => {
    const r = rig();
    r.send({ type: 'openCheck', check: 'prayer' }, { type: 'answer', questionId: 'prayer.q.finished', answer: 'hollow' });
    const verdict = phaseOf(r);
    const opened = r.send({ type: 'openSource', focus: 'routes' });
    expect(phaseOf(r)).toEqual({ at: 'source', topic: { kind: 'entry', id: 'prayer.cannot', focus: 'routes' }, under: verdict });
    expect(ofType(opened, 'animate').map((effect) => effect.motion)).toEqual(['source']);
    // The camera travels back. Nothing fires or vibrates a second time.
    expect(ofType(r.send({ type: 'closeSource' }), 'vibrate')).toEqual([]);
    expect(phaseOf(r)).toEqual(verdict);
    r.send({ type: 'openSource', focus: 'top' }, LEAVE);
    expect(phaseOf(r)).toEqual({ at: 'home' });
  });

  it('saves a language change from any screen, a verdict included', () => {
    const r = rig();
    r.send({ type: 'openCheck', check: 'prayer' }, { type: 'answer', questionId: 'prayer.q.finished', answer: 'hollow' });
    expect(r.send({ type: 'setLang', lang: 'ms' })).toEqual([{ type: 'saveLang', lang: 'ms' }]);
    expect(r.state().lang).toBe('ms');
    expect(r.guard().lang).toBe('ms');
    expect(r.send({ type: 'setLang', lang: 'ms' })).toEqual([]);
  });

  it('speaks the question and both labels through the local voice, with the record phrase in place', () => {
    const question = at({ at: 'question', doubt: { check: 'food', gtin14: GTIN, via: 'scan', name: null, observation: LISTED, key: 'food:0000000000000000', answers: [] }, questionId: 'food.q.listed', resumed: false });
    expect(step(question, { type: 'speak' }, ctxAt(0)).effects).toEqual([]);
    const voiced = { ...question, voice: { en: true, ms: false } };
    expect(step(voiced, { type: 'speak' }, ctxAt(0)).effects).toEqual([
      { type: 'speak', lang: 'en', texts: ['Record lists lard (pork fat). On your pack?', 'Not there', 'I see it'] },
    ]);
  });
});

describe('transitions no screen owns', () => {
  it('takes the privacy words away after 4 s and leaves an idle verdict dim at 8 s and gone at 30 s', () => {
    const looking = at(PHASES.foodLook);
    expect(step(looking, { type: 'idleTick' }, ctxAt(3900)).state).toBe(looking);
    expect(step(looking, { type: 'idleTick' }, ctxAt(4000)).state.phase).toMatchObject({ at: 'foodLook', fresh: false });

    const verdict = STATES.S05;
    expect(step(verdict, { type: 'idleTick' }, ctxAt(7900)).state).toBe(verdict);
    const dimmed = step(verdict, { type: 'idleTick' }, ctxAt(8000)).state;
    expect(dimmed.phase).toMatchObject({ at: 'verdict', dimmed: true });
    expect(step(dimmed, { type: 'idleTick' }, ctxAt(29_000)).state).toBe(dimmed);
    expect(step(dimmed, { type: 'idleTick' }, ctxAt(30_000)).state.phase).toEqual({ at: 'home' });
    expect(step(STATES.S07, { type: 'idleTick' }, ctxAt(30_000)).state.phase).toEqual({ at: 'home' });
  });

  it('runs the idle timer only where a tick can change something', () => {
    expect(hasDeadline(STATES.S01)).toBe(false);
    expect(hasDeadline(STATES.S03)).toBe(false);
    expect(hasDeadline(STATES.S05)).toBe(true);
    expect(hasDeadline(STATES.S02)).toBe(true);
    expect(hasDeadline(at({ at: 'foodLook', read: 'none', fresh: false }))).toBe(false);
  });

  it('stops everything and goes Home when the tab is hidden during S02, S10, S14, S23, S24 or S25', () => {
    for (const phase of [PHASES.foodLook, PHASES.prayerFraming, PHASES.qiblaFind, PHASES.prayerLoading, PHASES.foodLookup, PHASES.waiting]) {
      const out = step(at(phase), { type: 'visibility', hidden: true }, ctxAt(0));
      expect(out.state.phase, phase.at).toEqual({ at: 'home' });
      expect(typesOf(out.effects)).toEqual(expect.arrayContaining(['stopCamera', 'stopSensors', 'abortLookup']));
    }
    const question = STATES.S03;
    expect(step(question, { type: 'visibility', hidden: true }, ctxAt(0)).state).toBe(question);
    expect(step(at(PHASES.foodLook), { type: 'visibility', hidden: false }, ctxAt(0)).effects).toEqual([]);
    // During S11 a hidden tab ends the session as a touch would.
    const ended = step(at(PHASES.prayerWatch), { type: 'visibility', hidden: true }, ctxAt(0, { filmed: true }));
    expect(ended.state.phase).toEqual({ at: 'home' });
    expect(typesOf(ended.effects)).toEqual(expect.arrayContaining(['stopCamera', 'releaseWake', 'seal']));
  });
});

describe('for every state and every event', () => {
  const states = Object.values(STATES);

  it('returns a state a screen can be drawn from, and writes to nothing it was given', () => {
    for (const filmed of [false, true]) {
      const ctx = frozen(ctxAt(0, { filmed }));
      for (const state of states) {
        for (const event of ALL_EVENTS) {
          const out = step(frozen(state), frozen(event), ctx);
          expect(() => describeScreen(out.state, out.state.lang, RULESET), `${state.phase.at} on ${event.type}`).not.toThrow();
          // Every guard write the transition asks for can be applied.
          expect(() => applyEffects(ctx.store, out.effects)).not.toThrow();
        }
      }
    }
  });

  it('fires only the hue the door of the next screen carries (L21), and never on a quiet arrival', () => {
    for (const state of states) {
      for (const event of ALL_EVENTS) {
        const out = step(state, event, ctxAt(0, { filmed: true }));
        const door = describeScreen(out.state, out.state.lang, RULESET).door;
        for (const fire of ofType(out.effects, 'fire')) {
          expect(fire.hue).toBe(hueOf(door.stance));
          expect(door.arrival).toBe('travel');
        }
      }
    }
  });

  it('changes nothing for an event the phase has no use for, by identity', () => {
    const home = STATES.S01;
    for (const event of ALL_EVENTS.filter((candidate) => !['openCheck', 'openSource', 'setLang', 'setSound', 'voices'].includes(candidate.type))) {
      const out = step(home, event, ctxAt(0));
      expect(out.state, event.type).toBe(home);
      expect(out.effects).toEqual([]);
    }
  });
});
