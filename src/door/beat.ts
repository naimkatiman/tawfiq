/**
 * The beat of a verdict: the step of its motion on which the door delivers the answer, and the step from which it
 * only settles. The door speaks first. The words of a verdict (src/screens), its vibration and its sound
 * (src/app/effects.ts) wait for the door to report the first, on the door's own clock, so a slow frame holds all four
 * back together and none of them can tell the answer before the door has.
 *
 * Every time here is read off the motion table (motion.ts). None is typed again, so retiming the door retimes what
 * waits for it.
 */
import type { DoorBeat, DoorSetting, DoorState } from '../contract';
import { DISSOLVE, PHASES, RUNS, SPRINGS, type Spring } from './motion';
import { stepsOfMs } from './spring';

const MS_PER_SECOND = 1000;

/**
 * From its release at rest to its far point an underdamped spring takes half its damped period:
 * `response / (2 √(1 - ζ²))`. The token's arm is released still rising from its lift, so the simulated far point comes
 * up to a frame sooner, which `beat.test.ts` allows and no more.
 */
const halfSwingMs = ({ response, zeta }: Spring): number => (MS_PER_SECOND * response) / (2 * Math.sqrt(1 - zeta * zeta));

/**
 * `answer` is the physical event: the step the door has said it on. `settle` is the step from which every part only
 * comes to rest. Both count from the start of the move, as `PHASES` does, and `beat.test.ts` holds each against the
 * simulation.
 */
export const BEATS = {
  /** The leaves at the top of their swing with the glaze whole. From the bottom of the swing back they seat. */
  proceed: { answer: PHASES.proceed.back, settle: PHASES.proceed.settle },
  /** The lock: the leading bar level, the glaze whole, the door dipping under it. From the bars' deepest they seat on the pins. */
  stop: { answer: PHASES.stop.recoil, settle: PHASES.stop.bounce },
  /** The token on its stop, blue. It runs on past the stop to the far point of its arm's swing and comes back onto it. */
  ask: { answer: PHASES.ask.land, settle: PHASES.ask.arm + halfSwingMs(SPRINGS.armDrop) },
  /**
   * The estimate strikes nothing: it answers as the light starts up through the doorway, with the dial gone, the door
   * turned to face and the camera most of the way down. Nothing rebounds after, so it settles from that same step.
   */
  estimate: { answer: PHASES.estimate.light, settle: PHASES.estimate.light },
} as const satisfies Readonly<Record<DoorBeat, { readonly answer: number; readonly settle: number }>>;

/**
 * Whether the door strikes something on this beat: the bars their pins, the token its stop, the leaves the top of
 * their swing. A strike is followed by a rebound, and words may land whole under it. With no strike they ease in.
 */
export const strikes = (beat: DoorBeat): boolean => BEATS[beat].settle > BEATS[beat].answer;

/**
 * How long after a beat was due the door is given up on. The door counts its own clock, which a frame longer than
 * 1/30 s holds back (spring.ts `MAX_FRAME_S`), so a beat may be late. A door this late is not drawing at all (a tab
 * out of sight, a lost context): what waited for it goes ahead, a quarter of a second late at most and never lost.
 */
export const BEAT_GRACE_MS = 250;

/** The latest a beat is waited for, in milliseconds from the start of its move. */
export const beatDeadlineMs = (beat: DoorBeat): number => BEATS[beat].answer + BEAT_GRACE_MS;

const isBeat = (pose: string): pose is DoorBeat => Object.hasOwn(BEATS, pose);

/**
 * The beat of a change of door, or null when it has none: only a live door that travels into a verdict stance
 * delivers an answer. A sealed or quiet arrival dissolves and has no beat (L13), and a door already in the stance
 * (back from the source view, a change of language) does not say it twice.
 */
export function beatOf(from: DoorSetting | null, to: DoorState): DoorBeat | null {
  const { pose } = to.stance;
  if (from === null || to.arrival !== 'travel' || to.form !== 'live' || from.stance.pose === pose) return null;
  return isBeat(pose) ? pose : null;
}

/**
 * The door's beats as the page hears them: a count that goes up by one each time the door delivers an answer. The
 * words of a verdict read it as they mount and land when it has moved on.
 */
export interface BeatFeed {
  readonly subscribe: (heard: () => void) => () => void;
  readonly count: () => number;
  /** The door has delivered an answer. The stage calls this in the frame that draws it. */
  readonly strike: () => void;
}

export function createBeatFeed(): BeatFeed {
  const hearers = new Set<() => void>();
  let struck = 0;
  return {
    subscribe(heard) {
      hearers.add(heard);
      return () => hearers.delete(heard);
    },
    count: () => struck,
    strike() {
      struck += 1;
      for (const heard of hearers) heard();
    },
  };
}

/** A beat the door has yet to reach, and the step of its simulation it falls on. */
export interface DueBeat {
  readonly beat: DoorBeat;
  readonly step: number;
}

/**
 * The beat a door sent from `from` to `to` at step `now` of its simulation owes. Under reduced motion nothing
 * travels: the answer is the end door, which stands from the swap of the one cross-dissolve.
 */
export function dueBeat(from: DoorSetting | null, to: DoorState, reducedMotion: boolean, now: number): DueBeat | null {
  const beat = beatOf(from, to);
  if (beat === null) return null;
  return { beat, step: now + stepsOfMs(reducedMotion ? RUNS.dissolve * DISSOLVE.swap : BEATS[beat].answer) };
}
