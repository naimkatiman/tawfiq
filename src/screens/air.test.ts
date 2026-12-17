/**
 * Cook round 54 B: on a question and on S09's choice the door is drawn smaller and centred between the header and the
 * cards, by the stage box alone, and the scrim's doorway is cut where that box draws it. Every other screen keeps the
 * standard stage. Read from what the root of `Screen` carries, the way the stylesheet reads it.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ScreenModel } from '../contract';
import { LAYOUTS } from '../contract/screen';
import { CANVAS, CENTRE_X, DOOR, FRAME, QUESTION, height, type Box, type Point, type StageCarry } from '../contract/stage';
import { gliding, lagOf, pictureIn, pictureOf, rezone, standing, stepGlide, type Glide } from '../door/glide';
import { RULESET } from '../ruleset/ruleset';
import { Screen } from './Screen';
import { CARRIED, CARRY_VARS, airVars, carriedVars, doorwayPoints, doorwayShape, doorwayWindow, rootVars, type Style } from './place';
import { casesOf } from './support';
import { DRAFT_ROW, FLOOR_SHADOW_FOOT, START, answerBox } from './targets';

type Layout = ScreenModel['layout'];

/** The header's last row and the top of the cards, between which each layout with air centres the door. */
const BANDS = {
  question: { top: DRAFT_ROW.bottom, bottom: answerBox(QUESTION.hollowSocket).top },
  start: { top: START.title.bottom, bottom: START.stairs.top },
} as const;

/** One screen of each layout, as the app describes it. */
const ONE_OF_EACH: ReadonlyMap<Layout, ScreenModel> = new Map(casesOf(RULESET).map(({ model }) => [model.layout, model]));

const drawn = (model: ScreenModel): string => renderToStaticMarkup(createElement(Screen, { model, dispatch: () => undefined, still: true }));

/** The stage box the root of a drawn screen sets, in frame px. */
function stageOf(model: ScreenModel): { readonly top: number; readonly height: number } {
  const root = /<div class="tq-root[^"]*" style="([^"]*)"/.exec(drawn(model))?.[1] ?? '';
  const value = (name: string): number => Number(new RegExp(`${name}:([0-9.]+)`).exec(root)?.[1]);
  return { top: value('--stage-t'), height: value('--stage-h') };
}

/** The values a layout lays over the root, the standard ones where it adds none. */
const varsOf = (layout: Layout): Style => ({ ...rootVars(), ...airVars(layout) });

/** Where a point of the standard stage is drawn in the box a layout sets: the picture scales with the box's height. */
function placedIn(layout: Layout): (point: Point) => Point {
  const vars = varsOf(layout);
  const top = Number(vars['--stage-t']);
  const scale = Number(vars['--stage-h']) / height(CANVAS);
  return (point) => ({ x: CENTRE_X + (point.x - CENTRE_X) * scale, y: top + (point.y - CANVAS.top) * scale });
}

/** The stage box of a layout on a phone the frame fits exactly (`--u` 1, the frame's corner on the screen's). */
function zoneOf(layout: Layout): Box {
  const vars = varsOf(layout);
  const top = Number(vars['--stage-t']);
  return { left: 0, right: FRAME.width, top, bottom: top + Number(vars['--stage-h']) };
}

/** The corners of a carried outline on that phone, each `calc(k * (calc(var(--ox) + x * var(--u))) + m px)` worked out. */
function cornersOf(outline: string): readonly Point[] {
  const term = String.raw`calc\((-?[\d.]+) \* \(calc\(var\(--o[xy]\) \+ (-?[\d.]+) \* var\(--u\)\)\) \+ (-?[\d.]+)px\)`;
  return [...outline.matchAll(new RegExp(`${term} ${term}`, 'g'))].map((corner) => ({
    x: Number(corner[1]) * Number(corner[2]) + Number(corner[3]),
    y: Number(corner[4]) * Number(corner[5]) + Number(corner[6]),
  }));
}

/** A length `carriedVars` writes, on a phone whose frame stands at `corner` (one of `--ox`, `--oy`) with `u` px to the frame px. */
function lengthOn(value: unknown, corner: number, u: number): number {
  const moved = /^calc\((-?[\d.]+) \* var\(--o[xy]\) \+ (-?[\d.]+) \* var\(--u\) \+ (-?[\d.]+)px\)$/.exec(String(value));
  return moved === null ? Number.parseFloat(String(value)) : Number(moved[1]) * corner + Number(moved[2]) * u + Number(moved[3]);
}

const BACKDROP = (selector: string): boolean => selector === '.tq-back';
const LABEL = (selector: string): boolean => selector === '.tq-label';
const ELSE = (): boolean => false;

describe('the air a question gives the door (cook round 54 B)', () => {
  it('moves the stage box on a question and on the choice of S09, and on no other screen', () => {
    expect(ONE_OF_EACH.size).toBe(LAYOUTS.length);
    for (const [layout, model] of ONE_OF_EACH) {
      const stage = stageOf(model);
      if (layout === 'question' || layout === 'start') {
        expect(stage.top, layout).not.toBe(CANVAS.top);
        expect(stage.height, layout).toBeLessThan(height(CANVAS));
      } else {
        expect(stage, layout).toEqual({ top: CANVAS.top, height: height(CANVAS) });
      }
    }
  });

  it('shrinks the door by no more than 8 percent, keeps the full width and stays inside the canvas region', () => {
    for (const layout of ['question', 'start'] as const) {
      const vars = varsOf(layout);
      const [top, tall] = [Number(vars['--stage-t']), Number(vars['--stage-h'])];
      expect(tall / height(CANVAS), layout).toBeGreaterThanOrEqual(0.92);
      expect(vars['--stage-w'], layout).toBe(rootVars()['--stage-w']);
      expect(top, layout).toBeGreaterThanOrEqual(CANVAS.top - 6);
      expect(top + tall, layout).toBeLessThanOrEqual(CANVAS.bottom);
    }
  });

  it('centres the door in the band, at least 16 px under the header and 12 px of Ink over the cards', () => {
    for (const layout of ['question', 'start'] as const) {
      const place = placedIn(layout);
      const band = BANDS[layout];
      const above = place({ x: CENTRE_X, y: DOOR.frame.top }).y - band.top;
      const below = band.bottom - place({ x: CENTRE_X, y: FLOOR_SHADOW_FOOT }).y;
      expect(above, layout).toBeGreaterThanOrEqual(16);
      expect(below, layout).toBeGreaterThanOrEqual(12);
      expect(above, layout).toBeCloseTo(below, 6);
    }
  });

  it('cuts the scrim at the doorway the box draws, on every layout', () => {
    for (const layout of LAYOUTS) {
      const vars = varsOf(layout);
      const place = placedIn(layout);
      expect(vars['--doorway-window'], layout).toBe(doorwayWindow(place));
      expect(vars['--doorway-shape'], layout).toBe(doorwayShape(place));
    }
    // The apex of the doorway stays on the axis and comes down with the box.
    const apex = placedIn('question')({ x: CENTRE_X, y: DOOR.doorway.top });
    expect(String(varsOf('question')['--doorway-shape'])).toContain(`calc(var(--ox) + ${CENTRE_X} * var(--u)) calc(var(--oy) + ${Math.round(apex.y * 100) / 100} * var(--u))`);
    expect(varsOf('question')['--doorway-window']).not.toBe(rootVars()['--doorway-window']);
  });

  it('carries the doorway with the door on every frame of its way to the new box, and leaves the settled one at its end', () => {
    for (const [from, to] of [
      ['home', 'question'],
      ['question', 'verdict'],
      ['sense', 'start'],
    ] as const) {
      // The door's own glide between the two boxes (src/door/glide.ts), two steps a frame.
      let glide: Glide = rezone(standing(zoneOf(from), false), { zone: zoneOf(to), source: false, travels: true }, 0);
      const settled = doorwayPoints().map(placedIn(to));
      const standard = pictureIn(CANVAS);
      for (let frame = 0; gliding(glide); frame += 1, glide = stepGlide(glide, 2)) {
        const carry = lagOf(glide, 0);
        if (carry === null) throw new Error('A gliding door carries the page');
        const vars = carriedVars(to, carry, BACKDROP);
        // Where the canvas draws each corner of the doorway in this frame: the standard stage's, through the door's picture.
        const picture = pictureOf(glide, 0);
        const drawnNow = doorwayPoints().map((point) => ({ x: picture.x + (point.x - standard.x) * picture.scale, y: picture.y + (point.y - standard.y) * picture.scale }));
        for (const name of ['--doorway-window', '--doorway-shape'] as const) {
          // The window's outline closes on its first corner again; the shape's does not.
          const corners = cornersOf(String(vars[name])).slice(0, settled.length);
          expect(corners, `${from} to ${to}, frame ${frame}`).toHaveLength(settled.length);
          corners.forEach((corner, i) => {
            expect(Math.hypot(corner.x - (drawnNow[i]?.x ?? 0), corner.y - (drawnNow[i]?.y ?? 0)), `${from} to ${to}, frame ${frame}, ${name} corner ${i}`).toBeLessThan(0.05);
          });
        }
        // The first frame is the frame the box jumped in: the doorway is still where the old box drew it.
        if (frame === 0) {
          const before = doorwayPoints().map(placedIn(from));
          cornersOf(String(vars['--doorway-shape'])).forEach((corner, i) => expect(Math.hypot(corner.x - (before[i]?.x ?? 0), corner.y - (before[i]?.y ?? 0))).toBeLessThan(0.05));
        }
      }
      expect(lagOf(glide, 0)).toBeNull();
    }
  });

  it('keeps a label under its roundel on every frame, the leaving labels of home too, which were drawn for the box before', () => {
    // A phone taller and wider than the frame: the frame's corner is off the screen's and a frame px is not a px.
    const phone = { ox: 14, oy: 31, u: 1.2 } as const;
    const zoneOn = (layout: Layout): Box => {
      const zone = zoneOf(layout);
      return { left: phone.ox, right: phone.ox + FRAME.width * phone.u, top: phone.oy + zone.top * phone.u, bottom: phone.oy + zone.bottom * phone.u };
    };
    // The middle of the label under the food roundel, as home's stage draws it, in frame px.
    const label: Point = { x: 98, y: 688 };
    const standard = pictureIn({ left: phone.ox, right: phone.ox + FRAME.width * phone.u, top: phone.oy + CANVAS.top * phone.u, bottom: phone.oy + CANVAS.bottom * phone.u });
    const settled: Point = { x: phone.ox + label.x * phone.u, y: phone.oy + label.y * phone.u };
    for (const [from, to] of [
      ['home', 'question'],
      ['question', 'home'],
    ] as const) {
      let glide: Glide = rezone(standing(zoneOn(from), false), { zone: zoneOn(to), source: false, travels: true }, 0);
      for (let frame = 0; gliding(glide); frame += 1, glide = stepGlide(glide, 2)) {
        const carry = lagOf(glide, 0);
        if (carry === null) throw new Error('A gliding door carries the page');
        // The label stands in home's layer whichever way the door is going: leaving under a question, arriving under home.
        const vars = carriedVars(to, carry, LABEL, 'home');
        const k = Number(vars['--carry-k']);
        const carried = { x: k * settled.x + lengthOn(vars['--carry-x'], phone.ox, phone.u), y: k * settled.y + lengthOn(vars['--carry-y'], phone.oy, phone.u) };
        // Where the canvas draws that point of home's stage in this frame.
        const picture = pictureOf(glide, 0);
        const drawnNow = { x: picture.x + (settled.x - standard.x) * (picture.scale / standard.scale), y: picture.y + (settled.y - standard.y) * (picture.scale / standard.scale) };
        expect(Math.hypot(carried.x - drawnNow.x, carried.y - drawnNow.y), `${from} to ${to}, frame ${frame}`).toBeLessThan(0.05);
      }
    }
  });

  it('gives a carried part the carry and only the backdrop the doorway, under the names the page takes off again', () => {
    const carry: StageCarry = { scale: 1.05, x: -9.75, y: -22.1 };
    expect(carriedVars('question', carry, ELSE)).toEqual({ '--carry-k': 1.05, '--carry-x': '-9.75px', '--carry-y': '-22.1px' });
    const backdrop = carriedVars('question', carry, BACKDROP);
    expect(Object.keys(backdrop).toSorted()).toEqual([...CARRY_VARS].toSorted());
    expect(CARRIED.split(', ')).toContain('.tq-back');
    // A layout the page does not know keeps the standard doorway: the carry is still applied to it.
    expect(carriedVars(undefined, carry, BACKDROP)['--doorway-shape']).toBe(carriedVars('verdict', carry, BACKDROP)['--doorway-shape']);
  });

  it('changes the box in one frame on every screen: no rule gives the stage box a transition or an animation', () => {
    // A box on a transition left the canvas behind at its old size until the box stopped, then the door jumped. The door carries its own picture from the old box to the new one (src/door/glide.ts).
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles', 'frame.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((rule) => ({ selector: (rule[1] ?? '').trim(), body: rule[2] ?? '' })).filter(({ selector }) => /\.tq-stage(?![\w-])/.test(selector));
    expect(rules.map(({ selector }) => selector)).toEqual(expect.arrayContaining(['.tq-stage', ".tq-root[data-layout='source'] > .tq-stage"]));
    for (const { selector, body } of rules) expect(body, selector).not.toMatch(/transition|animation/);
    for (const model of ONE_OF_EACH.values()) expect(drawn(model), model.screen).not.toContain('data-reframe');
  });
});
