/**
 * The door of S24 while the lookup runs.
 *
 * A lock seats the leaves in a quarter of a second, and the answer may take the lookup's whole budget
 * (`LOOKUP_TIMEOUT_MS`). For the rest of that time the door stood still under "Looking it up". It now shows the one
 * real quantity the wait has, the share of that budget already spent: the leaves go on closing from where the lock
 * held them, by that share, and are shut when the budget is gone, which is the moment the lookup gives up on the
 * network and answers from what the phone holds.
 *
 * Whatever answers, and whenever, starts from where the leaves are, as any change of screen does. Nothing loops: the
 * leaves move one way, once, and stand still when the budget ends. `LiveApp` does not run it under reduced motion,
 * where every change of the door is a cross-dissolve and a door that changed thirty times a second would flicker.
 */
import type { DoorState } from '../contract';
import { LEAF_DEG } from '../door/motion';
import { settleMsOf } from '../door/poses';
import { LOOKUP_TIMEOUT_MS } from '../food/lookup';

/** How much of the lookup's budget is spent `sinceMs` after the lookup began, once the lock's own seat is done. */
function shareSpent(sinceMs: number, seatMs: number): number {
  const share = (sinceMs - seatMs) / (LOOKUP_TIMEOUT_MS - seatMs);
  // A time that is not a number has spent nothing.
  return Number.isNaN(share) ? 0 : Math.min(1, Math.max(0, share));
}

/**
 * The door to draw `sinceMs` after a lookup began, given the door S24 asks for. Through the seat of the lock it is
 * that door. After it the leaves stand at the held angle less the share of the budget that is spent, as a `closing`
 * stance, which is the door's own word for a hinge that follows a real quantity. A door that is not held is left alone.
 */
export function doorOfLookup(door: DoorState, sinceMs: number): DoorState {
  if (door.stance.pose !== 'held') return door;
  const spent = shareSpent(sinceMs, settleMsOf(door));
  if (spent === 0) return door;
  const leafDeg = LEAF_DEG.held * (1 - spent);
  return { ...door, stance: { pose: 'closing', progress: 1 - leafDeg / LEAF_DEG.looking, hint: false } };
}
