/**
 * The words of a verdict the door is delivering, read from the markup and the stylesheet. The suite has no DOM, so
 * what is held here is the wiring: `Screen` stages a verdict that mounts while the door owes its answer and nothing
 * else, the stylesheet holds back every word of that verdict that could tell the answer, and all of it sits inside
 * the no-preference query, so reduced motion keeps the one cross-dissolve.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ScreenModel } from '../contract';
import { MODELS } from '../contract/samples.models';
import { Screen } from './Screen';
import type { DoorWait } from './motion';

const MOTION_CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles', 'motion.css'), 'utf8');
const WAIT: DoorWait = { followMs: 75, struck: true };
const VERDICTS = Object.values(MODELS).filter((model) => model.layout === 'verdict');

const draw = (model: ScreenModel, wait: DoorWait | null): string => renderToStaticMarkup(createElement(Screen, { model, dispatch: () => undefined, wait }));
/** The opening tag of the one layer of words a first render draws. */
const layerTag = (markup: string): string => /<div class="tq-layer[^>]*>/.exec(markup)?.[0] ?? '';
const classesOf = (tag: string): readonly string[] => (/class="([^"]*)"/.exec(tag)?.[1] ?? '').split(' ');

/** The stylesheet without its comments, and the span of its no-preference query in that text. */
const RULES = MOTION_CSS.replace(/\/\*[\s\S]*?\*\//g, '');
const QUERY = '@media (prefers-reduced-motion: no-preference) {';
const queryStart = RULES.indexOf(QUERY);
const queryEnd = RULES.indexOf('\n}', queryStart);
/** The classes the stylesheet hides in a staged layer until it has landed. */
const HELD_BACK = (/\.tq-layer\.is-staged:not\(\.is-landed\) :is\(([^)]*)\) \{\s*visibility: hidden;/.exec(RULES)?.[1] ?? '').split(',').map((name) => name.trim().replace(/^\./, ''));
/** The draft line says nothing of the answer, and is the one part that stands through the wait. */
const STANDS = 'is-note';

/** Every run of text in a layer and every button, each with the classes of all the elements it sits in. */
function partsOf(markup: string): readonly { readonly what: string; readonly classes: readonly string[] }[] {
  const from = markup.indexOf('<div class="tq-layer');
  const parts: { what: string; classes: readonly string[] }[] = [];
  const open: (readonly string[])[] = [];
  let depth = 0;
  for (const token of markup.slice(from).matchAll(/<(\/?)([a-z0-9]+)([^>]*?)(\/?)>|([^<]+)/g)) {
    const [, closing, tag, attributes = '', selfClosing, text] = token;
    if (text !== undefined) {
      if (text.trim() !== '') parts.push({ what: text.trim(), classes: open.flat() });
      continue;
    }
    if (closing === '/') {
      open.pop();
      depth -= 1;
      if (depth === 0) break;
      continue;
    }
    const classes = classesOf(`<${tag}${attributes}>`);
    if (tag === 'button') parts.push({ what: `button ${classes.join('.')}`, classes: [...open.flat(), ...classes] });
    if (selfClosing === '/') continue;
    open.push(classes);
    depth += 1;
  }
  return parts;
}

describe('Screen: which words wait for the door', () => {
  it('stages a verdict that mounts while the door owes its answer, and hands its follow time to the stylesheet', () => {
    expect(VERDICTS.length).toBeGreaterThan(5);
    for (const model of VERDICTS) {
      const tag = layerTag(draw(model, WAIT));
      expect(classesOf(tag), model.screen).toContain('is-staged');
      expect(classesOf(tag), model.screen).not.toContain('is-landed');
      expect(tag, model.screen).toContain('--follow-ms:75ms');
      expect(tag, model.screen).toContain('--follow-step-ms:50ms');
    }
  });

  it('stages nothing when the door owes nothing, and no screen but a verdict when it does', () => {
    for (const model of Object.values(MODELS)) {
      expect(layerTag(draw(model, null)), model.screen).not.toMatch(/is-staged|--follow/);
      if (model.layout !== 'verdict') expect(layerTag(draw(model, WAIT)), model.screen).not.toMatch(/is-staged|--follow/);
    }
  });

  it('keeps leaving words at the wait they left in, so a verdict left before the door answered is not delivered on its way out', () => {
    // Words leave in a later render, which the suite cannot draw: the rule is `waitKept` (motion.test.ts), and the layer is held to using it.
    const screen = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'Screen.tsx'), 'utf8');
    expect(screen).toMatch(/const owed = waitKept\(leaving, left, wait\);\s*if \(owed !== left\) setLeft\(owed\);/);
    expect(screen).toMatch(/\.\.\.stagingOf\(arrival\.staged, owed\),/);
    // What a staged layer holds back stays hidden on its way out as well: the rule is not for arriving words only.
    expect(RULES).toMatch(/\.tq-layer\.is-staged:not\(\.is-landed\) :is\(/);
  });
});

describe('motion.css: the staging of a verdict', () => {
  it('sits whole inside the no-preference query, so reduced motion keeps the one cross-dissolve', () => {
    expect(queryStart).toBeGreaterThan(0);
    expect(queryEnd).toBeGreaterThan(queryStart);
    const marks = [...RULES.matchAll(/\.is-(?:staged|landed|eased)\b/g)].map((match) => match.index);
    expect(marks.length).toBeGreaterThan(5);
    for (const at of marks) expect(at > queryStart && at < queryEnd, RULES.slice(at, at + 60)).toBe(true);
  });

  it('holds back every word and every control of a staged verdict but the draft line, hidden and not merely clear', () => {
    expect(HELD_BACK).toEqual(expect.arrayContaining(['tq-key', 'tq-pill']));
    for (const model of VERDICTS) {
      const parts = partsOf(draw(model, WAIT));
      expect(parts.length, model.screen).toBeGreaterThan(3);
      const loose = parts.filter(({ classes }) => !classes.includes(STANDS) && !classes.some((name) => HELD_BACK.includes(name)));
      expect(loose.map(({ what }) => what), model.screen).toEqual([]);
      // The line that stands through the wait is there to stand: with it the screen is never without words.
      expect(parts.some(({ classes }) => classes.includes(STANDS)), model.screen).toBe(true);
    }
  });

  it('lands the key phrase and brings each following part in after it, in reading order', () => {
    const landed = RULES.slice(queryStart, queryEnd);
    expect(landed).toMatch(/\.tq-layer\.is-landed \.tq-key \{\s*animation: tq-land /);
    expect(landed).toMatch(/\.tq-layer\.is-landed\.is-eased \.tq-key \{\s*animation-name: tq-in;/);
    const turnOf = (name: string): number => Number(new RegExp(`\\.tq-layer\\.is-landed \\.${name} \\{\\s*--turn: (\\d);`).exec(landed)?.[1] ?? 0);
    expect([turnOf('tq-line'), turnOf('tq-dockline'), turnOf('tq-chip'), turnOf('tq-pill')]).toEqual([0, 1, 2, 3]);
    const follows = /\.tq-layer\.is-landed :is\(([^)]*)\) \{\s*animation: tq-follow [^;]*calc\(var\(--follow-ms\) \+ var\(--turn, 0\) \* var\(--follow-step-ms\)\) backwards;/.exec(landed)?.[1] ?? '';
    expect(follows.split(',').map((name) => name.trim().replace(/^\./, '')).toSorted()).toEqual(HELD_BACK.filter((name) => name !== 'tq-key').toSorted());
  });

  it('holds the staged draft line until the leaving draft line has faded out, without adding a wait when nothing left', () => {
    const staged = RULES.slice(queryStart, queryEnd);
    expect(staged).toMatch(/\.tq-layer\.is-staged \.is-note \{\s*animation: tq-fade-in var\(--out-ms\) linear min\(var\(--after, 0ms\), var\(--out-ms\)\) backwards;/);
  });
});
