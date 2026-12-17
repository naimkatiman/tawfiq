/**
 * The logic between the props of the stage and the frames it draws. The canvas renders on
 * demand, so the question each frame answers is "is another frame needed": at rest the
 * answer must be no (gate G13), and a sealed repeat must run its one dissolve and no more
 * (L13).
 */
import { describe, expect, it } from 'vitest';
import type { DoorPose, DoorSetting, DoorStance, DoorState } from '../contract';
import { STANCES } from '../contract/samples';
import { POSES, POSES_IN_MOTION } from '../contract/samples.poses';
import { drive, startDriver, tick, type Driver, type StageSource } from './driver';
import { poseAt } from './poses';

const setting = (stance: DoorStance, patch: Partial<DoorSetting> = {}): DoorSetting => ({
  stance,
  form: 'live',
  token: 'hollow',
  view: 'standard',
  backing: 'ink',
  corridor: false,
  steps: null,
  roundel: null,
  visible: true,
  ...patch,
});
const standing = (to: DoorSetting): DoorState => ({ ...to, from: null, arrival: 'travel' });
const travel = (from: DoorSetting, to: DoorSetting): DoorState => ({ ...to, from, arrival: 'travel' });
const HELD = setting(STANCES.held);
const STOP = setting(STANCES.stop);
const live = (state: DoorState): StageSource => ({ kind: 'live', state });
const options = { reducedMotion: false };

/** Runs frames at 60 Hz until the driver asks for no more. Returns how many it drew. */
function drain(driver: Driver, fromMs = 0): { readonly driver: Driver; readonly frames: number; readonly endMs: number } {
  let current = driver;
  let frames = 0;
  let now = fromMs;
  for (; frames < 5000; frames += 1) {
    const ticked = tick(current, now);
    current = ticked.driver;
    if (!ticked.again) return { driver: current, frames: frames + 1, endMs: now };
    now += 1000 / 60;
  }
  throw new Error('The driver never came to rest');
}

describe('driver', () => {
  it('draws a standing door once and asks for nothing more (G13)', () => {
    const first = tick(startDriver(live(standing(HELD)), options), 0);
    // The contract's held row stands over a camera image. This one stands on the Ink stage, so it has its ground.
    expect(first.pose).toEqual({ ...POSES.held, ground: true });
    expect(first.again).toBe(false);
    // Asked again later, with nothing changed, it still wants no frame.
    expect(tick(first.driver, 5000).again).toBe(false);
  });

  it('passes a pose it is handed straight through', () => {
    const still = tick(startDriver({ kind: 'pose', pose: POSES.proceed }, options), 0);
    expect(still.pose).toBe(POSES.proceed);
    expect(still.again).toBe(false);
    // A pose that says it is in motion is still one frozen frame: there is no clock to run.
    expect(tick(startDriver({ kind: 'pose', pose: POSES_IN_MOTION.stopFiring }, options), 0).again).toBe(false);
  });

  it('freezes a state at a time, whatever the clock says', () => {
    const state = travel(HELD, STOP);
    const frozen = startDriver({ kind: 'frozen', state, timeMs: 300 }, options);
    expect(tick(frozen, 0).pose).toEqual(poseAt(state, 300));
    expect(tick(frozen, 99_999).pose).toEqual(poseAt(state, 300));
    expect(tick(frozen, 0).again).toBe(false);
  });

  it('starts a move one step in on its first frame, however long the canvas was idle before', () => {
    const idle = tick(startDriver(live(standing(HELD)), options), 0).driver;
    // Asked for after a minute of rest: the first frame is one step into the move, so the door has already moved.
    const moving = drive(idle, live(travel(HELD, STOP)), options);
    const first = tick(moving, 60_010);
    expect(first.pose).toEqual(poseAt(travel(HELD, STOP), 1000 / 120));
    expect(first.pose.leafDeg).not.toBe(poseAt(travel(HELD, STOP), 0).leafDeg);
    expect(first.again).toBe(true);
    // From there it keeps the display's time: two whole steps for a 60 Hz frame.
    expect(tick(first.driver, 60_010 + 1000 / 60).pose).toEqual(poseAt(travel(HELD, STOP), 3000 / 120));
  });

  it('never starts a move with a jump, whenever its first frame comes', () => {
    const idle = tick(startDriver(live(standing(HELD)), options), 0).driver;
    const asked = drive(idle, live(travel(HELD, STOP)), options);
    for (const drawnAt of [0, 3, 2000, 600_000]) expect(tick(asked, drawnAt).pose).toEqual(poseAt(travel(HELD, STOP), 1000 / 120));
  });

  it('runs a move to rest and then stops asking for frames', () => {
    const idle = tick(startDriver(live(standing(HELD)), options), 0).driver;
    const done = drain(drive(idle, live(travel(HELD, STOP)), options));
    expect(tick(done.driver, done.endMs + 16).pose).toEqual(poseAt(standing(STOP), 0));
    expect(tick(done.driver, done.endMs + 16).again).toBe(false);
    // Round 13: about 890 ms of motion at 60 frames a second, for the bolts' settle.
    expect(done.frames).toBeGreaterThan(40);
    expect(done.frames).toBeLessThan(60);
  });

  it('does not start again when it is handed the same setting in a new object', () => {
    const idle = tick(startDriver(live(standing(HELD)), options), 0).driver;
    const sealed: DoorState = { ...setting(STANCES.stop, { form: 'sealed' }), from: HELD, arrival: 'dissolve' };
    const done = drain(drive(idle, live(sealed), options));
    const again = drive(done.driver, live({ ...sealed, stance: { ...STANCES.stop } }), options);
    expect(again).toBe(done.driver);
    expect(tick(again, done.endMs + 500).again).toBe(false);
    expect(tick(again, done.endMs + 500).pose.dissolve).toBe(1);
  });

  it('plays a sealed repeat as one dissolve of 150 ms and nothing else (L13)', () => {
    const idle = tick(startDriver(live(standing(HELD)), options), 0).driver;
    const sealed: DoorState = { ...setting(STANCES.stop, { form: 'sealed' }), from: HELD, arrival: 'dissolve' };
    const done = drain(drive(idle, live(sealed), options));
    expect(done.endMs).toBeGreaterThanOrEqual(150);
    expect(done.endMs).toBeLessThanOrEqual(150 + 2 * (1000 / 60));
  });

  it('turns every travel into the dissolve under reduced motion', () => {
    const reduced = { reducedMotion: true };
    const idle = tick(startDriver(live(standing(HELD)), reduced), 0).driver;
    const moving = drive(idle, live(travel(HELD, STOP)), reduced);
    const first = tick(moving, 0).pose;
    // The end pose from the first frame, which is already one step of the 18 into the dissolve.
    expect([first.leafDeg, first.boltDeg, first.fire]).toEqual([0, 90, 1]);
    expect(first.dissolve).toBeCloseTo(1 / 18, 9);
    expect(drain(moving).endMs).toBeLessThanOrEqual(150 + 2 * (1000 / 60));
  });

  it('redirects a door in mid-flight from where it is, and from the setting it was really heading for', () => {
    const idle = tick(startDriver(live(standing(HELD)), options), 0).driver;
    let moving = drive(idle, live(travel(HELD, setting({ pose: 'looking', read: 'none' }))), options);
    let drawnAt = 0;
    let leaf = 0;
    for (let frame = 0; frame < 8; frame += 1) {
      drawnAt = (frame * 1000) / 60;
      const ticked = tick(moving, drawnAt);
      moving = ticked.driver;
      leaf = ticked.pose.leafDeg;
    }
    expect(leaf).toBeGreaterThan(30);
    // The new state claims to come from rest, but the door was on its way to looking.
    const turned = drive(moving, live(travel(setting(STANCES.rest), STOP)), options);
    // Drawn again at the same instant, it has not moved: no jump back to where rest would be.
    expect(tick(turned, drawnAt).pose.leafDeg).toBe(leaf);
    // And it keeps its clock: the next frame is one frame of motion on, not a fresh start.
    expect(tick(turned, drawnAt + 1000 / 60).pose.leafDeg).not.toBe(leaf);
  });

  it('switches between a live door and a frozen one without carrying motion over', () => {
    const idle = tick(startDriver(live(standing(HELD)), options), 0).driver;
    const frozen = drive(idle, { kind: 'pose', pose: POSES.ask }, options);
    expect(tick(frozen, 10).pose).toBe(POSES.ask);
    const back = drive(frozen, live(standing(STOP)), options);
    expect(tick(back, 20).pose).toEqual(poseAt(standing(STOP), 0));
  });
});

/** Every frame that reported a beat, until the door rests: which frame, which beat, and the pose it drew. */
function beatsOf(driver: Driver, frameMs = 1000 / 60): readonly { readonly frame: number; readonly beat: string; readonly pose: DoorPose }[] {
  const heard: { frame: number; beat: string; pose: DoorPose }[] = [];
  let current = driver;
  for (let frame = 0; frame < 5000; frame += 1) {
    const ticked = tick(current, frame * frameMs);
    current = ticked.driver;
    if (ticked.beat !== null) heard.push({ frame, beat: ticked.beat, pose: ticked.pose });
    if (!ticked.again) return heard;
  }
  throw new Error('The driver never came to rest');
}

/** A held door that has drawn its one frame and is at rest. */
const idle = (): Driver => tick(startDriver(live(standing(HELD)), options), 0).driver;

// The door speaks first: what waits for a verdict (its words, its vibration, its sound) is told on the door's own clock.
describe('driver: the beat of a verdict', () => {
  it('reports the beat once, in the frame that draws the lock: 550 ms in at 60 Hz', () => {
    const heard = beatsOf(drive(idle(), live(travel(HELD, STOP)), options));
    expect(heard.map(({ frame, beat }) => [frame, beat])).toEqual([[33, 'stop']]);
    expect(heard[0]?.pose.boltDeg).toBeGreaterThanOrEqual(90);
    expect(heard[0]?.pose.fire).toBe(1);
  });

  it('holds the beat back with the door when frames are slow, so nothing is told before the door has drawn it', () => {
    // A frame of 100 ms pays for 1/30 s of motion (`MAX_FRAME_S`), four steps: the lock's 66th step is drawn on frame 17.
    const heard = beatsOf(drive(idle(), live(travel(HELD, STOP)), options), 100);
    expect(heard.map(({ frame, beat }) => [frame, beat])).toEqual([[17, 'stop']]);
    expect(heard[0]?.pose.boltDeg).toBeGreaterThanOrEqual(90);
  });

  it('owes the beat from its first frame when it starts on a door already sent to a verdict', () => {
    const heard = beatsOf(startDriver(live(travel(HELD, STOP)), options));
    expect(heard.map(({ frame, beat }) => [frame, beat])).toEqual([[33, 'stop']]);
  });

  it('reports a beat still owed in the frame the door comes to rest, so nothing that waits is left waiting', () => {
    // No move of the table rests before its beat today. A table retimed so that one does must not strand the words.
    const moving = drive(idle(), live(travel(HELD, STOP)), options);
    const late: Driver = { ...moving, due: { beat: 'stop', step: Number.MAX_SAFE_INTEGER } };
    const rest = drain(moving).frames - 1;
    expect(beatsOf(late).map(({ frame, beat }) => [frame, beat])).toEqual([[rest, 'stop']]);
  });

  it('owes no beat once the door is sent elsewhere before it', () => {
    let moving = drive(idle(), live(travel(HELD, STOP)), options);
    for (let frame = 0; frame < 10; frame += 1) moving = tick(moving, (frame * 1000) / 60).driver;
    expect(beatsOf(drive(moving, live(travel(STOP, setting(STANCES.rest))), options))).toEqual([]);
  });

  it('keeps the beat it owes when only the token of the door changes on the way', () => {
    let moving = drive(idle(), live(travel(HELD, STOP)), options);
    for (let frame = 0; frame < 10; frame += 1) moving = tick(moving, (frame * 1000) / 60).driver;
    const heard = beatsOf(drive(moving, live(travel(HELD, setting(STANCES.stop, { token: 'solid' }))), options));
    expect(heard.map(({ beat }) => beat)).toEqual(['stop']);
    expect(heard[0]?.pose.boltDeg).toBeGreaterThanOrEqual(90);
  });

  it('reports none for a sealed repeat, a standing door or a move that is no verdict (L13)', () => {
    const sealed: DoorState = { ...setting(STANCES.stop, { form: 'sealed' }), from: HELD, arrival: 'dissolve' };
    expect(beatsOf(drive(idle(), live(sealed), options))).toEqual([]);
    expect(beatsOf(startDriver(live(standing(STOP)), options))).toEqual([]);
    expect(beatsOf(drive(idle(), live(travel(HELD, setting(STANCES.rest))), options))).toEqual([]);
  });

  it('under reduced motion reports it at the swap of the one dissolve, with the end door drawn', () => {
    const reduced = { reducedMotion: true };
    const still = tick(startDriver(live(standing(HELD)), reduced), 0).driver;
    const heard = beatsOf(drive(still, live(travel(HELD, STOP)), reduced));
    // Nine steps. The first frame of a move draws one and each frame after it two: the fifth frame at 60 Hz.
    expect(heard.map(({ frame, beat }) => [frame, beat])).toEqual([[4, 'stop']]);
    expect(heard[0]?.pose.boltDeg).toBe(90);
  });
});

// Round 26, lead decision: the token stands proud while a question is open, eased in and out, and the door then rests (G13).
describe('driver: a question opening and closing', () => {
  const asked = (asking: boolean): StageSource => ({ kind: 'live', state: standing(HELD), asking });

  it('eases the token out when a question opens on the same held door, then asks for no frame', () => {
    const before = drain(startDriver(asked(false), options));
    const opened = drive(before.driver, asked(true), options);
    expect(opened).not.toBe(before.driver);
    const first = tick(opened, 10_000);
    expect(first.again).toBe(true);
    const run = drain(first.driver, 10_000 + 1000 / 60);
    expect(run.frames).toBeGreaterThan(5);
    expect(run.frames).toBeLessThan(60);
    const rested = tick(run.driver, 20_000);
    expect(rested.proud).toBe(1);
    expect(rested.again).toBe(false);
  });

  it('eases it back into its seat when the question closes', () => {
    const open = drain(startDriver(asked(true), options));
    expect(tick(open.driver, 9000).proud).toBe(1);
    const closed = drain(drive(open.driver, asked(false), options), 10_000);
    expect(closed.frames).toBeGreaterThan(5);
    expect(tick(closed.driver, 20_000).proud).toBe(0);
  });

  it('freezes a shot of a question with its token proud, and of anything else seated', () => {
    expect(tick(startDriver({ kind: 'frozen', state: travel(HELD, HELD), timeMs: 1200, asking: true }, options), 0).proud).toBe(1);
    expect(tick(startDriver({ kind: 'frozen', state: travel(HELD, HELD), timeMs: 1200 }, options), 0).proud).toBe(0);
  });
});
