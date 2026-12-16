/**
 * The door the live stage is asked for (`stageDoor`). Held here: which of its three rules applies when, that an
 * answer is drawn from its own screen whatever the clocks say (L13, L14), that reduced motion leaves every screen
 * its own door, and what the requests do to the door as the real driver draws them: a refused request never sends
 * the door out and back, a lookup never closes the leaves an answer needs, and a wait under reduced motion dims once.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { AppEvent, AppState, FoodObservation } from '../contract';
import { drive, startDriver, tick, type Driver } from '../door/driver';
import { LEAF_DEG } from '../door/motion';
import { LOOKUP_TIMEOUT_MS } from '../food/lookup';
import { RULESET } from '../ruleset/ruleset';
import { AT_REST, standingShut, tapped } from '../screens/doors';
import { describeScreen } from '../screens/model';
import { MOTION } from '../screens/motion';
import { SHOT_SLUGS, stateForSlug } from '../shot/fixtures';
import { doorAhead } from './ahead';
import { doorOfLookup, WAIT_CLOSES } from './lookupWait';
import { FAILED, LISTED, OPEN_FOOD, OPEN_QIBLA, lock, look } from './machine.testkit';
import { stageDoor, type StageDoorInput } from './stageDoor';
import { GTIN, rig, type Rig } from './testkit';
import { DIAL_UPDATES_PER_SECOND, PROMPT_GRACE_MS } from './timing';

const HOME = stateForSlug('home');
const doorOf = (state: AppState) => describeScreen(state, state.lang, RULESET).door;
/** A stage that has arrived, with nothing known and no lookup running. */
const plain = (state: AppState, shown: AppState = state): StageDoorInput => ({ state, shown, ruleset: RULESET, arrived: true, sure: false, lookupMs: 0, reducedMotion: false });
const waitingFor = (check: 'food' | 'qibla'): AppState => ({ ...HOME, phase: { at: 'waiting', opening: { check } } });
const LOOKUP = stateForSlug('food-lookup');

describe('the door the stage is asked for', () => {
  it('is the door of the screen on show, and its phase, wherever none of the three moments holds', () => {
    for (const slug of SHOT_SLUGS) {
      const state = stateForSlug(slug);
      if (state.phase.at === 'waiting' || state.phase.at === 'foodLookup') continue;
      expect(stageDoor(plain(state)), slug).toEqual({ door: doorOf(state), phase: state.phase, ahead: false });
    }
  });

  it('draws an answer from its own screen whatever the clocks say (L13, L14)', () => {
    const answers = SHOT_SLUGS.map((slug) => stateForSlug(slug)).filter(({ phase }) => phase.at === 'verdict' || phase.at === 'sealed' || phase.at === 'handover');
    expect(new Set(answers.map(({ phase }) => phase.at))).toEqual(new Set(['verdict', 'sealed', 'handover']));
    for (const state of answers) {
      for (const arrived of [false, true]) {
        for (const sure of [false, true]) {
          for (const lookupMs of [0, LOOKUP_TIMEOUT_MS / 2, LOOKUP_TIMEOUT_MS]) {
            expect(stageDoor({ ...plain(state), arrived, sure, lookupMs })).toEqual({ door: doorOf(state), phase: state.phase, ahead: false });
          }
        }
      }
    }
  });

  it('stands the home door shut until it has arrived, and only the home door', () => {
    expect(stageDoor({ ...plain(HOME), arrived: false }).door).toEqual(standingShut(doorOf(HOME)));
    expect(stageDoor({ ...plain(HOME), arrived: false }).door.stance).toEqual({ pose: 'shut' });
    expect(stageDoor(plain(HOME)).door).toEqual(doorOf(HOME));
    for (const slug of SHOT_SLUGS) {
      const state = stateForSlug(slug);
      if (state.phase.at !== 'home' && state.phase.at !== 'waiting') expect(stageDoor({ ...plain(state), arrived: false }).door, slug).toEqual(doorOf(state));
    }
  });

  it.each(['food', 'qibla'] as const)('sends the door ahead of a %s wait the browser is known to answer yes, and the words out', (check) => {
    const state = waitingFor(check);
    const held = stageDoor({ ...plain(state, HOME), sure: true });
    expect(held).toEqual({ door: doorAhead(state, RULESET), phase: state.phase, ahead: true });
    // S25 has come: the door stays where it went, and the words of S25 are the words on show.
    expect(stageDoor({ ...plain(state), sure: true })).toEqual({ ...held, ahead: false });
  });

  it.each(['food', 'qibla'] as const)('keeps the door with a %s wait whose answer is not known: the tapped roundel held down, the words left on', (check) => {
    const state = waitingFor(check);
    const held = stageDoor(plain(state, HOME));
    expect(held).toEqual({ door: doorOf(state), phase: state.phase, ahead: false });
    expect(held.door).toMatchObject({ ...AT_REST, ...tapped(check) });
    // It is the door of S25 already, so nothing moves when S25 comes.
    expect(stageDoor(plain(state))).toEqual(held);
  });

  it('closes the leaves with a lookup, and with no other screen: a count left over from one moves nothing', () => {
    const waited = LOOKUP_TIMEOUT_MS / 2;
    const closing = stageDoor({ ...plain(LOOKUP), lookupMs: waited }).door;
    expect(closing).toEqual(doorOfLookup(doorOf(LOOKUP), waited));
    expect(closing.stance.pose).toBe('closing');
    // A question holds the door as a lookup does, and is the screen that most often follows one.
    const question = stateForSlug('food-question');
    expect(doorOf(question).stance).toEqual({ pose: 'held' });
    expect(stageDoor({ ...plain(question), lookupMs: waited }).door).toEqual(doorOf(question));
  });

  it('leaves every screen its own door under reduced motion, whatever else is so', () => {
    const still = { reducedMotion: true, arrived: false, sure: true, lookupMs: LOOKUP_TIMEOUT_MS / 2 };
    expect(stageDoor({ ...plain(HOME), ...still })).toEqual({ door: doorOf(HOME), phase: HOME.phase, ahead: false });
    expect(stageDoor({ ...plain(waitingFor('food'), HOME), ...still })).toEqual({ door: doorOf(HOME), phase: HOME.phase, ahead: false });
    expect(stageDoor({ ...plain(LOOKUP), ...still }).door).toEqual(doorOf(LOOKUP));
  });
});

describe('the live app', () => {
  // It cannot be drawn without a browser, so it is held to the rule by what it is written to do.
  const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'LiveApp.tsx'), 'utf8');

  it('asks the stage for the door of `stageDoor`, its phase and nothing else, and takes the words out when it says so', () => {
    expect(source).toMatch(/const staged = useMemo\(\(\) => stageDoor\(\{ state, shown, ruleset, arrived, sure, lookupMs, reducedMotion \}\)/);
    expect(source).toMatch(/renderStage\(\{ state: staged\.door, mode: modeOfPhase\(staged\.phase\),/);
    expect(source).toMatch(/<Screen [^>]*ahead=\{staged\.ahead\}/);
  });

  it('applies no door rule of its own: the three are named in one place', () => {
    for (const rule of ['doorAhead', 'doorOfLookup', 'standingShut']) expect(source).not.toContain(rule);
  });

  it('feeds the rule from the page: the stage drawn and the outline lifted, the browser read, the lookup counted', () => {
    expect(source).toMatch(/setTimeout\(\(\) => setArrived\(true\), MOTION\.dissolveMs\)/);
    expect(source).toMatch(/useEffect\(readStandings, \[\]\)/);
    expect(source).toMatch(/const sure = phase\.at === 'waiting' && knownToStart\(phase\.opening\.check\);/);
    expect(source).toMatch(/const lookupMs = useLookupMs\(phase\.at === 'foodLookup', reducedMotion\);/);
    expect(source).toMatch(/setTimeout\(warmUp, WARM_AFTER_MS\)/);
  });
});

const FRAME_MS = 1000 / 60;

interface Played {
  /** The hinge at every frame, in order. */
  readonly leaf: readonly number[];
  /** How many times the door dimmed for a cross-dissolve. */
  readonly dissolves: number;
  readonly end: AppState;
}

/**
 * Plays a session as `LiveApp` draws it: the events at their times, the words held through the grace of a wait as
 * `useShown` holds them, the lookup counted as `useLookupMs` counts it, and every request given to the real driver.
 */
function play(r: Rig, script: readonly (readonly [atMs: number, ...events: AppEvent[]])[], flags: Pick<StageDoorInput, 'sure' | 'reducedMotion'>, forMs: number): Played {
  const options = { reducedMotion: flags.reducedMotion };
  let before = r.state();
  let waitingSince: number | null = null;
  let lookupSince: number | null = null;
  let driver: Driver | null = null;
  const leaf: number[] = [];
  let dissolves = 0;
  let dissolve = 1;
  const pending = [...script];
  for (let ms = 0; ms <= forMs; ms += FRAME_MS) {
    while (pending[0] !== undefined && pending[0][0] <= ms) {
      const [, ...events] = pending.shift() ?? [0];
      r.send(...events);
    }
    const state = r.state();
    const waiting = state.phase.at === 'waiting';
    if (!waiting) before = state;
    waitingSince = waiting ? (waitingSince ?? ms) : null;
    lookupSince = state.phase.at === 'foodLookup' ? (lookupSince ?? ms) : null;
    const shown = waitingSince !== null && ms - waitingSince < PROMPT_GRACE_MS ? before : state;
    const tickMs = 1000 / DIAL_UPDATES_PER_SECOND;
    const lookupMs = lookupSince === null || flags.reducedMotion ? 0 : Math.min(Math.floor((ms - lookupSince) / tickMs) * tickMs, LOOKUP_TIMEOUT_MS);
    const { door } = stageDoor({ state, shown, ruleset: RULESET, arrived: true, lookupMs, ...flags });
    const source = { kind: 'live', state: door } as const;
    driver = driver === null ? startDriver({ kind: 'live', state: { ...door, from: null } }, options) : drive(driver, source, options);
    const ticked = tick(driver, ms);
    driver = ticked.driver;
    leaf.push(ticked.pose.leafDeg);
    if (ticked.pose.dissolve < dissolve && dissolve === 1) dissolves += 1;
    dissolve = ticked.pose.dissolve;
  }
  return { leaf, dissolves, end: r.state() };
}

const MOVING = { sure: false, reducedMotion: false };
const TAP_MS = 100;
/** A browser prompt answered quickly, inside the grace of the wait. */
const ANSWER_MS = 500;
const openFood: readonly [number, ...AppEvent[]] = [TAP_MS, OPEN_FOOD, { type: 'consent' }];

describe('the door of a wait for the browser, as the driver draws it', () => {
  it('does not move the leaves until a refusal comes, and then shuts them in one move', () => {
    const refused = play(rig(), [openFood, [ANSWER_MS, { type: 'cameraFailed', name: 'NotAllowedError' }]], MOVING, 1500);
    expect(refused.end.phase.at).toBe('denied');
    expect(Math.max(...refused.leaf)).toBe(LEAF_DEG.rest);
    for (let i = 1; i < refused.leaf.length; i += 1) expect(refused.leaf[i]).toBeLessThanOrEqual(refused.leaf[i - 1] ?? 0);
    expect(refused.leaf.at(-1)).toBe(LEAF_DEG.shut);
    const atAnswer = Math.floor(ANSWER_MS / FRAME_MS) - 1;
    expect(refused.leaf[atAnswer]).toBe(LEAF_DEG.rest);
  });

  it('opens the leaves on the tap where the answer is known, and they are still opening or open when the camera starts', () => {
    const known = play(rig(), [openFood, [ANSWER_MS, { type: 'cameraStarted' }]], { ...MOVING, sure: true }, 1500);
    expect(known.end.phase.at).toBe('foodLook');
    const soonAfterTap = Math.ceil((TAP_MS + 100) / FRAME_MS);
    expect(known.leaf[soonAfterTap]).toBeGreaterThan(LEAF_DEG.rest + 10);
    for (let i = 1; i < known.leaf.length; i += 1) expect(known.leaf[i]).toBeGreaterThanOrEqual(known.leaf[i - 1] ?? 0);
    expect(known.leaf.at(-1)).toBe(LEAF_DEG.looking);
  });

  it.each([
    ['food', [openFood, [ANSWER_MS, { type: 'cameraStarted' }]], 'foodLook'],
    ['qibla', [[TAP_MS, OPEN_QIBLA, { type: 'consent' }], [ANSWER_MS, { type: 'sensorsStarted' }]], 'qiblaFind'],
  ] as const)('dims once for a %s tap under reduced motion, known answer or not', (_name, script, end) => {
    for (const sure of [false, true]) {
      const played = play(rig(), script, { sure, reducedMotion: true }, 1500);
      expect(played.end.phase.at).toBe(end);
      expect(played.dissolves).toBe(1);
    }
  });

  it('dims once, for S25, when a prompt is left unanswered under reduced motion', () => {
    const left = play(rig(), [openFood], { sure: true, reducedMotion: true }, TAP_MS + PROMPT_GRACE_MS + 4 * MOTION.dissolveMs);
    expect(left.end.phase.at).toBe('waiting');
    expect(left.dissolves).toBe(1);
  });
});

/** A scan locked at time zero, and its lookup answered at `answerMs`. */
function lookedUp(observation: FoodObservation, answerMs: number): Played {
  const r = rig();
  look(r);
  lock(r, GTIN);
  return play(r, [[answerMs, { type: 'lookupDone', gtin14: GTIN, observation, name: 'Kaya spread' }]], MOVING, answerMs + 1500);
}
const frameAt = (ms: number): number => Math.floor(ms / FRAME_MS);

describe('the door of a lookup, as the driver draws it', () => {
  /** What a budget wholly spent leaves the leaves at. */
  const FLOOR = LEAF_DEG.held * (1 - WAIT_CLOSES);
  /** The least an answer must find: more of the held angle left to shut than the wait has taken. */
  const LEFT_FOR_THE_ANSWER = LEAF_DEG.held / 2;
  /** Late in the budget: the wait has closed nearly all it may. */
  const LATE_MS = LOOKUP_TIMEOUT_MS - 50;

  it('leaves an answer that shuts the door most of the held angle to shut, however late it lands', () => {
    const failed = lookedUp(FAILED, LATE_MS);
    expect(failed.end.phase.at).toBe('verdict');
    const landed = failed.leaf[frameAt(LATE_MS) - 1] ?? 0;
    expect(landed).toBeGreaterThan(LEFT_FOR_THE_ANSWER);
    // And the wait was seen: this late, the leaves are well inside the held angle.
    expect(landed).toBeLessThan(LEAF_DEG.held - 4);
    expect(failed.leaf.at(-1)).toBe(LEAF_DEG.shut);
  });

  it('gives a question that follows it back less than half the held angle, however late it lands', () => {
    const asked = lookedUp(LISTED, LATE_MS);
    expect(asked.end.phase.at).toBe('question');
    const settledAt = frameAt(600);
    const waited = asked.leaf.slice(settledAt);
    expect(Math.min(...waited)).toBeGreaterThan(LEFT_FOR_THE_ANSWER);
    expect(Math.min(...waited)).toBeGreaterThanOrEqual(FLOOR);
    expect(asked.leaf.at(-1)).toBe(LEAF_DEG.held);
  });

  it('has moved the leaves by under two degrees when a lookup answers in half a second', () => {
    const quick = lookedUp(LISTED, 500);
    const landed = quick.leaf[frameAt(500) - 1] ?? 0;
    expect(LEAF_DEG.held - landed).toBeLessThan(2);
    expect(landed).toBeLessThanOrEqual(LEAF_DEG.held + 1);
  });

  it('stands still once the budget is gone', () => {
    const r = rig();
    look(r);
    lock(r, GTIN);
    const stalled = play(r, [], MOVING, LOOKUP_TIMEOUT_MS + 1500);
    const tail = stalled.leaf.slice(frameAt(LOOKUP_TIMEOUT_MS + 700));
    expect(new Set(tail).size).toBe(1);
    expect(tail[0]).toBeCloseTo(FLOOR, 6);
  });
});
