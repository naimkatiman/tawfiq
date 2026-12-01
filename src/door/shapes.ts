/**
 * The flat outlines the door is cut from: pointed arches, the eight-point star, rounded
 * rectangles and the three roundel glyphs. Every outline is a closed polygon listed
 * counter-clockwise, without its first point repeated at the end.
 */
import type { Arch } from './dims';
import type { Vec2 } from './mesh';

const TAU = Math.PI * 2;

/** Twice the signed area: positive for a counter-clockwise polygon. */
export function signedArea(polygon: readonly Vec2[]): number {
  let twice = 0;
  polygon.forEach(([x, y], i) => {
    const [nx, ny] = polygon[(i + 1) % polygon.length] ?? [x, y];
    twice += x * ny - nx * y;
  });
  return twice / 2;
}

export const counterClockwise = (polygon: readonly Vec2[]): readonly Vec2[] =>
  signedArea(polygon) >= 0 ? polygon : [...polygon].reverse();

export const clockwise = (polygon: readonly Vec2[]): readonly Vec2[] =>
  signedArea(polygon) <= 0 ? polygon : [...polygon].reverse();

/** Points on a circle from one angle to another, both ends included. */
function arc(cx: number, cy: number, radius: number, from: number, to: number, segments: number): readonly Vec2[] {
  const points: Vec2[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const angle = from + ((to - from) * i) / segments;
    points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
  }
  return points;
}

/**
 * The curved head of a pointed arch from its right spring point, over the point, to its left
 * spring point. The right curve is centred left of the axis and the left curve right of it.
 */
export function archHead(arch: Arch, segments: number): readonly Vec2[] {
  const reach = Math.acos(arch.centre / arch.radius);
  const right = arc(-arch.centre, arch.spring, arch.radius, 0, reach, segments);
  const left = arc(arch.centre, arch.spring, arch.radius, Math.PI - reach, Math.PI, segments);
  // Both curves end on the point of the arch: keep it once.
  return [...right, ...left.slice(1)];
}

/** A whole pointed arch standing on `base`. */
export function archOutline(arch: Arch, segments: number, base = 0): readonly Vec2[] {
  return [[-arch.halfWidth, base], [arch.halfWidth, base], ...archHead(arch, segments)];
}

/** The band between two arches that share a base line: one order of the frame, open at the foot. */
export function archBand(outer: Arch, inner: Arch, outerSegments: number, innerSegments: number): readonly Vec2[] {
  const innerHead = [...archHead(inner, innerSegments)].reverse();
  return [
    [inner.halfWidth, 0],
    [outer.halfWidth, 0],
    ...archHead(outer, outerSegments),
    [-outer.halfWidth, 0],
    [-inner.halfWidth, 0],
    ...innerHead,
  ];
}

/**
 * The part of the left half of an arch between its jamb and a vertical, above a floor: one
 * leaf, or the upper panel of one. `right` is an x value between the jamb and the centre
 * line. The floor must lie below the spring line, so the left side is the straight jamb
 * edge and the curve runs from the vertical down to the spring point.
 */
export function halfArch(arch: Arch, right: number, floor: number, segments: number): readonly Vec2[] {
  const left = -arch.halfWidth;
  if (!(right > left && right <= 0)) {
    throw new RangeError(`halfArch needs its right edge between the jamb (${left}) and the centre line, got ${right}`);
  }
  if (floor >= arch.spring) {
    throw new RangeError(`halfArch needs its floor below the spring line (${arch.spring}), got ${floor}`);
  }
  const angleAt = (x: number): number => Math.acos(Math.min(1, Math.max(-1, (x - arch.centre) / arch.radius)));
  const curve = arc(arch.centre, arch.spring, arch.radius, angleAt(right), Math.PI, segments);
  return [[left, floor], [right, floor], ...curve];
}

/** A star with `points` tips, the first one pointing straight up. */
export function starOutline(cx: number, cy: number, outer: number, inner: number, points: number): readonly Vec2[] {
  const outline: Vec2[] = [];
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = Math.PI / 2 + (TAU * i) / (points * 2);
    outline.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
  }
  return outline;
}

export function circleOutline(cx: number, cy: number, radius: number, segments: number): readonly Vec2[] {
  return arc(cx, cy, radius, 0, TAU, segments).slice(0, segments);
}

export function rectOutline(left: number, bottom: number, right: number, top: number): readonly Vec2[] {
  return [
    [left, bottom],
    [right, bottom],
    [right, top],
    [left, top],
  ];
}

export interface Tab {
  /** Half its width, centred on x 0. */
  readonly half: number;
  /** How far it stands above the top edge. Negative cuts a square notch that deep instead. */
  readonly reach: number;
  /** Rounding of a tab's two outer corners. */
  readonly radius: number;
  readonly segments: number;
}

/**
 * A rounded rectangle with a tab standing on its top edge, or a notch cut down into it: a
 * tenon, or the mortise it fits. The rest of the outline is the same as `roundedRect`.
 */
export function tabbedRect(left: number, bottom: number, right: number, top: number, radius: number, segments: number, tab: Tab): readonly Vec2[] {
  if (!(tab.half > 0 && left < -tab.half && tab.half < right)) throw new RangeError('A tab must lie inside the top edge');
  const box = roundedRect(left, bottom, right, top, radius, segments);
  // The top edge runs right to left, from the end of the top-right corner to the start of the top-left one.
  const at = radius <= 0 ? 3 : 2 * (segments + 1);
  const crest = top + tab.reach;
  const rise: readonly Vec2[] =
    tab.reach > 0
      ? [
          [tab.half, top],
          ...arc(tab.half - tab.radius, crest - tab.radius, tab.radius, 0, Math.PI / 2, tab.segments),
          ...arc(-tab.half + tab.radius, crest - tab.radius, tab.radius, Math.PI / 2, Math.PI, tab.segments),
          [-tab.half, top],
        ]
      : [
          [tab.half, top],
          [tab.half, crest],
          [-tab.half, crest],
          [-tab.half, top],
        ];
  return [...box.slice(0, at), ...rise, ...box.slice(at)];
}

/** A rectangle with quarter-circle corners. A radius of zero gives the plain rectangle. */
export function roundedRect(left: number, bottom: number, right: number, top: number, radius: number, segments: number): readonly Vec2[] {
  if (radius <= 0) return rectOutline(left, bottom, right, top);
  const quarter = Math.PI / 2;
  return [
    ...arc(right - radius, bottom + radius, radius, -quarter, 0, segments),
    ...arc(right - radius, top - radius, radius, 0, quarter, segments),
    ...arc(left + radius, top - radius, radius, quarter, 2 * quarter, segments),
    ...arc(left + radius, bottom + radius, radius, 2 * quarter, 3 * quarter, segments),
  ];
}
