/**
 * `index.html` draws the door's outline before any script has run, so it restates by hand what the app computes:
 * where the stage is, how the frame scales, the shape of the door and the names the app gives its elements. Each is
 * held to its source here. A change to the door, the frame or those names fails this test before a phone shows an
 * outline the door does not land on.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { DoorState } from '../contract';
import { CANVAS, FRAME, height, width } from '../contract/stage';
import { applyPose, buildDoorRig, visibleMeshes } from '../door/assembly';
import { makeCamera } from '../door/layout';
import { poseAt } from '../door/poses';
import { RULESET } from '../ruleset/ruleset';
import { AT_REST, arrive, shutBefore } from '../screens/doors';
import { describeScreen } from '../screens/model';
import { MOTION } from '../screens/motion';
import { Screen } from '../screens/Screen';
import { stateForSlug } from '../shot/fixtures';

const here = dirname(fileURLToPath(import.meta.url));
const read = (path: string): string => readFileSync(join(here, path), 'utf8');

const page = read('../../index.html');
const frameCss = read('../screens/styles/frame.css');
const pageCss = /<style>([\s\S]*?)<\/style>/.exec(page)?.[1] ?? '';

/** The declarations of a rule's block, by property. */
function declarations(block: string): ReadonlyMap<string, string> {
  const plain = block.replace(/\/\*[\s\S]*?\*\//g, '');
  return new Map([...plain.matchAll(/([\w-]+)\s*:\s*([^;]+);/g)].map(([, name = '', value = '']) => [name, value.trim().replace(/\s+/g, ' ')]));
}

/** Every declaration a sheet gives one selector on its own, a later rule over an earlier one. */
function ruleOf(css: string, selector: string): ReadonlyMap<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const blocks = [...css.matchAll(new RegExp(`^[ \\t]*${escaped}\\s*\\{((?:[^{}]|\\/\\*[\\s\\S]*?\\*\\/)*)\\}`, 'gm'))].map(([, block = '']) => block);
  return new Map(blocks.flatMap((block) => [...declarations(block)]));
}

/** The height a sheet gives a selector's `--vh` where the browser knows the dynamic viewport. */
const tallOf = (css: string, selector: string): string => new RegExp(`@supports \\(height: 100dvh\\) \\{\\s*\\${selector} \\{\\s*--vh: ([^;]+);`).exec(css)?.[1] ?? '';

const outline = ruleOf(pageCss, '.tq-outline');
const root = ruleOf(frameCss, '.tq-root');

type Point = readonly [x: number, y: number];

/** The outline as index.html draws it: one closed polygon in stage pixels. */
const drawn: readonly Point[] = (() => {
  const d = /<svg class="tq-outline"[^>]*>\s*<path d="M([^"]+)Z" \/>/.exec(page)?.[1] ?? '';
  return d.split('L').map((pair): Point => {
    const [x = Number.NaN, y = Number.NaN] = pair.split(' ').map(Number);
    return [x, y];
  });
})();

const VIEWPORT = { width: width(CANVAS), height: height(CANVAS) };
/** Rows the door's own edge is read on, per stage pixel. */
const ROWS_PER_PX = 4;
/** How far the drawn outline may stand from the door's edge. Under a pixel, a step between them cannot be seen. */
const OUTLINE_TOLERANCE_PX = 0.75;

/** The left and right edge of everything solid of the door, on each row of the stage, as the camera of this door sees it. */
function edgeOf(door: DoorState): readonly Point[] {
  const tier = 'mid';
  const rig = buildDoorRig(tier);
  const pose = poseAt(door, 0);
  applyPose(rig, pose, { tier, cameraBehind: false, pressed: null });
  const camera = makeCamera(pose.camera, VIEWPORT);
  // The floor, the shadow on it and the light through the doorway are not the door's body.
  const soft = [rig.backing, rig.feedShade, rig.ground, rig.dialRing, rig.blob, rig.beyond, rig.spill, rig.floorSpill];
  const rows = VIEWPORT.height * ROWS_PER_PX;
  const left = Array.from({ length: rows }, () => Number.POSITIVE_INFINITY);
  const right = Array.from({ length: rows }, () => Number.NEGATIVE_INFINITY);
  const vertex = new Vector3();
  for (const mesh of visibleMeshes(rig)) {
    if (soft.includes(mesh)) continue;
    mesh.updateWorldMatrix(true, false);
    const position = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.getIndex();
    const points: Point[] = [];
    for (let i = 0; i < position.count; i += 1) {
      vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).project(camera);
      points.push([((vertex.x + 1) / 2) * VIEWPORT.width, ((1 - vertex.y) / 2) * VIEWPORT.height]);
    }
    const corners = index === null ? position.count : index.count;
    const corner = (at: number): Point => points[index === null ? at : index.getX(at)] ?? [Number.NaN, Number.NaN];
    for (let triangle = 0; triangle < corners; triangle += 3) {
      for (let side = 0; side < 3; side += 1) {
        const [a, b] = [corner(triangle + side), corner(triangle + ((side + 1) % 3))];
        const [upper, lower] = a[1] < b[1] ? [a, b] : [b, a];
        const last = Math.min(rows - 1, Math.floor(lower[1] * ROWS_PER_PX));
        for (let row = Math.max(0, Math.ceil(upper[1] * ROWS_PER_PX)); row <= last; row += 1) {
          const y = row / ROWS_PER_PX;
          const x = lower[1] === upper[1] ? upper[0] : upper[0] + ((lower[0] - upper[0]) * (y - upper[1])) / (lower[1] - upper[1]);
          left[row] = Math.min(left[row] ?? x, x);
          right[row] = Math.max(right[row] ?? x, x);
        }
      }
    }
  }
  const edge: Point[] = [];
  for (let row = 0; row < rows; row += 1) {
    const [from = Number.NaN, to = Number.NaN] = [left[row], right[row]];
    if (Number.isFinite(from)) edge.push([from, row / ROWS_PER_PX], [to, row / ROWS_PER_PX]);
  }
  return edge;
}

/** How far a point is from the nearest side of a closed polygon. */
function distanceTo(polygon: readonly Point[], [x, y]: Point): number {
  let nearest = Number.POSITIVE_INFINITY;
  polygon.forEach(([ax, ay], at) => {
    const [bx, by] = polygon[(at + 1) % polygon.length] ?? [ax, ay];
    const along = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
    nearest = Math.min(nearest, Math.hypot(x - (ax + along * (bx - ax)), y - (ay + along * (by - ay))));
  });
  return nearest;
}

const HOME = arrive(AT_REST, null);

describe('the outline of index.html', () => {
  it.each([
    ['standing shut, as it is first drawn', arrive(shutBefore(HOME).from ?? AT_REST, null)],
    ['at rest, as S01 leaves it', HOME],
  ])('is the edge of the home door %s, to under a pixel', (_name, door) => {
    const edge = edgeOf(door);
    expect(drawn.length).toBeGreaterThan(8);
    expect(drawn.flat().every(Number.isFinite)).toBe(true);
    // Every point of the door's edge is on the outline, and every corner of the outline is on the door's edge.
    expect(Math.max(...edge.map((point) => distanceTo(drawn, point)))).toBeLessThan(OUTLINE_TOLERANCE_PX);
    const offEdge = drawn.map(([x, y]) => Math.min(...edge.map(([ex, ey]) => Math.hypot(x - ex, y - ey))));
    expect(Math.max(...offEdge)).toBeLessThan(OUTLINE_TOLERANCE_PX);
  });

  it('is drawn in the box of the stage, in its pixels', () => {
    expect(/<svg class="tq-outline" viewBox="([^"]+)"/.exec(page)?.[1]).toBe(`0 0 ${VIEWPORT.width} ${VIEWPORT.height}`);
    expect(['--fw', '--fh', '--ft', '--fb', '--stage-t', '--stage-w', '--stage-h'].map((name) => Number(outline.get(name)))).toEqual([
      FRAME.width,
      FRAME.height,
      FRAME.safeTop,
      FRAME.safeBottom,
      CANVAS.top,
      VIEWPORT.width,
      VIEWPORT.height,
    ]);
    const stage = ruleOf(frameCss, '.tq-stage');
    for (const side of ['left', 'top', 'width', 'height']) expect([side, outline.get(side)]).toEqual([side, stage.get(side)]);
    expect(outline.get('position')).toBe(root.get('position'));
  });

  it('scales with the frame by the rule of the frame', () => {
    const scale = ['--vh', '--inset-t', '--inset-b', '--room', '--content', '--u', '--spare', '--ox', '--oy'];
    expect(scale.map((name) => [name, outline.get(name)])).toEqual(scale.map((name) => [name, root.get(name)]));
    expect(tallOf(pageCss, '.tq-outline')).toBe('100dvh');
    expect(tallOf(pageCss, '.tq-outline')).toBe(tallOf(frameCss, '.tq-root'));
  });

  it('is Slate, takes no press and is not read out', () => {
    expect(outline.get('fill')).toBe(root.get('--slate'));
    expect(outline.get('pointer-events')).toBe('none');
    expect(page).toMatch(/<svg class="tq-outline"[^>]*aria-hidden="true"/);
  });

  it('stands after the app in the page, so it is drawn over the stage it leaves', () => {
    expect(page.indexOf('<svg class="tq-outline"')).toBeGreaterThan(page.indexOf('<div id="root">'));
  });

  it('leaves, and lets the words in, over the 150 ms of the cross-dissolve', () => {
    const quiet = `${MOTION.dissolveMs}ms`;
    expect(outline.get('transition')).toBe(`opacity ${quiet} linear, visibility 0s linear ${quiet}`);
    expect(ruleOf(pageCss, '.tq-frame').get('transition')).toBe(`opacity ${quiet} linear`);
  });

  it('is shown only where the page can tell that the stage is ready, and a shot keeps no trace of it', () => {
    expect(pageCss.replace(/\/\*[\s\S]*?\*\//g, '').split('@supports selector(:has(*))')[0]).toMatch(/\.tq-outline \{ display: none; \}\s*$/);
    expect(pageCss).toContain("html:has([data-door-stage='ready']) .tq-outline { opacity: 0; visibility: hidden; }");
    expect(pageCss).toContain('html:has(.is-still) .tq-outline { transition: none; }');
  });

  it('names the stage, the frame and the words as the app does', () => {
    expect(read('../door/Stage.tsx')).toContain("data-door-stage={ready ? 'ready' : 'starting'}");
    const model = describeScreen(stateForSlug('home'), 'en', RULESET);
    const markup = renderToStaticMarkup(createElement(Screen, { model, dispatch: () => undefined, still: true }));
    expect(markup).toContain('class="tq-root is-still"');
    expect(markup).toContain('<main class="tq-frame">');
    expect(markup).toMatch(/<div class="tq-layer"/);
    for (const name of ['.tq-frame', '.tq-layer', '.is-still', "[data-door-stage='ready']"]) expect(pageCss).toContain(name);
  });
});
