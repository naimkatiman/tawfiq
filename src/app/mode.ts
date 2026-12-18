/**
 * Round 16: the check a screen belongs to, for the door's plinth (Stage `mode`). The roundel of
 * that check stands raised and leads the other two by value. The door alone cannot tell a food
 * stop from a prayer stop, so the screen says which: every phase that belongs to one check names
 * it, and home names none.
 *
 * Round 26: and whether a question is open. A question holds the door as a lookup does, so only
 * the screen knows; while one is open the token stands proud of its seat (door poses.ts).
 */
import { assertNever, type Phase, type PlinthDoor } from '../contract';
import type { StageMode } from '../door/Stage';

export function checkOfPhase(phase: Phase): PlinthDoor | null {
  switch (phase.at) {
    case 'home':
      return null;
    case 'consent':
    case 'waiting':
    case 'denied':
      return phase.opening.check;
    case 'foodLook':
    case 'foodType':
    case 'foodLookup':
      return 'food';
    case 'prayerStart':
    case 'prayerLoading':
    case 'prayerFraming':
    case 'prayerWatch':
      return 'prayer';
    case 'qiblaFind':
      return 'qibla';
    case 'question':
    case 'verdict':
    case 'sealed':
      return phase.doubt.check;
    case 'handover':
      return phase.check;
    case 'source':
      return checkOfPhase(phase.under);
    case 'companion':
      return 'daily';
    default:
      return assertNever(phase);
  }
}

/** What a screen tells the door: its check, and whether it asks a question (a source view over one does not). */
export const modeOfPhase = (phase: Phase): StageMode => ({ check: checkOfPhase(phase), asking: phase.at === 'question' });
