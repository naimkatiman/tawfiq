/**
 * The door of S24 while the lookup runs.
 *
 * A lock seats the leaves in a quarter of a second, and the answer may take the lookup's whole budget
 * (`LOOKUP_TIMEOUT_MS`). The wait has one real quantity, the share of that budget already spent, and the door shows
 * it: from where the lock held them the leaves go on closing by that share, through a third of the held angle and
 * no further, and stand still when the budget is gone, which is the moment the lookup gives up on the network and
 * answers from what the phone holds.
 *
 * It is the motion of a slow network. A lookup that answers in the time it usually takes has moved the leaves by
 * less than anyone sees, and that is right: there was no wait to show. Whatever answers, and whenever, starts from
 * where the leaves are, as any change of screen does. Nothing loops: the leaves move one way, once.
 */
import type { DoorState } from '../contract';
import { LEAF_DEG } from '../door/motion';
import { settleMsOf } from '../door/poses';
import { LOOKUP_TIMEOUT_MS } from '../food/lookup';

/**
 * The share of the held angle the whole budget closes. The rest is left for the answer: a stop and an ask still have
 * leaves to shut when they land, which is their first beat, and a question, whose door is held, has little to give
 * back. PROPOSAL.
 */
export const WAIT_CLOSES = 1 / 3;

/** How much of the lookup's budget is spent `sinceMs` after the lookup began, once the lock's own seat is done. */
function shareSpent(sinceMs: number, seatMs: number): number {
  const share = (sinceMs - seatMs) / (LOOKUP_TIMEOUT_MS - seatMs);
  // A time that is not a number has spent nothing.
  return Number.isNaN(share) ? 0 : Math.min(1, Math.max(0, share));
}

/**
 * The door to draw `sinceMs` after a lookup began, given the door S24 asks for. Through the seat of the lock it is
 * that door. After it the leaves stand at the held angle less `WAIT_CLOSES` of it for a budget wholly spent, as a
 * `closing` stance, which is the door's own word for a hinge that follows a real quantity. A door that is not held
 * is left alone.
 */
export function doorOfLookup(door: DoorState, sinceMs: number): DoorState {
  if (door.stance.pose !== 'held') return door;
  const spent = shareSpent(sinceMs, settleMsOf(door));
  if (spent === 0) return door;
  const leafDeg = LEAF_DEG.held * (1 - WAIT_CLOSES * spent);
  return { ...door, stance: { pose: 'closing', progress: 1 - leafDeg / LEAF_DEG.looking, hint: false } };
}
