/**
 * The motion table of spec section 3.4 as data: where each stance rests, which spring carries
 * each move, and the one table of phase start offsets. Hinge and seat: every part turns on a
 * hinge or slides on a rail and ends against a stop. Nothing fades in, nothing changes scale.
 */
import type { DoorPoseName } from '../contract';
import { QUIET_MOTION_MS } from '../contract';

/** Round 12: the bolt drop's spring response, in seconds (`SPRINGS.boltDrop`). */
const BOLT_DROP_RESPONSE = 0.3;

export interface Spring {
  readonly response: number;
  readonly zeta: number;
}

/** Where the leaves rest in each stance, in degrees from shut (section 4.3). */
export const LEAF_DEG = {
  rest: 30,
  /** The open doorway is the viewfinder. */
  looking: 88,
  /** After one valid barcode read, before the lock. */
  firstRead: 40,
  held: 24,
  shut: 0,
  dial: 30,
  /**
   * Round 7: on the dial the leaves open from `dial` toward this as the door comes to face the
   * viewer (look.ts `dialFacingOf`), so the aligned door (S14b) stands open to you and the
   * turned one (S14) stays ajar. Spec S14 holds them at 30 throughout.
   */
  dialFacing: 62,
  /**
   * Round 9, lead decision: 72, from the table's 85. At 85 each leaf was a 13 px blade at the
   * jamb and every star on it was lost (r08 S13, S15, S04). At 72 each leaf shows its face and
   * its stars to the viewer, turned in toward the light, and the doorway stays open.
   */
  proceed: 72,
  stop: 0,
  ask: 0,
  estimate: 72,
} as const;

/** The leaves stop here and can never pass 90, whatever a spring asks for. */
export const LEAF_MAX_DEG = 89.5;
/** The stop a proceed swings the leaves onto: the one overshoot of the table. Round 9: 76, the table's 3 past the open angle and one more, from 88 past 85. */
export const PROCEED_STOP_DEG = 76;
export const BOLT_DOWN_DEG = 90;
export const ARM_LANDED = 1;

/** Springs of the motion table, by the move they carry. */
export const SPRINGS = {
  /** Rest to looking, read lost, any plain change of leaf angle, the acted hint. */
  swing: { response: 0.38, zeta: 1 },
  /** First read, lock, the slam of a stop and its bolts. A hard seat. */
  seat: { response: 0.22, zeta: 1 },
  /**
   * Proceed: the one move of the leaves that may overshoot. Round 4: damping 0.55, down from
   * the table's 0.8, which overshot 85 by under a degree and read as no overshoot at all. The
   * leaves now run past the open angle onto their stop, come off it and ring down onto it.
   */
  proceed: { response: 0.45, zeta: 0.55 },
  /** The qibla estimate, leaves and camera together. */
  estimate: { response: 0.45, zeta: 1 },
  /** The camera travelling to the source view and back. */
  source: { response: 0.45, zeta: 0.8 },
  /** The door turning with the qibla reading. */
  follow: { response: 0.12, zeta: 1 },
  /** A released roundel coming back up. */
  release: { response: 0.2, zeta: 1 },
  /** The small move against the direction of travel before a verdict. */
  anticipate: { response: 0.12, zeta: 1 },
  /**
   * Round 12, lead decision: the bolts drop on a spring that overshoots, from a fall that struck
   * its pins and rebounded (r11 strip food-stop: "the crossbars stop dead with no overshoot or
   * settle"). The bars swing past level, ends dipping, come back up a touch past it and settle on
   * the pins: an overshoot of about 10 degrees, held long enough for frames 50 ms apart to find.
   *
   * Round 13, lead decision: damping 0.45, from 0.55, and a response of 0.3, from 0.26. The round 12
   * overshoot of about 11 degrees was not read on the strip (r12 strip food-stop: "the bars land
   * with no overshoot"). The bars now dip well past level, swing back up short of it and settle:
   * the latch overshoot and its settle each hold for more than one strip frame.
   */
  boltDrop: { response: BOLT_DROP_RESPONSE, zeta: 0.45 },
  /** The token easing out of its seat before the arm drops it out. */
  lift: { response: 0.16, zeta: 1 },
  /** Round 13: the light through the doorway on a proceed, eased onto its level so it settles. */
  light: { response: 0.3, zeta: 1 },
  /** The plinth tipping through the figure of eight. */
  tip: { response: 0.3, zeta: 1 },
} as const satisfies Readonly<Record<string, Spring>>;

/**
 * Phase start offsets in milliseconds: the only times in the motion table. Everything else
 * is a spring or a fall, or a change with a stated run.
 *
 * Round 4, hinge and seat made physical. Each verdict is anticipation, travel, impact,
 * settle, and its fire starts on the physical event: the leaves well open on a proceed, the
 * bolts seated on a stop, the token landed on an ask. The offsets after an impact are the
 * step on which the fall lands, computed from `FALLS` and pinned by `motion.test.ts`.
 */
export const PHASES = {
  /**
   * Brace back, swing from 90; the glaze takes the hue as the leaves pass about 45 degrees.
   * Round 13, lead decision: a pull inward the strip can read, held a beat (r12 strip
   * prayer-result: "little anticipation"), so the swing waits until `swing`; and the light through
   * the doorway leads the glaze by one strip frame and eases onto its level (`SPRINGS.light`).
   */
  proceed: { pullBack: 0, swing: 130, fire: 230, light: 180 },
  /**
   * Open, slam from 70 (the leaves land at about 150 and ring off the jambs). Round 12, lead
   * decision: one beat of anticipation before the lock, from bolts that kicked back at 120 while
   * the leaves were still landing (r11 strip food-stop: "no anticipation before the bars move").
   * From `pull` the leaves draw in a touch and the bolts wind up away from them, and hold; from
   * `bolts` the bars drop on an overshooting spring and the leaves are drawn shut under them
   * (`seat`). The bars pass level at `fire`: the glaze changes and the door recoils there. They
   * overshoot to about 101 degrees near 440, come back a degree short of level near 570 and are
   * at rest by about 700. Round 13: they overshoot to about 110 near 450, are back through level
   * near 560, swing up short of it to about 86 near 610 and settle by about 880.
   * `fire` is the step the bars first reach 90, pinned by `motion.test.ts`.
   */
  stop: { open: 0, slam: 70, pull: 200, brace: 200, bolts: 290, seat: 320, fire: 400, recoil: 400 },
  /**
   * Round 5: one beat at a time, each long enough that frames 100 ms apart catch it. The leaves
   * shut and seat by about 200; the token tips out of its seat and rides up its arm from 200 and
   * holds there; the arm drops it out from 420 and lands it on its stop at 634 (round 7, from 584), where it fires.
   * Round 13, lead decision: the glaze change starts as the token passes the middle of its drop
   * (`fire`) and is part way through when it lands (`land`), so the token goes from its grey seat
   * straight to a pale blue and deepens on its stop, and is never seen white in the light between.
   */
  ask: { shut: 0, lift: 200, arm: 420, fire: 520, land: 634 },
  /** The light waits until the camera is most of the way down from the dial view. */
  estimate: { camera: 0, leaves: 0, light: 200 },
  /** The acted "turn sideways": out, then back. */
  hint: { out: 0, back: 600 },
  /** When bolts are down they lift first, and the leaves wait for them. */
  unbolt: { bolts: 0, leaves: 200 },
} as const;

/** How long each change or ramp runs, in milliseconds. */
export const RUNS = {
  /**
   * Round 11, lead decision: the glaze change (glaze.ts) runs 160 ms on every verdict, from
   * proceed 300, stop 160 and ask 300. The travelling front it replaces needed time to cross the
   * door; a whole-part change timed to the physical event reads as struck by it, and a longer run
   * left a strip frame half way through the change.
   */
  /*
   * Round 13, lead decision: 240 ms on every verdict, from 160. At 160 under the round 12 path
   * the change was whole by about 25 ms, a one-frame cut (r12 strips). The glaze now deepens over
   * 240 ms (look.ts `GLAZE_CHANGE`), so strip frames about 50 ms apart find it in progress.
   */
  fire: { proceed: 240, stop: 240, ask: 240 },
  /** A hue leaving the door when it returns to rest: the glaze change run back. */
  fireRetreat: 240,
  /** Beyond plane and spill, and the environment and Sun between states. */
  light: 300,
  recoilOut: 30,
  recoilBack: 60,
  /** A pressed roundel reaches its socket in this time and stops dead. */
  press: 50,
  /** The one cross-dissolve of a sealed or reduced-motion arrival. */
  dissolve: QUIET_MOTION_MS,
} as const;

/** Sizes of the small moves. */
export const MOVES = {
  /**
   * Proceed pulls the leaves back this far before they swing. Round 4: 7, up from the
   * table's 2, which is under 2 px on the leaf edge and read as no anticipation.
   */
  /* Round 13, lead decision: 13, from 7, so the pull in reads on a strip frame before the swing. */
  pullBackDeg: 13,
  /**
   * Stop opens them this far before the slam. Round 4: 8, up from 4, for the same reason.
   * Round 6: 12. From the held 24 degrees, 8 more read as no anticipation in the strip (S05):
   * the frame at the top of the opening and the one after the slam looked alike.
   */
  /*
   * Round 13, lead decision: 5, from 12. At 36 degrees the glossy slate mirrored the low side lights
   * whole and the camera showed through the parted seam, so the leaves read semi-transparent with a
   * ghost behind them (r12 strip food-stop, frames 1 and 2). At 29 they stay dark and opaque, the
   * seam stays behind the astragal, and the slam still lands from an opening.
   */
  openDeg: 5,
  /**
   * The bolts wind up this far before they drop. Round 12: -16, from a -7 kick off the slam,
   * which no strip frame showed apart from the slam itself.
   */
  boltBraceDeg: -16,
  /**
   * Round 12, lead decision: the leaves draw in this far, away from the viewer, as the bolts wind
   * up, and are drawn shut again under the dropping bars: the anticipation of the lock.
   */
  pullInDeg: 8,
  /**
   * The token tips this far out of its seat, a share of the arm's swing, before it drops out.
   * Round 5: 0.14 (22 degrees), up from 0.055 (9), which no strip frame showed.
   */
  armLift: 0.14,
  /** Rigid recoil of the door group along z when the bolts have met. */
  recoil: -0.025,
  /** The acted hint turns the door a quarter. */
  hintTurnRad: Math.PI / 2,
} as const;

/**
 * Parts that land on a stop fall onto it: a steady pull, so they arrive at full speed and
 * the impact reads, then rebound with `bounce` of that speed, once visibly and once small.
 * `accel` is in the channel's units per second squared.
 */
export const FALLS = {
  /** The leaves slamming shut on a stop: about 75 ms for the last 32 degrees, a 3 degree rebound. */
  slam: { accel: 11_500, bounce: 0.3 },
  /**
   * The arm carrying the token over and down onto its stop, a rebound of 0.1 of its swing.
   * Round 7: accel 40, from 62, so the drop takes about 210 ms, from 165: at 62 the token was
   * at its seat in one strip frame and on its stop in the next, and the drop read as a jump (S06).
   * Round 11: bounce 0.45, from 0.33, so the token comes visibly off its stop once before it
   * settles (r10 strip food-ask: "lands without a bounce, so it has no weight"). The arm bounces;
   * the token never scales.
   */
  arm: { accel: 40, bounce: 0.45 },
} as const;

/**
 * Round 5, the 150 ms cross-dissolve drawn inside the scene (dissolve.ts). The plinth, the
 * roundels, the floor and the stage stay as they are: only the door changes. The outgoing door
 * darkens to `outFloor` of its own value, gives way to the end door at `swap`, and that door
 * comes up from `inFloor` of its own value. The two doors never show at once, so no frame
 * mixes a pale door with a fired one, and neither door goes near black. The outgoing door is
 * the paler one, so it falls further: at the swap the two stand at about the same value.
 *
 * Round 6: the end door came up from 0.75, and the pale door went down to 0.08: the two met
 * at about L* 30, a value at which the change of shape and the arrival of the hue still read as
 * a hard cut (S07). Both now meet lower, at about L* 23 (Bisque at 0.055 of the rest light, the
 * sealed glaze at 0.4 of its own dimmed rig; L* from the luminances of section 3.1), well clear
 * of the Ink stage, so the end door rises out of the same dark value the outgoing door reached.
 * Each half runs evenly in lightness, not in light, so no frame lingers near the floor.
 */
export const DISSOLVE = { swap: 0.5, outFloor: 0.055, inFloor: 0.4 } as const;

/** Hints repeat at most this often, then stop for good. */
export const HINTS = {
  repeats: 3,
  actedPeriodMs: 2000,
  /** One figure of eight. */
  tipPeriodMs: 1600,
  tipRad: 0.07,
} as const;

/**
 * When a spring counts as at rest. Below these it is put exactly on its target, a move of
 * less than a third of a pixel, and the canvas can stop drawing. The speed bands are what
 * lets a stop come to rest by the 510 ms of the spec's strip.
 */
export const REST = {
  deg: { x: 0.2, v: 6 },
  arm: { x: 0.002, v: 0.02 },
  rad: { x: 0.003, v: 0.03 },
  unit: { x: 0.002, v: 0.02 },
  travel: { x: 0.0003, v: 0.003 },
} as const;

/** The stances that are a verdict: arriving at one is "the first resolve" the tier rule times. */
export const VERDICT_POSES: readonly DoorPoseName[] = ['proceed', 'stop', 'ask', 'estimate'];
