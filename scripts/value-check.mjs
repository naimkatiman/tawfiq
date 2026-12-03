// Scene value of the verdict stills (gates G17 and G18), read from the PNGs scripts/shots.mjs wrote.
//
//   node scripts/value-check.mjs cook/stills/rNN          G17 on the colour stills
//   node scripts/value-check.mjs --cvd cook/stills/rNN-cvd G18 on the achromatopsia stills
//
// Every region is a pixel target of src/contract/stage.ts, scaled by the still's width over the
// 390 px reference frame. Luminance is WCAG relative luminance in linear light. Exit code 1 when
// a relation fails or a still it needs is missing.
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { DOOR, FRAME, HOME_DOOR, ZONES } from '../src/contract/stage.ts';

// G17 (spec 4.3 and section 10).
const PROCEED_OVER_HELD = 2.5;
const PROCEED_OVER_STOP = 4;
const SPILL_OVER_REST = 3;
const STOP_STAGE_MAX = 0.6;
// G18. The silhouette, inlay and washer limits are PROPOSALS of this script: the spec says
// "a stated fraction" without stating it.
const GREY_MAX = 0.02;
const SILHOUETTE_MIN = 0.1;
const BOLT_BAND_MAX = 0.75;
const MIN_CONTRAST = 3;
const SEALED_MAX = 0.55;
/** The band under the bolts and the leaf above them (G18), in reference px. */
const BOLT_BAND_PX = 23;
const LEAF_ABOVE_PX = 40;
/** Keep clear of the jambs and the rims, where an edge would mix two surfaces into one mean. */
const DOORWAY_INSET_PX = 4;
const RIM_KEEP = 0.8;
/** Token geometry of spec 4.1: hole radius 0.11 in a disc of radius 0.25. */
const HOLE_SHARE = 0.11 / 0.25;

const PROCEED = ['S13', 'S04'];
const OTHER_VERDICTS = ['S04', 'S06', 'S13', 'S15', 'S20', 'S21', 'S22'];
const CVD_STILLS = ['S04', 'S05', 'S06', 'S07', 'S13'];
// Silhouettes are compared only between the verdicts a user can see: proceed (S13), stop (S05), ask (S06).
// S04 is the reviewer-only preview (L21 keeps it unfired; never shown to users) and stays in the
// value-order check above. Its open doorway shows the 0.18 camera still, which a value threshold puts
// in the same class as shut slate leaves, so a pair with S04 measures the camera, not the door's shape.
// Lead decision, cook round 3, 2 Dec 2026.
const CVD_PAIRS = [['S13', 'S05'], ['S13', 'S06'], ['S05', 'S06']];

// ---------------------------------------------------------------- PNG

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Decodes an 8-bit, non-interlaced RGB or RGBA PNG (what Chrome writes) to RGBA. */
export function decodePng(buffer) {
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error('Not a PNG file');
  let offset = 8;
  let header = null;
  const data = [];
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    const body = buffer.subarray(offset + 8, offset + 8 + length);
    if (crc32(buffer.subarray(offset + 4, offset + 8 + length)) !== buffer.readUInt32BE(offset + 8 + length)) throw new Error(`PNG chunk ${type} fails its CRC`);
    if (type === 'IHDR') header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], colour: body[9], interlace: body[12] };
    else if (type === 'IDAT') data.push(body);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  if (header === null) throw new Error('PNG has no IHDR');
  if (header.depth !== 8) throw new Error(`PNG bit depth ${header.depth} is not read, only 8`);
  if (header.interlace !== 0) throw new Error('Interlaced PNG is not read');
  const channels = { 2: 3, 6: 4 }[header.colour];
  if (channels === undefined) throw new Error(`PNG colour type ${header.colour} is not read, only RGB and RGBA`);
  const { width, height } = header;
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  if (raw.length < (stride + 1) * height) throw new Error('PNG image data is short');
  const pixels = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const row = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? pixels[row + x - channels] : 0;
      const b = y > 0 ? pixels[row - stride + x] : 0;
      const c = x >= channels && y > 0 ? pixels[row - stride + x - channels] : 0;
      const predicted = [0, a, b, (a + b) >> 1, paeth(a, b, c)][filter];
      if (predicted === undefined) throw new Error(`PNG row ${y} has unknown filter ${filter}`);
      pixels[row + x] = (raw[y * (stride + 1) + 1 + x] + predicted) & 0xff;
    }
  }
  if (channels === 4) return { width, height, data: pixels };
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) rgba.set([pixels[i * 3], pixels[i * 3 + 1], pixels[i * 3 + 2], 255], i * 4);
  return { width, height, data: rgba };
}

// ---------------------------------------------------------------- light

const LINEAR = Array.from({ length: 256 }, (_, v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

export const luminanceOf = (r, g, b) => 0.2126 * LINEAR[r] + 0.7152 * LINEAR[g] + 0.0722 * LINEAR[b];

/** WCAG contrast ratio of two relative luminances, larger over smaller. */
export function contrastRatio(a, b) {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const pixelLuminance = (image, x, y) => {
  const i = (y * image.width + x) * 4;
  return luminanceOf(image.data[i], image.data[i + 1], image.data[i + 2]);
};

/** Luminance of every pixel of a box given in reference px, at `scale` pixels per px. */
function regionValues(image, box, scale) {
  const x0 = Math.max(0, Math.round(box.left * scale));
  const x1 = Math.min(image.width, Math.round(box.right * scale));
  const y0 = Math.max(0, Math.round(box.top * scale));
  const y1 = Math.min(image.height, Math.round(box.bottom * scale));
  const values = [];
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) values.push(pixelLuminance(image, x, y));
  return values;
}

const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

export function regionMean(image, box, scale) {
  const values = regionValues(image, box, scale);
  if (values.length === 0) throw new Error(`Region ${JSON.stringify(box)} is empty in a ${image.width} x ${image.height} image`);
  return mean(values);
}

/** Luminance of the pixels of a ring around a disc's centre, radii as shares of its radius. */
function ringValues(image, disc, fromShare, toShare, scale) {
  const radius = (disc.diameter / 2) * scale;
  const cx = disc.x * scale;
  const cy = disc.y * scale;
  const values = [];
  for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y += 1) {
    for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x += 1) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / radius;
      if (d >= fromShare && d <= toShare && x >= 0 && y >= 0 && x < image.width && y < image.height) values.push(pixelLuminance(image, x, y));
    }
  }
  return values;
}

/** Otsu's threshold over luminances in 0 to 1, on a 256-bin histogram. */
export function otsuThreshold(values) {
  if (values.length === 0) throw new Error('Threshold of an empty set');
  const bins = Array.from({ length: 256 }, () => 0);
  for (const v of values) bins[Math.min(255, Math.max(0, Math.floor(v * 256)))] += 1;
  const total = values.length;
  const sumAll = bins.reduce((sum, count, i) => sum + count * i, 0);
  let below = 0;
  let sumBelow = 0;
  let best = { between: -1, bin: 0 };
  for (let i = 0; i < 256; i += 1) {
    below += bins[i];
    sumBelow += bins[i] * i;
    const above = total - below;
    if (below === 0 || above === 0) continue;
    const gap = sumBelow / below - (sumAll - sumBelow) / above;
    const between = below * above * gap * gap;
    if (between > best.between) best = { between, bin: i };
  }
  return best.between < 0 ? values[0] : (best.bin + 1) / 256;
}

/** Contrast between the dark and the light group of a set of luminances, split by Otsu. */
function splitContrast(values) {
  const t = otsuThreshold(values);
  const dark = values.filter((v) => v < t);
  const light = values.filter((v) => v >= t);
  return dark.length === 0 || light.length === 0 ? 1 : contrastRatio(mean(light), mean(dark));
}

/** Share of the box's pixels on different sides of each still's own Otsu threshold. */
export function maskDifference(a, b, box, scale) {
  const va = regionValues(a, box, scale);
  const vb = regionValues(b, box, scale);
  if (va.length === 0 || va.length !== vb.length) throw new Error('Masks need the same non-empty box in two stills of one size');
  const ta = otsuThreshold(va);
  const tb = otsuThreshold(vb);
  return va.filter((v, i) => v >= ta !== vb[i] >= tb).length / va.length;
}

/** Mean spread between the strongest and weakest channel, 0 for a grey picture. */
export function greyness(image) {
  let sum = 0;
  const pixels = image.width * image.height;
  for (let i = 0; i < pixels * 4; i += 4) {
    const { data } = image;
    sum += Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]);
  }
  return sum / pixels / 255;
}

// ---------------------------------------------------------------- verdicts

const fixed = (n) => n.toFixed(2);
const needAll = (table, ids, failures) => ids.filter((id) => table[id] === undefined).forEach((id) => failures.push(`missing still ${id}`));
const ratio = (top, bottom) => (top === undefined || bottom === undefined ? NaN : top / bottom);
const minOf = (table, ids) => Math.min(...ids.map((id) => table[id] ?? NaN));

function stopRelation(stage, others, failures) {
  for (const id of others) {
    const r = ratio(stage.S05, stage[id]);
    if (!(r <= STOP_STAGE_MAX)) failures.push(`stop stage mean is ${fixed(r)} x ${id}, at most ${STOP_STAGE_MAX}`);
  }
}

/** G17 from measured means: `doorway`, `plinth` and `stage`, each by still id. */
export function judgeValues({ doorway, plinth, stage }) {
  const failures = [];
  needAll(doorway, [...PROCEED, 'S03', 'S05'], failures);
  needAll(plinth, ['S13', 'S15', 'S01'], failures);
  needAll(stage, ['S05', ...OTHER_VERDICTS], failures);
  const held = ratio(minOf(doorway, PROCEED), doorway.S03);
  const stop = ratio(minOf(doorway, PROCEED), doorway.S05);
  const spill = ratio(minOf(plinth, ['S13', 'S15']), plinth.S01);
  if (!(held >= PROCEED_OVER_HELD)) failures.push(`doorway proceed/held ${fixed(held)} under ${PROCEED_OVER_HELD}`);
  if (!(stop >= PROCEED_OVER_STOP)) failures.push(`doorway proceed/stop ${fixed(stop)} under ${PROCEED_OVER_STOP}`);
  if (!(spill >= SPILL_OVER_REST)) failures.push(`plinth spill/rest ${fixed(spill)} under ${SPILL_OVER_REST}`);
  stopRelation(stage, OTHER_VERDICTS, failures);
  const numbers = `doorway proceed/held=${fixed(held)} proceed/stop=${fixed(stop)} spill=${fixed(spill)} stop<=${STOP_STAGE_MAX}`;
  return { failures, line: `${failures.length === 0 ? 'value ok' : 'value FAIL'}: ${numbers}` };
}

/** G18 from measures of the achromatopsia stills. */
export function judgeCvd({ grey, doorway, stage, masks, bolts, inlays, washer }) {
  const failures = [];
  needAll(doorway, CVD_STILLS, failures);
  for (const [id, spread] of Object.entries(grey)) {
    if (!(spread <= GREY_MAX)) failures.push(`${id} is not grey (channel spread ${fixed(spread)}): the emulation did not reach the still`);
  }
  const stop = ratio(minOf(doorway, PROCEED), doorway.S05);
  if (!(stop >= PROCEED_OVER_STOP)) failures.push(`order lost: doorway proceed/stop ${fixed(stop)} under ${PROCEED_OVER_STOP}`);
  stopRelation(stage, ['S04', 'S06', 'S13'], failures);
  for (const [pair, share] of Object.entries(masks)) {
    if (!(share > SILHOUETTE_MIN)) failures.push(`silhouettes ${pair} differ by ${fixed(share)}, need more than ${SILHOUETTE_MIN}`);
  }
  const band = ratio(bolts.band, bolts.leaf);
  if (!(band <= BOLT_BAND_MAX)) failures.push(`band under the bolts is ${fixed(band)} x the leaf above, at most ${BOLT_BAND_MAX}`);
  for (const [where, contrast] of Object.entries({ ...inlays, ...washer })) {
    if (!(contrast >= MIN_CONTRAST)) failures.push(`${where in washer ? `${where} washer hole` : where} contrast ${fixed(contrast)}:1 under ${MIN_CONTRAST}:1`);
  }
  const sealed = ratio(doorway.S07, doorway.S05);
  if (!(sealed <= SEALED_MAX)) failures.push(`sealed door face is ${fixed(sealed)} x the first stop, at most ${SEALED_MAX}`);
  return { failures, line: failures.length === 0 ? 'cvd ok: value order kept, silhouettes differ' : `cvd FAIL: ${failures.length} problems` };
}

// ---------------------------------------------------------------- the run

const inset = (box, px) => ({ left: box.left + px, right: box.right - px, top: box.top, bottom: box.bottom });
// The doorway box from its spring line down: above it the box of a pointed arch holds the frame face in its corners.
const DOORWAY = { ...inset(DOOR.doorway, DOORWAY_INSET_PX), top: DOOR.doorwaySpring };
const PLINTH_BAND = { left: DOOR.doorway.left, right: DOOR.doorway.right, ...DOOR.plinthTop };
// Cook round 34: home (S01) stands `HOME_LIFT` higher, so its resting plinth is read at `HOME_DOOR.plinthTop`.
const HOME_PLINTH_BAND = { ...PLINTH_BAND, ...HOME_DOOR.plinthTop };
const STAGE = { left: 0, right: FRAME.width, ...ZONES.stage };
const BOLT_BAND = { ...DOORWAY, top: DOOR.boltsDown.bottom, bottom: DOOR.boltsDown.bottom + BOLT_BAND_PX };
const LEAF_ABOVE = { ...DOORWAY, top: DOOR.boltsDown.top - LEAF_ABOVE_PX - BOLT_BAND_PX, bottom: DOOR.boltsDown.top - LEAF_ABOVE_PX };

async function loadStills(dir, ids) {
  const stills = {};
  for (const id of ids) {
    const bytes = await readFile(join(dir, `${id}.png`)).catch(() => null);
    if (bytes === null) continue;
    const image = decodePng(bytes);
    stills[id] = { image, scale: image.width / FRAME.width };
  }
  return stills;
}

const each = (stills, read) => Object.fromEntries(Object.entries(stills).map(([id, still]) => [id, read(still, id)]));

async function checkColour(dir) {
  const stills = await loadStills(dir, ['S01', 'S03', 'S05', ...OTHER_VERDICTS]);
  const doorway = each(stills, ({ image, scale }) => regionMean(image, DOORWAY, scale));
  const plinth = each(stills, ({ image, scale }, id) => regionMean(image, id === 'S01' ? HOME_PLINTH_BAND : PLINTH_BAND, scale));
  const stage = each(stills, ({ image, scale }) => regionMean(image, STAGE, scale));
  const verdict = judgeValues({ doorway, plinth, stage });
  console.log(verdict.line);
  console.log(`doorway ${JSON.stringify(rounded(doorway))}`);
  console.log(`plinth band ${JSON.stringify(rounded(plinth))}`);
  console.log(`stage mean ${JSON.stringify(rounded(stage))}`);
  return verdict.failures;
}

function rounded(table) {
  return Object.fromEntries(Object.entries(table).map(([k, v]) => [k, Number(v.toFixed(4))]));
}

async function checkCvd(dir) {
  const stills = await loadStills(dir, CVD_STILLS);
  const doorway = each(stills, ({ image, scale }) => regionMean(image, DOORWAY, scale));
  const stage = each(stills, ({ image, scale }) => regionMean(image, STAGE, scale));
  const grey = each(stills, ({ image }) => greyness(image));
  const masks = {};
  for (const [a, b] of CVD_PAIRS) {
    if (stills[a] && stills[b]) masks[`${a}/${b}`] = maskDifference(stills[a].image, stills[b].image, DOOR.frame, stills[a].scale);
  }
  const stop = stills.S05;
  const bolts = stop ? { band: regionMean(stop.image, BOLT_BAND, stop.scale), leaf: regionMean(stop.image, LEAF_ABOVE, stop.scale) } : { band: NaN, leaf: NaN };
  const inlays = {};
  const washer = {};
  for (const [id, { image, scale }] of Object.entries(stills)) {
    DOOR.roundels.forEach((disc, i) => {
      inlays[`${id} roundel ${i + 1}`] = splitContrast(ringValues(image, disc, 0, RIM_KEEP, scale));
    });
    const token = id === 'S06' ? DOOR.tokenOffered : DOOR.tokenSeat;
    const hole = mean(ringValues(image, token, 0, HOLE_SHARE * 0.6, scale));
    const face = mean(ringValues(image, token, HOLE_SHARE * 1.3, RIM_KEEP, scale));
    washer[id] = contrastRatio(hole, face);
  }
  const verdict = judgeCvd({ grey, doorway, stage, masks, bolts, inlays, washer });
  console.log(verdict.line);
  console.log(`grey spread ${JSON.stringify(rounded(grey))}`);
  console.log(`doorway ${JSON.stringify(rounded(doorway))} stage ${JSON.stringify(rounded(stage))}`);
  console.log(`silhouette difference ${JSON.stringify(rounded(masks))}`);
  console.log(`bolt band ${fixed(bolts.band)} leaf ${fixed(bolts.leaf)} (High tier only: shot mode renders High)`);
  console.log(`inlay contrast ${JSON.stringify(rounded(inlays))}`);
  console.log(`washer contrast ${JSON.stringify(rounded(washer))}`);
  console.log('sealed face measured for stop only: the shot list has no sealed proceed or ask still');
  return verdict.failures;
}

async function main() {
  const argv = process.argv.slice(2);
  const cvd = argv.includes('--cvd');
  const dirs = argv.filter((arg) => arg !== '--cvd');
  const unknown = dirs.filter((arg) => arg.startsWith('--'));
  if (unknown.length > 0 || dirs.length !== 1) throw new Error('Usage: node scripts/value-check.mjs [--cvd] <stills directory>');
  const failures = await (cvd ? checkCvd : checkColour)(resolve(dirs[0]));
  for (const failure of failures) console.error(`FAIL ${failure}`);
  if (failures.length > 0) process.exit(1);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
