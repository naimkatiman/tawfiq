/**
 * Exhaustiveness of the unions other leaves switch on. Each switch below ends in
 * `assertNever`, so adding a variant without handling it here fails `pnpm typecheck`, and
 * the sample tables in `samples.ts` are mapped types, so a variant with no sample fails too.
 * The run-time half checks that the tables the contract exports name exactly the variants
 * the types have, and that the laws' own lists (L13, L14, L21, L24) are what the spec says.
 */
import { describe, expect, it } from 'vitest';
import { answerSequences, ANSWERS, ENUMERATED_ANSWERS, LONGEST_ROW_ANSWERS, type Decision } from './decision';
import {
  CAMERA_ERROR_NAMES,
  CAMERA_FAULT,
  COMPASS_ACCURACIES,
  HAPTIC_CUES,
  SOUND_CUES,
  cameraErrorNameOf,
  isCameraErrorName,
  isCompassAccuracy,
} from './device';
import { DOOR_ARRIVALS, DOOR_MOTIONS, DOOR_POSES, FIRE_HUES, hueOf, type DoorStance } from './door';
import { WINDOW_CHECKS, WINDOW_KEY, checkOfKey, isDoubtKey, isFoodKey, isWindowKey, keyOfDoubt } from './doubt';
import { EFFECT_CLASS, QUIET_MOTION_MS, isStoreEffect, type Effect } from './effect';
import { EVENT_SOURCE, SETTLED_EVENTS, type Event } from './event';
import { CANNOT_ENTRY, CHECKS, ENTRY_IDS, isCannotEntry } from './ids';
import { LANGS, otherLang } from './lang';
import { assertNever } from './never';
import { foodObservations, FOOD_KINDS, QIBLA_OBSERVATIONS, type Observation } from './observation';
import {
  EFFECTS,
  EVENTS,
  FOOD_FAILED,
  FOOD_LISTED,
  PHASES,
  PRAYER_DOUBT,
  QIBLA_ALIGNED,
  QIBLA_UNSETTLED,
  STANCES,
  STATES,
} from './samples';
import { MODELS } from './samples.models';
import { SCREEN_IDS } from './screen';
import { initialState, screenOf, type Phase } from './state';

const sorted = (values: readonly string[]): readonly string[] => [...values].sort();
const keysOf = (table: object): readonly string[] => sorted(Object.keys(table));

/** What a leaf's own switch looks like. Each returns the discriminant it matched. */
function eventName(event: Event): string {
  switch (event.type) {
    case 'openCheck': case 'companionTab': case 'companionOutcome': case 'consent': case 'back': case 'leave': case 'answer': case 'openSource':
    case 'showTopic': case 'closeSource': case 'setLang': case 'setSound': case 'speak': case 'typeNumber':
    case 'submitDigits': case 'chooseCount': case 'alreadyPrayed': case 'endSession': case 'cameraStarted':
    case 'cameraFailed': case 'barcodeRead': case 'barcodeLocked': case 'barcodeLost': case 'lookupDone':
    case 'poseProgress': case 'poseReady': case 'poseFailed': case 'framing': case 'sensorsStarted':
    case 'sensorsRefused': case 'qiblaReading': case 'voices': case 'visibility': case 'idleTick':
      return event.type;
    default:
      return assertNever(event);
  }
}

function effectName(effect: Effect): string {
  switch (effect.type) {
    case 'startCamera': case 'stopCamera': case 'startSensors': case 'stopSensors': case 'lookup':
    case 'abortLookup': case 'loadPose': case 'holdWake': case 'releaseWake': case 'vibrate': case 'sound':
    case 'speak': case 'focusInput': case 'animate': case 'fire': case 'seal': case 'recordRepeat':
    case 'recordScan': case 'recordStop': case 'recordOpening': case 'holdQuestion': case 'cacheFact':
    case 'markMaxim': case 'markHandover': case 'saveConsent': case 'saveLang': case 'saveSound':
      return effect.type;
    default:
      return assertNever(effect);
  }
}

function phaseName(phase: Phase): string {
  switch (phase.at) {
    case 'home': case 'consent': case 'waiting': case 'denied': case 'foodLook': case 'foodType':
    case 'foodLookup': case 'prayerStart': case 'prayerLoading': case 'prayerFraming': case 'prayerWatch':
    case 'qiblaFind': case 'question': case 'verdict': case 'sealed': case 'handover': case 'source': case 'companion':
      return phase.at;
    default:
      return assertNever(phase);
  }
}

function stanceName(stance: DoorStance): string {
  switch (stance.pose) {
    case 'rest': case 'looking': case 'closing': case 'held': case 'shut': case 'dial':
    case 'proceed': case 'stop': case 'ask': case 'estimate':
      return stance.pose;
    default:
      return assertNever(stance);
  }
}

function observationName(o: Observation): string {
  switch (o.check) {
    case 'food':
      switch (o.kind) {
        case 'lookup_failed': case 'no_record': case 'prohibited_listed': case 'mark_recorded':
        case 'unstated_source': case 'nothing_flagged':
          return o.kind;
        default:
          return assertNever(o);
      }
    case 'prayer':
      return o.witness;
    case 'qibla':
      return o.kind;
    default:
      return assertNever(o);
  }
}

function decisionName(decision: Decision): string {
  switch (decision.type) {
    case 'question':
      return decision.questionId;
    case 'verdict':
      return decision.entryId;
    default:
      return assertNever(decision);
  }
}

describe('assertNever', () => {
  it('throws on a value that got past the types, naming it', () => {
    // JSON.parse stands in for data the type checker never saw, such as a stale stored value.
    expect(() => eventName(JSON.parse('{"type":"rescan"}'))).toThrow(TypeError);
    expect(() => eventName(JSON.parse('{"type":"rescan"}'))).toThrow(/rescan/);
  });
});

describe('events', () => {
  it('have one sample per type and a source for every type', () => {
    for (const [type, event] of Object.entries(EVENTS)) expect(eventName(event)).toBe(type);
    expect(keysOf(EVENT_SOURCE)).toEqual(keysOf(EVENTS));
  });

  it('name the four a verdict or sealed state accepts, as L14 lists them', () => {
    expect(sorted(SETTLED_EVENTS)).toEqual(['idleTick', 'leave', 'openSource', 'setLang']);
    for (const type of SETTLED_EVENTS) expect(keysOf(EVENTS)).toContain(type);
  });

  it('never let a clock tick or a sensor count as a tap', () => {
    expect(EVENT_SOURCE.idleTick).toBe('clock');
    for (const type of ['barcodeLocked', 'lookupDone', 'qiblaReading', 'cameraFailed', 'framing', 'sensorsStarted'] as const) {
      expect(EVENT_SOURCE[type]).toBe('device');
    }
    for (const type of ['openCheck', 'consent', 'answer', 'speak', 'typeNumber'] as const) {
      expect(EVENT_SOURCE[type]).toBe('tap');
    }
  });
});

describe('effects', () => {
  it('have one sample per type and a class for every type', () => {
    for (const [type, effect] of Object.entries(EFFECTS)) expect(effectName(effect)).toBe(type);
    expect(keysOf(EFFECT_CLASS)).toEqual(keysOf(EFFECTS));
  });

  it('mark as gesture-bound exactly the five effects of L24', () => {
    const gesture = Object.entries(EFFECT_CLASS).filter(([, kind]) => kind === 'gesture').map(([type]) => type);
    expect(sorted(gesture)).toEqual(['focusInput', 'speak', 'startCamera', 'startSensors', 'vibrate']);
  });

  it('carry every effect the laws name: L13, L14, L21 and the seal of section 9.3', () => {
    const named = ['animate', 'vibrate', 'sound', 'startCamera', 'stopCamera', 'stopSensors', 'fire', 'seal'];
    for (const type of named) expect(keysOf(EFFECTS)).toContain(type);
    expect(QUIET_MOTION_MS).toBe(150);
    expect(typeof EFFECTS.animate.ms).toBe('number');
  });

  it('tell guard writes from device work, one write per storage rule of section 8', () => {
    const store = Object.values(EFFECTS).filter(isStoreEffect).map((e) => e.type);
    expect(sorted(store)).toEqual([
      'cacheFact', 'holdQuestion', 'markHandover', 'markMaxim', 'recordOpening', 'recordRepeat',
      'recordScan', 'recordStop', 'saveConsent', 'saveLang', 'saveSound', 'seal',
    ]);
    for (const effect of Object.values(EFFECTS)) {
      expect(isStoreEffect(effect)).toBe(EFFECT_CLASS[effect.type] === 'store');
    }
  });

  it('give every haptic and sound cue a verdict to belong to', () => {
    expect(sorted(HAPTIC_CUES)).toEqual(['ask', 'lock', 'proceed', 'stop']);
    expect(sorted(SOUND_CUES)).toEqual(['ask', 'proceed', 'stop']);
    for (const hue of FIRE_HUES) expect(SOUND_CUES).toContain(hue);
  });
});

describe('phases and screens', () => {
  it('have one sample per phase', () => {
    for (const [name, phase] of Object.entries(PHASES)) expect(phaseName(phase)).toBe(name);
  });

  it('express each of the 26 screen states as an app state that lands on that screen', () => {
    expect(keysOf(STATES)).toEqual(sorted(SCREEN_IDS));
    for (const id of SCREEN_IDS) expect(screenOf(STATES[id].phase), id).toBe(id);
  });

  it('reach every phase from some screen, so no phase is dead', () => {
    const reached = new Set(SCREEN_IDS.map((id) => STATES[id].phase.at));
    expect(sorted([...reached])).toEqual(keysOf(PHASES));
  });

  it('start at home, in the given language, with nothing switched on', () => {
    for (const lang of LANGS) {
      const state = initialState(lang);
      expect(screenOf(state.phase)).toBe('S01');
      expect(state.lang).toBe(lang);
      expect([state.review, state.sound, state.voice.en, state.voice.ms]).toEqual([false, false, false, false]);
      expect([state.lastPrayer.filmed, state.lastPrayer.intended, state.lastPrayer.witness]).toEqual([false, null, 'none']);
      expect(otherLang(otherLang(lang))).toBe(lang);
      expect(otherLang(lang)).not.toBe(lang);
    }
  });

  it('map a camera error name to the pair of lines S17 shows for it', () => {
    expect(CAMERA_FAULT.NotAllowedError).toBe('blocked');
    const others = CAMERA_ERROR_NAMES.filter((name) => name !== 'NotAllowedError');
    expect(others).toHaveLength(4);
    for (const name of others) expect(CAMERA_FAULT[name]).toBe('unavailable');
  });

  it('report whatever the camera threw under a name S17 has a line for, never as a refusal it was not', () => {
    for (const name of CAMERA_ERROR_NAMES) {
      expect(isCameraErrorName(name)).toBe(true);
      expect(cameraErrorNameOf(name)).toBe(name);
    }
    for (const other of ['SecurityError', 'TypeError', 'notallowederror', 'NotAllowedError ', '', 'constructor', null, undefined, 7, {}]) {
      expect(isCameraErrorName(other)).toBe(false);
      expect(CAMERA_ERROR_NAMES).toContain(cameraErrorNameOf(other));
      expect(CAMERA_FAULT[cameraErrorNameOf(other)]).toBe('unavailable');
    }
  });

  it('say what a heading was trusted on, in the reading and in the doubt it leads to (section 6.3)', () => {
    expect(sorted(COMPASS_ACCURACIES)).toEqual(['declared', 'undeclared', 'unread']);
    for (const value of COMPASS_ACCURACIES) expect(isCompassAccuracy(value)).toBe(true);
    for (const junk of ['Declared', 'exact', '', null, 5]) expect(isCompassAccuracy(junk)).toBe(false);
    expect(COMPASS_ACCURACIES).toContain(EVENTS.qiblaReading.accuracy);
    for (const doubt of [QIBLA_ALIGNED, QIBLA_UNSETTLED]) expect(COMPASS_ACCURACIES).toContain(doubt.accuracy);
  });
});

describe('door stances', () => {
  it('have one sample per pose', () => {
    for (const [pose, stance] of Object.entries(STANCES)) expect(stanceName(stance)).toBe(pose);
    expect(keysOf(STANCES)).toEqual(sorted(DOOR_POSES));
  });

  it('give a hue only to a fired proceed, stop or ask, and never to the estimate (L21)', () => {
    expect(hueOf({ pose: 'proceed', fired: true, light: true })).toBe('proceed');
    expect(hueOf({ pose: 'stop', fired: true })).toBe('stop');
    expect(hueOf({ pose: 'ask', fired: true })).toBe('ask');
    expect(hueOf({ pose: 'proceed', fired: false, light: true })).toBeNull();
    expect(hueOf({ pose: 'stop', fired: false })).toBeNull();
    expect(hueOf({ pose: 'ask', fired: false })).toBeNull();
    for (const pose of ['rest', 'looking', 'closing', 'held', 'shut', 'dial', 'estimate'] as const) {
      expect(hueOf(STANCES[pose]), pose).toBeNull();
    }
    expect(sorted(FIRE_HUES)).toEqual(['ask', 'proceed', 'stop']);
  });

  it('arrive by travel or by dissolve, and the sealed samples move no part (L13)', () => {
    expect(sorted(DOOR_ARRIVALS)).toEqual(['dissolve', 'travel']);
    const sealed = SCREEN_IDS.filter((id) => MODELS[id].door.form === 'sealed');
    expect(sealed).toEqual(['S07', 'S16', 'S21']);
    for (const id of sealed) expect(MODELS[id].door.arrival, id).toBe('dissolve');
    // A dissolve fades out the picture of an earlier setting, so it has one to fade.
    for (const id of SCREEN_IDS) {
      if (MODELS[id].door.arrival === 'dissolve') expect(MODELS[id].door.from, id).not.toBeNull();
    }
  });

  it('give every sample but the first frame of the app a setting to come from, for a shot to start at', () => {
    expect(SCREEN_IDS.filter((id) => MODELS[id].door.from === null)).toEqual(['S01']);
    expect(MODELS.S01.door.arrival).toBe('travel');
  });

  it('know what is behind them: a camera image means a camera backing, and a door backed by the camera stands on the Ink stage exactly when it shows the corridor', () => {
    for (const id of SCREEN_IDS) {
      const { door, backdrop } = MODELS[id];
      if (backdrop.kind === 'camera') expect(door.backing, id).toBe('camera');
      // Cook round 56: the corridor of a proceed over a scanned still, lit, on no floor (contract `DoorSetting.corridor`).
      expect(door.backing === 'camera' && backdrop.kind === 'ink', id).toBe(door.corridor);
      if (door.corridor) expect(door.stance, id).toMatchObject({ pose: 'proceed', light: true });
    }
    // The rule is live: one sample shows the corridor.
    expect(SCREEN_IDS.some((id) => MODELS[id].door.corridor)).toBe(true);
    // S11 is the one screen with no canvas at all.
    expect(SCREEN_IDS.filter((id) => !MODELS[id].door.visible)).toEqual(['S11']);
  });

  it('name a motion for each verdict pose and for the sealed dissolve', () => {
    for (const motion of ['proceed', 'stop', 'ask', 'estimate', 'dissolve']) expect(DOOR_MOTIONS).toContain(motion);
    expect(new Set(DOOR_MOTIONS).size).toBe(DOOR_MOTIONS.length);
  });
});

describe('observations and decisions', () => {
  it('enumerate one food observation per kind and reason', () => {
    const all = foodObservations('gelatine');
    expect(sorted([...new Set(all.map(observationName))])).toEqual(sorted(FOOD_KINDS));
    expect(all).toHaveLength(FOOD_KINDS.length + 1);
    expect(all.filter((o) => o.kind === 'no_record')).toHaveLength(2);
    expect(QIBLA_OBSERVATIONS.map(observationName)).toEqual(['aligned', 'unsettled']);
  });

  it('enumerate every answer sequence up to a length, shortest first, each once', () => {
    const all = answerSequences(ENUMERATED_ANSWERS);
    expect(all).toHaveLength(1 + 2 + 4 + 8);
    expect(all[0]).toEqual([]);
    expect(new Set(all.map((s) => s.join(','))).size).toBe(all.length);
    expect(all.map((s) => s.length)).toEqual(all.map((s) => s.length).sort((a, b) => a - b));
    for (const sequence of all) for (const answer of sequence) expect(ANSWERS).toContain(answer);
    expect(answerSequences(0)).toEqual([[]]);
    expect(ENUMERATED_ANSWERS).toBeGreaterThan(LONGEST_ROW_ANSWERS);
  });

  it('reject a length that is not a whole number of 0 or more', () => {
    for (const bad of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => answerSequences(bad)).toThrow(RangeError);
    }
  });

  it('read a question id from a question and an entry id from a verdict', () => {
    expect(decisionName({ type: 'question', questionId: 'prayer.q.sure' })).toBe('prayer.q.sure');
    expect(decisionName({ type: 'verdict', entryId: 'qibla.cannot', preview: false })).toBe('qibla.cannot');
  });

  it('know the cannot entry of each check and nothing else as one', () => {
    for (const check of CHECKS) expect(isCannotEntry(CANNOT_ENTRY[check])).toBe(true);
    expect(ENTRY_IDS.filter(isCannotEntry)).toHaveLength(CHECKS.length);
  });
});

describe('doubt keys', () => {
  it('give each time-window check one key that names only the check', () => {
    expect(WINDOW_CHECKS).toEqual(['prayer', 'qibla']);
    for (const check of WINDOW_CHECKS) {
      expect(WINDOW_KEY[check].startsWith(`${check}:`)).toBe(true);
      expect(isWindowKey(WINDOW_KEY[check])).toBe(true);
      expect(isFoodKey(WINDOW_KEY[check])).toBe(false);
      expect(checkOfKey(WINDOW_KEY[check])).toBe(check);
    }
  });

  it('accept a food key only with a hash after the prefix', () => {
    expect(isFoodKey('food:5f2a9c1e04b7d3a8')).toBe(true);
    expect(checkOfKey('food:5f2a9c1e04b7d3a8')).toBe('food');
    for (const bad of ['food:', 'food', 'Food:abc', ' food:abc', 'prayer:5f2a', '']) expect(isFoodKey(bad)).toBe(false);
    for (const bad of [null, undefined, 7, {}, 'qibla', 'window']) expect(isDoubtKey(bad)).toBe(false);
    expect(isDoubtKey('food:5f2a9c1e04b7d3a8')).toBe(true);
    expect(isDoubtKey('qibla:window')).toBe(true);
  });

  it('give a failed lookup no key, so it cannot be sealed, cached or counted', () => {
    expect(keyOfDoubt(FOOD_FAILED)).toBeNull();
    expect(keyOfDoubt(FOOD_LISTED)).toBe(FOOD_LISTED.key);
    expect(keyOfDoubt(PRAYER_DOUBT)).toBe(WINDOW_KEY.prayer);
    expect(keyOfDoubt(QIBLA_ALIGNED)).toBe(WINDOW_KEY.qibla);
  });
});
