/**
 * Round 16: the check a screen belongs to, for the door's plinth (Stage `mode`). The roundel of
 * that check stands raised and leads the other two by value. The door alone cannot tell a food
 * stop from a prayer stop, so the screen says which: every phase that belongs to one check names
 * it, and home names none.
 */
import { assertNever, type Check, type Phase } from '../contract';

export function modeOfPhase(phase: Phase): Check | null {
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
      return modeOfPhase(phase.under);
    default:
      return assertNever(phase);
  }
}
