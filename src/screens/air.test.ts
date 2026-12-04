/**
 * Cook round 54 B: on a question and on S09's choice the door is drawn smaller and centred between the header and the
 * cards, by the stage box alone, and the scrim's doorway is cut where that box draws it. Every other screen keeps the
 * standard stage. Read from what the root of `Screen` carries, the way the stylesheet reads it.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ScreenModel } from '../contract';
import { LAYOUTS } from '../contract/screen';
import { CANVAS, CENTRE_X, DOOR, QUESTION, height, type Point } from '../contract/stage';
import { RULESET } from '../ruleset/ruleset';
import { Screen } from './Screen';
import { airVars, doorwayShape, doorwayWindow, reframes, rootVars, type Style } from './place';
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

  it('changes the box in one frame exactly when two screens draw the door in different boxes', () => {
    const boxOf = (layout: Layout): string => `${varsOf(layout)['--stage-t']} ${varsOf(layout)['--stage-h']}`;
    for (const from of LAYOUTS) {
      for (const to of LAYOUTS) expect(reframes(from, to), `${from} to ${to}`).toBe(boxOf(from) !== boxOf(to));
    }
    expect(reframes('verdict', 'source')).toBe(false);
  });
});
