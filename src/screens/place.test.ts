/**
 * Where the DOM puts things. The numbers are the spec's own (section 5), typed here from the
 * spec and checked against what `place.ts` hands the stylesheet.
 */
import { describe, expect, it } from 'vitest';
import { at, centredAt, doorwayPoints, doorwayWindow, reach, rootVars, scrimVars } from './place';

describe('rootVars', () => {
  const vars = rootVars();

  it('gives the stylesheet the reference frame and its assumed insets', () => {
    expect(vars['--fw']).toBe(390);
    expect(vars['--fh']).toBe(844);
    expect(vars['--ft']).toBe(47);
    expect(vars['--fb']).toBe(34);
    expect(vars['--gutter']).toBe(24);
  });

  it('gives it the type scale of section 3.2', () => {
    const scale: readonly (readonly [string, number, number, number])[] = [
      ['key', 34, 38, 800], ['sealed', 30, 36, 800], ['question', 22, 28, 700], ['line', 20, 26, 600],
      ['lead', 17, 22, 500], ['body', 15, 20, 500], ['small', 13, 18, 600], ['arabic', 26, 44, 600],
    ];
    for (const [name, size, line, weight] of scale) {
      expect([vars[`--${name}-size`], vars[`--${name}-line`], vars[`--${name}-weight`]], name).toEqual([size, line, weight]);
    }
    expect(vars['--lead-strong']).toBe(600);
    expect(vars['--body-strong']).toBe(600);
  });

  it('builds the top panel with the eased stops that keep it from reading as a bar', () => {
    const panel = String(vars['--panel-top']);
    expect(panel.startsWith('linear-gradient(to bottom, rgb(var(--ink-rgb) / 0.8) 0, ')).toBe(true);
    for (const [opacity, y] of [[0.8, 192], [0.62, 208], [0.35, 228], [0.12, 252], [0, 272]] as const) {
      expect(panel, `${opacity} at ${y}`).toContain(`rgb(var(--ink-rgb) / ${opacity}) calc(var(--oy) + ${y} * var(--u))`);
    }
    const dock = String(vars['--panel-dock']);
    expect(dock).toContain('rgb(var(--ink-rgb) / 0) calc(var(--oy) + 660 * var(--u))');
    expect(dock).toContain('rgb(var(--ink-rgb) / 0.92) calc(var(--oy) + 704 * var(--u))');
  });

  it('places the stage canvas and the backdrop falloff', () => {
    expect([vars['--stage-t'], vars['--stage-h']]).toEqual([180, 524]);
    expect([vars['--glow-x'], vars['--glow-y'], vars['--glow-r'], vars['--glow-r-proceed']]).toEqual([195, 420, 300, 420]);
    expect([vars['--grain-tile'], vars['--grain-opacity']]).toEqual([64, 0.04]);
  });

  it('holds only numbers and strings a style attribute can carry', () => {
    for (const [name, value] of Object.entries(vars)) {
      expect(name.startsWith('--'), name).toBe(true);
      expect(typeof value === 'number' ? Number.isFinite(value) : value.length > 0, name).toBe(true);
    }
  });
});

describe('at and centredAt', () => {
  it('turn a span into a top and a height, and keep the gutter width unless told otherwise', () => {
    expect(at({ top: 96, bottom: 134 })).toEqual({ '--t': 96, '--h': 38 });
    expect(at({ top: 749, bottom: 793, left: 270, right: 366 })).toEqual({ '--t': 749, '--h': 44, '--l': 270, '--w': 96 });
  });

  it('leave the column width alone unless both edges are given', () => {
    expect(at({ top: 753, bottom: 789, left: 24 })).toEqual({ '--t': 753, '--h': 36 });
    expect(at({ top: 753, bottom: 789, right: 366 })).toEqual({ '--t': 753, '--h': 36 });
  });

  it('centre a box of a given width on an x', () => {
    expect(centredAt(92, 96, { top: 672, bottom: 690 })).toEqual({ '--t': 672, '--h': 18, '--l': 44, '--w': 96 });
  });
});

describe('reach', () => {
  it('extends a control drawn shorter than its target, evenly above and below', () => {
    // Section 5: a chip 36 px high and a link one 20 px line high, each with a 44 px hit height.
    expect(reach(44, { top: 753, bottom: 789 })).toEqual({ '--reach': 4 });
    expect(reach(44, { top: 774, bottom: 794 })).toEqual({ '--reach': 12 });
    expect(reach(44, { top: 766, bottom: 798 })).toEqual({ '--reach': 6 });
  });

  it('never shrinks a control that is already tall enough', () => {
    expect(reach(44, { top: 700, bottom: 752 })).toEqual({ '--reach': 0 });
  });
});

describe('scrimVars', () => {
  it('hands the stylesheet the Ink of section 4.3 for each state', () => {
    expect(scrimVars('looking')).toEqual({ '--scrim-out': 0.45, '--scrim-in': 0, '--scrim-blur': '0px' });
    expect(scrimVars('held')).toEqual({ '--scrim-out': 0.62, '--scrim-in': 0, '--scrim-blur': '0px' });
    expect(scrimVars('proceed')).toEqual({ '--scrim-out': 0.5, '--scrim-in': 0, '--scrim-blur': '14px' });
    expect(scrimVars('stop')).toEqual({ '--scrim-out': 0.8, '--scrim-in': 0.8, '--scrim-blur': '0px' });
    expect(scrimVars('framing')).toEqual({ '--scrim-out': 0.6, '--scrim-in': 0.6, '--scrim-blur': '0px' });
  });
});

describe('the doorway window of the scrim', () => {
  const points = doorwayPoints();

  it('stands on the doorway box of section 5 and rises to one point on the axis', () => {
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    expect(Math.min(...xs)).toBe(116);
    expect(Math.max(...xs)).toBe(274);
    expect(Math.max(...ys)).toBe(572);
    expect(Math.min(...ys)).toBeCloseTo(288, 6);
    const apex = points.filter((point) => Math.abs(point.y - 288) < 1e-6);
    expect(apex).toHaveLength(1);
    expect(apex[0]?.x).toBeCloseTo(195, 6);
  });

  it('is straight up to the spring line and symmetric about the axis', () => {
    // The spring line of the doorway is at y 400 by the same projection (stage.ts, derived).
    for (const point of points.filter((candidate) => candidate.y >= 400)) expect([116, 274]).toContain(point.x);
    for (const point of points) {
      expect(points.some((other) => Math.abs(other.x - (390 - point.x)) < 1e-6 && Math.abs(other.y - point.y) < 1e-6)).toBe(true);
    }
  });

  it('is a pointed arch: each haunch bulges outside the straight line from jamb to apex', () => {
    const right = points.filter((point) => point.x > 195 && point.y < 400 && point.y > 288);
    expect(right.length).toBeGreaterThanOrEqual(6);
    for (const point of right) {
      const chordX = 195 + ((274 - 195) * (point.y - 288)) / (400 - 288);
      expect(point.x).toBeGreaterThan(chordX);
      expect(point.x).toBeLessThanOrEqual(274);
    }
  });

  it('is written as a clip path in frame units, cut out of the whole screen', () => {
    const path = doorwayWindow();
    expect(path.startsWith('polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ')).toBe(true);
    expect(path).toContain('calc(var(--ox) + 116 * var(--u)) calc(var(--oy) + 572 * var(--u))');
    expect(path).toContain('calc(var(--ox) + 274 * var(--u)) calc(var(--oy) + 572 * var(--u))');
  });
});
