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

  it('shows on S11 too, whose one control is the whole screen: the lens stands at its full value, in one frame', () => {
    const touched = rules(ALL).filter((rule) => rule.selector.includes('.tq-touch[data-pressed]'));
    expect(touched.length).toBe(1);
    expect(touched[0]?.selector).toContain(".tq-privacy[data-privacy='live']");
    expect(touched[0]?.body).toMatch(/opacity:\s*1;\s*transition:\s*none;/);
  });

  it('never draws the lens of S11 as off under a finger: the camera films until the lift, and the colour of the lens is its state', () => {
    for (const rule of rules(ALL).filter((entry) => entry.selector.includes('[data-pressed]') && entry.selector.includes('.tq-privacy'))) expect(rule.body, rule.selector).not.toMatch(/color/);
    // At rest the lens is drawn at the share of its value the screen gives it, which the pressed look lifts.
    expect(CODE).toMatch(/\.tq-privacy\s*\{[^}]*opacity:\s*var\(--rest, 1\);/);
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

describe('the top bar', () => {
  it('changes its lead as words change: the old one out over the 80 ms, the new one in', () => {
    expect(withoutComments(motion)).toMatch(/\.tq-top > \.is-going\s*\{\s*opacity:\s*0;\s*transition:\s*opacity var\(--out-ms\) linear;/);
    expect(withoutComments(motion)).toMatch(/\.tq-top > \.is-next\s*\{\s*animation:\s*tq-fade-in var\(--in-ms\)/);
  });

  it('brings a new lead in by the one 150 ms dissolve under reduced motion', () => {
    const reduced = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*)\}\s*$/.exec(withoutComments(motion))?.[1] ?? '';
    expect(reduced).toMatch(/\.tq-top > \.is-next\s*\{\s*animation:\s*tq-fade-in var\(--dissolve-ms\) linear both;/);
  });
});

const seated = rules(motion).filter((rule) => rule.selector.includes('data-swap') || rule.selector.includes('data-ink'));
const LEAVING_PARTS = ['out', 'off', 'gone'];
const ARRIVING_PARTS = ['stay', 'stand', 'in', 'words'];
const partsIn = (selector: string): readonly string[] => [...selector.matchAll(/\[data-swap='(\w+)'\]/g)].map((match) => match[1] ?? '');

describe('a seated swap', () => {
  it('stills the two layers and moves the pieces instead', () => {
    expect(withoutComments(motion)).toMatch(/\.tq-frame > \.tq-layer\[data-seated\]\s*\{\s*animation:\s*none;/);
  });

  it('draws the leaving layer on top only while a surface holds under it', () => {
    expect(withoutComments(motion)).toMatch(/\.tq-frame > \.tq-layer\.is-leaving\[data-over\]\s*\{\s*z-index:\s*1;/);
    expect(withoutComments(motion)).not.toMatch(/\.is-leaving\[data-seated\]\s*\{\s*z-index/);
  });

  it('has a rule for every part the swap writes, in both kinds of swap', () => {
    for (const mode of ["[data-seated='plain']", "[data-seated='quiet']"]) {
      const drawn = new Set(seated.filter((rule) => rule.selector.includes(mode) || rule.selector.includes('[data-seated] ')).flatMap((rule) => partsIn(rule.selector)));
      for (const part of [...LEAVING_PARTS, ...ARRIVING_PARTS]) expect(drawn.has(part), `${mode} ${part}`).toBe(true);
    }
  });

  it('draws a leaving part only in the leaving layer and an arriving part only in the arriving one', () => {
    // The layer that leaves now arrived a moment ago. A part of its arrival left on it (the ink of a button, the words
    // of a tile) must not be drawn again as it goes: it stood at full for the whole leave and was cut in one frame.
    expect(seated.length).toBeGreaterThan(10);
    for (const rule of seated) {
      const parts = partsIn(rule.selector);
      const arriving = parts.some((part) => ARRIVING_PARTS.includes(part)) || rule.selector.includes('[data-ink]');
      const leaving = parts.some((part) => LEAVING_PARTS.includes(part));
      expect(arriving && leaving, rule.selector).toBe(false);
      if (arriving) expect(rule.selector, rule.selector).toMatch(/^\.tq-layer:not\(\.is-leaving\)\[data-seated/);
      if (leaving) expect(rule.selector, rule.selector).toMatch(/^\.tq-layer\.is-leaving\[data-seated/);
    }
  });

  it('fades a leaving piece out over the 80 ms after its own wait, and keeps it gone', () => {
    const out = seated.find((rule) => rule.selector.includes("[data-seated='plain']") && partsIn(rule.selector).includes('out'));
    expect(partsIn(out?.selector ?? '')).toEqual(['out', 'off']);
    expect(out?.body).toMatch(/animation:\s*tq-fade-out var\(--out-ms\) linear var\(--wait, 0ms\) both;/);
  });

  it('brings a new piece in as words arrive, after its own wait, and lets it take no press before it is whole', () => {
    const into = seated.find((rule) => rule.selector.includes("[data-seated='plain']") && partsIn(rule.selector).includes('in'));
    expect(into?.body).toMatch(/tq-in var\(--in-ms\) cubic-bezier\(0\.2, 0, 0, 1\) var\(--wait, 0ms\) backwards,\s*tq-shut calc\(var\(--wait, 0ms\) \+ var\(--in-ms\)\) linear;/);
  });

  it('hides the old twin of a piece that stays, so the piece is drawn once and does not blink', () => {
    expect(withoutComments(motion)).toMatch(/\[data-swap='gone'\]\s*\{\s*visibility:\s*hidden;/);
    expect(withoutComments(motion)).toMatch(/\[data-swap='stay'\]\s*\{\s*animation:\s*none;/);
  });

  it('does not raise the slab again when it holds', () => {
    const stand = rules(motion).filter((rule) => rule.selector.includes("[data-swap='stand']"));
    expect(stand.length).toBeGreaterThan(0);
    for (const rule of stand) expect(rule.body, rule.selector).not.toMatch(/tq-rise/);
  });

  it('glides a closing source slab down alongside the returning door instead of fading it into an empty void, while keeping topic swaps and quiet dissolves fading in place', () => {
    expect(withoutComments(motion)).toMatch(/@keyframes tq-fall\s*\{\s*to\s*\{\s*transform:\s*translateY\(100%\);/);
    const fall = seated.find((rule) => rule.selector.includes('.tq-slab[data-source]') && rule.selector.includes(':not([data-over])'));
    expect(fall?.selector).toMatch(/^\.tq-layer\.is-leaving\[data-seated='plain'\]:not\(\[data-over\]\)/);
    expect(partsIn(fall?.selector ?? '')).toEqual(['out', 'off']);
    expect(fall?.body).toMatch(/animation:\s*tq-fall var\(--source-out-ms\)/);
  });

  it('keeps a quiet swap to the 150 ms and to opacity alone (L13)', () => {
    const quiet = rules(motion).filter((rule) => rule.selector.includes("[data-seated='quiet']"));
    expect(quiet.length).toBeGreaterThan(2);
    for (const rule of quiet) {
      expect(rule.body, rule.selector).not.toMatch(/tq-in\b|tq-rise|--in-ms|--out-ms|--source-ms|--press-ms/);
      const timed = /animation:\s*(?!none|\s)/.test(rule.body);
      const leaves = rule.selector.startsWith('.tq-layer.is-leaving');
      // A leaving piece has the whole dissolve, or its first half where something comes to its place.
      if (timed && leaves) expect(rule.body, rule.selector).toMatch(/tq-fade-out (var\(--dissolve-ms\)|calc\(var\(--dissolve-ms\) \/ 2\)) linear both;/);
      // An arriving piece waits at most for that half (src/screens/swap.test.ts) and has what is left of the 150 ms, so it ends with them.
      if (timed && !leaves) {
        expect(rule.body, rule.selector).toMatch(
          /(?:tq-(?:fade-in|ink-in) calc\(var\(--dissolve-ms\) - var\(--wait, 0ms\)\) linear var\(--wait, 0ms\) backwards(?:,\s*tq-shut var\(--dissolve-ms\) linear)?|tq-shut var\(--dissolve-ms\) linear);/,
        );
      }
    }
    expect(quiet.some((rule) => partsIn(rule.selector).includes('off') && rule.body.includes('calc(var(--dissolve-ms) / 2)'))).toBe(true);
  });

  it('keeps arriving and standing controls in a quiet swap shut to presses through the 150 ms dissolve', () => {
    const quiet = rules(motion).filter((rule) => rule.selector.includes("[data-seated='quiet']"));
    const shutIn = quiet.find((rule) => rule.selector.includes("[data-swap='in']:not(.tq-slab)"));
    const shutStand = quiet.find((rule) => rule.selector.endsWith("[data-swap='stand']"));
    const shutInk = quiet.find((rule) => rule.selector.includes("[data-swap='stand'][data-ink]"));
    expect(shutIn?.body).toMatch(/tq-shut var\(--dissolve-ms\) linear;/);
    expect(shutStand?.body).toMatch(/tq-shut var\(--dissolve-ms\) linear;/);
    expect(shutInk?.body).toMatch(/tq-shut var\(--dissolve-ms\) linear;/);
  });
});

describe('a verdict that keeps its own arrival', () => {
  it('waits as long as the swap wrote on its layer, and the 80 ms where nothing was written', () => {
    expect(withoutComments(motion)).toMatch(/\.tq-layer\.is-after\s*\{\s*animation-delay:\s*var\(--after, var\(--out-ms\)\);/);
  });
});
