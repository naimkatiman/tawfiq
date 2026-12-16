/**
 * The hand on the canvas: pointer events on the canvas element in, what `hand.ts` makes of them out, once a frame.
 *
 * No gesture library and no handler of the scene graph: the leaves take no ray (assembly.ts `touchedAt`), and a
 * pointer that goes down on a roundel or on the token belongs to that control for its whole life and is never a hold
 * on the door, so a tap on one is heard exactly as it always was (L16). Frames are asked for only on a pointer event and while the hand's
 * springs are still moving; a finger held still on the door draws nothing (gate G13).
 */
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { touchedAt, type DoorRig } from './assembly';
import { HAND_AT_REST, advanceHand, drag, giveUp, grab, handNow, handSettled, letGo, type Hand, type HandLeave, type HandOffsets } from './hand';
import { runClock, startClock, stepShare, type StepClock } from './spring';

export interface HandFrame {
  /** What the hand adds to the pose of this frame, or null when no hand is on the door. */
  readonly offsets: HandOffsets | null;
  /** True while the door is still moving for the hand and another frame must be drawn. */
  readonly again: boolean;
}

export interface HandLoop {
  /** Steps the hand to the frame drawn at `nowMs`, on the clock the door's own frames are on. */
  frame(nowMs: number): HandFrame;
}

/**
 * `free` says whether a hand may move the door now (hand.ts `handFree`). When it turns false the hand lets go, and
 * `leave` says how the door gives it up (hand.ts `handLeave`).
 */
export function useHand(rig: DoorRig, free: boolean, leave: HandLeave): HandLoop {
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const held = useRef<{ hand: Hand; clock: StepClock }>({ hand: HAND_AT_REST, clock: startClock(0) });
  const allowed = useRef({ free, leave });

  useLayoutEffect(() => {
    allowed.current = { free, leave };
  });

  const loop = useMemo(() => {
    /** Takes what a pointer did to the hand. A hand that stood still starts its clock from this moment. */
    const take = (next: Hand): void => {
      const { hand, clock } = held.current;
      if (next === hand) return;
      held.current = { hand: next, clock: handSettled(hand) ? startClock(performance.now()) : clock };
      invalidate();
    };
    const frame = (nowMs: number): HandFrame => {
      const { hand, clock } = held.current;
      if (handSettled(hand)) return { offsets: handNow(hand), again: false };
      const ran = runClock(clock, nowMs);
      const advanced = advanceHand(hand, ran.steps);
      held.current = { hand: advanced, clock: ran.clock };
      const again = !handSettled(advanced);
      return { offsets: handNow(advanced, again ? stepShare(ran.clock.remainderS) : 0), again };
    };
    return { take, frame };
  }, [invalidate]);

  useEffect(() => {
    const canvas = gl.domElement;
    const down = (event: PointerEvent): void => {
      if (!allowed.current.free || !event.isPrimary || event.button !== 0) return;
      const box = canvas.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return;
      const touched = touchedAt(rig, camera, ((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
      if (touched.kind === 'control') return;
      // The finger keeps hold of the door wherever it goes, off the canvas too.
      canvas.setPointerCapture(event.pointerId);
      loop.take(grab(held.current.hand, { pointerId: event.pointerId, x: event.clientX, widthPx: box.width, leaf: touched.kind === 'leaf' ? touched : null }));
    };
    const move = (event: PointerEvent): void => loop.take(drag(held.current.hand, event.pointerId, event.clientX));
    const up = (event: PointerEvent): void => loop.take(letGo(held.current.hand, event.pointerId));
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('lostpointercapture', up);
    return () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('lostpointercapture', up);
    };
  }, [gl, camera, rig, loop]);

  useEffect(() => {
    if (free) return;
    loop.take(leave === 'drop' ? HAND_AT_REST : giveUp(held.current.hand));
  }, [free, leave, loop]);

  return loop;
}
