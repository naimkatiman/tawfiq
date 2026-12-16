/**
 * What the door does on a transition, announced as effects: `animate`, `fire`, and the cues
 * that go with a first verdict.
 *
 * The canvas draws from `ScreenModel.door`, not from these effects. They are derived from the
 * same door state, so the two cannot disagree, and they are what L13 is tested on: a repeat
 * may play one cross-dissolve and nothing else. Whether a door travels or dissolves, and
 * whether it takes a ruling's color, is decided by `describeScreen` (L13, L21). Nothing here
 * decides it again.
 */
import {
  QUIET_MOTION_MS,
  assertNever,
  hueOf,
  type AppState,
  type DoorMotion,
  type DoorSetting,
  type DoorState,
  type Effect,
  type HapticCue,
  type Ruleset,
  type ScreenModel,
} from '../contract';
import { beatOf } from '../door/beat';
import { settleMsOf } from '../door/poses';
import { describeScreen } from '../screens/model';

const models = new WeakMap<Ruleset, WeakMap<AppState, ScreenModel>>();

/**
 * The screen of a state, in the state's own language. Remembered per state object: a
 * transition asks for it as the state it leaves and as the state it enters, and the page then
 * draws the same one. `describeScreen` is pure, so remembering it changes no answer.
 */
export function modelOf(state: AppState, ruleset: Ruleset): ScreenModel {
  let known = models.get(ruleset);
  if (known === undefined) {
    known = new WeakMap();
    models.set(ruleset, known);
  }
  const held = known.get(state);
  if (held !== undefined) return held;
  const model = describeScreen(state, state.lang, ruleset);
  known.set(state, model);
  return model;
}

const doorOf = (state: AppState, ruleset: Ruleset): DoorState => modelOf(state, ruleset).door;

const settingOf = ({ stance, form, token, view, backing, corridor, steps, roundel, visible }: DoorSetting): DoorSetting => ({
  stance,
  form,
  token,
  view,
  backing,
  corridor,
  steps,
  roundel,
  visible,
});

/**
 * What of a door counts as a move. The dial's angle is left out: it follows the compass many
 * times a second, and that is one motion, not a new one each reading.
 */
function moveKey(door: DoorSetting): string {
  const { stance } = door;
  const shape = stance.pose === 'dial' ? { pose: stance.pose, hint: stance.hint } : stance;
  return JSON.stringify([shape, door.form, door.view, door.visible]);
}

/** The row of the motion table (section 3.4) that takes the door from one setting to the next. */
export function motionOf(from: DoorSetting, to: DoorState): DoorMotion {
  if (to.arrival === 'dissolve') return 'dissolve';
  if (from.view !== to.view) return 'source';
  const { stance } = to;
  switch (stance.pose) {
    case 'rest':
      return 'rest';
    case 'looking':
      if (stance.read === 'first') return 'read';
      return from.stance.pose === 'looking' ? 'lost' : 'look';
    case 'closing':
      return stance.hint ? 'hint' : 'close';
    case 'held':
      return from.stance.pose === 'looking' ? 'lock' : 'close';
    case 'shut':
      return 'close';
    case 'dial':
      return stance.hint ? 'hint' : 'look';
    case 'proceed':
    case 'stop':
    case 'ask':
    case 'estimate':
      return stance.pose;
    default:
      return assertNever(stance);
  }
}

/** The vibration of a verdict follows what the door does: it opens, it bolts, or it holds the token out. */
function cueOf(door: DoorSetting): HapticCue | null {
  switch (door.stance.pose) {
    case 'proceed':
    case 'estimate':
      return 'proceed';
    case 'stop':
      return 'stop';
    case 'ask':
      return 'ask';
    default:
      return null;
  }
}

export function doorEffects(before: AppState, after: AppState, ruleset: Ruleset): readonly Effect[] {
  if (before.phase === after.phase) return [];
  const from = doorOf(before, ruleset);
  const to = doorOf(after, ruleset);
  if (moveKey(from) === moveKey(to)) return [];

  const quiet = to.arrival === 'dissolve';
  const ms = quiet ? QUIET_MOTION_MS : settleMsOf({ ...to, from: settingOf(from) });
  const animate: Effect = { type: 'animate', motion: motionOf(from, to), ms };

  // A first verdict is the only arrival that fires or sounds. Everything quiet stops at the dissolve.
  const arrived = after.phase.at === 'verdict' && before.phase.at !== 'verdict' && before.phase.at !== 'source';
  if (!arrived || quiet || to.form !== 'live') return [animate];

  const hue = hueOf(to.stance);
  const cue = cueOf(to);
  // The door speaks first: each cue names the beat of this move, and the runner gives it when the door gets there.
  const beat = beatOf(from, to);
  const onBeat = beat === null ? {} : { beat };
  return [
    // The move first. The cues after it belong to its beat, and the runner drops the cues of any move before it.
    animate,
    ...(cue === null ? [] : [{ type: 'vibrate', cue, ...onBeat } as const]),
    ...(hue === null ? [] : [{ type: 'fire', hue } as const]),
    ...(hue !== null && after.sound ? [{ type: 'sound', cue: hue, ...onBeat } as const] : []),
  ];
}
