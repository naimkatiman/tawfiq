/**
 * Round 16: the check a screen belongs to, for the door's plinth (Stage `mode`). The roundel of
 * that check stands raised and leads the other two by value. The door alone cannot tell a food
 * stop from a prayer stop, so the screen says which: every phase that belongs to one check names
 * it, and home names none.
 *
 * Round 26: and whether a question is open. A question holds the door as a lookup does, so only
 * the screen knows; while one is open the token stands proud of its seat (door poses.ts).
 */
import { assertNever, type Check, type Phase } from '../contract';
import type { StageMode } from '../door/Stage';

export function checkOfPhase(phase: Phase): Check | null {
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
    default:
      return assertNever(phase);
  }
}

/**
 * What a screen tells the door: its check, whether it asks a question (a source view over one does not), and, cook
 * round 34, whether it is home, where the picture stands higher (a source view opened from home is not: it has its own
 * framing).
 */
export const modeOfPhase = (phase: Phase): StageMode => ({ check: checkOfPhase(phase), asking: phase.at === 'question', home: phase.at === 'home' });
