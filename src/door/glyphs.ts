/**
 * The three glyphs inlaid in the roundels (spec section 4.1), as outlines in the plane of a
 * roundel face, centred on it. Each is cut 0.03 into the face and filled with Inlay. No
 * stroke is thinner than `ROUNDEL.inlay.minStroke`, which is 4 px on screen.
 */
import type { PlinthDoor } from '../contract';
import type { Vec2 } from './mesh';
import { rectOutline } from './shapes';

export const GLYPH = {
  /**
   * Food: five ribs of unequal width, a pack's bars without its digits. Their heights differ
   * by a hair, far less than a pixel: three corners in one exact line would leave a sliver
   * in the face where the triangles meet.
   */
  /*
   * Round 21, lead decision: one stroke weight across the three (r20 S01, S02, S09, S14: "crude flat glyphs").
   * The ribs closer to one weight, 0.035 to 0.045 from 0.035 to 0.06, still unequal, and a little further apart,
   * 0.026 from 0.022, so a land of the face stands between each pair inside the wider chamfer (dims
   * `ROUNDEL.inlay`); 0.19 tall, from 0.2, so the chamfered corners stay on the face inside its rim bevel.
   */
  ribs: { widths: [0.035, 0.04, 0.035, 0.045, 0.035], heights: [0.19, 0.193, 0.196, 0.1915, 0.1945], gap: 0.026 },
  /** Prayer: a stair of three steps, widest at the foot. */
  /* Round 21: risers 0.065, from 0.07, the three glyphs one height. */
  stair: { widths: [0.24, 0.16, 0.08], riser: 0.065 },
  /** Qibla: a wedge that points up the face, cut off at its tip so the tip is a stroke and not a point. */
  /* Round 21: 0.16 by 0.2, from 0.17 by 0.23, about the height of the stair and the ribs, so the three stand one size. */
  wedge: { base: 0.16, tip: 0.035, height: 0.2 },
  /** Daily: an eight-point geometric star cut into the ceramic face at the same visual weight. */
  star: { points: 8, outer: 0.105, inner: 0.068 },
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

function star(): readonly (readonly Vec2[])[] {
  const { points, outer, inner } = GLYPH.star;
  const total = points * 2;
  const ring: Vec2[] = [];
  for (let i = 0; i < total; i += 1) {
    const angle = (i * Math.PI) / points + Math.PI / 2;
    const radius = i % 2 === 0 ? outer : inner;
    ring.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
  return [ring];
}

/** The outlines to cut into a roundel face, one polygon per inlay. */
export function glyphOutlines(check: PlinthDoor): readonly (readonly Vec2[])[] {
  switch (check) {
    case 'food':
      return ribs();
    case 'prayer':
      return stair();
    case 'qibla':
      return wedge();
    case 'daily':
      return star();
    default:
      throw new RangeError(`No glyph for check ${String(check)}`);
  }
}
