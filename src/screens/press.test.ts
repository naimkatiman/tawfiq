/**
 * The pressed look (src/screens/press.ts), run on a clock the test moves by hand. A control here is
 * a name; `shown` is the set of names that carry the look.
 */
import { describe, expect, it } from 'vitest';
import { MOTION } from './motion';
import { SLIDE_SLOP_PX, createPresser, reachOf, withinReach, type Presser } from './press';

const FRAME_MS = 1000 / 60;
const FINGER = 1;
const SECOND_FINGER = 2;

interface Bench {
  readonly presser: Presser<string>;
  readonly shown: Set<string>;
  /** Every change of the look, in order, with the time it was made. */
  readonly log: string[];
  /** Moves the clock, running what falls due on the way. */
  wait(ms: number): void;
}

function bench(): Bench {
  let now = 0;
  const due: { at: number; run: () => void }[] = [];
  const shown = new Set<string>();
  const log: string[] = [];
  const presser = createPresser<string>(
    {
      mark: (target, pressed) => {
        if (pressed) shown.add(target);
        else shown.delete(target);
        log.push(`${Math.round(now)} ${target} ${pressed ? 'down' : 'up'}`);
      },
      later: (run, ms) => {
        const entry = { at: now + ms, run };
        due.push(entry);
        return () => {
          const index = due.indexOf(entry);
          if (index !== -1) due.splice(index, 1);
        };
      },
    },
    MOTION.pressHoldMs,
  );
  return {
    presser,
    shown,
    log,
    wait(ms) {
      const until = now + ms;
      for (;;) {
        const next = due.filter((entry) => entry.at <= until).toSorted((a, b) => a.at - b.at)[0];
        if (next === undefined) break;
        due.splice(due.indexOf(next), 1);
        now = next.at;
        next.run();
      }
      now = until;
    },
  };
}

describe('the pressed look', () => {
  it('is on in the call that reports the touch, before any time has passed', () => {
    const b = bench();
    b.presser.down(FINGER, 'tile', false);
    expect(b.shown.has('tile')).toBe(true);
    expect(b.log).toEqual(['0 tile down']);
  });

  it('outlasts a tap of two frames by the hold, so the tap is seen', () => {
    const b = bench();
    b.presser.down(FINGER, 'tile', false);
    b.wait(2 * FRAME_MS);
    b.presser.up(FINGER);
    // The finger is gone and the look is still there.
    expect(b.shown.has('tile')).toBe(true);
    b.wait(MOTION.pressHoldMs - 1);
    expect(b.shown.has('tile')).toBe(true);
    b.wait(1);
    expect(b.shown.has('tile')).toBe(false);
    // From touch to release of the look: at least five frames, whatever the tap was.
    expect(2 * FRAME_MS + MOTION.pressHoldMs).toBeGreaterThanOrEqual(5 * FRAME_MS);
  });

  it('holds for as long as the finger does, and the same hold after', () => {
    const b = bench();
    b.presser.down(FINGER, 'pill', false);
    b.wait(300);
    expect(b.shown.has('pill')).toBe(true);
    b.presser.up(FINGER);
    b.wait(MOTION.pressHoldMs - 1);
    expect(b.shown.has('pill')).toBe(true);
    b.wait(1);
    expect(b.shown.has('pill')).toBe(false);
  });

  it('goes at once when the finger slides off, and does not come back with it (L16)', () => {
    const b = bench();
    b.presser.down(FINGER, 'tile', false);
    b.wait(100);
    b.presser.move(FINGER, false);
    expect(b.shown.has('tile')).toBe(false);
    b.presser.move(FINGER, true);
    expect(b.shown.has('tile')).toBe(false);
    b.presser.up(FINGER);
    b.wait(1000);
    expect(b.log).toEqual(['0 tile down', '100 tile up']);
  });

  it('comes back with a mouse that slides back on, whose release there the browser does commit', () => {
    const b = bench();
    b.presser.down(FINGER, 'tile', true);
    b.presser.move(FINGER, false);
    expect(b.shown.has('tile')).toBe(false);
    b.presser.move(FINGER, true);
    expect(b.shown.has('tile')).toBe(true);
  });

  it('goes at once when the browser takes the touch for a scroll', () => {
    const b = bench();
    b.presser.down(FINGER, 'row', false);
    b.wait(40);
    b.presser.cancel(FINGER);
    expect(b.shown.has('row')).toBe(false);
    b.wait(1000);
    expect(b.log).toEqual(['0 row down', '40 row up']);
  });

  it('is not cut short by the hold of the tap before it', () => {
    const b = bench();
    b.presser.down(FINGER, 'toggle', false);
    b.presser.up(FINGER);
    b.wait(MOTION.pressHoldMs / 2);
    b.presser.down(FINGER, 'toggle', false);
    // The first tap's hold would end here. The second press is still down.
    b.wait(MOTION.pressHoldMs);
    expect(b.shown.has('toggle')).toBe(true);
    b.presser.up(FINGER);
    b.wait(MOTION.pressHoldMs);
    expect(b.shown.has('toggle')).toBe(false);
  });

  it('stays while a second finger still holds the same control', () => {
    const b = bench();
    b.presser.down(FINGER, 'tile', false);
    b.presser.down(SECOND_FINGER, 'tile', false);
    b.presser.cancel(FINGER);
    expect(b.shown.has('tile')).toBe(true);
    b.presser.up(SECOND_FINGER);
    b.wait(MOTION.pressHoldMs);
    expect(b.shown.has('tile')).toBe(false);
  });

  it('keeps two controls apart', () => {
    const b = bench();
    b.presser.down(FINGER, 'hollow', false);
    b.presser.down(SECOND_FINGER, 'solid', false);
    b.presser.move(FINGER, false);
    expect([...b.shown]).toEqual(['solid']);
  });

  it('ignores a pointer it never saw go down', () => {
    const b = bench();
    b.presser.move(FINGER, false);
    b.presser.up(FINGER);
    b.presser.cancel(FINGER);
    b.wait(1000);
    expect(b.log).toEqual([]);
  });
});

describe('the reach of a press', () => {
  const box = { left: 100, top: 200, right: 188, bottom: 288 };

  it('is the control and the slop around it', () => {
    const reach = reachOf(box, 144, 244);
    expect(withinReach(reach, 100 - SLIDE_SLOP_PX, 244)).toBe(true);
    expect(withinReach(reach, 100 - SLIDE_SLOP_PX - 1, 244)).toBe(false);
    expect(withinReach(reach, 144, 288 + SLIDE_SLOP_PX)).toBe(true);
    expect(withinReach(reach, 144, 288 + SLIDE_SLOP_PX + 1)).toBe(false);
  });

  it('holds the point the finger landed on, when that lies outside the drawn box', () => {
    // A chip drawn 36 px tall takes a press 4 px over its edge: that press is on it.
    const reach = reachOf(box, 144, 196);
    expect(withinReach(reach, 144, 196)).toBe(true);
    expect(withinReach(reach, 144, 196 - SLIDE_SLOP_PX)).toBe(true);
    expect(withinReach(reach, 144, 196 - SLIDE_SLOP_PX - 1)).toBe(false);
  });
});
