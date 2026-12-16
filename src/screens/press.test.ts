/**
 * The pressed look (src/screens/press.ts), run on a clock the test moves by hand. A control here is
 * a name; `shown` is the set of names that carry the look.
 */
import { describe, expect, it } from 'vitest';
import { MOTION } from './motion';
import { SLIDE_SLOP_PX, createPresser, pressListeners, reachOf, withinReach, type PointerLike, type Presser } from './press';

const FRAME_MS = 1000 / 60;
const FINGER = 1;
const SECOND_FINGER = 2;

interface Bench {
  readonly presser: Presser<string>;
  readonly shown: Set<string>;
  /** The controls whose screen is on its way out. */
  readonly leaving: Set<string>;
  /** Every change of the look, in order, with the time it was made. */
  readonly log: string[];
  /** Moves the clock, running what falls due on the way. */
  wait(ms: number): void;
}

function bench(): Bench {
  let now = 0;
  const due: { at: number; run: () => void }[] = [];
  const shown = new Set<string>();
  const leaving = new Set<string>();
  const log: string[] = [];
  const presser = createPresser<string>(
    {
      mark: (target, pressed) => {
        if (pressed) shown.add(target);
        else shown.delete(target);
        log.push(`${Math.round(now)} ${target} ${pressed ? 'down' : 'up'}`);
      },
      leaving: (target) => leaving.has(target),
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
    leaving,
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

  it('stays on the control that sent its screen away, which leaves as it was pressed', () => {
    const b = bench();
    b.presser.down(FINGER, 'label', false);
    b.presser.up(FINGER);
    // The tap was the answer: the label's screen is leaving when the hold runs out.
    b.leaving.add('label');
    b.wait(1000);
    expect(b.shown.has('label')).toBe(true);
    expect(b.log).toEqual(['0 label down']);
  });

  it('lets go of the control a pointer held when that pointer goes down on another without having lifted', () => {
    const b = bench();
    b.presser.down(FINGER, 'toggle', false);
    b.wait(50);
    b.presser.down(FINGER, 'label', false);
    expect([...b.shown]).toEqual(['label']);
    b.presser.up(FINGER);
    b.wait(MOTION.pressHoldMs);
    expect([...b.shown]).toEqual([]);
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

/** A page of named controls, each 100 px wide and 50 tall, standing where `BOXES` says. An event's target is a control's name. */
const BOXES: Readonly<Record<string, { left: number; top: number; right: number; bottom: number }>> = {
  pill: { left: 0, top: 0, right: 100, bottom: 50 },
  tile: { left: 0, top: 100, right: 100, bottom: 150 },
};

function page(b: Bench) {
  return pressListeners(b.presser, {
    controlAt: (target) => (typeof target === 'string' && target in BOXES ? target : null),
    boxOf: (control) => BOXES[control] ?? { left: 0, top: 0, right: 0, bottom: 0 },
  });
}

const finger = (target: unknown, x: number, y: number, more: Partial<PointerLike> = {}): PointerLike => ({ pointerId: FINGER, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y, target, ...more });
const key = (name: string, target: unknown, repeat = false) => ({ key: name, repeat, target });

describe('the listeners of a screen', () => {
  it('are bound to every event a press is made of', () => {
    expect(Object.keys(page(bench())).toSorted()).toEqual(['focusout', 'keydown', 'keyup', 'pointercancel', 'pointerdown', 'pointerleave', 'pointermove', 'pointerup']);
  });

  it('show the look in the call the finger lands in, and keep it the hold after the lift', () => {
    const b = bench();
    const on = page(b);
    on.pointerdown(finger('pill', 50, 25));
    expect(b.shown.has('pill')).toBe(true);
    on.pointerup(finger('pill', 50, 25));
    b.wait(MOTION.pressHoldMs - 1);
    expect(b.shown.has('pill')).toBe(true);
    b.wait(1);
    expect(b.shown.has('pill')).toBe(false);
  });

  it('show nothing where there is no control, for a second finger, or for a button that is not the main one', () => {
    const b = bench();
    const on = page(b);
    on.pointerdown(finger('nothing here', 50, 25));
    on.pointerdown(finger('pill', 50, 25, { isPrimary: false }));
    on.pointerdown(finger('pill', 50, 25, { pointerType: 'mouse', button: 2 }));
    expect(b.log).toEqual([]);
  });

  it('drop the look when the finger travels past the control and its slop (L16)', () => {
    const b = bench();
    const on = page(b);
    on.pointerdown(finger('tile', 50, 125));
    on.pointermove(finger('tile', 50, 150 + SLIDE_SLOP_PX));
    expect(b.shown.has('tile')).toBe(true);
    on.pointermove(finger('tile', 50, 150 + SLIDE_SLOP_PX + 1));
    expect(b.shown.has('tile')).toBe(false);
  });

  it('drop the look at once when the browser takes the touch, or the pointer leaves the page', () => {
    for (const gone of ['pointercancel', 'pointerleave'] as const) {
      const b = bench();
      const on = page(b);
      on.pointerdown(finger('tile', 50, 125));
      on[gone](finger('tile', 50, 125));
      expect(b.shown.has('tile'), gone).toBe(false);
      // The reach went with the press: a later move of the same pointer brings nothing back.
      on.pointermove(finger('tile', 50, 125));
      expect(b.shown.has('tile'), gone).toBe(false);
    }
  });

  it('let a mouse that slides back on press again', () => {
    const b = bench();
    const on = page(b);
    on.pointerdown(finger('pill', 50, 25, { pointerType: 'mouse' }));
    on.pointermove(finger('pill', 300, 25, { pointerType: 'mouse' }));
    expect(b.shown.has('pill')).toBe(false);
    on.pointermove(finger('pill', 50, 25, { pointerType: 'mouse' }));
    expect(b.shown.has('pill')).toBe(true);
  });

  it('press a focused control with Enter or Space, once, and release it with the key', () => {
    for (const name of ['Enter', ' ']) {
      const b = bench();
      const on = page(b);
      on.keydown(key(name, 'pill'));
      on.keydown(key(name, 'pill', true));
      expect(b.shown.has('pill'), name).toBe(true);
      on.keyup(key(name, 'pill'));
      b.wait(MOTION.pressHoldMs);
      expect(b.log, name).toEqual(['0 pill down', `${MOTION.pressHoldMs} pill up`]);
    }
  });

  it('do not press with any other key', () => {
    const b = bench();
    const on = page(b);
    on.keydown(key('a', 'pill'));
    on.keydown(key('Tab', 'pill'));
    expect(b.log).toEqual([]);
  });

  it('drop a key press whose release the page will never hear, when the focus goes', () => {
    const b = bench();
    const on = page(b);
    on.keydown(key(' ', 'pill'));
    b.wait(300);
    // Another window took the keyboard: the key comes up there.
    on.focusout();
    expect(b.shown.has('pill')).toBe(false);
    b.wait(10_000);
    expect(b.log).toEqual(['0 pill down', '300 pill up']);
  });
});
