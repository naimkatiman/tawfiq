/**
 * The door of S24 follows the lookup's budget (`doorOfLookup`). Held here: the lock's seat is left as it is, the
 * leaves then close by the share of the budget that is spent and by nothing else, a budget wholly spent has closed
 * a third of the held angle and no more, so that the answer has leaves left to shut, and no other part of the door
 * is touched.
 */
import { describe, expect, it } from 'vitest';
import type { DoorPose, DoorState } from '../contract';
import { LEAF_DEG } from '../door/motion';
import { settledPose } from '../door/plan';
import { settleMsOf } from '../door/poses';
import { LOOKUP_TIMEOUT_MS } from '../food/lookup';
import { RULESET } from '../ruleset/ruleset';
import { describeScreen } from '../screens/model';
import { stateForSlug } from '../shot/fixtures';
import { doorOfLookup, WAIT_CLOSES } from './lookupWait';

const lookup = (via: 'scan' | 'typed'): DoorState => {
  const state = stateForSlug('food-lookup');
  if (state.phase.at !== 'foodLookup') throw new Error('the food-lookup shot is a lookup');
  return describeScreen({ ...state, phase: { ...state.phase, via } }, 'en', RULESET).door;
};
const SCANNED = lookup('scan');
const TYPED = lookup('typed');
const leafAt = (door: DoorState, sinceMs: number): number => settledPose(doorOfLookup(door, sinceMs)).leafDeg;
const apartFromTheHinge = ({ leafDeg: _leafDeg, ...rest }: DoorPose): Omit<DoorPose, 'leafDeg'> => rest;

describe('the door while a lookup runs', () => {
  it('is the door of S24 through the seat of the lock', () => {
    const seatMs = settleMsOf(SCANNED);
    expect(seatMs).toBeGreaterThan(0);
    for (const sinceMs of [0, seatMs / 2, seatMs]) expect(doorOfLookup(SCANNED, sinceMs)).toBe(SCANNED);
    // A typed number arrives already held: there is no seat to wait for.
    expect(settleMsOf(TYPED)).toBe(0);
    expect(doorOfLookup(TYPED, 0)).toBe(TYPED);
  });

  it.each([
    ['a scan', SCANNED],
    ['a typed number', TYPED],
  ])('closes the leaves of %s by the share of the budget that is spent, through a third of the held angle', (_name, door) => {
    const seatMs = settleMsOf(door);
    const budget = LOOKUP_TIMEOUT_MS - seatMs;
    /** The held angle is 24 degrees: the whole budget closes 8 of them and leaves 16. */
    const closes = LEAF_DEG.held / 3;
    expect(LEAF_DEG.held * WAIT_CLOSES).toBeCloseTo(closes, 9);
    // It leaves from where the lock held the leaves, with no step.
    expect(leafAt(door, seatMs + 1)).toBeCloseTo(LEAF_DEG.held, 1);
    for (const share of [0.25, 0.5, 0.75]) expect(leafAt(door, seatMs + share * budget)).toBeCloseTo(LEAF_DEG.held - share * closes, 9);
    expect(leafAt(door, LOOKUP_TIMEOUT_MS)).toBeCloseTo(LEAF_DEG.held - closes, 9);
  });

  it('never closes the leaves an answer needs: more than half the held angle is left, far short of shut', () => {
    for (const door of [SCANNED, TYPED]) {
      for (const sinceMs of [LOOKUP_TIMEOUT_MS, 2 * LOOKUP_TIMEOUT_MS, Number.POSITIVE_INFINITY]) expect(leafAt(door, sinceMs)).toBeGreaterThan(LEAF_DEG.held / 2);
    }
  });

  it('moves one way and stands still once the budget is gone', () => {
    let before: number = LEAF_DEG.held;
    for (let sinceMs = 0; sinceMs <= LOOKUP_TIMEOUT_MS; sinceMs += 1000 / 30) {
      const leaf = leafAt(SCANNED, sinceMs);
      expect(leaf).toBeLessThanOrEqual(before);
      before = leaf;
    }
    for (const late of [LOOKUP_TIMEOUT_MS + 1, 2 * LOOKUP_TIMEOUT_MS, Number.POSITIVE_INFINITY]) expect(doorOfLookup(SCANNED, late)).toEqual(doorOfLookup(SCANNED, LOOKUP_TIMEOUT_MS));
  });

  it('moves the hinge and nothing else of the door', () => {
    for (const door of [SCANNED, TYPED]) {
      const closing = doorOfLookup(door, LOOKUP_TIMEOUT_MS / 2);
      expect(apartFromTheHinge(settledPose(closing))).toEqual(apartFromTheHinge(settledPose(door)));
      expect({ ...closing, stance: door.stance }).toEqual(door);
    }
  });

  it('leaves a door that is not held as it is, and a time that is no time', () => {
    const home = describeScreen(stateForSlug('home'), 'en', RULESET).door;
    expect(doorOfLookup(home, LOOKUP_TIMEOUT_MS / 2)).toBe(home);
    expect(doorOfLookup(SCANNED, Number.NaN)).toBe(SCANNED);
    expect(doorOfLookup(SCANNED, -5)).toBe(SCANNED);
  });
});
