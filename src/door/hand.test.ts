/**
 * The door under a hand: a finger carried sideways turns it a little on its plinth, a thumb on a leaf pushes that
 * leaf on its hinge, and let go it comes back by itself to exactly the door its pose describes. It answers a hand
 * only where no answer stands on it (L13, L14), and never under reduced motion.
 */
import { describe, expect, it } from 'vitest';
import { MODELS } from '../contract/samples.models';
import { drive, startDriver, tick, type Driver, type StageSource } from './driver';
import { ASK, HELD_ON_INK, PROCEED, REST as AT_REST, SEALED_STOP, dissolve, standing, travel } from './fixture';
import { HAND_AT_REST, advanceHand, drag, giveUp, grab, handDown, handFree, handGone, handLeave, handNow, handSettled, handStands, letGo, type Hand, type Pointer, type Touch, type Touched } from './hand';
import { HAND, REST } from './motion';
import { SPRING_STEP_S } from './spring';

/** The stage of the reference phone, in CSS px. */
const WIDTH_PX = 390;
/** Two seconds of steps: longer than any move of the hand's takes to come to rest. */
const LONG = 240;
/** The finger's travel past the slop, in CSS px, that brings the door from square to its limit. */
const REACH_PX = ((2 * HAND.turnRad) / (1 + HAND.endShare) / HAND.gainRad) * WIDTH_PX;

const onFrame = (x: number, pointerId = 1): Touch => ({ pointerId, x, widthPx: WIDTH_PX, leaf: null });
const onLeaf = (x: number, side: 'left' | 'right', lever: number): Touch => ({ pointerId: 1, x, widthPx: WIDTH_PX, leaf: { side, lever } });
const yawOf = (hand: Hand): number => handNow(hand)?.yawRad ?? 0;
const leafOf = (hand: Hand, side: 'left' | 'right'): number => handNow(hand)?.leafDeg[side] ?? 0;

/** Every state the hand passes through in `steps` steps, the first after one step. */
function walk(hand: Hand, steps: number): readonly Hand[] {
  const seen: Hand[] = [];
  let current = hand;
  for (let i = 0; i < steps; i += 1) {
    current = advanceHand(current, 1);
    seen.push(current);
  }
  return seen;
}
const after = (hand: Hand, steps: number): Hand => advanceHand(hand, steps);

/** A finger down on the frame at 100 px and carried `px` to the right, with the door given time to come under it. */
const turned = (px: number): Hand => after(drag(grab(HAND_AT_REST, onFrame(100)), 1, 100 + px), LONG);

describe('a door no hand has touched', () => {
  it('adds nothing to the pose, needs no frame and stays what it is', () => {
    expect(handNow(HAND_AT_REST)).toBeNull();
    expect(handSettled(HAND_AT_REST)).toBe(true);
    expect(advanceHand(HAND_AT_REST, 12)).toBe(HAND_AT_REST);
    expect(letGo(HAND_AT_REST, 1)).toBe(HAND_AT_REST);
    expect(giveUp(HAND_AT_REST)).toBe(HAND_AT_REST);
    expect(drag(HAND_AT_REST, 1, 300)).toBe(HAND_AT_REST);
  });
});

describe('a finger carried sideways', () => {
  it('turns nothing while it stays within the slop, so a tap stays a tap and draws no frame', () => {
    const down = grab(HAND_AT_REST, onFrame(100));
    const nudged = drag(drag(down, 1, 100 + HAND.slopPx - 1), 1, 100 - HAND.slopPx + 1);
    expect(nudged).toBe(down);
    expect(handSettled(nudged)).toBe(true);
    expect(yawOf(after(nudged, LONG))).toBe(0);
    expect(after(letGo(nudged, 1), 1)).toBe(HAND_AT_REST);
  });

  it('turns the door the way the finger goes, by the travel past the slop', () => {
    const travelPx = 30;
    const asked = ((travelPx - HAND.slopPx) / WIDTH_PX) * HAND.gainRad;
    const right = yawOf(turned(travelPx));
    expect(right).toBeGreaterThan(asked * 0.9);
    expect(right).toBeLessThanOrEqual(asked);
    expect(yawOf(turned(-travelPx))).toBeCloseTo(-right, 9);
  });

  it('does not jump when the slop is passed: the slop itself is never turned through', () => {
    const passed = drag(grab(HAND_AT_REST, onFrame(100)), 1, 100 + HAND.slopPx + 1);
    expect(yawOf(after(passed, LONG))).toBeCloseTo((1 / WIDTH_PX) * HAND.gainRad, 4);
    const back = drag(passed, 1, 100 + HAND.slopPx);
    expect(yawOf(after(back, LONG))).toBe(0);
  });

  it('trails the finger and never runs ahead of it', () => {
    const dragged = drag(grab(HAND_AT_REST, onFrame(100)), 1, 180);
    const settledAt = yawOf(after(dragged, LONG));
    let before = 0;
    for (const hand of walk(dragged, 60)) {
      expect(yawOf(hand)).toBeGreaterThanOrEqual(before);
      expect(yawOf(hand)).toBeLessThanOrEqual(settledAt + REST.rad.x);
      before = yawOf(hand);
    }
    // A tenth of a second on, it is most of the way there: the lag is weight, not delay.
    expect(yawOf(after(dragged, 12))).toBeGreaterThan(settledAt * 0.7);
  });

  it('gives less the further round it is, down to a stated share of the finger at its limit, and never passes it', () => {
    const perPx = (fromPx: number, toPx: number): number => (yawOf(turned(HAND.slopPx + toPx)) - yawOf(turned(HAND.slopPx + fromPx))) / (toPx - fromPx);
    const near = perPx(0, 8);
    const far = perPx(REACH_PX - 8, REACH_PX);
    expect(near).toBeGreaterThan((HAND.gainRad / WIDTH_PX) * 0.9);
    expect(far / near).toBeGreaterThan(HAND.endShare);
    expect(far / near).toBeLessThan(HAND.endShare + 0.15);
    expect(yawOf(turned(HAND.slopPx + REACH_PX))).toBeCloseTo(HAND.turnRad, 9);
    for (const px of [400, 4000, 400_000]) {
      expect(yawOf(turned(px))).toBeLessThanOrEqual(HAND.turnRad);
      expect(yawOf(turned(-px))).toBeGreaterThanOrEqual(-HAND.turnRad);
    }
  });

  it('is brought to its limit by a thumb carried about a quarter of the stage, not sooner and not much later', () => {
    expect(REACH_PX / WIDTH_PX).toBeGreaterThan(0.2);
    expect(REACH_PX / WIDTH_PX).toBeLessThan(0.3);
  });

  it('answers a finger that turns back from the first pixels, however far past the limit it went', () => {
    for (const direction of [1, -1]) {
      const far = after(drag(grab(HAND_AT_REST, onFrame(200)), 1, 200 + direction * 300), LONG);
      expect(direction * yawOf(far)).toBeCloseTo(HAND.turnRad, 9);
      // 20 px back, of 300 out: more than a tenth of the turn is given back.
      const back = after(drag(far, 1, 200 + direction * 280), LONG);
      expect(direction * yawOf(back)).toBeLessThan(HAND.turnRad * 0.9);
      // The way back from the limit to square is as long as the way out was, and no longer.
      const square = after(drag(far, 1, 200 + direction * (300 - REACH_PX)), LONG);
      expect(Math.abs(yawOf(square))).toBeLessThan(REST.rad.x);
      // Carried on past where it began, it turns the other way.
      const beyond = after(drag(far, 1, 200), LONG);
      expect(direction * yawOf(beyond)).toBeLessThan(-HAND.turnRad * 0.9);
    }
  });

  it('answers every part of a slow sweep out and back: no stretch of the way back leaves the door where it was', () => {
    // 180 px out and 180 px back at 3 px a frame, two steps to a frame.
    let hand = grab(HAND_AT_REST, onFrame(120));
    const yaws: number[] = [];
    for (let frame = 1; frame <= 120; frame += 1) {
      const x = frame <= 60 ? 120 + frame * 3 : 300 - (frame - 60) * 3;
      hand = after(drag(hand, 1, x), 2);
      yaws.push(yawOf(hand));
    }
    const turnAt = 59;
    expect(yaws[turnAt]).toBeCloseTo(HAND.turnRad, 2);
    // A sixth of a second after the finger turned, 30 px into its way back, the door has given back a sixth of its turn.
    expect(yaws[turnAt + 10]).toBeLessThan(HAND.turnRad * (5 / 6));
    // From then on it is never still for six frames together until it stands at the other limit.
    for (let frame = turnAt + 10; frame + 6 < yaws.length; frame += 1) {
      const moved = (yaws[frame] ?? 0) - (yaws[frame + 6] ?? 0);
      if ((yaws[frame + 6] ?? 0) > -HAND.turnRad * 0.97) expect(moved, `frame ${frame}`).toBeGreaterThan(0.01);
    }
  });

  it('is not carried across a stage with no width', () => {
    expect(grab(HAND_AT_REST, { pointerId: 1, x: 100, widthPx: 0, leaf: null })).toBe(HAND_AT_REST);
  });

  it('draws nothing while it is held still (G13)', () => {
    const held = turned(120);
    expect(held.grip).not.toBeNull();
    expect(handSettled(held)).toBe(true);
    expect(advanceHand(held, 600)).toBe(held);
  });

  it('belongs to one finger: a second one neither takes the door nor lets it go', () => {
    const held = turned(120);
    expect(grab(held, onFrame(300, 2))).toBe(held);
    expect(drag(held, 2, 20)).toBe(held);
    expect(letGo(held, 2)).toBe(held);
  });
});

describe('a door let go', () => {
  it('keeps the speed it had: a flick carries it on after the finger has lifted', () => {
    // 45 px in three 60 Hz frames, then up.
    let hand = grab(HAND_AT_REST, onFrame(100));
    for (let frame = 1; frame <= 3; frame += 1) hand = after(drag(hand, 1, 100 + frame * 15), 2);
    const lifted = letGo(hand, 1);
    expect(yawOf(lifted)).toBe(yawOf(hand));
    const path = walk(lifted, LONG).map(yawOf);
    expect(path[0]).toBeGreaterThan(yawOf(lifted));
    expect(Math.max(...path)).toBeGreaterThan(yawOf(lifted) * 1.2);
  });

  it('comes back square, runs past once by a small share, and ends as a door no hand has touched', () => {
    const held = turned(120);
    const from = yawOf(held);
    const path = walk(letGo(held, 1), LONG);
    const yaws = path.map(yawOf);
    const past = Math.min(...yaws);
    expect(past).toBeLessThan(-from * 0.08);
    expect(past).toBeGreaterThan(-from * 0.25);
    // Once past, never again by more than the band it rests in.
    const turnedBack = yaws.indexOf(past);
    expect(Math.max(...yaws.slice(turnedBack))).toBeLessThan(from * 0.05);
    expect(path.findIndex((hand) => hand === HAND_AT_REST)).toBeLessThan(1.2 / SPRING_STEP_S);
    expect(path.at(-1)).toBe(HAND_AT_REST);
  });

  it('never passes its stop, however hard it is thrown, and comes off it', () => {
    for (const direction of [1, -1]) {
      let hand = grab(HAND_AT_REST, onFrame(200));
      for (let frame = 1; frame <= 3; frame += 1) hand = after(drag(hand, 1, 200 + direction * frame * 400), 2);
      const yaws = walk(letGo(hand, 1), LONG).map((seen) => direction * yawOf(seen));
      expect(Math.max(...yaws)).toBeLessThanOrEqual(HAND.stopRad);
      expect(Math.max(...yaws)).toBeGreaterThan(HAND.turnRad * 0.9);
      expect(after(letGo(hand, 1), LONG * 2)).toBe(HAND_AT_REST);
    }
  });

  it('is caught where it is by a finger in mid-swing, and goes on from there', () => {
    const swinging = after(letGo(turned(120), 1), 10);
    const at = yawOf(swinging);
    const caught = grab(swinging, onFrame(250, 7));
    expect(yawOf(caught)).toBe(at);
    // Held without moving, it stops near where it was caught and does not finish its swing back.
    expect(Math.abs(yawOf(after(caught, LONG)) - at)).toBeLessThan(0.02);
    // Carried on, it turns from where it was caught and not from square.
    const onward = after(drag(caught, 7, 250 + HAND.slopPx + 10), LONG);
    expect(yawOf(onward)).toBeGreaterThan(at);
    expect(yawOf(onward)).toBeLessThanOrEqual(HAND.turnRad);
  });
});

describe('a thumb on a leaf', () => {
  it('pushes that leaf further open and leaves the other alone', () => {
    const pushed = after(grab(HAND_AT_REST, onLeaf(240, 'right', 1)), LONG);
    expect(leafOf(pushed, 'right')).toBeCloseTo(HAND.pushDeg, 1);
    expect(leafOf(pushed, 'left')).toBe(0);
    expect(yawOf(pushed)).toBe(0);
    expect(handSettled(pushed)).toBe(true);
  });

  it('gives most at the meeting edge and least beside the hinge', () => {
    const giveAt = (lever: number): number => leafOf(after(grab(HAND_AT_REST, onLeaf(240, 'left', lever)), LONG), 'left');
    expect(giveAt(0)).toBeCloseTo(HAND.pushDeg * HAND.pushAtHinge, 1);
    expect(giveAt(0.5)).toBeGreaterThan(giveAt(0));
    expect(giveAt(1)).toBeGreaterThan(giveAt(0.5));
    expect(giveAt(7)).toBe(giveAt(1));
  });

  it('never closes past its stay: let go, the leaf strikes it, rings off it and lies still', () => {
    const pushed = after(grab(HAND_AT_REST, onLeaf(240, 'right', 1)), LONG);
    const path = walk(letGo(pushed, 1), LONG);
    const degrees = path.map((hand) => leafOf(hand, 'right'));
    expect(Math.min(...degrees)).toBe(0);
    // The strike is where the leaf first stops closing.
    const struck = degrees.findIndex((degree, at) => at > 0 && degree > (degrees[at - 1] ?? 0)) - 1;
    expect(struck).toBeGreaterThan(0);
    expect(struck).toBeLessThan(0.25 / SPRING_STEP_S);
    expect(degrees[struck]).toBeLessThan(0.5);
    const ring = Math.max(...degrees.slice(struck));
    expect(ring).toBeGreaterThan(0.3);
    expect(ring).toBeLessThan(HAND.pushDeg * 0.4);
    expect(path.at(-1)).toBe(HAND_AT_REST);
  });

  it('turns the door too once the finger is carried sideways, and both come back', () => {
    const both = after(drag(grab(HAND_AT_REST, onLeaf(240, 'right', 0.8)), 1, 160), LONG);
    expect(leafOf(both, 'right')).toBeGreaterThan(HAND.pushDeg * 0.5);
    expect(yawOf(both)).toBeLessThan(-0.2);
    expect(after(letGo(both, 1), LONG * 2)).toBe(HAND_AT_REST);
  });
});

describe('a door that has somewhere to go', () => {
  it('squares up in under a fifth of a second with no run past, whether it was held or swinging', () => {
    for (const hand of [turned(120), turned(-120), after(letGo(turned(120), 1), 6)]) {
      const from = yawOf(hand);
      const given = giveUp(hand);
      expect(given.grip).toBeNull();
      const yaws = walk(given, LONG).map(yawOf);
      for (const yaw of yaws) expect(yaw * Math.sign(from)).toBeGreaterThan(-REST.rad.x);
      expect(Math.abs(yaws[Math.round(0.2 / SPRING_STEP_S)] ?? 1)).toBeLessThan(Math.abs(from) * 0.15);
      expect(after(given, LONG)).toBe(HAND_AT_REST);
    }
  });

  it('drops a pushed leaf onto its stay without a ring', () => {
    const pushed = after(grab(HAND_AT_REST, onLeaf(240, 'left', 1)), LONG);
    const degrees = walk(giveUp(pushed), LONG).map((hand) => leafOf(hand, 'left'));
    for (const [at, degree] of degrees.entries()) expect(degree).toBeLessThanOrEqual(at === 0 ? HAND.pushDeg + 1 : (degrees[at - 1] ?? 0));
    expect(after(giveUp(pushed), LONG)).toBe(HAND_AT_REST);
  });
});

describe('the frames between two steps', () => {
  it('are drawn that share of the way on to the next step, and a settled hand exactly on its step', () => {
    const moving = after(letGo(turned(120), 1), 5);
    const here = yawOf(moving);
    const next = yawOf(after(moving, 1));
    expect(next).not.toBe(here);
    expect(handNow(moving, 0)?.yawRad).toBe(here);
    expect(handNow(moving, 0.25)?.yawRad).toBeCloseTo(here + (next - here) * 0.25, 12);
    const held = turned(120);
    expect(handNow(held, 0.5)).toEqual(handNow(held));
  });
});

describe('rest', () => {
  it('is always come back to, whatever was done to the door first', () => {
    // A fixed scramble of everything a hand can do, in every order a pointer can deliver it.
    let seed = 11;
    const random = (): number => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    };
    for (let round = 0; round < 40; round += 1) {
      let hand = HAND_AT_REST;
      for (let act = 0; act < 30; act += 1) {
        const x = random() * WIDTH_PX * 3 - WIDTH_PX;
        const choice = random();
        if (choice < 0.2) hand = grab(hand, random() < 0.5 ? onFrame(x) : onLeaf(x, random() < 0.5 ? 'left' : 'right', random()));
        else if (choice < 0.7) hand = drag(hand, 1, x);
        else if (choice < 0.85) hand = letGo(hand, 1);
        else if (choice < 0.9) hand = giveUp(hand);
        hand = advanceHand(hand, Math.floor(random() * 9));
        const now = handNow(hand);
        expect(Math.abs(now?.yawRad ?? 0)).toBeLessThanOrEqual(HAND.stopRad);
        expect(Math.min(now?.leafDeg.left ?? 0, now?.leafDeg.right ?? 0)).toBeGreaterThanOrEqual(0);
        expect(Math.max(now?.leafDeg.left ?? 0, now?.leafDeg.right ?? 0)).toBeLessThan(HAND.pushDeg * 1.5);
      }
      expect(advanceHand(letGo(hand, 1), LONG * 3)).toBe(HAND_AT_REST);
    }
  });
});

describe('where a hand may move the door', () => {
  const moving = { reducedMotion: false, cameraBehind: false };
  const freeOn = (id: keyof typeof MODELS, options = moving): boolean => handFree(MODELS[id].door, { ...options, cameraBehind: options.cameraBehind || MODELS[id].backdrop.kind === 'camera' });
  const ids = Object.keys(MODELS).filter((id): id is keyof typeof MODELS => id in MODELS);

  it('is Home and the screens before an answer on which the door only stands', () => {
    expect(ids.filter((id) => freeOn(id))).toEqual(['S01', 'S09', 'S12', 'S18', 'S19', 'S25', 'S26']);
  });

  it('is no screen with an answer on it: verdict, sealed repeat, handover and source view (L13, L14)', () => {
    const answered = ids.filter((id) => ['verdict', 'sealed', 'handover', 'source'].includes(MODELS[id].layout));
    expect(answered.length).toBeGreaterThanOrEqual(10);
    expect(answered.filter((id) => freeOn(id))).toEqual([]);
    // Nor any door whose pose is an answer, whatever screen it stands on.
    for (const id of ids) {
      const { door } = MODELS[id];
      const answer = door.form === 'sealed' || door.view === 'source' || ['proceed', 'stop', 'ask', 'estimate'].includes(door.stance.pose);
      if (answer) expect(handFree(door, moving)).toBe(false);
    }
  });

  it('is no door that is an instrument: the viewfinder, the count, the dial', () => {
    expect(['S02', 'S03', 'S10', 'S11', 'S14', 'S23', 'S24'].filter((id) => freeOn(id as keyof typeof MODELS))).toEqual([]);
    expect(handFree(MODELS.S01.door, { reducedMotion: false, cameraBehind: true })).toBe(false);
  });

  it('is nowhere under reduced motion', () => {
    expect(ids.filter((id) => freeOn(id, { reducedMotion: true, cameraBehind: false }))).toEqual([]);
  });

  it('gives the hand up at once, with nothing travelling, on a sealed repeat, on the handover and under reduced motion (L13)', () => {
    expect(ids.filter((id) => handLeave(MODELS[id].door, { reducedMotion: false }) === 'drop')).toEqual(['S07', 'S16', 'S21']);
    expect(ids.filter((id) => handLeave(MODELS[id].door, { reducedMotion: true }) !== 'drop')).toEqual([]);
  });
});

describe('a pointer that goes down on the canvas', () => {
  const finger: Pointer = { pointerId: 1, primary: true, button: 0, x: 200, widthPx: WIDTH_PX };
  const onTheDoor = (): Touched => ({ kind: 'door' });
  const never = (): Touched => {
    throw new Error('Nothing is looked for under a pointer that may not take the door');
  };

  it('takes hold of the door, and of the leaf under it', () => {
    const held = handDown(HAND_AT_REST, true, finger, onTheDoor);
    expect(held.grip).not.toBeNull();
    expect(yawOf(after(drag(held, 1, 260), LONG))).toBeGreaterThan(0.1);
    const pushed = after(handDown(HAND_AT_REST, true, finger, () => ({ kind: 'leaf', side: 'left', lever: 1 })), LONG);
    expect(leafOf(pushed, 'left')).toBeCloseTo(HAND.pushDeg, 1);
    expect(leafOf(pushed, 'right')).toBe(0);
  });

  it('takes nothing where a hand may not move the door, and looks for nothing under it (L13, L14)', () => {
    expect(handDown(HAND_AT_REST, false, finger, never)).toBe(HAND_AT_REST);
    const swinging = after(letGo(turned(120), 1), 10);
    expect(handDown(swinging, false, finger, never)).toBe(swinging);
  });

  it('takes nothing as a second finger, nor by any button of a mouse but its main one', () => {
    expect(handDown(HAND_AT_REST, true, { ...finger, primary: false }, never)).toBe(HAND_AT_REST);
    for (const button of [1, 2, 3]) expect(handDown(HAND_AT_REST, true, { ...finger, button }, never)).toBe(HAND_AT_REST);
  });

  it('is never a hold on the door when it goes down on a roundel or the token (L16)', () => {
    const onControl = (): Touched => ({ kind: 'control' });
    expect(handDown(HAND_AT_REST, true, finger, onControl)).toBe(HAND_AT_REST);
    // Nor does it catch a door still swinging: the tap that follows a throw is the control's alone.
    const swinging = after(letGo(turned(120), 1), 10);
    expect(handDown(swinging, true, finger, onControl)).toBe(swinging);
    expect(drag(handDown(swinging, true, finger, onControl), 1, 20)).toBe(swinging);
  });
});

describe('a door that may no longer be moved by a hand', () => {
  it('squares up beside its own travel, or stands square at once where nothing may travel (L13)', () => {
    const held = turned(120);
    expect(handGone(held, 'drop')).toBe(HAND_AT_REST);
    const settling = handGone(held, 'settle');
    expect(settling.grip).toBeNull();
    expect(yawOf(settling)).toBe(yawOf(held));
    expect(after(settling, LONG)).toBe(HAND_AT_REST);
    expect(handGone(HAND_AT_REST, 'settle')).toBe(HAND_AT_REST);
  });
});

describe('when a hand may take hold of the door on the glass', () => {
  const moving = { reducedMotion: false, cameraBehind: false };
  const live = (state: Parameters<typeof standing>[0] | ReturnType<typeof travel>): StageSource => ({ kind: 'live', state: 'from' in state ? state : standing(state) });
  const FRAME_MS = 1000 / 60;

  /** What the canvas does: one answer a frame, each from the frame's tick and the answer before it. */
  function film(driver: Driver, before: boolean, fromMs: number): { readonly driver: Driver; readonly stands: readonly boolean[]; readonly endMs: number } {
    const stands: boolean[] = [];
    let [current, held, now] = [driver, before, fromMs];
    for (let frame = 0; frame < 2000; frame += 1) {
      const ticked = tick(current, now);
      current = ticked.driver;
      held = handStands(ticked, held, moving);
      stands.push(held);
      if (!ticked.again) return { driver: current, stands, endMs: now };
      now += FRAME_MS;
    }
    throw new Error('The door never came to rest');
  }

  it('is a door standing at rest, from its first frame', () => {
    expect(film(startDriver(live(AT_REST), moving), false, 0).stands).toEqual([true]);
  });

  it('is not a door still on its way back from a verdict or from a sealed repeat: not until it has arrived (L13, L14)', () => {
    for (const answer of [PROCEED, ASK, SEALED_STOP]) {
      const shown = film(startDriver(live(answer), moving), false, 0);
      expect(shown.stands.every((stands) => !stands)).toBe(true);
      const home = film(drive(shown.driver, live(travel(answer, AT_REST)), moving), shown.stands.at(-1) ?? false, shown.endMs + 1000);
      // The way back takes many frames, and on every one of them but the last the answer is still leaving the door.
      expect(home.stands.length).toBeGreaterThan(10);
      expect(home.stands.slice(0, -1).every((stands) => !stands)).toBe(true);
      expect(home.stands.at(-1)).toBe(true);
    }
  });

  it('is not a door that set off for a question before it had come back from an answer', () => {
    const shown = film(startDriver(live(PROCEED), moving), false, 0);
    let driver = drive(shown.driver, live(travel(PROCEED, AT_REST)), moving);
    let stands = false;
    let now = shown.endMs + 1000;
    for (let frame = 0; frame < 6; frame += 1) {
      const ticked = tick(driver, now);
      driver = ticked.driver;
      stands = handStands(ticked, stands, moving);
      now += FRAME_MS;
    }
    const onward = film(drive(driver, live(travel(AT_REST, HELD_ON_INK)), moving), stands, now);
    expect(onward.stands.slice(0, -1).every((seen) => !seen)).toBe(true);
    expect(onward.stands.at(-1)).toBe(true);
  });

  it('stays a door that stood free and travels on to another setting a hand may move', () => {
    const home = film(startDriver(live(AT_REST), moving), false, 0);
    const question = film(drive(home.driver, live(travel(AT_REST, HELD_ON_INK)), moving), true, home.endMs + 1000);
    expect(question.stands.length).toBeGreaterThan(10);
    expect(question.stands.every((stands) => stands)).toBe(true);
  });

  it('is no door on its way to an answer, no door arriving by the dissolve, and no door that is not live', () => {
    const home = film(startDriver(live(AT_REST), moving), false, 0);
    const verdict = film(drive(home.driver, live(travel(AT_REST, PROCEED)), moving), true, home.endMs + 1000);
    expect(verdict.stands.some((stands) => stands)).toBe(false);
    const sealed = film(drive(home.driver, live(dissolve(AT_REST, SEALED_STOP)), moving), true, home.endMs + 1000);
    expect(sealed.stands.some((stands) => stands)).toBe(false);
    const shot: StageSource = { kind: 'frozen', state: standing(AT_REST), timeMs: 0 };
    expect(handStands(tick(startDriver(shot, moving), 0), true, moving)).toBe(false);
  });

  it('is no door under reduced motion or with a camera image behind it', () => {
    const ticked = tick(startDriver(live(AT_REST), moving), 0);
    expect(handStands(ticked, true, { reducedMotion: true, cameraBehind: false })).toBe(false);
    expect(handStands(ticked, true, { reducedMotion: false, cameraBehind: true })).toBe(false);
  });
});
