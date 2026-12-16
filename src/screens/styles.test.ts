/**
 * What the stylesheets of this layer promise about touch and motion, read from their text: the
 * suite has no browser to press a control in. The films in the motion review show the rest.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MOTION, settleMs, springAt } from './motion';

const HERE = dirname(fileURLToPath(import.meta.url));
const sheet = (name: string): string => readFileSync(join(HERE, 'styles', `${name}.css`), 'utf8');
const motion = sheet('motion');

/** The sheets this test speaks for. The frame's own sheet (styles/frame.css) keeps the stage box and S02's corners. */
const SHEETS: Readonly<Record<string, string>> = { controls: sheet('controls'), motion, slab: sheet('slab'), type: sheet('type') };
const ALL = Object.values(SHEETS).join('\n');
const withoutComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');
const CODE = withoutComments(ALL);

/** Every rule as its selector and its body, at-rule blocks opened up. */
function rules(css: string): readonly { readonly selector: string; readonly body: string }[] {
  return [...withoutComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({ selector: (match[1] ?? '').trim(), body: match[2] ?? '' }));
}

describe('the pressed look', () => {
  it('is drawn from data-pressed and never from :active, which a finger sets late or not at all', () => {
    expect(CODE).not.toMatch(/:active\b/);
    expect(CODE).toMatch(/\[data-pressed\]/);
  });

  it('covers every kind of control: pill, chip, button, icon, the top bar, a sheet row, a Home label, an answer tile, a count tile', () => {
    const pressed = rules(ALL).filter((rule) => rule.selector.includes('[data-pressed]') && /transform:\s*scale\(var\(--press-scale\)\)/.test(rule.body));
    const covered = pressed.map((rule) => rule.selector).join(' ');
    for (const control of ['.tq-pill', '.tq-chip', '.tq-button', '.tq-icon', '.tq-quiet', '.tq-row-link', '.tq-label', '.tq-socket', '.tq-stair']) {
      expect(covered, control).toContain(control);
    }
  });

  it('is there in one frame: a pressed control has no transition into the look', () => {
    const pressed = rules(ALL).filter((rule) => rule.selector.includes('[data-pressed]') && rule.body.includes('transform'));
    expect(pressed.length).toBeGreaterThan(1);
    for (const rule of pressed.filter((entry) => !entry.body.includes('transform: none'))) expect(rule.body, rule.selector).toMatch(/transition:\s*none/);
  });

  it('gives a Home label, a bare word, a step back in value too: the scale alone is not seen on it', () => {
    expect(CODE).toMatch(/\.tq-label\[data-pressed\]\s*\{\s*color:\s*var\(--mist\);/);
  });

  it('presses the whole answer tile, not the picture in it', () => {
    expect(CODE).not.toMatch(/\.tq-socket[^,{]*\.tq-answer[^{]*\{[^}]*scale/);
    expect(CODE).not.toMatch(/\.tq-stair[^,{]*\.tq-stack[^{]*\{[^}]*scale/);
  });

  it('shows on S11 too, whose one control is the whole screen', () => {
    expect(CODE).toMatch(/\.tq-touch\[data-pressed\]/);
  });

  it('keeps a look under reduced motion, where a press does not move', () => {
    const reduced = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*)\}\s*$/.exec(withoutComments(motion))?.[1] ?? '';
    expect(reduced).toMatch(/\[data-pressed\]\s*\{[^}]*transform:\s*none;[^}]*opacity:\s*var\(--press-dim\)/);
  });
});

/** One coordinate of a cubic curve from 0 to 1 with inner control values `a` and `b`, at its parameter `t`. */
const along = (a: number, b: number, t: number): number => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;

/** Where a CSS cubic-bezier stands at time `x`, both in 0 to 1. */
function bezierAt(x1: number, y1: number, x2: number, y2: number, x: number): number {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    if (along(x1, x2, mid) < x) low = mid;
    else high = mid;
  }
  return along(y1, y2, (low + high) / 2);
}

const curveOf = (name: string): readonly number[] => (new RegExp(`${name}:\\s*cubic-bezier\\(([^)]*)\\)`).exec(motion)?.[1] ?? '').split(',').map(Number);
/** The tolerance `springEasing` settles to (src/screens/motion.ts), which sets how long its curve runs. */
const REST = 0.002;
/** How far the stand-in curve may stray from its spring: under one part in thirty of the travel. */
const CLOSE = 0.03;

describe('a browser without linear()', () => {
  it('gets a cubic curve for each spring, and the spring itself only where linear() is understood', () => {
    expect(withoutComments(motion)).toMatch(/@supports \(transition-timing-function: linear\(0, 1\)\)\s*\{\s*\.tq-root\s*\{\s*--press-curve: var\(--press-ease\);\s*--source-curve: var\(--source-ease\);/);
    // Outside that block no declaration names a linear() curve, so none is dropped where it is unknown.
    const outside = withoutComments(ALL).replace(/@supports \(transition-timing-function[\s\S]*?\}\s*\}/, '');
    expect(outside).not.toMatch(/var\(--(press|source)-ease\)/);
  });

  for (const [name, spring] of [
    ['--press-curve', MOTION.press],
    ['--source-curve', MOTION.source],
  ] as const) {
    it(`${name} follows its spring over the spring's own time`, () => {
      const [x1 = NaN, y1 = NaN, x2 = NaN, y2 = NaN] = curveOf(name);
      const seconds = settleMs(spring.response, spring.zeta, REST) / 1000;
      let highest = 0;
      for (let step = 1; step < 60; step += 1) {
        const x = step / 60;
        const value = bezierAt(x1, y1, x2, y2, x);
        highest = Math.max(highest, value);
        expect(Math.abs(value - springAt(spring.response, spring.zeta, x * seconds)), `at ${x}`).toBeLessThan(CLOSE);
      }
      // A press comes back to size and never past it. The slab keeps its one small overshoot.
      if (spring.zeta === 1) expect(highest).toBeLessThanOrEqual(1);
      else expect(highest).toBeGreaterThan(1);
    });
  }
});

describe('what these sheets animate', () => {
  it('is never a property that lays the page out again', () => {
    const LAYOUT = /\b(top|left|right|bottom|width|height|margin|padding|inset|font-size)\b/;
    for (const [name, css] of Object.entries(SHEETS)) {
      for (const rule of rules(css)) {
        const transitions = [...rule.body.matchAll(/transition(?:-property)?:\s*([^;]*);/g)].map((match) => match[1] ?? '');
        for (const value of transitions) expect(LAYOUT.test(value.replace(/var\([^)]*\)/g, '')), `${name}: ${rule.selector} { transition: ${value} }`).toBe(false);
      }
      const frames = [...withoutComments(css).matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)];
      for (const [, keyframes = '', body = ''] of frames) expect(LAYOUT.test(body.replace(/translateY\([^;]*;/g, '')), `${name}: @keyframes ${keyframes}`).toBe(false);
    }
  });

  it('has no rule that loops', () => {
    expect(CODE).not.toMatch(/infinite/);
  });
});
