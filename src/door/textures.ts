/**
 * The textures of the door, all computed at startup: the glaze grain, the contact shadow and
 * (round 11) the flagstones beyond. No image file is loaded anywhere (spec sections 3.3 and 4.1).
 */
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import { BEYOND, BLOB, PLINTH, ROUNDEL } from './dims';
import { FINISH } from './look';

export const GRAIN = {
  size: 256,
  /** A fixed seed: the grain is the same on every load, so two stills of one state match. */
  seed: 0x7a3f,
  /** Lattice cells across the tile for each octave, coarse mottling first, fine speckle last. */
  octaves: [4, 16, 64],
  weights: [0.5, 0.3, 0.2],
  /** How steep the clearcoat normal map reads the height field. */
  normalStrength: 2.2,
} as const;

const BYTE = 255;

/** The lowest value of the roughness map: the material's own roughness is the top of the range, so the map only ever scales down. */
export const GRAIN_LOWEST = (FINISH.rest.roughness - FINISH.grainRoughness) / (FINISH.rest.roughness + FINISH.grainRoughness);

/** A small seeded generator (mulberry32). `Math.random` would give a different door every load. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/**
 * Value noise that wraps: a height from 0 to 1 for every texel of a square tile. Each octave
 * is a lattice of random values, read with wrap-around so the tile has no seam.
 */
export function grainHeights(size: number = GRAIN.size): Float32Array {
  const random = seeded(GRAIN.seed);
  const heights = new Float32Array(size * size);
  GRAIN.octaves.forEach((cells, octave) => {
    const weight = GRAIN.weights[octave] ?? 0;
    const lattice = Float32Array.from({ length: cells * cells }, () => random());
    const at = (cx: number, cy: number): number => lattice[(cy % cells) * cells + (cx % cells)] ?? 0;
    for (let y = 0; y < size; y += 1) {
      const fy = (y / size) * cells;
      const y0 = Math.floor(fy);
      const ty = smooth(fy - y0);
      for (let x = 0; x < size; x += 1) {
        const fx = (x / size) * cells;
        const x0 = Math.floor(fx);
        const tx = smooth(fx - x0);
        const low = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
        const high = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
        const index = y * size + x;
        heights[index] = (heights[index] ?? 0) + weight * (low * (1 - ty) + high * ty);
      }
    }
  });
  return heights;
}

function tile(data: Uint8Array, size: number): DataTexture {
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export interface Grain {
  /** Read through its green channel: it scales the roughness between its lowest value and 1. */
  readonly roughness: DataTexture;
  /** Tangent-space normals for the clearcoat, from the same height field. */
  readonly normal: DataTexture;
}

/**
 * The glaze grain. One height field makes both maps. They are two textures because three
 * reads roughness from the green channel and a normal from all three, so one texture cannot
 * carry both.
 */
export function buildGrain(): Grain {
  const size = GRAIN.size;
  const heights = grainHeights(size);
  const roughness = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const lowest = GRAIN_LOWEST;
  const heightAt = (x: number, y: number): number => heights[((y + size) % size) * size + ((x + size) % size)] ?? 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const scale = Math.round((lowest + (1 - lowest) * heightAt(x, y)) * BYTE);
      roughness[i] = scale;
      roughness[i + 1] = scale;
      roughness[i + 2] = scale;
      roughness[i + 3] = BYTE;
      const dx = (heightAt(x + 1, y) - heightAt(x - 1, y)) * GRAIN.normalStrength;
      const dy = (heightAt(x, y + 1) - heightAt(x, y - 1)) * GRAIN.normalStrength;
      const length = Math.hypot(dx, dy, 1);
      normal[i] = Math.round(((-dx / length) * 0.5 + 0.5) * BYTE);
      normal[i + 1] = Math.round(((-dy / length) * 0.5 + 0.5) * BYTE);
      normal[i + 2] = Math.round(((1 / length) * 0.5 + 0.5) * BYTE);
      normal[i + 3] = BYTE;
    }
  }
  return { roughness: tile(roughness, size), normal: tile(normal, size) };
}

/**
 * Round 11: the flagstones of the floor beyond the door (dims `BEYOND.floor.stone`). One tile
 * is two courses of two stones, the second course laid half a stone over. Each stone is one
 * value, a little off its neighbours, and the joints between them are soft and shallow, so
 * the floor reads as a laid floor going away and not as a pattern. The stone at the tile's
 * origin is exactly white: the spill and the far light sample it at uv (0, 0) and stay as
 * they were. Linear values, read as a map by the unlit light surfaces.
 */
/*
 * Round 17, lead decision: the stones are laid in long rows running away from the door, so the
 * joints between the rows run unbroken down the corridor and converge on the far opening in
 * perspective (r16 S13, S15: "a flat grey gradient"; every round since 10). Within a row the stones
 * break joint by half a stone with the next row, so the cross joints step closer together with
 * depth. The joints are darker (`jointValue`) and a fixed width on the floor (`joint`, world units),
 * so the long ones read as lines; mipmapping softens them into the stone with distance.
 */
export const FLAGS = {
  /* Round 17: 256, from 128, so a joint is a few texels wide across a narrower row. */
  size: 256,
  seed: 0x51a7,
  /** Round 17: half the width of a joint on the floor, in world units, from 0.035 of a stone's length. */
  joint: 0.02,
  /**
   * Round 12: 0.86 and 0.93, from 0.78 and 0.88: the stones read as a laid floor, not a noisy grey brick (r11 S15).
   * Round 13, lead decision: joints at 0.72, from 0.86, with the stones as they were, so the joints
   * carry the floor's perspective into the corridor (r12 S13, S15: "no floor perspective").
   * Round 17: 0.5, from 0.72, so the long joints read as lines down the corridor.
   */
  jointValue: 0.5,
  /** The lowest value of a stone: each lies between this and 1. Round 17: 0.9, from 0.93, so the stones read one from the next. */
  stoneLowest: 0.9,
} as const;

/**
 * Which stone of the tile a point lies in, and how far it is from that stone's nearest joint, in
 * world units, for a tile `across` wide (two rows) and `along` deep (two stones a row). Row A holds
 * u in [-0.25, 0.25), row B [0.25, 0.75); row A has its cross joints at v 0.25 and 0.75, row B at 0
 * and 0.5, so the stone at the origin is whole round it.
 */
function stoneAt(u: number, v: number, across: number, along: number): { readonly index: number; readonly toJoint: number } {
  const uu = (((u + 0.25) % 1) + 1) % 1;
  const row = uu < 0.5 ? 0 : 1;
  const side = (uu % 0.5) / 0.5;
  const vv = (((v + (row === 0 ? 0.25 : 0)) % 1) + 1) % 1;
  const stone = vv < 0.5 ? 0 : 1;
  const ahead = (vv % 0.5) / 0.5;
  const toJoint = Math.min(Math.min(side, 1 - side) * across, Math.min(ahead, 1 - ahead) * along);
  return { index: row * 2 + stone, toJoint };
}

/*
 * Round 22, lead decision: the same grid, faint, for the light on the threshold and the plinth top (r21 S13,
 * S15: "the floor at the threshold is a flat grey slab"). Joints at `jointValue` and every stone white, so the
 * joints of the corridor run on out over the threshold as faint lines, value only, and nothing else changes.
 */
export const THRESHOLD_FLAGS = { jointValue: 0.8, stoneLowest: 1 } as const;

export function buildFlags(look: { readonly jointValue: number; readonly stoneLowest: number } = FLAGS): DataTexture {
  const { size, joint } = FLAGS;
  const { jointValue, stoneLowest } = look;
  const { stone } = BEYOND.floor;
  const random = seeded(FLAGS.seed);
  // The origin's stone, row A's first, is white; the other three are a little darker.
  const values = [1, ...Array.from({ length: 3 }, () => stoneLowest + (1 - stoneLowest) * random())];
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const { index, toJoint } = stoneAt((x + 0.5) / size, (y + 0.5) / size, stone.length, stone.depth);
      const groove = 1 - smooth(Math.min(1, toJoint / joint));
      const value = (values[index] ?? 1) * (1 - (1 - jointValue) * groove);
      const i = (y * size + x) * 4;
      const byte = Math.round(value * BYTE);
      data[i] = byte;
      data[i + 1] = byte;
      data[i + 2] = byte;
      data[i + 3] = BYTE;
    }
  }
  return tile(data, size);
}

/**
 * How the contact shadow falls off outside the plinth footprint. Round 15, lead decision: two terms
 * (r14 S01: "only a faint haze, no real contact shadow, so the door hovers"). `line`: a tight dark
 * occlusion line where the plinth meets the ground, full at the plinth's edge and gone `reach`
 * outside it. `soft`: a soft elliptical falloff under the plinth, full over its footprint and
 * eased to nothing at an ellipse `spreadX` and `spreadZ` beyond its half sizes, from `from` of
 * that ellipse out. Both are dark; there is no light ring anywhere in it.
 *
 * Round 21, lead decision: grounded, not floating on a haze (r20, nearly every shot: "a halo replacing a contact
 * shadow"). The wide ellipse is gone. Three dark terms, each measured from the plinth's own outline: `line`, the
 * tight occlusion where the plinth meets the floor; toward the viewer the floor is foreshortened about three
 * times, so a depth counts `squash` of a width and the line is about one even reach on the screen all round.
 * `ambient`, a short soft shade just past it. `cast`, a short soft shadow thrown away from the key (look.ts
 * `ENV_LIGHTS.key`, front left above): the outline moved `shift` toward the back right, its shade falling to
 * nothing `reach` past it. Value only.
 *
 * Cook round 35, lead decision: the ground contact reads at a glance (r21 to r34, S01 to S15: "a faint smudge on flat
 * black, the object floats"). From the standard view (dims `VIEWS.standard`) a world unit of floor is about 115 px
 * across and 53 px deep just in front of the plinth, so each reach is given across (`side`) and deep (`front`):
 * `line` is black out to about 2.5 px on the screen all round and steps down over its last `edge`; `ambient` falls
 * from `strength` at the line to nothing about 14 px out, steeply first (`falloff`), a band of about 10 px darker
 * than the floor it falls into (dims `GROUND.pool`, look.ts `FLOOR_KEY`). Both are measured
 * from the plinth's outline, which under each roundel stands out by the floor its slate bezel (dims `BEZEL`) hides
 * from the standard view, `bezel`: `depth` at the roundel's centre, nothing `halfWidth` either side, a parabola. So the
 * line shows the same 2.5 px below a bezel as below the plinth front. The quad's opacity is now whole (dims `BLOB`),
 * so `cast` is the round 21 cast at its old 0.8 opacity.
 */
export const CONTACT = {
  line: { side: 0.021, front: 0.05, edge: 0.4, strength: 1 },
  ambient: { side: 0.115, front: 0.26, strength: 0.65, falloff: 1.2 },
  cast: { reach: 0.4, strength: 0.4, shift: [0.12, -0.14] },
  bezel: { depth: 0.07, halfWidth: 0.127 },
} as const;

/**
 * The contact shadow: black, with an alpha that is the tight line along the plinth's foot laid
 * over the soft ellipse under it. It is colour data, so it carries the sRGB tag.
 */
export function buildBlob(): DataTexture {
  const [size, rows] = [BLOB.textureSize, BLOB.textureRows];
  const data = new Uint8Array(size * rows * 4);
  const halfX = PLINTH.width / 2 - PLINTH.cornerRadius;
  const halfZ = PLINTH.depth / 2 - PLINTH.cornerRadius;
  const { line, ambient, cast } = CONTACT;
  // How far a point lies outside the plinth's rounded outline, its depth counted at `squash` of a width.
  const outside = (wx: number, wz: number, squash: number): number => {
    const dx = Math.max(0, Math.abs(wx) - halfX);
    const dz = Math.max(0, Math.abs(wz) - halfZ);
    // Round 35: square roots, not `Math.hypot`, so the 512 texture is laid in a few ms at startup.
    const length = Math.sqrt(dx * dx + dz * dz);
    const corner = length - PLINTH.cornerRadius;
    if (corner <= 0) return 0;
    // Scale the depth part of the distance only, so the side and the front each keep their own reach.
    return (corner / length) * Math.sqrt(dx * dx + dz * squash * dz * squash);
  };
  const ease = (t: number): number => {
    const u = Math.min(1, Math.max(0, t));
    return 1 - u * u * (3 - 2 * u);
  };
  const [shiftX, shiftZ] = cast.shift;
  const worldX = (x: number): number => (((x + 0.5) / size) * 2 - 1) * (BLOB.width / 2);
  // Round 35: how far the outline stands out of the plinth front in each column, under a roundel's bezel.
  const { depth, halfWidth } = CONTACT.bezel;
  const bezel = Array.from({ length: size }, (_, x) =>
    Math.max(...Object.values(ROUNDEL.x).map((at) => depth * Math.max(0, 1 - ((worldX(x) - at) / halfWidth) ** 2))),
  );
  // Past this from the plinth's box every term is nothing (the cast's reach and shift are the longest), so those
  // texels stay clear without being measured.
  const clear = cast.reach + Math.hypot(shiftX, shiftZ);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const wx = worldX(x);
      // The texture is centred on the quad, which stands BLOB.z in front of the plinth's centre.
      const wz = (((y + 0.5) / rows) * 2 - 1) * (BLOB.depth / 2) + BLOB.z;
      if (Math.abs(wx) - PLINTH.width / 2 > clear || Math.abs(wz) - PLINTH.depth / 2 > clear) continue;
      const held = wz > 0 ? Math.max(0, wz - (bezel[x] ?? 0)) : wz;
      const tight = line.strength * ease((outside(wx, held, line.side / line.front) / line.side - (1 - line.edge)) / line.edge);
      const near = ambient.strength * (1 - Math.min(1, outside(wx, held, ambient.side / ambient.front) / ambient.side)) ** ambient.falloff;
      const thrown = cast.strength * ease(outside(wx - shiftX, wz - shiftZ, 1) / cast.reach);
      data[(y * size + x) * 4 + 3] = Math.round((1 - (1 - tight) * (1 - near) * (1 - thrown)) * BYTE);
    }
  }
  const texture = new DataTexture(data, size, rows, RGBAFormat, UnsignedByteType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
