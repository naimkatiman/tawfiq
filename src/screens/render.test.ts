/**
 * What `Screen` draws, read from its markup. The suite runs in node with no DOM, so these
 * tests are about the document: every string of the model is in it, nothing else is, each
 * control has a name, and the number field is there for the tap that needs it. What a press
 * sends is not covered here: it needs a browser.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ITEM_SLOT, WORDMARK, textsOf, type AppState, type Lang, type ScreenModel } from '../contract';
import type { Point } from '../contract/stage';
import { RULESET } from '../ruleset/ruleset';
import { SHOT_SLUGS, longestFoodFixture, stateForSlug } from '../shot/fixtures';
import { describeScreen } from './model';
import { finderPaths } from './place';
import { DIGITS_INPUT_ID, Screen } from './Screen';
import { Hyphened } from './parts/text';
import { FOOT_OUT, SCAN } from './targets';
import { BOTH, everyState, finished } from './support';

const EM_DASH = String.fromCharCode(0x2014);

const draw = (model: ScreenModel): string => renderToStaticMarkup(createElement(Screen, { model, dispatch: () => undefined, still: true }));

const ENTITIES: Readonly<Record<string, string>> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'", '&#39;': "'" };
const decode = (html: string): string => html.replace(/&(?:amp|lt|gt|quot|#x27|#39);/g, (entity) => ENTITIES[entity] ?? entity);

/** A hyphen drawn narrower (`Hyphened`) is still its word's hyphen: its two spans are not word breaks. A heading's full stop drawn closer (`Stopped`) is not a word break either. */
const joinDrawn = (markup: string): string =>
  markup
    .replace(/<span class="tq-hyphen">-<\/span>/g, '-')
    .replace(/<span class="tq-word">([^<]*)<\/span>/g, '$1')
    .replace(/<span class="tq-stop">\.<\/span>/g, '.');
/** The text a person can read: the markup without its tags. */
const readable = (markup: string): string => decode(joinDrawn(markup).replace(/<[^>]*>/g, '\uE000'));
/** Every `aria-label` and `placeholder`: what is said or shown without being a text node. */
const named = (markup: string): readonly string[] => [...markup.matchAll(/(?:aria-label|placeholder)="([^"]*)"/g)].map((match) => decode(match[1] ?? ''));
/** A heading or a line a screen reader meets in its place and nobody sees: the live line has a role and is not one of them. */
const UNSEEN = /<(h1|p) class="tq-hidden">([^<]*)<\/\1>/g;
const unseen = (markup: string): readonly string[] => [...markup.matchAll(UNSEEN)].map((match) => decode(match[2] ?? ''));
/** The words a person can see: the readable text with every hidden element taken out first. */
const visible = (markup: string): string => readable(markup.replace(/<(\w+) class="tq-hidden"[^>]*>[^<]*<\/\1>/g, '')).replace(/\uE000/g, ' ').replace(/\s+/g, ' ');

interface Drawn {
  readonly model: ScreenModel;
  readonly markup: string;
  readonly label: string;
}

/** Each distinct thing to draw, once: two states that differ only in what the door does give the same document. */
function drawn(states: readonly AppState[], ruleset = RULESET, langs: readonly Lang[] = BOTH): readonly Drawn[] {
  const distinct = new Map<string, Drawn>();
  for (const state of states) {
    for (const lang of langs) {
      const model = describeScreen(state, lang, ruleset);
      const what = JSON.stringify({ ...model, door: model.door.visible, backdrop: model.backdrop.kind });
      if (!distinct.has(what)) distinct.set(what, { model, markup: draw(model), label: `${model.screen} ${lang} ${JSON.stringify(state.phase)}` });
    }
  }
  return [...distinct.values()];
}

const SHOTS = drawn(SHOT_SLUGS.map((slug) => stateForSlug(slug, longestFoodFixture())));
const EVERY = [...drawn(everyState(RULESET)), ...drawn(everyState(finished(RULESET)), finished(RULESET), ['en'])];
const ALL = [...SHOTS, ...EVERY];

/** The pieces a string is drawn as: a sentence with a slot is drawn around its record phrase. */
const pieces = (text: string): readonly string[] => text.split(ITEM_SLOT).flatMap((part) => part.split(/\s+/)).filter((word) => word.length > 0);

/** A circular arc of drawn path data. */
interface Arc {
  readonly centre: Point;
  readonly radius: number;
}

/** One subpath of drawn path data: its centre line point by point, each arc traced along its turn, and its arcs. */
interface Run {
  readonly points: readonly Point[];
  readonly arcs: readonly Arc[];
}

/** How many numbers each command takes, one set to a command, as the screens write them. */
const ARITY: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, A: 7, Z: 0 };
/** Each arc is traced in this many steps along its turn. */
const ARC_STEPS = 16;

/**
 * Path data read back into runs: M, L, H, V and A, absolute or relative, one set of numbers to each, and Z. An arc is a
 * circle's, its centre found from its ends, radius and flags as SVG 1.1 finds it (appendix F.6.5), and a sweep flag of 1
 * turns it clockwise on the screen. Anything else throws, so a test never measures a path it misread.
 */
function readPath(d: string): readonly Run[] {
  const runs: { readonly points: Point[]; readonly arcs: Arc[] }[] = [];
  let at: Point = { x: 0, y: 0 };
  for (const [command = '', letter = ''] of d.matchAll(/([MLHVAZ])[^MLHVAZ]*/gi)) {
    const kind = letter.toUpperCase();
    const values = [...command.matchAll(/-?(?:\d+\.?\d*|\.\d+)/g)].map((match) => Number(match[0]));
    const run = runs.at(-1);
    if (values.length !== ARITY[kind] || (kind !== 'M' && run === undefined)) throw new Error(`path data the tests do not read: ${command}`);
    if (kind === 'Z') {
      at = run?.points[0] ?? at;
      continue;
    }
    const base = letter === kind ? { x: 0, y: 0 } : at;
    const [a = 0, b = 0, rotation = 0, large = 0, sweep = 0, x = 0, y = 0] = values;
    const to: Point = kind === 'H' ? { x: base.x + a, y: at.y } : kind === 'V' ? { x: at.x, y: base.y + a } : kind === 'A' ? { x: base.x + x, y: base.y + y } : { x: base.x + a, y: base.y + b };
    if (kind === 'M') runs.push({ points: [to], arcs: [] });
    else if (kind !== 'A') run?.points.push(to);
    else {
      if (a !== b || rotation !== 0) throw new Error(`an arc that is not a circle's: ${command}`);
      const half = { x: (at.x - to.x) / 2, y: (at.y - to.y) / 2 };
      const chord = Math.hypot(half.x, half.y);
      const k = ((large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, a ** 2 - chord ** 2))) / chord;
      const centre = { x: (at.x + to.x) / 2 + k * half.y, y: (at.y + to.y) / 2 - k * half.x };
      const start = Math.atan2(at.y - centre.y, at.x - centre.x);
      const end = Math.atan2(to.y - centre.y, to.x - centre.x);
      const whole = 2 * Math.PI;
      const turn = sweep === 1 ? (((end - start) % whole) + whole) % whole : -((((start - end) % whole) + whole) % whole);
      const along = Array.from({ length: ARC_STEPS - 1 }, (_, i): Point => {
        const angle = start + (turn * (i + 1)) / ARC_STEPS;
        return { x: centre.x + a * Math.cos(angle), y: centre.y + a * Math.sin(angle) };
      });
      run?.points.push(...along, to);
      run?.arcs.push({ centre, radius: a });
    }
    at = to;
  }
  return runs;
}

/** S02's scan corners as drawn, in frame px: the svg's placed box (`at`) and its viewBox carry its own px onto the frame. */
function scanCorners(markup: string): { readonly stroke: number; readonly cap: string | undefined; readonly runs: readonly Run[] } {
  const found = /<svg class="tq-at tq-scan"([^>]*)><path d="([^"]+)"><\/path><\/svg>/.exec(markup);
  if (found === null) throw new Error('no scan corners are drawn');
  const [, attributes = '', d = ''] = found;
  const read = (pattern: RegExp): string | undefined => pattern.exec(attributes)?.[1];
  const [left = Number.NaN, top = Number.NaN, wide = Number.NaN, tall = Number.NaN] = ['l', 't', 'w', 'h'].map((name) => Number(read(new RegExp(`--${name}:(-?[\\d.]+)`))));
  const [vx = Number.NaN, vy = Number.NaN, vw = Number.NaN, vh = Number.NaN] = (read(/viewBox="([^"]*)"/) ?? '').split(' ').map(Number);
  const scale = wide / vw;
  if (!(Math.abs(tall / vh - scale) < 1e-9)) throw new Error(`the scan corners are not drawn at one scale: ${attributes}`);
  const onFrame = (point: Point): Point => ({ x: left + (point.x - vx) * scale, y: top + (point.y - vy) * scale });
  return {
    stroke: Number(read(/stroke-width="([^"]*)"/)) * scale,
    cap: read(/stroke-linecap="([^"]*)"/),
    runs: readPath(d).map((run) => ({ points: run.points.map(onFrame), arcs: run.arcs.map((arc) => ({ centre: onFrame(arc.centre), radius: arc.radius * scale })) })),
  };
}

describe('every string of the model is on the screen', () => {
  it('draws each counted string and each record phrase as text', () => {
    for (const { model, markup, label } of ALL) {
      const text = readable(markup).replace(/\uE000/g, ' ').replace(/\s+/g, ' ');
      for (const entry of textsOf(model)) {
        if (entry.role === 'aria' || (model.layout === 'type' && entry.slot === 'submit')) continue;
        const wanted = pieces(entry.text).join(' ');
        const found = text.includes(wanted) || pieces(entry.text).every((word) => text.includes(word));
        if (!found) expect.fail(`${label}: "${entry.text}" (${entry.slot}) is not drawn`);
      }
    }
  });

  it('gives each string a screen reader alone hears to a control or to the live line', () => {
    for (const { model, markup, label } of ALL) {
      const names = named(markup);
      for (const entry of textsOf(model).filter((candidate) => candidate.role === 'aria')) {
        if (entry.slot === 'announce') expect(readable(markup), label).toContain(entry.text);
        // A line the door acts out is no control's name: it stays where it stood in the document, unseen.
        else if (model.layout === 'sense' && (entry.slot === 'instruction' || entry.slot === 'hint')) expect(unseen(markup), `${label}: ${entry.slot}`).toContain(entry.text);
        else expect(names, `${label}: ${entry.slot}`).toContain(entry.text);
      }
    }
  });

  it('draws no word of a line the door acts out, and keeps it as the heading or the line a screen reader meets', () => {
    const base = describeScreen(stateForSlug('qibla-find'), 'en', RULESET);
    if (base.layout !== 'sense' || base.hint === null) throw new Error('the qibla dial shot shows an instruction and a hint');
    const { instruction, hint } = base;
    const drawnAs = (acted: typeof base.acted): string => draw({ ...base, acted });
    const inWords = drawnAs({ instruction: false, hint: false });
    expect(visible(inWords)).toContain(instruction);
    expect(visible(inWords)).toContain(hint);
    expect(unseen(inWords)).toEqual([]);
    const headingActed = drawnAs({ instruction: true, hint: false });
    expect(headingActed).toContain(`<h1 class="tq-hidden">${instruction}</h1>`);
    expect(visible(headingActed)).not.toContain(instruction);
    expect(visible(headingActed)).toContain(hint);
    const hintActed = drawnAs({ instruction: false, hint: true });
    expect(hintActed).toContain(`<p class="tq-hidden">${hint}</p>`);
    expect(visible(hintActed)).not.toContain(hint);
    expect(visible(hintActed)).toContain(instruction);
    // Nothing else on the screen moves or changes for it: the two documents differ by that one element.
    expect(hintActed.replace(`<p class="tq-hidden">${hint}</p>`, '')).toBe(inWords.replace(new RegExp(`<p class="tq-at tq-passing[^>]*>${hint}</p>`), ''));
    expect(draw({ ...base, hint: null, acted: { instruction: false, hint: true } })).not.toContain('<p class="tq-hidden">');
  });

  it('leaves to the door exactly the lines it acts out, in both languages, each unseen and still said', () => {
    // Screen, language and the line, for every line no screen draws. Everything else on an instrument screen is in words.
    const left = new Set<string>();
    for (const { model, markup, label } of ALL) {
      if (model.layout !== 'sense') continue;
      const lines = [model.acted.instruction ? model.instruction : null, model.acted.hint ? model.hint : null].filter((line): line is string => line !== null);
      for (const line of lines) {
        left.add(`${model.screen} ${model.lang} ${line}`);
        expect(visible(markup), label).not.toContain(line);
        expect(unseen(markup), label).toContain(line);
      }
      const inWords = [model.acted.instruction ? null : model.instruction, model.acted.hint ? null : model.hint].filter((line): line is string => line !== null);
      for (const line of inWords) expect(visible(markup), label).toContain(line);
    }
    expect([...left].sort()).toEqual([
      'S10 en Turn sideways',
      'S10 ms Pusing mengiring',
      'S23 en Getting ready',
      'S23 ms Sedang bersedia',
      'S24 en Looking it up',
      'S24 ms Sedang menyemak',
    ]);
  });

  it('draws no word that is not in the model', () => {
    for (const { model, markup, label } of ALL) {
      const known = new Set([WORDMARK, ...textsOf(model).flatMap((entry) => pieces(entry.text))]);
      const words = readable(markup).split(/[\uE000\s]+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
      const strays = words.filter((word) => !known.has(word));
      expect(strays, label).toEqual([]);
    }
  });

  it('holds no em dash and no placeholder braces', () => {
    for (const { markup, label } of ALL) {
      expect(markup.includes(EM_DASH), label).toBe(false);
      expect(readable(markup).includes('{'), label).toBe(false);
    }
  });
});

describe('the document', () => {
  it('has one heading on every screen that says something, and none on S11', () => {
    for (const { model, markup, label } of ALL) {
      const headings = markup.match(/<h1[\s>]/g)?.length ?? 0;
      // S09's "Film this prayer" is its title since cook round 11.
      if (model.layout === 'watch' || model.layout === 'home') expect(headings, label).toBe(0);
      else if (model.layout === 'source') expect(headings, label).toBe(model.topic === 'ruleset' ? 1 : 0);
      else expect(headings, label).toBe(1);
    }
  });

  it('is in the language of the model, with the toggle in the language it names', () => {
    for (const { model, markup, label } of SHOTS) {
      expect(markup.startsWith(`<div class="tq-root is-still" style=`), label).toBe(true);
      expect(markup, label).toContain(` lang="${model.lang}" data-screen="${model.screen}" data-layout="${model.layout}"`);
      if (model.top !== null) expect(markup, label).toMatch(new RegExp(`<button[^>]*lang="${model.top.toggle.to}"[^>]*>${model.top.toggle.label}</button>`));
    }
  });

  it('names every control: a button with no words has a label', () => {
    for (const { model, markup, label } of ALL) {
      for (const [whole, attributes, inner] of markup.matchAll(/<button([^>]*)>(.*?)<\/button>/gs)) {
        const words = readable(inner ?? '').replace(/\uE000/g, '').trim();
        const labelled = /aria-label="[^"]+"|aria-labelledby="[^"]+"/.test(attributes ?? '');
        // The submit button of the number field is empty and disabled on every screen but S26.
        const dormant = /disabled=""/.test(attributes ?? '') && /type="submit"/.test(attributes ?? '') && model.layout !== 'type';
        // The touch surface of S11 keeps its name only while the note is up at first render.
        const surface = /tq-touch/.test(attributes ?? '') && model.layout === 'watch' && model.note === null;
        if (words.length === 0 && !labelled && !dormant && !surface) expect.fail(`${label}: a control has no name: ${whole.slice(0, 120)}`);
      }
    }
  });

  it('opens every outside page in a new tab that cannot reach back, and only over https', () => {
    let links = 0;
    for (const { markup, label } of ALL) {
      for (const [, attributes] of markup.matchAll(/<a([^>]*)>/g)) {
        expect(attributes, label).toMatch(/href="https:\/\/[^"]+"/);
        expect(attributes, label).toContain('target="_blank"');
        expect(attributes, label).toContain('rel="noopener noreferrer"');
        links += 1;
      }
    }
    expect(links).toBeGreaterThan(100);
  });

  it('keeps the number field mounted on every screen, so the tap that opens S26 can focus it (L24)', () => {
    for (const { model, markup, label } of ALL) {
      const field = new RegExp(`<input[^>]*id="${DIGITS_INPUT_ID}"[^>]*>`).exec(markup)?.[0];
      expect(field, label).toBeDefined();
      if (field === undefined) continue;
      expect(field, label).toContain('inputMode="numeric"');
      expect(field, label).toContain('maxLength="14"');
      expect(field.includes('tabindex="0"') || field.includes('tabIndex="0"'), label).toBe(model.layout === 'type');
      expect(markup.includes('<form class="tq-digits" data-open="true"'), label).toBe(model.layout === 'type');
    }
  });

  it('draws the top bar on every screen but S11, with the wordmark on S01 only', () => {
    for (const { model, markup, label } of ALL) {
      expect(markup.includes('tq-wordmark'), label).toBe(model.screen === 'S01');
      expect(markup.includes('class="tq-top"'), label).toBe(model.screen !== 'S11');
      if (model.top !== null) expect(markup.includes('tq-indicator'), label).toBe(model.top.privacy === 'live');
    }
  });

  it('draws the top bar lens only while a camera or a sensor is live, and nothing in its place when off (cook round 33)', () => {
    const lit = new Set<string>();
    for (const { model, markup, label } of ALL) {
      if (model.top === null) continue;
      const lens = markup.includes('class="tq-at tq-indicator"');
      expect(lens, label).toBe(model.top.privacy === 'live');
      expect(markup, label).not.toContain('data-privacy="off"');
      if (lens) lit.add(model.screen);
    }
    expect([...lit].sort()).toEqual(['S02', 'S10', 'S14']);
  });

  it('sets the chip over the way out on every verdict and sealed screen, a Small chip on its row, the way out the primary (cook rounds 15, 17 and 18)', () => {
    for (const { model, markup, label } of ALL) {
      if (model.layout !== 'verdict' && model.layout !== 'sealed') continue;
      if (model.chip !== null) expect(markup, label).toContain('class="tq-chip tq-cite tq-small tq-at tq-foot"');
      expect(markup, label).toContain('class="tq-at tq-pill tq-body tq-foot is-primary"');
      expect(markup, label).not.toContain('tq-dock"');
      if (model.dock !== null) expect(markup, label).toContain('class="tq-at tq-dockline tq-body is-hush tq-dimmable"');
    }
  });

  it('runs the way out of every verdict and sealed screen gutter to gutter on its row (cook round 25, round 22 restored)', () => {
    const style = `style="--t:${FOOT_OUT.top};--h:${FOOT_OUT.bottom - FOOT_OUT.top};--l:${FOOT_OUT.left};--w:${FOOT_OUT.right - FOOT_OUT.left}"`;
    for (const { model, markup, label } of ALL) {
      if (model.layout !== 'verdict' && model.layout !== 'sealed') continue;
      expect(markup, label).toContain(`class="tq-at tq-pill tq-body tq-foot is-primary" ${style}`);
    }
  });

  it('keeps the status of a chip whole when the source name is long', () => {
    for (const { model, markup, label } of ALL) {
      const chip = 'chip' in model ? model.chip : null;
      if (chip === null) continue;
      const status = chip.text.slice(chip.text.lastIndexOf(' · '));
      expect(markup, label).toContain(`<span class="tq-chip-status">${status}</span>`);
    }
  });

  it('draws each answer as a picture of itself in one footprint, two different pictures, no text in either (cook rounds 15 and 17)', () => {
    for (const { model, markup, label } of ALL) {
      if (model.layout !== 'question') continue;
      const wells = [...markup.matchAll(/<span class="tq-well">(.*?)<\/span>/g)].map((match) => match[1] ?? '');
      expect(wells, label).toHaveLength(2);
      for (const well of wells) {
        expect(well, label).toMatch(/^<svg class="tq-glyph tq-answer( is-pose)?"[^>]*aria-hidden="true"/);
        expect(well, label).not.toMatch(/<text/);
      }
      expect(wells[0], label).not.toBe(wells[1]);
      // Both tiles are one neutral tile until pressed; the answers keep their names for the stylesheet (cook round 19).
      expect(markup.indexOf('data-answer="hollow"'), label).toBeGreaterThan(-1);
      expect(markup.indexOf('data-answer="solid"'), label).toBeGreaterThan(markup.indexOf('data-answer="hollow"'));
      expect(markup.includes('aria-label="Listen"') || markup.includes('aria-label="Dengar"'), label).toBe(model.speak !== null);
    }
  });

  it('sets the privacy words Small, the quiet line under a flat door and Porcelain under the dial, a caption under the instruction (S02, S14, cook rounds 9, 18, 19 and 21)', () => {
    for (const { model, markup, label } of ALL) {
      if (model.layout !== 'sense' || model.note === null) continue;
      const tone = model.screen === 'S14' ? '' : ' is-hush';
      expect(markup, label).toMatch(new RegExp(`<p class="tq-at tq-passing tq-small${tone} tq-centre tq-one" style="[^"]*">${model.note}</p>`));
    }
  });

  it('marks where the code goes with four corners on S02 alone, value only, with no words (cook round 19)', () => {
    expect(ALL.some(({ model }) => model.screen === 'S02')).toBe(true);
    for (const { model, markup, label } of ALL) {
      const scan = /<svg class="tq-at tq-scan"[^>]*aria-hidden="true"[^>]*><path d="[^"]+"><\/path><\/svg>/;
      if (model.screen === 'S02') expect(markup, label).toMatch(scan);
      else expect(markup.includes('tq-scan'), label).toBe(false);
    }
  });

  // Cook round 62: the corners carry weight on the scan box (targets.ts `SCAN`): each one's outer edge runs on the box and,
  // round ended, it reaches `arm` + `stroke` along both edges from the box's corner, its inner edge still turning a corner.
  it('draws each corner of S02 as a round-ended stroke on the scan box, reaching arm and stroke along both edges', () => {
    expect(ALL.some(({ model }) => model.screen === 'S02')).toBe(true);
    const { box } = SCAN;
    const reach = SCAN.arm + SCAN.stroke;
    for (const { model, markup, label } of ALL) {
      if (model.screen !== 'S02') continue;
      const { stroke, cap, runs } = scanCorners(markup);
      // Round ends and joins grow the centre line by half the stroke all round, so a corner's ink is its box grown that much.
      expect(cap, label).toBe('round');
      expect(runs, label).toHaveLength(4);
      const seen = new Set<string>();
      for (const { points, arcs } of runs) {
        const xs = points.map((point) => point.x);
        const ys = points.map((point) => point.y);
        const ink = { left: Math.min(...xs) - stroke / 2, right: Math.max(...xs) + stroke / 2, top: Math.min(...ys) - stroke / 2, bottom: Math.max(...ys) + stroke / 2 };
        const onLeft = ink.left + ink.right < box.left + box.right;
        const onTop = ink.top + ink.bottom < box.top + box.bottom;
        const corner = `the ${onTop ? 'top' : 'bottom'} ${onLeft ? 'left' : 'right'} corner`;
        seen.add(corner);
        const wanted = {
          left: onLeft ? box.left : box.right - reach,
          right: onLeft ? box.left + reach : box.right,
          top: onTop ? box.top : box.bottom - reach,
          bottom: onTop ? box.top + reach : box.bottom,
        };
        for (const side of ['left', 'right', 'top', 'bottom'] as const) expect(ink[side], `${label}: ${corner}, its ink's ${side} edge`).toBeCloseTo(wanted[side], 6);
        expect(arcs, `${label}: ${corner}`).toHaveLength(1);
        for (const arc of arcs) expect(arc.radius - stroke / 2, `${label}: ${corner}, its inner edge's radius`).toBeGreaterThan(0);
      }
      expect(seen.size, label).toBe(4);
    }
  });

  // Cook round 62: the finder's clear window (place.ts `finderWindow`) rounds about the drawn corners' own centres, so its
  // clear edge follows each corner round its turn: at the top left both centres stand at about (146, 423).
  it('rounds the clear scan window of S02 about the centres of the corners drawn over it', () => {
    expect(ALL.some(({ model }) => model.screen === 'S02')).toBe(true);
    const window = readPath(finderPaths().dim).flatMap((run) => run.arcs);
    expect(window).toHaveLength(4);
    for (const { model, markup, label } of ALL) {
      if (model.screen !== 'S02') continue;
      const arcs = scanCorners(markup).runs.flatMap((run) => run.arcs);
      expect(arcs, label).toHaveLength(4);
      for (const { centre } of window) {
        const apart = Math.min(...arcs.map((arc) => Math.hypot(arc.centre.x - centre.x, arc.centre.y - centre.y)));
        expect(apart, `${label}: the window's round about (${centre.x}, ${centre.y})`).toBeLessThan(0.01);
      }
    }
  });

  // Cook round 62: the finder stays mounted on every screen, so it fades as the scrim leaves looking, and is on behind S02 alone.
  it('lays the scan view\'s shade over the camera image of S02 alone, with no words in it (cook round 62)', () => {
    expect(ALL.some(({ model }) => model.screen === 'S02')).toBe(true);
    for (const { model, markup, label } of ALL) {
      const finder = /<svg class="tq-finder" data-on="(true|false)"[^>]*aria-hidden="true"[^>]*>(.*?)<\/svg>/.exec(markup);
      expect(finder, label).not.toBeNull();
      expect(finder?.[1], label).toBe(String(model.screen === 'S02'));
      expect(finder?.[2], label).not.toMatch(/<text|<foreignObject/);
      expect([...(finder?.[2] ?? '').matchAll(/<path [^>]*fill-rule="evenodd"/g)], label).toHaveLength(2);
    }
  });

  // Cook round 64 (round 62 review M2): S02's corners show only while the door looks with no read, so they leave behind
  // the leaves on a first read (styles/frame.css).
  it("shows S02's corners while the door looks with no read, and not on a first read", () => {
    const seen = new Set<string>();
    const firstRead = describeScreen({ ...stateForSlug('food-look'), phase: { at: 'foodLook', read: 'first', fresh: true } }, 'en', RULESET);
    for (const { model, markup, label } of [...ALL, { model: firstRead, markup: draw(firstRead), label: 'S02 on a first read' }]) {
      if (model.screen !== 'S02') continue;
      const show = /<svg class="tq-at tq-scan" data-show="(true|false)"/.exec(markup);
      expect(show, label).not.toBeNull();
      const { stance } = model.door;
      const looking = stance.pose === 'looking' && stance.read === 'none';
      expect(show?.[1], label).toBe(String(looking));
      seen.add(stance.pose === 'looking' ? stance.read : stance.pose);
    }
    expect(seen).toEqual(new Set(['none', 'first']));
  });

  // Cook round 64 (round 62 review L1): on a layout that gives the door air the finder takes the stage's move, written
  // on it, so it fades where the door now stands; on every other layout it stands as drawn.
  it('moves the finder with the stage on a question, and nowhere else', () => {
    for (const { model, markup, label } of ALL) {
      const style = /<svg class="tq-finder" data-on="(?:true|false)" viewBox="[^"]*"( style="([^"]*)")?/.exec(markup);
      expect(style, label).not.toBeNull();
      const moved = style?.[2] ?? null;
      if (model.layout === 'question' || model.layout === 'start') expect(moved, label).toMatch(/^transform:translate\(calc\(-?[\d.]+ \* var\(--u\)\), calc\(-?[\d.]+ \* var\(--u\)\)\) scale\(0\.92\);transform-origin:0 0$/);
      else expect(moved, label).toBeNull();
    }
  });

  it('sets quoted Arabic right to left in its own face, and nothing else', () => {
    for (const { model, markup, label } of ALL) {
      const arabic = model.layout === 'source' && model.governing?.script === 'ar';
      expect(markup.includes('class="tq-arabic tq-balance" lang="ar" dir="rtl"'), label).toBe(arabic);
    }
  });
});

describe('a hyphen', () => {
  const hyphened = (text: string): string => renderToStaticMarkup(createElement(Hyphened, { text }));

  it('is drawn narrower inside a word kept whole, and the text is unchanged', () => {
    expect(hyphened('Minhaj al-Talibin · draft')).toBe('Minhaj <span class="tq-word">al<span class="tq-hyphen">-</span>Talibin</span> · draft');
    expect(hyphened('E-number or brand')).toBe('<span class="tq-word">E<span class="tq-hyphen">-</span>number</span> or brand');
    expect(readable(hyphened('Al-Kafi 2048 · draft'))).toBe('Al-Kafi 2048 · draft');
  });

  it('leaves text with no hyphen as it was', () => {
    expect(hyphened('Quran 2:173 · draft')).toBe('Quran 2:173 · draft');
  });

  it('reaches the chip of every screen that cites a hyphened source', () => {
    const chips = SHOTS.flatMap(({ markup }) => [...markup.matchAll(/<span class="tq-chip-name">(.*?)<\/span><span class="tq-chip-status">/gs)].map((match) => match[1] ?? ''));
    const hyphenedChips = chips.filter((inner) => readable(inner).includes('-'));
    expect(hyphenedChips.length).toBeGreaterThan(0);
    for (const inner of hyphenedChips) expect(inner).toContain('<span class="tq-hyphen">-</span>');
  });
});
