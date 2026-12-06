/**
 * Cook round 58 (stop): each bar's own cast on the frame and the leaves, and the dropped bars' relief.
 * The shader math is ported here line for line (fire.ts `boltCastOf`) so the shape is checked without a GPU.
 * Cook round 64: the leaf cast is each bar's band (fire.ts `boltBandOf`), and the port is the band's. Round 60's leaf
 * cast (`ROUND_60`) stays only as the control the round 64 checks are held against.
 */
import { describe, expect, it } from 'vitest';
import { Matrix4, Object3D, ShaderLib, Vector3 } from 'three';
import { POSES } from '../contract/samples.poses';
import { BOLT, LEAF } from './dims';
import { patchFragment } from './fire';
import { HELD, REST, STOP, traceFrames, travel } from './fixture';
import { BAR_CAST_BAND, GLAZE, STOP_CAST_SHADE } from './look';
import { applyBoltCast, applyFinish, boltCastOf, createMaterials } from './materials';
import { starOutline } from './shapes';

const mid = { tier: 'mid', pressed: null } as const;
const DEG = Math.PI / 180;

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** fire.ts `boltCastAt` (cook round 60): run along the bar and distance across it, the shift turned with the bar from 90 degrees. */
function castAt(p: readonly [number, number], side: -1 | 1, angle: number, shift: readonly [number, number]): readonly [number, number] {
  const along = [-side * Math.sin(angle), Math.cos(angle)] as const;
  const q = [p[0] - side * BOLT.hinge.x, p[1] - BOLT.hinge.y] as const;
  return [q[0] * along[0] + q[1] * along[1] + side * shift[0], Math.abs(q[0] * along[1] - q[1] * along[0] + side * shift[1])];
}

/**
 * The outline of fire.ts `boltBandOf` at (run along the bar from its hinge, distance across its middle line), `half`
 * either side of that line: the band's, or for round 60's leaf cast (`ROUND_60`) the bar's own.
 */
function leafBox(run: number, across: number, soft: number, half: number = BAR_CAST_BAND.half): number {
  return smoothstep(-soft, soft, run) * (1 - smoothstep(BOLT.length - soft, BOLT.length + soft, run)) * (1 - smoothstep(half - soft, half + soft, across));
}

/** The outline of fire.ts `boltFrameCastOf` (cook round 59): ending inside the bar's own rounded outer end. */
function frameBox(run: number, across: number): number {
  const { soft } = STOP_CAST_SHADE.frame;
  const half = BOLT.width / 2;
  const round = BOLT.cornerRadius;
  const corner = Math.min(round, Math.max(0, across - (half - round)));
  const end = round - Math.sqrt(round * round - corner * corner);
  return smoothstep(end, end + 2 * soft, run) * (1 - smoothstep(BOLT.length - soft, BOLT.length + soft, run)) * (1 - smoothstep(half - soft, half + soft, across));
}

/** fire.ts `boltBandOf`, in door space: side -1 the left bar, 1 the right. */
function castOf(p: readonly [number, number], side: -1 | 1, angle: number, shift: readonly [number, number], soft: number, half: number = BAR_CAST_BAND.half): number {
  const [run, across] = castAt(p, side, angle, shift);
  return leafBox(run, across, soft, half);
}

/** fire.ts `boltFrameCastOf` (cook round 59): straight down, ending inside the bar's own rounded outer end. */
function frameCastOf(p: readonly [number, number], side: -1 | 1, angle: number, grow = 1): number {
  const { aside, drop } = STOP_CAST_SHADE.frame;
  const [run, across] = castAt(p, side, angle, [aside * grow, drop * grow]);
  return frameBox(run, across);
}

/** fire.ts `boltBandGrownOf` (grown as cook round 60's cast): the part of the settled cast the outline moved `grow` of its shift also covers. */
const grownCastOf = (p: readonly [number, number], side: -1 | 1, angle: number, grow: number): number => {
  const { aside, drop, soft } = STOP_CAST_SHADE.leaf;
  return Math.min(castOf(p, side, angle, [aside, drop], soft), castOf(p, side, angle, [aside * grow, drop * grow], soft));
};

/** fire.ts `boltFrameCastGrownOf` (cook round 60). */
const grownFrameCastOf = (p: readonly [number, number], side: -1 | 1, angle: number, grow: number): number =>
  Math.min(frameCastOf(p, side, angle), frameCastOf(p, side, angle, grow));

const frameCast = (p: readonly [number, number], deg = 90): number => Math.min(1, frameCastOf(p, -1, deg * DEG) + frameCastOf(p, 1, deg * DEG));

const leafCast = (p: readonly [number, number], deg = 90): number => {
  const { aside, drop, soft } = STOP_CAST_SHADE.leaf;
  return Math.min(1, castOf(p, -1, deg * DEG, [aside, drop], soft) + castOf(p, 1, deg * DEG, [aside, drop], soft));
};

/** Cook round 60: door points over the leaves and the frame, every 0.02. */
const POINTS: (readonly [number, number])[] = [];
for (let x = -1.1; x <= 1.1; x += 0.02) for (let y = 0.3; y <= 1.9; y += 0.02) POINTS.push([x, y]);

/**
 * Cook round 60: how far under its lower edge, through its middle, a bar's leaf cast reads (at least a tenth): the band's
 * height, measured across the bar's own line, so it turns with the bar.
 */
const reachOf = (side: -1 | 1, angle: number, grow: number): number => {
  const along = [-side * Math.sin(angle), Math.cos(angle)] as const;
  // The settled underside, turned with the bar: (0, -1) under a level bar, for both bars.
  const down = [-side * along[1], side * along[0]] as const;
  const half = BOLT.width / 2;
  const middle = [side * BOLT.hinge.x + along[0] * BOLT.length * 0.5, BOLT.hinge.y + along[1] * BOLT.length * 0.5] as const;
  let reach = 0;
  for (let d = half; d <= half + 0.6; d += 0.002) {
    if (grownCastOf([middle[0] + down[0] * d, middle[1] + down[1] * d], side, angle, grow) * grow >= 0.1) reach = d - half;
  }
  return reach;
};

/*
 * The reference the port is held to, built without its algebra. A bar's pose is an Object3D on its hinge turned as
 * assembly.ts turns it (`rotation.z`: minus the drop on the left, plus on the right). The settled cast is an upright box
 * in door space, `aside` right of and `drop` under a bar seated level at 90 degrees. A point is carried from the bar's
 * pose at a frame into its settled pose by the two world transforms, and the settled box read there.
 */
const barPose = (side: -1 | 1, deg: number): Matrix4 => {
  const bar = new Object3D();
  bar.position.set(side * BOLT.hinge.x, BOLT.hinge.y, 0);
  bar.rotation.z = side * deg * DEG;
  bar.updateMatrixWorld(true);
  return bar.matrixWorld.clone();
};

/** The settled cast of one bar, `kind` on the leaves or the frame, carried into the bar's pose at `deg`. */
const referenceOf = (side: -1 | 1, deg: number, kind: 'leaf' | 'frame'): ((p: readonly [number, number]) => number) => {
  const toSettled = barPose(side, 90).multiply(barPose(side, deg).invert());
  const { aside, drop, soft } = STOP_CAST_SHADE[kind];
  const at = new Vector3();
  return (p) => {
    at.set(p[0], p[1], 0).applyMatrix4(toSettled);
    // Seated level, the bar runs from its hinge toward the centre line: rightward on the left, leftward on the right.
    const run = -side * (at.x - (side * BOLT.hinge.x + aside));
    const across = Math.abs(at.y - (BOLT.hinge.y - drop));
    return kind === 'leaf' ? leafBox(run, across, soft) : frameBox(run, across);
  };
};

/** How far straight down the door (door space -y, the same for every pose) from `from` a cast reads at least a tenth. */
const reachDown = (cast: (p: readonly [number, number]) => number, from: Vector3): number => {
  let reach = 0;
  for (let d = 0; d <= 1.2; d += 0.002) if (cast([from.x, from.y - d]) >= 0.1) reach = d;
  return reach;
};

/** The drop and the unbolt, one 60 Hz frame (two simulation steps) at a time: each bar's side, drop in degrees and grow. */
const TRAVELS = [
  ['the drop', HELD, STOP],
  ['the unbolt', STOP, REST],
] as const;
const barsOf = (from: typeof HELD, to: typeof HELD): (readonly (readonly [-1 | 1, number, number])[])[] =>
  traceFrames(travel(from, to))
    .filter((_frame, i) => i % 2 === 0)
    .map((frame) => [
      [-1, frame.trailDeg, boltCastOf(frame.trailDeg)],
      [1, frame.pose.boltDeg, boltCastOf(frame.pose.boltDeg)],
    ]);

describe('the bars cast (cook round 58)', () => {
  it('patches the cast into the shared fire program', () => {
    const fragment = patchFragment(ShaderLib.physical.fragmentShader);
    expect(fragment).toContain('float boltFrameCastOf(');
    expect(fragment).toContain('diffuseColor.rgb *= 1.0 - max( 0.0, boltFrameCast );');
    expect(fragment).toContain('( 1.0 - boltFrameCast )');
    // Cook round 60: the casts turn with their bars and grow out from under them.
    expect(fragment).toContain('vec2 boltCastAt(');
    // Cook round 64: the leaf cast is each bar's band, the left bar's and the right's, each by its own angle and growth.
    expect(fragment).toContain('boltBandGrownOf( vFirePos.xy, -1.0, uBoltCast.x, castShift, castSoft, uBoltLeafBand.x, uBoltCast.z ) * uBoltCast.z');
    expect(fragment).toContain('boltBandGrownOf( vFirePos.xy, 1.0, uBoltCast.y, castShift, castSoft, uBoltLeafBand.x, uBoltCast.w ) * uBoltCast.w');
    expect(fragment).toContain('float boltBandOf(');
    expect(fragment).toContain('boltFrameCastGrownOf( vFirePos.xy, 1.0, uBoltCast.y, uBoltCastShift.xy, uBoltCastSoft.x, uBoltCast.w ) * uBoltCast.w');
  });

  it('comes in with the drop from nothing upright to whole by the ramp, and goes the same way as the bars lift', () => {
    expect(boltCastOf(0)).toBe(0);
    expect(boltCastOf(-9)).toBe(0);
    expect(boltCastOf(STOP_CAST_SHADE.ramp.toDeg)).toBe(1);
    expect(boltCastOf(121)).toBe(1);
    let last = 0;
    for (let deg = 0; deg <= 90; deg += 1) {
      const now = boltCastOf(deg);
      expect(now).toBeGreaterThanOrEqual(last);
      // Never more than a twentieth of the cast in one degree, so no strip frame pops it in.
      expect(now - last).toBeLessThan(0.05);
      last = now;
    }
  });

  it('leaves every part as it was while the bars stand upright: rest, proceed and ask are untouched', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.rest, mid);
    applyBoltCast(materials, 0, 0);
    for (const part of [materials.door, materials.leaves, materials.stars, materials.bolts, materials.token]) {
      expect([part.uniforms.uBoltCast.value.z, part.uniforms.uBoltCast.value.w]).toEqual([0, 0]);
      expect([part.uniforms.uBoltForm.value.x, part.uniforms.uBoltForm.value.y]).toEqual([0, 0]);
    }
  });

  it('casts on the frame, the leaves and the stars on a stop, never on the bars, and gives only the bars their relief', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.stop, mid);
    applyBoltCast(materials, 90, 80);
    for (const part of [materials.door, materials.leaves, materials.stars]) {
      const cast = part.uniforms.uBoltCast.value;
      expect(cast.x).toBeCloseTo(80 * DEG, 9);
      expect(cast.y).toBeCloseTo(90 * DEG, 9);
      expect(cast.z).toBe(1);
      expect(cast.w).toBe(1);
      expect(part.uniforms.uBoltForm.value.x).toBe(0);
    }
    expect([materials.bolts.uniforms.uBoltCast.value.z, materials.bolts.uniforms.uBoltCast.value.w]).toEqual([0, 0]);
    expect(materials.bolts.uniforms.uBoltForm.value.x).toBeCloseTo(STOP_CAST_SHADE.form.lift, 9);
    expect(materials.bolts.uniforms.uBoltForm.value.y).toBeCloseTo(STOP_CAST_SHADE.form.under, 9);
    const { frame, leaf } = STOP_CAST_SHADE;
    expect(materials.door.uniforms.uBoltCastShift.value.toArray()).toEqual([frame.aside, frame.drop, leaf.aside, leaf.drop]);
    expect(materials.door.uniforms.uBoltBar.value.toArray()).toEqual([BOLT.hinge.x, BOLT.hinge.y, BOLT.length, BOLT.width / 2]);
  });

  it('casts at full strength on a stop on every tier, and not at all with the bars upright (G18)', () => {
    const materials = createMaterials();
    const { frame, leaf } = STOP_CAST_SHADE;
    for (const tier of ['high', 'mid', 'low'] as const) {
      applyFinish(materials, POSES.stop, { tier, pressed: null });
      applyBoltCast(materials, POSES.stop.boltDeg, POSES.stop.boltDeg);
      for (const part of [materials.door, materials.leaves, materials.stars]) {
        expect([part.uniforms.uBoltCast.value.z, part.uniforms.uBoltCast.value.w]).toEqual([1, 1]);
        expect(part.uniforms.uBoltCastSoft.value.toArray()).toEqual([frame.soft, leaf.soft, frame.strength, leaf.strength]);
      }
      applyFinish(materials, POSES.held, { tier, pressed: null });
      applyBoltCast(materials, POSES.held.boltDeg, POSES.held.boltDeg);
      for (const part of [materials.door, materials.leaves, materials.stars]) {
        expect([part.uniforms.uBoltCast.value.z, part.uniforms.uBoltCast.value.w]).toEqual([0, 0]);
      }
    }
  });

  it('falls down and right of the bars on the leaves, away from the key on the upper left, and further than on the frame', () => {
    const { frame, leaf } = STOP_CAST_SHADE;
    expect(leaf.drop).toBeGreaterThan(frame.drop);
    expect(leaf.aside).toBeGreaterThan(frame.aside);
    expect(frame.drop).toBeGreaterThan(0);
    // The key stands up and to the left at about (-0.57, 0.82): the shadow runs the other way, steeper than wide.
    expect(leaf.aside / leaf.drop).toBeGreaterThan(0.5);
    expect(leaf.aside / leaf.drop).toBeLessThan(0.8);
    const under = BOLT.hinge.y - BOLT.width / 2;
    // Whole across the leaves just under the bar, and gone past its lower edge and the soft edge round it.
    expect(leafCast([-0.3, under - 0.1])).toBeCloseTo(1, 6);
    expect(leafCast([0.4, under - 0.1])).toBeCloseTo(1, 6);
    expect(leafCast([-0.3, BOLT.hinge.y - leaf.drop - BAR_CAST_BAND.half - leaf.soft - 0.001])).toBe(0);
    // Above the cast's top edge (the band's, moved down with the bar's middle line) there is none.
    expect(leafCast([-0.3, BOLT.hinge.y - leaf.drop + BAR_CAST_BAND.half + leaf.soft + 0.001])).toBe(0);
  });

  it('falls straight down on the frame and ends where each bar ends, the same at the left and the right end (cook round 59)', () => {
    const { frame } = STOP_CAST_SHADE;
    expect(frame.aside).toBe(0);
    const under = BOLT.hinge.y - BOLT.width / 2 - frame.drop / 2;
    // Whole on the frame under the bar, a feather in from its end.
    expect(frameCast([BOLT.hinge.x - 2 * frame.soft - 0.001, under])).toBeCloseTo(1, 6);
    expect(frameCast([-(BOLT.hinge.x - 2 * frame.soft - 0.001), under])).toBeCloseTo(1, 6);
    // Nothing on the jamb beside either end of the bars, at any height of the cast.
    for (let y = under - 0.2; y <= under + 0.2; y += 0.01) {
      for (const x of [BOLT.hinge.x, BOLT.hinge.x + 0.02, BOLT.hinge.x + 0.1]) {
        expect(frameCast([x, y])).toBeLessThan(1e-9);
        expect(frameCast([-x, y])).toBeLessThan(1e-9);
      }
    }
    // Mirror-identical about the centre line.
    for (let x = 0.5; x <= 0.9; x += 0.01) {
      for (let y = under - 0.15; y <= under + 0.15; y += 0.01) expect(frameCast([x, y])).toBeCloseTo(frameCast([-x, y]), 12);
    }
    // Its outer corners are rounded as the bar's: at the cast's bottom edge it starts a corner radius in.
    const bottom = BOLT.hinge.y - BOLT.width / 2 - frame.drop + 0.001;
    expect(frameCastOf([BOLT.hinge.x - BOLT.cornerRadius * 0.5, bottom], 1, 90 * DEG)).toBe(0);
    expect(frameCastOf([BOLT.hinge.x - BOLT.cornerRadius * 0.5, under], 1, 90 * DEG)).toBeGreaterThan(0);
  });

  it('meets itself on the centre line with no light seam where the two bars meet', () => {
    const y = BOLT.hinge.y - BOLT.width / 2 - 0.1;
    for (const x of [-0.05, -0.02, 0, 0.02, 0.05].map((v) => v + STOP_CAST_SHADE.leaf.aside)) {
      expect(leafCast([x, y])).toBeCloseTo(1, 6);
    }
  });

  it.each([
    ['arriving', HELD, STOP],
    ['leaving', STOP, REST],
  ] as const)('grows and goes with the bars over at least four 60 Hz frames, never popping in or out in one, %s the stop', (_name, from, to) => {
    const frames = traceFrames(travel(from, to));
    // Two simulation steps make one 60 Hz frame.
    const casts = frames.filter((_frame, i) => i % 2 === 0).map((frame) => [boltCastOf(frame.pose.boltDeg), boltCastOf(frame.trailDeg)] as const);
    for (const bar of [0, 1] as const) {
      const series = casts.map((cast) => cast[bar]);
      const between = series.filter((cast) => cast > 0 && cast < 1).length;
      expect(between).toBeGreaterThanOrEqual(4);
      series.forEach((cast, i) => {
        if (i > 0) expect(Math.abs(cast - (series[i - 1] ?? 0))).toBeLessThan(0.45);
      });
    }
    const last = frames.at(-1);
    expect(last === undefined ? NaN : boltCastOf(last.pose.boltDeg)).toBe(to === STOP ? 1 : 0);
  });

  it('turns with a bar on its hinge as it drops: at 45 degrees the cast lies along the diagonal, not level', () => {
    const { aside, drop, soft } = STOP_CAST_SHADE.leaf;
    // Cook round 60: the settled shift (along the bar and under it) turns with the bar: under the left bar at 45 degrees
    // lies down and right of it, across its line.
    const run = 0.4 + aside;
    const mid45 = [-BOLT.hinge.x + run * Math.SQRT1_2 + drop * Math.SQRT1_2, BOLT.hinge.y + run * Math.SQRT1_2 - drop * Math.SQRT1_2] as const;
    expect(castOf(mid45, -1, 45 * DEG, [aside, drop], soft)).toBeCloseTo(1, 6);
    // The same point is clear of a level bar's cast.
    expect(castOf(mid45, -1, 90 * DEG, [aside, drop], soft)).toBe(0);
  });

  // Cook round 60: r74 strip-food-stop frame 9 (c2, "blacks out a band of the door in mid-swing, reading as a hole"). The
  // round 59 cast kept one right-and-down shift at every angle, so under a steep or dipped bar it lay up to 0.35 from
  // the bar against 0.30 once settled and slid past its end. Each check below holds the port against `referenceOf`, the
  // settled cast carried into the bar's pose at that frame by world transforms, and fails on the round 59 shape.
  it.each(TRAVELS)('lays each cast no darker than the settled cast carried into its bar\'s pose, frame by frame through %s', (_name, from, to) => {
    let whole = 0;
    for (const bars of barsOf(from, to)) {
      for (const [side, deg, grow] of bars) {
        const leafReference = referenceOf(side, deg, 'leaf');
        const frameReference = referenceOf(side, deg, 'frame');
        let over = 0;
        let apart = 0;
        for (const p of POINTS) {
          const leaf = grownCastOf(p, side, deg * DEG, grow) * grow;
          const frame = grownFrameCastOf(p, side, deg * DEG, grow) * grow;
          over = Math.max(over, leaf - leafReference(p), frame - frameReference(p));
          apart = Math.max(apart, Math.abs(leaf - leafReference(p)), Math.abs(frame - frameReference(p)));
        }
        expect(over, `bar ${side} at ${deg.toFixed(2)} degrees`).toBeLessThanOrEqual(1e-12);
        // Once whole, the cast is the settled one in its bar's pose, so the check above is not met by a missing cast.
        if (grow === 1) {
          expect(apart, `bar ${side} at ${deg.toFixed(2)} degrees`).toBeLessThan(1e-9);
          whole += 1;
        }
      }
    }
    expect(whole).toBeGreaterThan(0);
  });

  it.each(TRAVELS)('never reaches further straight down the door than the settled cast in its bar\'s pose, frame by frame through %s', (_name, from, to) => {
    let deepest = 0;
    for (const bars of barsOf(from, to)) {
      for (const [side, deg, grow] of bars) {
        const leafReference = referenceOf(side, deg, 'leaf');
        const frameReference = referenceOf(side, deg, 'frame');
        // From a quarter, the middle and three quarters along the bar, as its pose places them.
        for (const share of [0.25, 0.5, 0.75]) {
          const start = new Vector3(0, BOLT.length * share, 0).applyMatrix4(barPose(side, deg));
          const leaf = reachDown((p) => grownCastOf(p, side, deg * DEG, grow) * grow, start);
          const frame = reachDown((p) => grownFrameCastOf(p, side, deg * DEG, grow) * grow, start);
          const where = `bar ${side} at ${deg.toFixed(2)} degrees, ${share} along`;
          expect(leaf, where).toBeLessThanOrEqual(reachDown(leafReference, start));
          expect(frame, where).toBeLessThanOrEqual(reachDown(frameReference, start));
          deepest = Math.max(deepest, leaf);
        }
      }
    }
    // Settled, the band under a bar reaches past its half width and the drop.
    expect(deepest).toBeGreaterThan(BOLT.width / 2 + STOP_CAST_SHADE.leaf.drop);
  });

  it.each(TRAVELS)('grows out from under each bar to the settled reach as it drops, and draws back to nothing as it lifts: %s', (_name, from, to) => {
    const settledReach = reachOf(-1, 90 * DEG, 1);
    expect(settledReach).toBeGreaterThan(0.25);
    const frames = barsOf(from, to);
    for (const bar of [0, 1] as const) {
      const reaches = frames.map((bars) => {
        const [side, deg, grow] = bars[bar] ?? [-1, 0, 0];
        return reachOf(side, deg * DEG, grow);
      });
      reaches.forEach((reach, i) => {
        const last = reaches[i - 1] ?? reach;
        if (to === STOP) expect(reach).toBeGreaterThanOrEqual(last - 1e-9);
        else expect(reach).toBeLessThanOrEqual(last + 1e-9);
      });
      expect(reaches.at(-1)).toBeCloseTo(to === STOP ? settledReach : 0, 9);
    }
  });

  it('ports the grown cast as the shader takes it: the lesser of the settled outline and the one moved `grow` of its shift', () => {
    const fragment = patchFragment(ShaderLib.physical.fragmentShader);
    expect(fragment).toContain('vec2 along = vec2( -side * sin( angle ), cos( angle ) );');
    expect(fragment).toContain('return vec2( dot( q, along ) + side * shift.x, abs( dot( q, vec2( along.y, -along.x ) ) + side * shift.y ) );');
    expect(fragment).toContain('return min( boltFrameCastOf( p, side, angle, shift, soft ), boltFrameCastOf( p, side, angle, shift * grow, soft ) );');
    // Cook round 64: the band grows the same way.
    expect(fragment).toContain('return min( boltBandOf( p, side, angle, shift, soft, bandHalf ), boltBandOf( p, side, angle, shift * grow, soft, bandHalf ) );');
  });
});

/** The control: round 60's leaf cast, live before round 64, the bar's own outline moved 0.18 right and 0.27 down, soft over 0.045. */
const ROUND_60 = { aside: 0.18, drop: 0.27, soft: 0.045, half: BOLT.width / 2, strength: 0.92 } as const;

interface LeafCast {
  readonly aside: number;
  readonly drop: number;
  readonly soft: number;
  readonly half: number;
}

/** Both bars' seated leaf cast of a shape, in door space. */
const seatedOf =
  (cast: LeafCast) =>
  (p: readonly [number, number]): number =>
    Math.min(1, castOf(p, -1, 90 * DEG, [cast.aside, cast.drop], cast.soft, cast.half) + castOf(p, 1, 90 * DEG, [cast.aside, cast.drop], cast.soft, cast.half));

/** A star inlay in door space (fire coordinates; the right leaf's are the left's mirrored): its centre, outline and the outline halved. */
const starPoints = (x: number, y: number): (readonly [number, number])[] => {
  const { outer, inner, points } = LEAF.star;
  return [[x, y], ...starOutline(x, y, outer, inner, points), ...starOutline(x, y, outer / 2, inner / 2, points)];
};

/** Every star of a row, both leaves. */
const rowOf = (y: number): (readonly [number, number])[][] => LEAF.star.columns.flatMap((column) => [starPoints(-column, y), starPoints(column, y)]);

/** The stars a cast lays an edge across: part of the star lies in it and part does not. */
const starsCut = (cast: (p: readonly [number, number]) => number, row: number): number =>
  rowOf(row).filter((star) => {
    const values = star.map((p) => cast(p));
    return Math.max(...values) - Math.min(...values) > 0.02;
  }).length;

/** fire.ts `boltInlay`: how far a part with this strongest albedo channel counts as a light inlay. */
const inlayOf = (channel: number): number => smoothstep(BAR_CAST_BAND.light.from, BAR_CAST_BAND.light.to, channel);

const strongest = (color: { readonly r: number; readonly g: number; readonly b: number }): number => Math.max(color.r, color.g, color.b);

/** Scanning down at `x` from `from` to `to`: where the cast first falls under 0.9 and under 0.1. */
function edgeDown(cast: (p: readonly [number, number]) => number, x: number, from: number, to: number): { readonly high: number; readonly low: number } {
  let high = Number.NaN;
  let low = Number.NaN;
  for (let y = from; y >= to; y -= 0.0005) {
    const value = cast([x, y]);
    if (Number.isNaN(high) && value < 0.9) high = y;
    if (Number.isNaN(low) && value < 0.1) low = y;
  }
  return { high, low };
}

/*
 * Cook round 64 (stop): round 60's leaf cast ended soft across the first row of stars under the
 * bars, so each was near black at its top and lit at its lower tips (r100 S05, S07, S08: "half-faded duplicates", "dark
 * smudges"). The checks on the row, the edge and the lift fail with round 60's shape (`ROUND_60`) and pass on the band;
 * the others hold that the band keeps round 60's place and darkness under the bar, and that a star keeps light in it
 * where the slate does not.
 */
describe('the bars cast carried evenly over the first row of stars under them (cook round 64)', () => {
  const band = seatedOf({ ...STOP_CAST_SHADE.leaf, half: BAR_CAST_BAND.half });
  const round60 = seatedOf(ROUND_60);
  // The first row of stars under the bars and the row under it.
  const first = Math.max(...LEAF.star.rows.filter((row) => row + LEAF.star.outer < BOLT.hinge.y - BOLT.width / 2));
  const second = Math.max(...LEAF.star.rows.filter((row) => row < first));

  it('lays every star of the first row whole in the cast, seated, and leaves the row below clear: no edge across a star', () => {
    for (const star of rowOf(first)) for (const p of star) expect(band(p), `(${p.join(', ')})`).toBeGreaterThanOrEqual(1 - 1e-9);
    for (const star of rowOf(second)) for (const p of star) expect(band(p), `(${p.join(', ')})`).toBeLessThanOrEqual(1e-9);
    expect(starsCut(band, first) + starsCut(band, second)).toBe(0);
    // Control: round 60's soft edge crossed every star of the first row, so the check above can fail.
    expect(starsCut(round60, first)).toBe(2 * LEAF.star.columns.length);
  });

  it('keeps its place under the bar: its top edge where round 60 had it, and right under the bar at least as dark', () => {
    const { aside, drop, strength } = STOP_CAST_SHADE.leaf;
    expect(drop - BAR_CAST_BAND.half).toBeCloseTo(ROUND_60.drop - ROUND_60.half, 12);
    expect(aside).toBe(ROUND_60.aside);
    expect(strength).toBe(ROUND_60.strength);
    // From the shared top edge (round 60's cast half there) down to the first row's top tips, along the bars wherever
    // round 60's cast was whole along them: from its left end, a soft width in (x -0.595), to the right leaf's edge. Its
    // softer left end reached further than the crisper band does: at x -0.68, -0.66 and -0.65 round 60's cast was 0.009,
    // 0.19 and 0.34 of its whole where the band is 0, 0 and 0.07, so on the strip x -0.685 to -0.64, under the left bar's
    // hinge end, the band is lighter, by up to 0.28 of the cast (at x -0.65), and this scan skips that strip. Above the
    // top edge the leaf lies behind the bar in the standard view (the bar's lower edge projects to about 0.97).
    let reached = 0;
    for (let x = -BOLT.hinge.x + ROUND_60.aside + ROUND_60.soft; x <= 0.78; x += 0.01) {
      for (let y = BOLT.hinge.y - ROUND_60.drop + ROUND_60.half; y >= first + LEAF.star.outer; y -= 0.002) {
        expect(strength * band([x, y]), `(${x.toFixed(2)}, ${y.toFixed(3)})`).toBeGreaterThanOrEqual(ROUND_60.strength * round60([x, y]) - 1e-9);
        if (round60([x, y]) > 0.5) reached += 1;
      }
    }
    expect(reached).toBeGreaterThan(100);
  });

  it('ends crisp in the gap between the first row and the next, its fall from 0.9 to 0.1 a third of round 60\'s', () => {
    // Down a column of slate between the stars of each leaf, every 0.0005.
    for (const x of [-0.35, 0.35]) {
      const edge = edgeDown(band, x, first + LEAF.star.outer, second);
      const old = edgeDown(round60, x, first + LEAF.star.outer, second);
      expect(edge.high - edge.low).toBeLessThanOrEqual((old.high - old.low) / 3 + 0.001);
      expect(edge.high).toBeLessThan(first - LEAF.star.outer);
      expect(edge.low).toBeGreaterThan(second + LEAF.star.outer);
      // Control: round 60's fell inside the first row, so the checks above can fail.
      expect(old.high).toBeGreaterThan(first - LEAF.star.outer);
    }
  });

  it('takes a light inlay by its albedo, a star at rest, firing, fired or sealed, and lays the cast whole on the slate', () => {
    // Over the most and least the glaze ramp, its lean and the mottle make of an albedo.
    const darkest = GLAZE.ramp.foot * (1 - GLAZE.ramp.across) * (1 - GLAZE.mottle);
    const lightest = GLAZE.ramp.crown * (1 + GLAZE.ramp.across) * (1 + GLAZE.mottle);
    const materials = createMaterials();
    expect(inlayOf(strongest(materials.leaves.material.color) * lightest)).toBe(0);
    expect(inlayOf(strongest(materials.stars.material.color) * darkest)).toBe(1);
    for (const fire of [0.25, 0.5, 0.75, 1]) {
      applyFinish(materials, { ...POSES.stop, fire }, mid);
      expect(inlayOf(strongest(materials.stars.uniforms.uFireColor.value) * darkest), `stop, fire ${fire}`).toBe(1);
    }
    applyFinish(materials, POSES.sealed, mid);
    expect(inlayOf(strongest(materials.stars.uniforms.uFireColor.value) * darkest), 'sealed').toBe(1);
    // An inlay keeps part of its light under the cast; the uniform carries the band to every fired part.
    expect(BAR_CAST_BAND.inlay).toBeGreaterThan(0);
    expect(BAR_CAST_BAND.inlay).toBeLessThan(1);
    for (const part of [materials.door, materials.leaves, materials.stars]) {
      expect(part.uniforms.uBoltLeafBand.value.toArray()).toEqual([BAR_CAST_BAND.half, BAR_CAST_BAND.inlay, BAR_CAST_BAND.light.from, BAR_CAST_BAND.light.to]);
    }
    // The shader takes the inlay as `inlayOf` does, from `light.from` to `light.to` (z, w), and a light inlay keeps
    // `inlay` (y) of the cast the slate takes whole.
    const fragment = patchFragment(ShaderLib.physical.fragmentShader);
    expect(fragment).toContain('float boltInlay = smoothstep( uBoltLeafBand.z, uBoltLeafBand.w, max( max( diffuseColor.r, diffuseColor.g ), diffuseColor.b ) );');
    expect(fragment).toContain('float boltCast = boltCover * mix( uBoltCastSoft.z, uBoltCastSoft.w, leafMark ) * mix( 1.0, uBoltLeafBand.y, boltInlay );');
  });

  it('shades the band evenly: a leaf under it loses the direct light and reads its lower lift no higher than the band\'s lower edge, in the gap', () => {
    const fragment = patchFragment(ShaderLib.physical.fragmentShader);
    expect(fragment).toContain('float boltDirect = 1.0 - leafMark * boltCover;');
    expect(fragment).toContain('float tokenDirect = ( 1.0 - uTokenDirect * tokenShade ) * boltDirect;');
    expect(fragment).toContain('float boltLiftY = mix( vFirePos.y, min( vFirePos.y, uBoltBar.y - uBoltCastShift.w - uBoltLeafBand.x ), leafMark * boltCover );');
    expect(fragment).toContain('smoothstep( uLowerLift.y, uLowerLift.z, boltLiftY )');
    const liftAt = BOLT.hinge.y - STOP_CAST_SHADE.leaf.drop - BAR_CAST_BAND.half;
    expect(liftAt).toBeLessThan(first - LEAF.star.outer);
    expect(liftAt).toBeGreaterThan(second + LEAF.star.outer);
  });
});
