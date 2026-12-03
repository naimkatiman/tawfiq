/**
 * The three glyphs inlaid in the roundels (spec section 4.1), as outlines in the plane of a
 * roundel face, centred on it. Each is cut 0.03 into the face and filled with Inlay. No
 * stroke is thinner than `ROUNDEL.inlay.minStroke`, which is 4 px on screen.
 */
/*
 * Round 40, lead decision: one finished icon set (r37 to r39, 22 notes: "crude solid shapes, blunt pictograms with
 * uneven stroke weight", "the Qibla wedge does not read as a direction"). The three share one stroke (`GLYPH.stroke`,
 * the narrowest member of each), one corner (`GLYPH.corner`, every corner cut once, so the chamfer wraps it as a
 * rounded corner: geometry.stage.ts `GLYPH_CREASE_DEG`) and about one height, and each stands at its own optical centre,
 * not its box's (`GLYPH.*.lift`). Four bars of two widths with one gap, not five ribs; the stair kept; an arrowhead
 * with a notched tail, not the wedge. The arrowhead points up the face, the way the door is to turn, and carries no
 * letter and no half that marks a north.
 */
import type { Check } from '../contract';
import type { Vec2 } from './mesh';
import { counterClockwise } from './shapes';

const STROKE = 0.044;

export const GLYPH = {
  stroke: STROKE,
  /** How far along each edge a corner is cut: about 4 px at the 3x stills, a rounded corner at 54 px. */
  corner: 0.011,
  /**
   * Food: four bars, one wide among three of the stroke, a pack's bars without its digits. Their heights differ by a
   * hair, far less than a pixel: corners of two bars in one exact line would leave a sliver where the face is cut.
   */
  bars: { widths: [STROKE, STROKE, 0.08, STROKE], heights: [0.2, 0.2012, 0.2006, 0.2018], gap: 0.028 },
  /**
   * Prayer: a stair of three steps, widest at the foot; its weight sits low and left, so it stands up and right of
   * centre. The middle tread is longer by a hair: even treads put the three nosings in one exact line, and the cut
   * of the face would lay an edge through the middle one.
   */
  stair: { widths: [0.216, 0.1452, 0.072], riser: 0.066, lift: [0.012, 0.01] as const },
  /**
   * Qibla: an arrowhead pointing up the face, its tail notched so it reads as a heading and not a roof. A point
   * reads smaller than a block of its height, so it stands a little taller than the other two; its weight sits low,
   * so it stands a little above centre. Its arms are about the stair's riser: G18 holds the inlay of a stepped-back
   * roundel at 3:1, and a slender head (0.13 wide, notch 0.056) measured 2.36:1 on S05; this one 3.33:1.
   */
  arrow: { width: 0.2, height: 0.236, notch: 0.044, lift: 0.01 },
} as const;

/**
 * Each corner of a polygon cut once, `cut` along both its edges, so a convex corner and a
 * concave one alike read as rounded under the chamfer. The cut never takes more than a third
 * of an edge.
 */
function cutCorners(polygon: readonly Vec2[], cut: number): readonly Vec2[] {
  return polygon.flatMap((point, i): Vec2[] => {
    const before = polygon[(i + polygon.length - 1) % polygon.length] ?? point;
    const after = polygon[(i + 1) % polygon.length] ?? point;
    const toward = (other: Vec2): Vec2 => {
      const length = Math.hypot(other[0] - point[0], other[1] - point[1]);
      const step = Math.min(cut, length / 3) / length;
      return [point[0] + (other[0] - point[0]) * step, point[1] + (other[1] - point[1]) * step];
    };
    return [toward(before), toward(after)];
  });
}

function bars(): readonly (readonly Vec2[])[] {
  const { widths, heights, gap } = GLYPH.bars;
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1);
  let left = -total / 2;
  return widths.map((width, i) => {
    const half = (heights[i] ?? 0) / 2;
    const bar: Vec2[] = [
      [left, -half],
      [left + width, -half],
      [left + width, half],
      [left, half],
    ];
    left += width + gap;
    return cutCorners(bar, GLYPH.corner);
  });
}

function stair(): readonly (readonly Vec2[])[] {
  const { widths, riser, lift } = GLYPH.stair;
  const left = -(widths[0] ?? 0) / 2 + lift[0];
  const bottom = -(riser * widths.length) / 2 + lift[1];
  // Up the stepped right side, tread by tread, then straight down the left.
  const right = widths.flatMap((width, i): Vec2[] => [
    [left + width, bottom + riser * i],
    [left + width, bottom + riser * (i + 1)],
  ]);
  return [cutCorners([[left, bottom], ...right, [left, bottom + riser * widths.length]], GLYPH.corner)];
}

function arrow(): readonly (readonly Vec2[])[] {
  const { width, height, notch, lift } = GLYPH.arrow;
  const top = height / 2 + lift;
  const foot = -height / 2 + lift;
  const outline: Vec2[] = [
    [0, top],
    [-width / 2, foot],
    [0, foot + notch],
    [width / 2, foot],
  ];
  return [cutCorners(counterClockwise(outline), GLYPH.corner)];
}

/** The outlines to cut into a roundel face, one polygon per inlay. */
export function glyphOutlines(check: Check): readonly (readonly Vec2[])[] {
  switch (check) {
    case 'food':
      return bars();
    case 'prayer':
      return stair();
    case 'qibla':
      return arrow();
    default:
      throw new RangeError(`No glyph for check ${String(check)}`);
  }
}
