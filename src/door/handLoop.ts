/**
 * The hand on the canvas, with no React in it: pointer events on the canvas element in, what `hand.ts` makes of them
 * out, once a frame.
 *
 * No gesture library and no handler of the scene graph. Every decision about a pointer is `hand.ts`'s; this file
 * keeps the one hand a canvas has, the clock it is stepped on, and the listeners. Frames are asked for only on a
 * pointer event that changed the hand and while its springs are still moving: a finger held still on the door draws
 * nothing (gate G13).
 */
import { HAND_AT_REST, advanceHand, drag, handDown, handGone, handNow, handSettled, letGo, type Hand, type HandLeave, type HandOffsets, type Touched } from './hand';
import { CLOCK_AT_START, runClock, stepShare, type StepClock } from './spring';

export interface HandFrame {
  /** What the hand adds to the pose of this frame, or null when no hand is on the door. */
  readonly offsets: HandOffsets | null;
  /** True while the door is still moving for the hand and another frame must be drawn. */
  readonly again: boolean;
}

/** What the hand needs of the stage it is on. */
export interface HandStage {
  /** Whether a hand may take hold of the door at this moment (hand.ts `handFree`, `handStands`). */
  readonly free: () => boolean;
  /** What stands under a point of the canvas, given in the camera's own -1 to 1 square (assembly.ts `touchedAt`). */
  readonly under: (x: number, y: number) => Touched;
  /** Asks for a frame to be drawn. */
  readonly invalidate: () => void;
}

/** As much of the canvas element as the hand uses. */
export type HandCanvas = Pick<HTMLCanvasElement, 'addEventListener' | 'removeEventListener' | 'getBoundingClientRect' | 'setPointerCapture'>;

export interface HandLoop {
  /** Steps the hand to the frame drawn at `nowMs`, on the clock the door's own frames are on. */
  frame(nowMs: number): HandFrame;
  /** The door may no longer be moved by a hand: it gives the hand up the way `leave` says (hand.ts `handLeave`). */
  leave(leave: HandLeave): void;
  /** Hears the pointers of a canvas. Returns what stops it hearing them. */
  listen(canvas: HandCanvas): () => void;
}

export function startHandLoop(stage: HandStage): HandLoop {
  let hand: Hand = HAND_AT_REST;
  let clock: StepClock = CLOCK_AT_START;

  /** Takes what a pointer did to the hand, and says whether it did anything. A hand that stood still starts its clock from this moment. */
  const take = (next: Hand): boolean => {
    if (next === hand) return false;
    if (handSettled(hand)) clock = CLOCK_AT_START;
    hand = next;
    stage.invalidate();
    return true;
  };

  const frame = (nowMs: number): HandFrame => {
    if (handSettled(hand)) return { offsets: handNow(hand), again: false };
    const ran = runClock(clock, nowMs);
    hand = advanceHand(hand, ran.steps);
    clock = ran.clock;
    const again = !handSettled(hand);
    return { offsets: handNow(hand, again ? stepShare(clock.remainderS) : 0), again };
  };

  const move = (event: PointerEvent): void => {
    take(drag(hand, event.pointerId, event.clientX));
  };
  const up = (event: PointerEvent): void => {
    take(letGo(hand, event.pointerId));
  };

  const listen = (canvas: HandCanvas): (() => void) => {
    const down = (event: PointerEvent): void => {
      const box = canvas.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return;
      const under = (): Touched => stage.under(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
      const pointer = { pointerId: event.pointerId, primary: event.isPrimary, button: event.button, x: event.clientX, widthPx: box.width };
      // The finger that took the door keeps hold of it wherever it goes, off the canvas too.
      if (take(handDown(hand, stage.free(), pointer, under))) canvas.setPointerCapture(event.pointerId);
    };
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
  };

  return {
    frame,
    leave: (leave) => {
      take(handGone(hand, leave));
    },
    listen,
  };
}
