/**
 * The three glyphs inlaid in the roundels (spec section 4.1), as outlines in the plane of a
 * roundel face, centred on it. Each is cut 0.03 into the face and filled with Inlay. No
 * stroke is thinner than `ROUNDEL.inlay.minStroke`, which is 4 px on screen.
 */
import type { Check } from '../contract';
import type { Vec2 } from './mesh';
import { rectOutline } from './shapes';

export const GLYPH = {
  /**
   * Food: five ribs of unequal width, a pack's bars without its digits. Their heights differ
   * by a hair, far less than a pixel: three corners in one exact line would leave a sliver
   * in the face where the triangles meet.
   */
  ribs: { widths: [0.035, 0.05, 0.035, 0.06, 0.035], heights: [0.2, 0.203, 0.206, 0.2015, 0.2045], gap: 0.022 },
  /** Prayer: a stair of three steps, widest at the foot. */
  stair: { widths: [0.24, 0.16, 0.08], riser: 0.07 },
  /** Qibla: a wedge that points up the face, cut off at its tip so the tip is a stroke and not a point. */
  wedge: { base: 0.17, tip: 0.035, height: 0.23 },
} as const;

function ribs(): readonly (readonly Vec2[])[] {
  const { widths, heights, gap } = GLYPH.ribs;
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1);
  let left = -total / 2;
  return widths.map((width, i) => {
    const height = heights[i] ?? 0;
    const rib = rectOutline(left, -height / 2, left + width, height / 2);
    left += width + gap;
    return rib;
  });
}

function stair(): readonly (readonly Vec2[])[] {
  const { widths, riser } = GLYPH.stair;
  const left = -(widths[0] ?? 0) / 2;
  const bottom = -(riser * widths.length) / 2;
  // Up the stepped right side, tread by tread, then straight down the left.
  const right = widths.flatMap((width, i): Vec2[] => [
    [left + width, bottom + riser * i],
    [left + width, bottom + riser * (i + 1)],
  ]);
  return [[[left, bottom], ...right, [left, bottom + riser * widths.length]]];
}

function wedge(): readonly (readonly Vec2[])[] {
  const { base, tip, height } = GLYPH.wedge;
  return [
    [
      [-base / 2, -height / 2],
      [base / 2, -height / 2],
      [tip / 2, height / 2],
      [-tip / 2, height / 2],
    ],
  ];
}

/** The outlines to cut into a roundel face, one polygon per inlay. */
export function glyphOutlines(check: Check): readonly (readonly Vec2[])[] {
  switch (check) {
    case 'food':
      return ribs();
    case 'prayer':
      return stair();
    case 'qibla':
      return wedge();
    default:
      throw new RangeError(`No glyph for check ${String(check)}`);
  }
}
