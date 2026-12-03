/**
 * The outlines and the two solid builders under the geometry: the arch arithmetic the spec
 * states as computed (section 4.1), the clearances it claims for the star field, the stroke
 * of the glyphs, and what the builders refuse.
 */
import { describe, expect, it } from 'vitest';
import { DOORWAY, FRAME, LEAF, REVEAL, ROUNDEL, archApex, archHeightAt, offsetArch } from './dims';
import { extrude } from './extrude';
import { GLYPH, glyphOutlines } from './glyphs';
import { discProfile, pinProfile, revolve } from './revolve';
import { archBand, archOutline, circleOutline, halfArch, rectOutline, roundedRect, signedArea, starOutline } from './shapes';

describe('arches', () => {
  it('gives the apexes the spec computed: 3.2 for the frame, 2.5 for the doorway, 2.604 for its 0.10 offset', () => {
    expect(archApex(FRAME.arch)).toBeCloseTo(3.2, 3);
    expect(archApex(DOORWAY)).toBeCloseTo(2.5, 3);
    expect(archApex(offsetArch(DOORWAY, REVEAL))).toBeCloseTo(2.604, 3);
    expect(offsetArch(DOORWAY, REVEAL).radius).toBeCloseTo(1.0946, 6);
  });

  it('stands at its spring line at the jamb and at its apex on the centre line', () => {
    expect(archHeightAt(DOORWAY, 0.7)).toBeCloseTo(1.55, 3);
    expect(archHeightAt(DOORWAY, -0.7)).toBeCloseTo(1.55, 3);
    expect(archHeightAt(DOORWAY, 0)).toBeCloseTo(2.5, 3);
    expect(archHeightAt(DOORWAY, 5)).toBe(1.55);
  });

  it('lists every outline counter-clockwise, without repeating its first point', () => {
    const outlines = [
      archOutline(DOORWAY, 12),
      archBand(FRAME.arch, offsetArch(DOORWAY, REVEAL), 12, 12),
      halfArch(offsetArch(DOORWAY, -0.01), -0.01, 0.01, 10),
      starOutline(0, 0, 0.11, 0.063, 8),
      circleOutline(0, 0, 0.2, 16),
      rectOutline(0, 0, 1, 2),
      roundedRect(0, 0, 1, 2, 0.1, 3),
    ];
    for (const outline of outlines) {
      expect(signedArea(outline)).toBeGreaterThan(0);
      expect(outline[0]).not.toEqual(outline.at(-1));
    }
    expect(signedArea(rectOutline(0, 0, 1, 2))).toBeCloseTo(2, 12);
    expect(circleOutline(0, 0, 0.2, 16).length).toBe(16);
    expect(roundedRect(0, 0, 1, 2, 0, 3)).toEqual(rectOutline(0, 0, 1, 2));
  });

  it('refuses a half arch whose edge or floor lies outside it', () => {
    expect(() => halfArch(DOORWAY, 0.2, 0, 8)).toThrow(RangeError);
    expect(() => halfArch(DOORWAY, -0.9, 0, 8)).toThrow(RangeError);
    expect(() => halfArch(DOORWAY, -0.1, 1.6, 8)).toThrow(RangeError);
  });
});

describe('the star field (section 4.1)', () => {
  const stars = LEAF.star.columns.flatMap((column) =>
    LEAF.star.rows.map((row) => starOutline(-column, row, LEAF.star.outer, LEAF.star.inner, LEAF.star.points)),
  );

  it('is 2 columns by 5 rows of 8-point stars, 16 corners each', () => {
    expect(stars.length).toBe(10);
    for (const star of stars) expect(star.length).toBe(16);
  });

  it('leaves a ligament of 0.08 between neighbours in a column and between the two columns', () => {
    const [near, far] = LEAF.star.columns;
    expect(far - near - 2 * LEAF.star.outer).toBeCloseTo(0.08, 9);
    const gaps = LEAF.star.rows.slice(1).map((row, i) => row - (LEAF.star.rows[i] ?? 0) - 2 * LEAF.star.outer);
    // Rows 0.30 apart leave 0.08. The wider gap is the lock rail.
    expect(gaps.filter((gap) => Math.abs(gap - 0.08) < 1e-9).length).toBe(3);
    expect(Math.max(...gaps)).toBeCloseTo(LEAF.lockRail.to - LEAF.lockRail.from, 9);
  });

  it('keeps the nearest star point about 0.065 from the arch edge of the leaf, and inside its border rail', () => {
    const leafArch = offsetArch(DOORWAY, -LEAF.inset);
    const fromArch = (x: number, y: number): number => leafArch.radius - Math.hypot(x - leafArch.centre, y - leafArch.spring);
    const upper = stars.flat().filter(([, y]) => y > leafArch.spring);
    const nearest = Math.min(...upper.map(([x, y]) => fromArch(x, y)));
    expect(nearest).toBeGreaterThan(0.055);
    expect(nearest).toBeLessThan(0.075);
    expect(nearest).toBeGreaterThan(LEAF.border.width);
  });

  it('reaches the lock rail exactly, which is why the raised step of the rail stops short of it', () => {
    const tips = stars.flat().map(([, y]) => y);
    expect(tips.some((y) => Math.abs(y - LEAF.lockRail.from) < 1e-9)).toBe(true);
    expect(tips.some((y) => Math.abs(y - LEAF.lockRail.to) < 1e-9)).toBe(true);
    expect(LEAF.lockRail.stepInset).toBeGreaterThan(LEAF.star.bevel);
  });
});

describe('roundel glyphs (section 4.1)', () => {
  const span = (points: readonly (readonly [number, number])[], axis: 0 | 1): number =>
    Math.max(...points.map((point) => point[axis])) - Math.min(...points.map((point) => point[axis]));

  // Round 40: four bars of two widths with one gap, the stair kept, an arrowhead in place of the wedge.
  it('cuts four bars of two widths for food, a three-step stair for prayer and one arrowhead for qibla', () => {
    const bars = glyphOutlines('food');
    expect(bars.length).toBe(4);
    expect(new Set(bars.map((bar) => span(bar, 0).toFixed(3))).size).toBe(2);
    const lefts = bars.map((bar) => Math.min(...bar.map(([x]) => x)));
    const rights = bars.map((bar) => Math.max(...bar.map(([x]) => x)));
    const gaps = lefts.slice(1).map((left, i) => left - (rights[i] ?? 0));
    for (const gap of gaps) expect(gap).toBeCloseTo(GLYPH.bars.gap, 9);
    expect(glyphOutlines('prayer').length).toBe(1);
    // A stair of three steps has three treads and three risers on its stepped side: eight corners, each cut once.
    expect(glyphOutlines('prayer')[0]?.length).toBe(16);
    const arrow = glyphOutlines('qibla');
    expect(arrow.length).toBe(1);
    // Four corners, each cut once: the tip, two barbs and the notch of the tail.
    expect(arrow[0]?.length).toBe(8);
  });

  it('points the arrowhead up the face, and keeps it whole either side of its axis', () => {
    const arrow = glyphOutlines('qibla')[0] ?? [];
    const top = Math.max(...arrow.map(([, y]) => y));
    const atTop = arrow.filter(([, y]) => y > top - GLYPH.corner);
    // The tip is a cut point on the axis, narrower than the stroke; the foot is the widest part.
    for (const [x] of atTop) expect(Math.abs(x)).toBeLessThan(GLYPH.stroke / 2);
    expect(span(arrow, 0)).toBeGreaterThan(GLYPH.arrow.width - GLYPH.corner * 2);
    expect(span(arrow, 0)).toBeLessThanOrEqual(GLYPH.arrow.width);
    for (const [x, y] of arrow) expect(arrow.some(([mx, my]) => Math.abs(mx + x) < 1e-12 && Math.abs(my - y) < 1e-12)).toBe(true);
  });

  it('cuts every glyph in one stroke and one corner', () => {
    for (const bar of glyphOutlines('food')) expect(span(bar, 0)).toBeGreaterThanOrEqual(GLYPH.stroke - 1e-12);
    expect(GLYPH.stroke).toBeGreaterThanOrEqual(ROUNDEL.inlay.minStroke);
    const stair = glyphOutlines('prayer')[0] ?? [];
    const treads = [...new Set(stair.map(([x]) => x.toFixed(6)))].map(Number).sort((a, b) => a - b);
    // The risers stand a tread apart, every tread at least the stroke; the corner cuts sit a corner inside them.
    const risers = treads.filter((x, i) => i === 0 || x - (treads[i - 1] ?? 0) > GLYPH.corner * 2);
    risers.slice(1).forEach((x, i) => expect(x - (risers[i] ?? 0)).toBeGreaterThanOrEqual(GLYPH.stroke));
    expect(GLYPH.stair.riser).toBeGreaterThanOrEqual(GLYPH.stroke);
    // The arms of the arrowhead: the notch stands about a stroke inside the outer edges.
    const { width, height, notch } = GLYPH.arrow;
    const arm = ((height - notch) * (width / 2)) / Math.hypot(width / 2, height);
    expect(arm).toBeGreaterThanOrEqual(GLYPH.stroke * 0.9);
    // No sliver edge: the shortest, across the cut of the arrowhead's tip, is still over half a corner.
    for (const check of ['food', 'prayer', 'qibla'] as const) {
      for (const outline of glyphOutlines(check)) {
        outline.forEach(([x, y], i) => {
          const [nx, ny] = outline[(i + 1) % outline.length] ?? [x, y];
          expect(Math.hypot(nx - x, ny - y)).toBeGreaterThan(GLYPH.corner / 2);
        });
      }
    }
  });

  it('stands the bars and the stair one height, and the arrowhead over them by no more than a point overshoots', () => {
    const [bars, stair, arrow] = (['food', 'prayer', 'qibla'] as const).map((check) => span(glyphOutlines(check).flat(), 1));
    expect(Math.abs((bars ?? 0) - (stair ?? 0))).toBeLessThan(0.006);
    expect(arrow).toBeGreaterThanOrEqual(Math.max(bars ?? 0, stair ?? 0));
    expect(arrow).toBeLessThan(Math.max(bars ?? 0, stair ?? 0) * 1.12);
  });

  it('fits every glyph on the face of its roundel, inside the bevel', () => {
    for (const check of ['food', 'prayer', 'qibla'] as const) {
      for (const [x, y] of glyphOutlines(check).flat()) expect(Math.hypot(x, y)).toBeLessThan(ROUNDEL.radius - ROUNDEL.bevel - 0.01);
    }
  });

  it('refuses a check it has no glyph for', () => {
    expect(() => glyphOutlines('wudu' as never)).toThrow(RangeError);
  });
});

describe('what the builders refuse', () => {
  const square = rectOutline(0, 0, 1, 1);

  it('extrudes nothing thinner than its bevels, and no outline of fewer than three distinct corners', () => {
    expect(() => extrude({ outline: square, back: 0, front: 0.01, frontEdge: { bevel: 0.02, segments: 2 }, uvTile: 1 })).toThrow(RangeError);
    expect(() => extrude({ outline: square.slice(0, 2), back: 0, front: 1, uvTile: 1 })).toThrow(RangeError);
    expect(() => extrude({ outline: [[0, 0], [0, 0], [1, 1]], back: 0, front: 1, uvTile: 1 })).toThrow(RangeError);
  });

  it('accepts an outline wound either way and still faces outward', () => {
    const forward = extrude({ outline: square, back: 0, front: 1, uvTile: 1 });
    const backward = extrude({ outline: [...square].reverse(), back: 0, front: 1, uvTile: 1 });
    expect(backward.indices.length).toBe(forward.indices.length);
    // A unit cube: six faces, two triangles each.
    expect(forward.indices.length / 3).toBe(12);
  });

  it('revolves nothing with fewer than two profile points, fewer than three segments or a point with no normal', () => {
    const pin = pinProfile(0.1, 0.5, 0.01);
    expect(() => revolve(pin.slice(0, 1), { segments: 8, uvTile: 1 })).toThrow(RangeError);
    expect(() => revolve(pin, { segments: 2, uvTile: 1 })).toThrow(RangeError);
    expect(() => revolve([{ r: 0, z: 0, nr: 0, nz: 0 }, { r: 1, z: 0, nr: 0, nz: 1 }], { segments: 8, uvTile: 1 })).toThrow(RangeError);
  });

  it('makes no pin or disc too small for its own edges', () => {
    expect(() => pinProfile(0.01, 0.5, 0.02)).toThrow(RangeError);
    expect(() => pinProfile(0.1, 0.03, 0.02)).toThrow(RangeError);
    expect(() => discProfile({ radius: 0.1, thickness: 0.06, fillet: 0.02, filletSegments: 2, dome: 0, domeSegments: 1, hole: { radius: 0.08, fillet: 0.01 } })).toThrow(RangeError);
  });
});
