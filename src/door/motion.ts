/**
 * The motion table of spec section 3.4 as data: where each stance rests, which spring carries
 * each move, and the one table of phase start offsets. Hinge and seat: every part turns on a
 * hinge or slides on a rail and ends against a stop. Nothing fades in, nothing changes scale.
 */
import type { DoorPoseName } from '../contract';
import { QUIET_MOTION_MS } from '../contract';

/** Round 12: the bolt drop's spring response, in seconds (`SPRINGS.boltDrop`). Round 14: 0.26, from 0.3. */
/* Round 23, lead decision: 0.36, so the drop from the wound pose to the lock runs 117 ms and the colour floods over all of it (`RUNS.fire.stop`). */
/* Round 42, lead decision: 0.42, so the drop runs 133 ms and three strip frames (475, 500, 525) find the colour on its way to the lock. */
const BOLT_DROP_RESPONSE = 0.42;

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
/**
 * The stop a proceed swings the leaves onto: the one overshoot of the table. Round 9: 76, the table's 3 past the open angle and one more, from 88 past 85.
 * Round 14, lead decision: 84. The swing now eases out past 72 by about 10 degrees on its own spring
 * (`SPRINGS.proceed`) and settles back; the stop is a cap it comes near and never passes.
 */
/*
 * Round 19, lead decision: 88, so the looser swing (`SPRINGS.proceed`) runs about 15 degrees past 72 and
 * comes back short of it without striking the stop (r18 strip prayer-result: "no overshoot or settle").
 */
export const PROCEED_STOP_DEG = 88;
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
  /*
   * Round 14, lead decision: response 0.34 and damping 0.5, from 0.45 and 0.55. The leaves read as
   * opening at a constant rate and stopping with no settle (r13 strip prayer-result). They now leave
   * fast, ease out past 72 by about 10 degrees and come back onto it.
   */
  /*
   * Round 19, lead decision: damping 0.4, from 0.5 (r18 strip prayer-result: "the doors swing open with no
   * overshoot or settle"). The leaves run about 15 degrees past 72 near 315, come back about 4 short of it
   * near 500 and settle onto it.
   */
  proceed: { response: 0.34, zeta: 0.4 },
  /*
   * Round 20, lead decision: the swing back reads (r19 strip prayer-result: "the last four frames look the
   * same"). From the overshoot peak (`PHASES.proceed.back`) the leaves swing back past 72 on a loosely damped
   * spring, about 11 degrees short of it at the bottom of the swing (`PHASES.proceed.settle`), and from
   * there seat onto 72 on a critically damped one: one overshoot, one swing back, one settle.
   * Round 42 tried one overshoot and a clean seat instead; it lost the proceed strip with all three critics, so this stays.
   */
  proceedBack: { response: 0.3, zeta: 0.1 },
  proceedSettle: { response: 0.26, zeta: 1 },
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
  /*
   * Round 14, lead decision: an impact, not a droop (r13 strip food-stop: "the 20 degree V reads as a
   * droop"). Three springs in turn: the drop arrives fast and dips about 16 degrees past level
   * (`boltDrop`, from 0.3 at 0.45); from the bottom of the dip the pins throw the bars back up past
   * level, about 7 degrees short of it (`boltBounce`); from the top of that bounce they seat flat
   * with no more ringing (`boltSettle`). Each extreme is a beat of its own (`PHASES.stop`).
   */
  /*
   * Round 16, lead decision: a heavier first impact (r14 strip food-stop: "add a heavier first impact
   * and a second smaller settle"). The drop dips about 27 degrees past level (damping 0.38, from 0.47);
   * the bounce is damped harder (0.3, from 0.18) so the throw back up stays about 10 short of level.
   */
  /*
   * Round 42, lead decision: damping 0.34, from 0.38, and the slower response above (r30 to r40 strip food-stop: "the bars
   * land with little visible overshoot or settle"). The leading bar dips about 31 degrees past level, to 120.8 at 633.
   */
  boltDrop: { response: BOLT_DROP_RESPONSE, zeta: 0.34 },

  /*
   * Round 15, lead decision: one more damped bounce before the seat (r14 strip food-stop: "the V
   * appears in one frame and resolves in the next, too short to feel weighty"). From the top of the
   * bounce the bars fall back past level a second, smaller time (`boltRebound`), and from the bottom
   * of that dip they seat with no more ringing (`boltSettle`).
   */
  /*
   * Round 19, lead decision: one overshoot and a settle that reads (the lead: "one frame of overshoot past
   * level and a two-frame settle"; r18 strip food-stop: "the bars land in about 3 frames with almost no
   * overshoot"). From the bottom of the first dip the bars come back up onto the pins on a critically
   * damped spring, over two strip frames (about 104 then 95 degrees) and seat: no bounce back past level
   * and no second dip (round 15's `boltBounce` and `boltRebound` are gone).
   */
  /*
   * Round 42, lead decision: response 0.16, from 0.2. From the deeper dip the leading bar is about 103 at 675 and 95 at 717
   * (the two settle frames), and the pair is at rest by 875, inside the 900 of the strip.
   */
  boltSettle: { response: 0.16, zeta: 1 },
  /**
   * The token easing out of its seat before the arm drops it out.
   * Round 17, lead decision: response 0.26, from 0.16, with a longer rise (dims `ARM.rise`). At 0.16 the
   * lift was most of the way up 50 ms in, so the 200, 250 and 300 ms strip frames were one picture
   * (r16 strip food-ask). Now the token is seated at 200, about a quarter up at 250, about four fifths
   * up at 300 and up by 380, where it holds until the drop at 420.
   */
  lift: { response: 0.26, zeta: 1 },
  /**
   * Round 14, lead decision: the arm carries the token down on a spring that runs past its stop and
   * comes back onto it, from a fall that struck the stop and rebounded (r13 strip food-ask: "slides
   * into place like a UI tween"). Past the stop the token rides on down its arm (assembly.ts
   * `tokenReachOf`), so the overshoot reads on the screen as a drop below its place and a settle up
   * into it. It never scales.
   */
  /* Round 15: damping 0.52, from 0.6, so the run past the stop and the settle back each hold a strip frame (r14 strip food-ask). */
  /* Round 16: 0.55, a run past of about 9% peaking at 609 ms, one strip frame, drawn deeper on the screen by `MOVES.armRunOn`. */
  /*
   * Round 18, lead decision: a one-frame dip on landing (r17 strip food-ask: "no squash or settle
   * frame"; the lead: "a one-frame dip, the token never scales"). Response 0.3 and damping 0.6, from
   * 0.34 and 0.55: it still first reaches its stop at 550, runs past it to about 1.066 near 592 and is
   * back within half a pixel of it by about 709, so one strip frame shows the dip.
   */
  armDrop: { response: 0.3, zeta: 0.6 },
  /* Round 13 to 18: `light`, the spring the proceed light eased in on. Round 19: a straight run (`RUNS.lightUp`). */
  /** The plinth tipping through the figure of eight. */
  tip: { response: 0.3, zeta: 1 },
  /**
   * Round 26, lead decision: the token easing out to stand proud of its seat when a question opens, and back into it
   * when the question closes, in about 200 ms with no overshoot (dims `TOKEN_PROUD`).
   */
  proud: { response: 0.24, zeta: 1 },
  /**
   * The door turning under a finger (hand.ts). Stiff, so it stays under the finger, and critically damped, so it never
   * runs ahead of it: the little it trails by is the door's weight, and the speed it has when the finger lifts is its own.
   */
  handFollow: { response: 0.1, zeta: 1 },
  /** The door let go: back square, past it once by about a sixth of where it was let go, and seated. */
  handReturn: { response: 0.5, zeta: 0.5 },
  /**
   * The door giving the hand up because it has somewhere to go (hand.ts `giveUp`): square in under a fifth of a second
   * with no run past, so no turn of the hand's is left on a door that is opening on a camera image or closing on an answer.
   */
  handYield: { response: 0.16, zeta: 1 },
  /** A leaf giving under a thumb: quick, with a slight run past the push it settles back from. */
  leafGive: { response: 0.16, zeta: 0.7 },
  /** A leaf let go: it swings back onto its stay fast enough to strike it and ring off it (hand.ts `LEAF_STAY`). */
  leafBack: { response: 0.34, zeta: 0.25 },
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
   * Round 14: the faster swing passes 45 degrees at about 208, so the glaze starts at 205; the
   * leaves peak near 81 at about 317, come back to about 70.7 near 508 and rest on 72 by 675.
   */
  /*
   * Round 15, lead decision: the light waits until the leaves are past 45 degrees (about 208 ms)
   * and ramps in on a slower spring (`SPRINGS.light`), so it comes up over the open and is not
   * there whole as the leaves part (r14 strip prayer-result). The glaze runs 240 ms from 205 on the
   * one ease of every verdict (look.ts `GLAZE_EASE`).
   */
  /*
   * Round 16, lead decision: the glaze lands in 200 ms from 205, its chroma leading its value (look.ts
   * `GLAZE_CHANGE.proceed`), so no strip frame is a grey sage: at least 0.74 of the green's chroma
   * from 251 on. The light starts at 250, with the leaves near 69 degrees and the glaze a fifth of the
   * way, so the two changes read one after the other (r14 strip prayer-result: "stagger the tunnel
   * glow"). The leaves pull in to about 12 by 84, swing from 130, pass 45 near 208, peak near 81 at
   * 317, come back to about 70.7 near 500 and rest on 72; everything is at rest by 984.
   */
  /*
   * Round 19, lead decision: the leaves swing on a looser spring (`SPRINGS.proceed`): past 45 near 205,
   * peak near 87 at about 315, back to about 68 near 500, rest on 72 by about 1 s. The glaze runs 110 ms
   * from 205 and is whole at the peak (315). The light, the spill and the room come up together from 250
   * in a straight run (`RUNS.lightUp`) and are whole at 410, the ninth strip frame, then hold: no
   * brighten-then-settle (r18 strip prayer-result: "the floor light flickers"). Nothing changes value
   * after 410.
   */
  /*
   * Round 20, lead decision: the swing back is its own beat (r19 strip prayer-result: "the last four frames
   * look the same"). The swing peaks near 87 at about 315 (`back`); from there the leaves swing back past 72
   * to their lowest, about 61.3, at `settle`, and seat onto 72 from it (`SPRINGS.proceedBack`, `proceedSettle`).
   */
  /*
   * Round 42, lead decision: one overshoot and a clean seat (r30 to r40 strip prayer-result: "open, partly close and reopen";
   * "the white-to-green flip happens in one frame"). The leaves pull in to about 12 by 84 and swing from 130; the glaze starts
   * with that first swing (`fire`, the same step) and runs 187 ms (`RUNS.fire.proceed`) to the overshoot peak, where it is
   * whole: about 81 on the step of 317 (`settle`). From there the leaves seat onto 72 on a critically damped spring
   * (`SPRINGS.proceedSettle`) and never cross it. At 0.4 of the run and on (209, 225, 242, 259, 284) the glaze holds at least
   * 0.98 of the green's chroma. The light runs from 250 to whole at 410 as in round 19. Every part is at rest by 575.
   */
  proceed: { pullBack: 0, swing: 130, fire: 205, light: 250, back: 317, settle: 459 },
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
  /*
   * Round 14 times: the leaves top out at 44 near 158, land from the slam near 245 and are drawn
   * shut by about 550; the bars pass level at 483, dip to about 107.6 at 533, are thrown up to about
   * 81.5 at 617 and seat at 750.
   */
  /*
   * Round 14, lead decision: every beat reads at a glance (r13 strip food-stop: "frames 1 to 3 barely
   * differ", "the bars droop", "white to orange in one frame"). The leaves swing open in an arc to
   * 44 degrees and hold there a beat (from 29), then slam from `slam`; behind them the doorway is
   * dark (a plane of Ink, dims `BACKING`; removed in round 15, back in round 16), so the parted seam never shows the camera. The bars drop from
   * `bolts`, dip past level to their deepest at `bounce`, are thrown back up short of level to the
   * top of that bounce at `settle`, and seat. The glaze change starts as the bars leave their wound
   * pose (`fire`, the same step as `bolts`) and runs through the drop, the dip and the bounce
   * (`RUNS.fire.stop`), so the frame of the bars mid-drop is already an orange glaze on its way.
   * `recoil` is the step the bars first reach level. `bounce`, `settle` and `recoil` are pinned by
   * `motion.test.ts`.
   */
  /*
   * Round 15, lead decision: the opening arc is cut (r14 strip food-stop: "they open a crack before
   * the bars come in, which reads as a hesitation"). Three rounds of tuning it (5, 12, 20 degrees)
   * never read as a wind-up. The held leaves slam shut from the first step (`slam`) and ring off the
   * jambs; the bars wind up as the leaves draw in (`pull`, `brace`), drop from `bolts`, dip to their
   * deepest at `bounce`, are thrown up short of level to the top of that bounce at `rebound`, fall
   * past level a second, smaller time to the bottom of that dip at `settle` and seat. The glaze
   * runs from `fire`, the start of the drop, for 180 ms (`RUNS.fire.stop`). `recoil` is the step the
   * bars first reach level. `recoil`, `bounce`, `rebound` and `settle` are pinned by `motion.test.ts`.
   */
  /*
   * Round 16, lead decision: the round 14 stop again (r15 strip food-stop lost to it: three poses in
   * twelve frames), with the round 15 second dip and a heavier first impact. The leaves open in an arc
   * to 48 degrees by about 125 and hold (the doorway behind them dark, dims `BACKING`), slam from 160
   * and land near 250; they draw in and the bars wind up to about -14 by 375; the bars drop from 390,
   * pass level at 475 (the recoil), dip to about 117 at 525, are thrown up to about 80 at 625, dip again
   * to about 94.7 at 725 and seat; at rest by 842. The glaze runs 360 ms from 390 on the round 14 path
   * (look.ts `GLAZE_CHANGE.stop`), so six strip frames from 426 to 725 each show a deeper orange.
   */
  /*
   * Round 19, lead decision: the leaves seat before the colour starts (r18 strip food-stop: "doors close and
   * colour arrive in the same frame"). They open to 60 by about 125, slam from 160, land near 267 and are
   * seated by about 300; the draw-in under the bars is gone. The bars wind up from `brace` while the door
   * stands shut, drop from `bolts` (the glaze starts there, white on that frame) and the leading bar
   * reaches level at `recoil`, the lock, where the glaze is whole; it dips about 27 past level to its
   * deepest at `bounce` and settles onto the pins over two strip frames (`SPRINGS.boltSettle`), seated by
   * about 700. The other bar runs `trail` ms behind it on the same moves, so the pair lands with weight
   * (lock 475 and 500, deepest 525 and 550).
   */
  /*
   * Round 22, lead decision: one beat at a time (r21 strip food-stop: "the colour change overlaps the doors'
   * movement"). The leaves land near 267 and are seated by about 315; the shut white door then stands at rest,
   * bars upright, until `brace` (strip frames 317 to 350). The bars wind up from `brace` and have settled into
   * the wound pose (about -15.2) by `bolts`; they drop from there and the glaze starts 15 ms into the drop
   * (`fire`), with the leading bar already moving, and is whole on the lock (`recoil`, the step the leading bar
   * first reaches level, 533). So the colour runs only while the bars fall. The leading bar is deepest near 117
   * at `bounce`, the trailing one 25 ms later; every part is at rest by about 867.
   */
  /*
   * Round 23, lead decision: a refusal, not an open (r22 strip food-stop: "the full open-then-shut briefly reads as
   * go"). From the held 24 the leaves part about 11 degrees (`MOVES.openDeg` 12) by `slam`, slam from there, land near
   * 145, rebound about 4 and are seated by about 200; the shut white door stands still to `brace`. The bars wind up
   * and are wound (about -15.3) by `bolts`, where they are released; the glaze starts on that release (`fire`) and
   * floods over the whole drop, 117 ms, to the lock (`recoil`, the step the leading bar first reaches level). On the
   * lock the door dips (`MOVES.recoil`) and comes back up over the next 100 ms. The leading bar is deepest near 119
   * at `bounce`, the trailing one 25 ms later; every part is at rest by about 800.
   */
  /*
   * Round 25, lead decision: round 22's opening with round 23's drop (r24 strip food-stop lost to round 22's wide open).
   * The leaves open to about 59.6 by `slam` (160), slam, land near 267, rebound about 4 and are seated from about 317;
   * the shut white door stands still, bars upright, to `brace` (342), so strip frames 317 and 334 both show it. The bars
   * wind up and are wound (about -15.2) by `bolts` (442, a whole step), where they are released; the glaze starts on
   * that release (`fire`) and floods over the whole drop, 117 ms, to the lock (`recoil` 559, the step the leading bar
   * first reaches level), where the door dips. The leading bar is deepest at 117.2 near `bounce` (617), the trailing one
   * 25 ms later; every part is at rest by 900. Round 23's timeline shifted by 117 ms (14 steps) after its slam.
   */
  /*
   * Round 42, lead decision: a longer colour run and a deeper dip that settles over two strip frames (r30 to r40 strip
   * food-stop: "the white-to-orange change is a hard cut between two frames", "little visible overshoot or settle"), inside
   * the same 900. The leaves open to about 59.4 by `slam` (130, from 160), land near 242 and are seated from 292; the shut
   * white door stands still to `brace` (317). The bars are wound (about -8.6) by `bolts` (417) and released; the glaze runs
   * from that release over the whole slower drop, 133 ms (`RUNS.fire.stop`), to the lock (`recoil` 550, the step the leading
   * bar first reaches level), where the door dips. The leading bar is deepest at 120.8 at `bounce` (633), the trailing one
   * 25 ms later; it is about 103 at 675 and 95 at 717, and every part is at rest by 875.
   */
  stop: { open: 0, slam: 130, brace: 317, bolts: 417, fire: 417, recoil: 550, bounce: 633, trail: 25 },
  /**
   * Round 5: one beat at a time, each long enough that frames 100 ms apart catch it. The leaves
   * shut and seat by about 200; the token tips out of its seat and rides up its arm from 200 and
   * holds there; the arm drops it out from 420 and lands it on its stop at 634 (round 7, from 584), where it fires.
   * Round 13, lead decision: the glaze change starts as the token passes the middle of its drop
   * (`fire`) and is part way through when it lands (`land`), so the token goes from its grey seat
   * straight to a pale blue and deepens on its stop, and is never seen white in the light between.
   * Round 14: the arm drops on a spring (`SPRINGS.armDrop`): mid-drop at about 475, where the glaze
   * starts (`fire` 470); it first reaches its stop at `land`, runs on past it to about 1.067 near
   * 617 with the token riding down its arm, and is back on the stop by about 775 (at rest by 975).
   * `land` is pinned by `motion.test.ts`.
   */
  /*
   * Round 15, lead decision: the glaze starts as the token tips out of its seat (`fire` = `lift`),
   * not mid-drop. Lifted and tipped away from the key the white token read as a grey medallion a
   * frame before the blue ring appeared (r14 strip food-ask: "a flicker"); now it goes blue as it
   * leaves the seat and is blue through the drop. The arm drops on a looser spring
   * (`SPRINGS.armDrop`), so the landing runs past the stop and settles back over strip frames.
   */
  /*
   * Round 16, lead decision: the token drops first and takes its blue as it lands (r15 strip food-ask:
   * "it changes from grey to light blue at the top and then slides down"). It lifts white, tipped only
   * a little so it stays lit (`MOVES.liftTip`), the arm drops it from 420, the glaze starts at 540 with
   * the arm at about 0.89 and runs 200 ms, so the token is white through the drop and blue from the
   * frame it lands (559); it runs past its stop to about 1.095 at 609 and is at rest by 984.
   */
  /*
   * Round 17, lead decision: the slower, longer lift (`SPRINGS.lift`, dims `ARM.rise`). The token is
   * seated at 200, about a quarter up at 250, four fifths at 300 and up by 380; the arm leaves at 420
   * with the lift still easing in, so it arrives sooner: the glaze starts at 535 with the arm at about
   * 0.9, it lands at 550 (fire about 0.06), runs past its stop to about 1.095 at 608 and is at rest by 992.
   */
  /*
   * Round 18, lead decision: the blue runs over the drop and is whole on the contact frame (r17 strip
   * food-ask: "white, light blue, then blue in steps", "the blue keeps deepening after the lens has
   * stopped"). The glaze starts as the arm leaves at 420 with the lift and runs 130 ms, so it is whole
   * on the step the token first reaches its stop (`land`). The lift is taller (dims `ARM.rise`).
   */
  /* Round 20 fired the token over the lift; round 21, lead decision: round 19's timing again, white as it tips back face up, its blue over the drop (r20 strip food-ask lost to it). */
  ask: { shut: 0, lift: 200, arm: 420, fire: 420, land: 550 },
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
  /*
   * Round 14, lead decision: stop 360 and proceed 300. The stop glaze runs from the start of the bars'
   * drop through their bounce, so no strip frame steps from white to a near-final orange (r13 strip
   * food-stop); the proceed glaze takes its value first and its green after it (look.ts
   * `GLAZE_CHANGE`), over three strip frames. The ask keeps 240.
   */
  /*
   * Round 15, lead decision: stop 180, proceed 240, ask 240, on the one ease of every verdict
   * (look.ts `GLAZE_EASE`). The first strip frame after each start lands past a quarter of its run,
   * where the glaze is already over 60% of the way: the stop's bars mid-drop 50 ms in, the proceed
   * and the ask 70 ms in.
   */
  /*
   * Round 16, lead decision: stop 360 again (the round 14 build over six strip frames), proceed 200
   * (a landing, not a dissolve: r14 strip prayer-result), ask 200 (blue as the token lands). Each on
   * its own path (look.ts `GLAZE_CHANGE`), chroma leading on all three.
   */
  /*
   * Round 18, lead decision: the colour lands with the physical event. Stop 85, the drop from 390 to
   * the step the bars first reach level (475, the lock), over four strip frames (392, 425, 450, 475),
   * and nothing darkens after it (the room light runs with it, plan.ts). Proceed 110, from 205 as the
   * leaves pass 45 degrees, whole by about 317 at the overshoot peak: a blend over two or three strip
   * frames (250, 275, 317), not a one-frame jump. Ask 130, over the drop, whole on contact (550).
   */
  /* Round 20: ask 70, over the lift. Round 21, lead decision: 130 over the drop again (round 19). */
  /* Round 22, lead decision: stop 70, from 85: from 15 ms into the drop (455) to the lock (525), so the colour runs only while the bars fall. */
  /*
   * Round 23, lead decision: stop 117, the whole drop from the release of the wind-up (325) to the lock (442), so at strip
   * scale the colour floods over four frames (0.4, 0.6, 0.8 and 1.0 of the run: 372, 395, 419, 442) and nothing changes
   * value after the lock.
   */
  /* Round 25: the same 117 ms run, from 442 to the lock at 559 (0.4, 0.6, 0.8 and 1.0 of the run fall near 489, 512, 536 and 559). */
  /*
   * Round 42, lead decision: proceed 187, from the leaves' first swing (130) to the overshoot peak (317); stop 133, from the
   * release (417) over the slower drop to the lock (550). The strip finds each change at 0.4 of its run or later on at least
   * three frames before the event: the proceed at 209, 225, 242, 259 and 284, the stop at 475, 500 and 525.
   */
  fire: { proceed: 110, stop: 133, ask: 130 },
  /** Round 19: the light, the spill and the room of a proceed, from `PHASES.proceed.light` to whole at 410 in a straight run. */
  lightUp: 160,
  /** A hue leaving the door when it returns to rest: the glaze change run back. */
  fireRetreat: 240,
  /** Beyond plane and spill, and the environment and Sun between states. */
  light: 300,
  /* Round 23, lead decision: the dip of the door on the lock (`MOVES.recoil`) goes down over two steps and comes back over 100 ms, two or three strip frames. */
  recoilOut: 17,
  recoilBack: 100,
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
  /*
   * Round 14, lead decision: 20, from 5 (24 to 44 degrees). At 29 the opening arc was not seen (r13
   * strip food-stop: "frames 1 to 3 barely differ"). At 44 each slate face mirrors the dark between
   * the side lights, so the leaves stay opaque at the top of the arc; the round 12 grey sheen lay at
   * about 32 to 36 degrees, which the swing passes through between beats. Over a camera the doorway
   * behind the parting seam is dark (assembly.ts `backing`), so no camera ghost shows through it.
   */
  /*
   * Round 15 cut the arc; round 16, lead decision: restored (r15 strip food-stop lost to r14: the first
   * five frames were one closed door). 24, from 20 (24 to 48 degrees), so the push before the
   * slam reads at a glance (r14 strip food-stop: "the door push at the start is subtle").
   */
  /*
   * Round 18, lead decision: a committed wind-up, 36 from 24 (24 to 60 degrees), so the leaves are seen
   * to swing open before they slam (r17 strip food-stop: "barely legible", against "a false open"; the
   * lead asked for at least round 16's reach or none).
   */
  /*
   * Round 23, lead decision: 12, from 36: a refusal shudder, not an open (r22 strip food-stop: "the doors open fully and
   * shut again", "briefly reads as go"). From the held 24 the leaves part to 36 and slam, so no strip frame shows an
   * open door before the stop.
   */
  /* Round 25, lead decision: 36 again, round 22's wide opening to about 60 (r24 strip food-stop lost to it: the paired critics chose the visible open and slam). */
  openDeg: 36,
  /**
   * The bolts wind up this far before they drop. Round 12: -16, from a -7 kick off the slam,
   * which no strip frame showed apart from the slam itself.
   */
  /*
   * Round 26, lead decision (the bars stay inside the arch's silhouette at every step of the drop): -9, from -16. Wound to
   * -15, the outer top corner of the 15% wider bar stood about 7.5 px outside the frame's outline as seen (r25 strip
   * food-stop: "they clip the frame"). At -9 its tip still moves about 15 px outward, and it stays inside (bars.test.ts).
   */
  boltBraceDeg: -9,
  /**
   * The token tips this far out of its seat, a share of the arm's swing, before it drops out.
   * Round 5: 0.14 (22 degrees), up from 0.055 (9), which no strip frame showed.
   */
  armLift: 0.14,
  /**
   * Round 16, lead decision: the share of the arm's tip the token itself shows as it leaves its
   * seat. It tipped with the arm by 22 degrees, face down and away from the key, and read as a grey
   * medallion a frame before it took its blue (r14 strip food-ask). It now rolls back on its pin to
   * about 6 degrees, so it stays a lit white disc as it rides up and drops; the rise up its arm
   * still carries the lift.
   */
  /*
   * Round 19, lead decision: a tip the strip can read (the lead: "a clear lift or tip of the token before
   * the drop"; r18 strip food-ask: "the anticipation barely registers"). As it rides up its arm the token
   * leans back on its pin by this many degrees, face up toward the key (negative is face up), the wind-up
   * before it falls forward: lit, never the grey face-down medallion of round 14, and foreshortened, never
   * scaled. Its top stays clear of the header text: the lean takes it lower than round 18's upright lift.
   */
  liftTipDeg: -35,
  /**
   * Round 14, lead decision: past its stop the token rides on down its arm by this share of
   * `ARM.rise` for each unit of overshoot of the arm, so the overshoot reads as a drop below its
   * place (the arm itself hangs nearly straight down there and moves the token little on the screen).
   */
  /* Round 16: 16, from 10, so the landing overshoot reads on its strip frame as a drop of about 15 px below its place (r15 strip food-ask). */
  /* Round 17: 10, from 16, so the drop past its place stays the round 16 one now that `ARM.rise` is 0.16, from 0.1. */
  /* Round 18: 12, so the shorter, quicker overshoot (`SPRINGS.armDrop`) still drops the token about the round 17 depth below its place. */
  armRunOn: 12,
  /** Rigid recoil of the door group along z when the bolts have met. */
  /*
   * Round 23, lead decision: weight landing, not a knock back (r22 strip food-stop: "the door body shows no reaction").
   * On the lock the frame and the leaves (not the plinth) dip by this much in y, about 1.8 px on the reference frame,
   * and come back up (`RUNS.recoilOut`, `recoilBack`; assembly.ts).
   */
  recoil: -0.015,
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
  /* Round 14: the arm's fall onto its stop is gone; it drops on `SPRINGS.armDrop`, which runs past the stop and settles. */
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
 * The door under a hand (hand.ts): how a finger's travel becomes a turn, and how far the door and its leaves give.
 * The turn is small on purpose. The door stands on its plinth and the plinth stays, with its roundels under their
 * labels, so the door may turn only as far as its foot stays on the plinth top.
 */
export const HAND = {
  /**
   * The turn a finger carried one stage width sideways asks for near square, in radians. With the soft end below, a
   * thumb carried a quarter of the stage's width brings the door to its limit: far enough that most of a short swipe
   * is answered, near enough that a small move of the thumb is seen.
   */
  gainRad: 1.8,
  /** The furthest a finger can hold the door turned, about 17 degrees (hand.ts `resist`). */
  turnRad: 0.3,
  /**
   * The share of the finger's travel the door still answers as it reaches that limit. Not nothing, or the first of a
   * finger's way back would go unanswered; well short of all of it, or the limit would be a wall.
   */
  endShare: 0.4,
  /** The stop a thrown door comes up against, about 19 degrees: its base blocks still stand on the plinth top, inside its bevel. */
  stopRad: 0.34,
  /** The share of its speed the door keeps off that stop. */
  stopBounce: 0.3,
  /** A finger that has travelled less than this sideways, in CSS px, turns nothing: a tap stays a tap. */
  slopPx: 6,
  /** How far a leaf gives to a thumb at its meeting edge, in degrees: enough to see, never enough to pass for opening. */
  pushDeg: 9,
  /** The share of `pushDeg` it gives beside its hinge, where the same thumb has the least purchase. */
  pushAtHinge: 0.35,
  /** The share of its speed a leaf keeps off its stay: one ring that can be seen and a second that cannot. */
  stayBounce: 0.45,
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
