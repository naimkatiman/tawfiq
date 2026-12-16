/**
 * The speaker of the source view's sound toggle (S08). Critics in rounds 61 to 66 read its off state, round 18's bare
 * hollow cone, as mute ("a bare speaker cone with no waves reads as 'muted'", cook/defects-r100.md to defects-r106.md
 * S08). Since 17 Dec 2026 the off state draws the on state's two wave arcs round its hollow cone, laid out as the on
 * state is, so only the fill tells off from on. The on state, the toggle, its size, place, edge and name do not change.
 * The suite reads the drawn paths back as round-capped strokes on the 24 unit grid and measures their ink.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AppState, Lang, ScreenModel } from '../contract';
import { appText } from '../i18n/strings';
import { RULESET } from '../ruleset/ruleset';
import { SHOT_SLUGS, longestFoodFixture, stateForSlug } from '../shot/fixtures';
import { describeScreen } from './model';
import { Screen } from './Screen';
import { SpeakerGlyph } from './parts/glyphs';
import { BOTH, everyState, finished } from './support';

/** Round 18's speaker while sound was off, as cook/stills/r107 shows it on S08: a bare hollow cone, centred. No screen draws it now. */
const ROUND_18_OFF =
  '<svg class="tq-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5.5 8.75h4L16 3.5v17l-6.5-5.25h-4z" fill="none"></path></svg>';
/** Round 18's speaker while sound is on: the cone solid and moved left, its two waves on the right. */
const ROUND_18_ON =
  '<svg class="tq-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.5 8.75h4L13 3.5v17l-6.5-5.25h-4z" fill="currentColor"></path><path d="M16.75 8.75a4.5 4.5 0 0 1 0 6.5M19.5 6a8.25 8.25 0 0 1 0 12"></path></svg>';

const speaker = (on: boolean): string => renderToStaticMarkup(createElement(SpeakerGlyph, { on }));

type Point = readonly [number, number];

/** One drawn path: its subpaths' centre lines, each arc traced in short steps, and whether it is filled. */
interface Drawn {
  readonly runs: readonly (readonly Point[])[];
  readonly filled: boolean;
}

/** Each arc is traced in this many steps along its turn. */
const ARC_STEPS = 64;
const TOKENS = /[MmLlHhVvAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;

/** The point at `angle` on a circle. */
const onCircle = ([cx, cy]: Point, r: number, angle: number): Point => [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];

/** A circular arc from `from` to `to` (SVG's endpoint form, no rotation), traced in steps after `from`. */
function arc(from: Point, to: Point, r: number, large: boolean, sweep: boolean): readonly Point[] {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const chord = Math.hypot(dx, dy);
  if (!(chord > 0 && r >= chord / 2)) throw new Error(`arc of radius ${r} cannot span ${chord}`);
  const rise = Math.sqrt(r * r - (chord / 2) ** 2);
  const mid: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  for (const side of [1, -1]) {
    const centre: Point = [mid[0] - (side * rise * dy) / chord, mid[1] + (side * rise * dx) / chord];
    const start = Math.atan2(from[1] - centre[1], from[0] - centre[0]);
    let turn = Math.atan2(to[1] - centre[1], to[0] - centre[0]) - start;
    // SVG's sweep flag 1 turns toward positive angles, which run clockwise on screen.
    if (sweep && turn <= 0) turn += 2 * Math.PI;
    if (!sweep && turn >= 0) turn -= 2 * Math.PI;
    if (Math.abs(turn) > Math.PI !== large) continue;
    return Array.from({ length: ARC_STEPS }, (_, k) => onCircle(centre, r, start + (turn * (k + 1)) / ARC_STEPS));
  }
  throw new Error('no arc centre fits its flags');
}

/** Path data read back into centre lines. Refuses a command it does not read. */
function runsOf(d: string): readonly (readonly Point[])[] {
  const tokens = d.match(TOKENS) ?? [];
  const runs: Point[][] = [];
  let at: Point = [0, 0];
  let start: Point = [0, 0];
  let command = '';
  let i = 0;
  const next = (): number => {
    const value = Number(tokens[i]);
    i += 1;
    if (!Number.isFinite(value)) throw new Error(`a number was expected in "${d}"`);
    return value;
  };
  const go = (point: Point): void => {
    at = point;
    runs.at(-1)?.push(point);
  };
  while (i < tokens.length) {
    const token = tokens[i] ?? '';
    if (/^[A-Za-z]$/.test(token)) {
      command = token;
      i += 1;
    }
    const relative = command === command.toLowerCase();
    const [ox, oy] = relative ? at : [0, 0];
    switch (command.toUpperCase()) {
      case 'M': {
        const point: Point = [ox + next(), oy + next()];
        runs.push([]);
        go(point);
        start = point;
        command = relative ? 'l' : 'L';
        break;
      }
      case 'L':
        go([ox + next(), oy + next()]);
        break;
      case 'H':
        go([(relative ? at[0] : 0) + next(), at[1]]);
        break;
      case 'V':
        go([at[0], (relative ? at[1] : 0) + next()]);
        break;
      case 'A': {
        const r = next();
        const ry = next();
        const rotation = next();
        const large = next() === 1;
        const sweep = next() === 1;
        const to: Point = [ox + next(), oy + next()];
        if (r !== ry || rotation !== 0) throw new Error(`only circular arcs are read, not "${d}"`);
        for (const point of arc(at, to, r, large, sweep)) go(point);
        break;
      }
      case 'Z':
        go(start);
        break;
      default:
        throw new Error(`path command "${command}" is not read`);
    }
  }
  return runs;
}

/** The attributes of one element's opening tag, by name. */
const attributesOf = (tag: string): ReadonlyMap<string, string> => new Map([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1] ?? '', m[2] ?? ''] as const));

/** The svg's own attributes and its paths. Refuses any element other than a path, or a path attribute other than d and fill. */
function read(markup: string): { readonly svg: ReadonlyMap<string, string>; readonly paths: readonly Drawn[] } {
  const found = /^<svg([^>]*)>(.*)<\/svg>$/s.exec(markup);
  if (found === null) throw new Error(`not one svg: ${markup}`);
  const svg = attributesOf(found[1] ?? '');
  const body = found[2] ?? '';
  const paths = [...body.matchAll(/<path([^>]*)><\/path>/g)].map((match): Drawn => {
    const attributes = attributesOf(match[1] ?? '');
    if ([...attributes.keys()].some((name) => name !== 'd' && name !== 'fill')) throw new Error(`a path attribute is not read: ${match[0]}`);
    const fill = attributes.get('fill') ?? 'none';
    if (fill !== 'none' && fill !== 'currentColor') throw new Error(`fill ${fill} is not read`);
    return { runs: runsOf(attributes.get('d') ?? ''), filled: fill === 'currentColor' };
  });
  if (body.replace(/<path[^>]*><\/path>/g, '') !== '') throw new Error(`an element is not read: ${body}`);
  return { svg, paths };
}

const distanceToSegment = ([px, py]: Point, [ax, ay]: Point, [bx, by]: Point): number => {
  const [dx, dy] = [bx - ax, by - ay];
  const length2 = dx * dx + dy * dy;
  const t = length2 === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / length2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

const segmentsOf = (run: readonly Point[]): readonly (readonly [Point, Point])[] =>
  run.length === 1 ? [[run[0] as Point, run[0] as Point]] : run.slice(1).map((point, k) => [run[k] as Point, point] as const);

/** Whether a point is inside a closed run (even-odd). */
function inside([px, py]: Point, run: readonly Point[]): boolean {
  let within = false;
  for (const [[ax, ay], [bx, by]] of segmentsOf(run)) {
    if (ay > py !== by > py && px < ax + ((py - ay) * (bx - ax)) / (by - ay)) within = !within;
  }
  return within;
}

/** The grid the ink is sampled on, in viewBox units. */
const STEP = 0.1;

interface Ink {
  /** Inked area, in square units of the 24 unit grid. */
  readonly area: number;
  /** The inked box: every centre line widened by half the line on each side (round caps and joins). */
  readonly box: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
  readonly centroid: Point;
}

/** What a speaker inks: each path's stroke at the svg's line width, round capped and joined, and its fill where filled. */
function inkOf(markup: string): Ink {
  const { svg, paths } = read(markup);
  const half = Number(svg.get('stroke-width')) / 2;
  const points = paths.flatMap(({ runs }) => runs.flat());
  const box = {
    x0: Math.min(...points.map(([x]) => x)) - half,
    y0: Math.min(...points.map(([, y]) => y)) - half,
    x1: Math.max(...points.map(([x]) => x)) + half,
    y1: Math.max(...points.map(([, y]) => y)) + half,
  };
  const segments = paths.flatMap(({ runs }) => runs.flatMap(segmentsOf));
  const fills = paths.filter(({ filled }) => filled).flatMap(({ runs }) => runs);
  let count = 0;
  let sx = 0;
  let sy = 0;
  for (let y = STEP / 2; y < 24; y += STEP) {
    for (let x = STEP / 2; x < 24; x += STEP) {
      const p: Point = [x, y];
      if (!(segments.some(([a, b]) => distanceToSegment(p, a, b) <= half) || fills.some((run) => inside(p, run)))) continue;
      count += 1;
      sx += x;
      sy += y;
    }
  }
  return { area: count * STEP * STEP, box, centroid: [sx / count, sy / count] };
}

/** The least distance between two centre lines. */
const apart = (a: readonly Point[], b: readonly Point[]): number =>
  Math.min(...a.flatMap((p) => segmentsOf(b).map(([s, e]) => distanceToSegment(p, s, e))), ...b.flatMap((p) => segmentsOf(a).map(([s, e]) => distanceToSegment(p, s, e))));

/** The viewBox's centre, which the toggle centres in its seat (`.tq-icon`: a grid, its items placed in the centre). */
const CENTRE = 12;
/** One CSS px in viewBox units: the toggle draws the 24 unit grid 28 px wide (slab.css `.tq-slab-sound > .tq-glyph`). */
const UNITS_PER_PX = 24 / 28;

describe('the speaker (SpeakerGlyph)', () => {
  it('is round 18 byte for byte while sound is on', () => {
    expect(speaker(true)).toBe(ROUND_18_ON);
  });

  it('draws the on state while off, the cone hollow: the same cone in the same place, the same two waves, and no bare cone', () => {
    expect(speaker(false)).not.toBe(ROUND_18_OFF);
    expect(speaker(false)).toBe(ROUND_18_ON.replace('fill="currentColor"', 'fill="none"'));
    const off = read(speaker(false)).paths;
    const on = read(speaker(true)).paths;
    expect(off.map(({ filled }) => filled)).toEqual([false, false]);
    expect(on.map(({ filled }) => filled)).toEqual([true, false]);
    expect(off.map(({ runs }) => runs)).toEqual(on.map(({ runs }) => runs));
  });

  it('keeps round 18 viewBox, line width, caps and joins, colour and hiding in both states', () => {
    const round18 = read(ROUND_18_OFF).svg;
    for (const on of [false, true]) expect(read(speaker(on)).svg, String(on)).toEqual(round18);
    expect(round18.get('viewBox')).toBe('0 0 24 24');
    expect(round18.get('stroke-width')).toBe('2.25');
    expect(round18.get('stroke')).toBe('currentColor');
  });

  it('draws every line inside its viewBox, so nothing is clipped', () => {
    for (const markup of [speaker(false), speaker(true), ROUND_18_OFF]) {
      const { box } = inkOf(markup);
      expect(box.x0).toBeGreaterThanOrEqual(0);
      expect(box.y0).toBeGreaterThanOrEqual(0);
      expect(box.x1).toBeLessThanOrEqual(24);
      expect(box.y1).toBeLessThanOrEqual(24);
    }
  });

  it('inks no less while off than round 18 did, in area, width and height, at the same line', () => {
    const was = inkOf(ROUND_18_OFF);
    const now = inkOf(speaker(false));
    expect(now.area).toBeGreaterThanOrEqual(was.area);
    expect(now.box.x1 - now.box.x0).toBeGreaterThanOrEqual(was.box.x1 - was.box.x0);
    expect(now.box.y1 - now.box.y0).toBeGreaterThanOrEqual(was.box.y1 - was.box.y0);
    // Round 18's off speaker: 19.25 units tall (22.5 CSS px in its 28 px box) and 12.75 wide.
    expect(was.box.y1 - was.box.y0).toBeCloseTo(19.25, 6);
    expect(was.box.x1 - was.box.x0).toBeCloseTo(12.75, 6);
    // The two waves add about a third to the bare cone's ink.
    expect(now.area / was.area).toBeGreaterThan(1.3);
  });

  it('stands centred in its seat in both states: one drawing, its box on the centre, its ink leaning under a pixel either way', () => {
    const was = inkOf(ROUND_18_OFF);
    // Round 18 centred the bare cone by its weight: its box sat 1.25 units left of the centre, its ink on it.
    expect(was.centroid[0]).toBeCloseTo(CENTRE, 0);
    expect((was.box.x0 + was.box.x1) / 2).toBeCloseTo(CENTRE - 1.25, 6);
    const off = inkOf(speaker(false));
    const on = inkOf(speaker(true));
    // One drawing serves both states, so nothing moves on a press. Its box is centred: about a third of a unit (0.34 CSS px) right of the centre.
    expect(off.box).toEqual(on.box);
    expect(Math.abs((off.box.x0 + off.box.x1) / 2 - CENTRE)).toBeLessThanOrEqual(0.5);
    expect(Math.abs((off.box.y0 + off.box.y1) / 2 - CENTRE)).toBeLessThanOrEqual(1e-9);
    // Its ink leans toward the waves while the cone is hollow (0.64 units) and toward the cone while it is solid (0.39),
    // so the centre lies between the two, and neither lean reaches a CSS px.
    expect(off.centroid[0]).toBeGreaterThan(CENTRE);
    expect(on.centroid[0]).toBeLessThan(CENTRE);
    for (const ink of [off, on]) {
      expect(Math.abs(ink.centroid[0] - CENTRE)).toBeLessThan(UNITS_PER_PX);
      expect(Math.abs(ink.centroid[1] - CENTRE)).toBeLessThanOrEqual(1e-6);
    }
  });

  it('keeps its waves clear of the cone and of each other in both states', () => {
    const width = 2.25;
    for (const markup of [speaker(false), speaker(true)]) {
      const [cone, waves] = read(markup).paths;
      const [inner, outer] = waves?.runs ?? [];
      if (cone?.runs[0] === undefined || inner === undefined || outer === undefined) throw new Error('a speaker with waves draws a cone and two arcs');
      // Ink to ink, at least a unit of the seat's ground between them (1.17 CSS px).
      expect(apart(cone.runs[0], inner) - width).toBeGreaterThanOrEqual(1);
      expect(apart(inner, outer) - width).toBeGreaterThanOrEqual(1);
    }
  });
});

const BUTTON = /<button[^>]*class="[^"]*tq-slab-sound[^"]*"[^>]*>.*?<\/button>/gs;
const drawModel = (model: ScreenModel): string => renderToStaticMarkup(createElement(Screen, { model, dispatch: () => undefined, still: true }));
const draw = (state: AppState, lang: Lang, ruleset = RULESET): string => drawModel(describeScreen(state, lang, ruleset));

interface DistinctSource {
  readonly markup: string;
  readonly phase: AppState['phase'];
  readonly lang: Lang;
  readonly on: boolean;
}

/** Every distinct source view the app can show: the S08 shot, its longest record, and every source phase of every state. */
const DISTINCT_SOURCES: readonly DistinctSource[] = (() => {
  const groups = [
    { states: [stateForSlug('source'), stateForSlug('source', longestFoodFixture()), ...everyState(RULESET).filter((state) => state.phase.at === 'source')], ruleset: RULESET },
    { states: everyState(finished(RULESET)).filter((state) => state.phase.at === 'source'), ruleset: finished(RULESET) },
  ];
  const seen = new Set<string>();
  const unique: DistinctSource[] = [];
  for (const { states, ruleset } of groups) {
    for (const state of states) {
      for (const lang of BOTH) {
        for (const on of [false, true]) {
          const model = describeScreen({ ...state, sound: on }, lang, ruleset);
          const key = JSON.stringify({ ...model, door: model.door.visible, backdrop: model.backdrop.kind });
          if (seen.has(key)) continue;
          seen.add(key);
          unique.push({ markup: drawModel(model), phase: state.phase, lang, on });
        }
      }
    }
  }
  return unique;
})();

describe('the sound toggle', () => {
  it('draws the speaker in every source view in both languages, pressed and solid only while sound is on, under the same name', () => {
    expect(DISTINCT_SOURCES.length).toBeGreaterThan(20);
    const glyph = { false: speaker(false), true: speaker(true) } as const;
    const expected = {
      en: {
        false: `<button type="button" class="tq-icon tq-slab-sound" aria-label="${appText('aria.sound', 'en')}" aria-pressed="false">${glyph.false}</button>`,
        true: `<button type="button" class="tq-icon tq-slab-sound" aria-label="${appText('aria.sound', 'en')}" aria-pressed="true">${glyph.true}</button>`,
      },
      ms: {
        false: `<button type="button" class="tq-icon tq-slab-sound" aria-label="${appText('aria.sound', 'ms')}" aria-pressed="false">${glyph.false}</button>`,
        true: `<button type="button" class="tq-icon tq-slab-sound" aria-label="${appText('aria.sound', 'ms')}" aria-pressed="true">${glyph.true}</button>`,
      },
    } as const;
    const bad: string[] = [];
    for (const { markup, phase, lang, on } of DISTINCT_SOURCES) {
      const toggles = markup.match(BUTTON) ?? [];
      const want = expected[lang][on ? 'true' : 'false'];
      if (toggles.length !== 1 || toggles[0] !== want) bad.push(`${lang} ${on ? 'playing' : 'silent'} ${JSON.stringify(phase)}: got ${toggles.length} toggles`);
    }
    expect(bad).toEqual([]);
  });

  it('is drawn on no screen of the shot list but the source view (S08), so S08 is the one still it changes', () => {
    const known = [speaker(false), speaker(true)];
    for (const slug of SHOT_SLUGS) {
      for (const lang of BOTH) {
        const markup = draw(stateForSlug(slug), lang);
        expect(markup.includes(ROUND_18_OFF), `${slug} ${lang}: the bare cone`).toBe(false);
        const speakers = known.filter((drawn) => markup.includes(drawn)).length;
        expect(markup.match(BUTTON)?.length ?? 0, `${slug} ${lang}`).toBe(slug === 'source' ? 1 : 0);
        expect(speakers > 0, `${slug} ${lang}`).toBe(slug === 'source');
      }
    }
  });
});
