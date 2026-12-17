/**
 * The beat of a verdict: the step of its motion on which the door delivers the answer, and the step from which it
 * only settles. The door speaks first. The words of a verdict (src/screens), its vibration and its sound
 * (src/app/effects.ts) wait for the door to report the first, on the door's own clock (src/app/beatWatch.ts), so a
 * door that draws slowly holds all four back with it and none of them tells the answer before the door has.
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
 * How long a door that owes a beat may go without drawing a frame before it is given up on. The door counts its own
 * clock, which a frame longer than 1/30 s holds back (spring.ts `MAX_FRAME_S`): a slow door is late and is waited
 * for, however late. Only a door that draws nothing for this long (a lost context) is not coming, and what waited
 * for it goes ahead. A quarter of a second between frames is four frames a second: no door that draws is that slow.
 */
export const BEAT_GRACE_MS = 250;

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
