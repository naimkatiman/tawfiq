/**
 * What the page does with the stage's two messages (parts/hooks.ts): the carry of a door on its way between two stage
 * boxes, put on the parts that are drawn in register with it and taken off them again when it lands, and the wait of
 * the arriving words for a door that is still on its way home from the source view. Run against stand-in elements, and
 * against the stylesheet's own rules, which are what turn the marks into something seen.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { StageCarry } from '../contract/stage';
import { carryParts, holdWords, type StagePage, type StagePart } from './parts/hooks';
import { CARRIED, CARRY_VARS, carriedVars } from './place';

/** A stand-in element: its classes, its `data-` attributes, its inline custom properties and the layer it stands in. */
interface Part extends StagePart {
  readonly classes: Set<string>;
  readonly props: Map<string, string>;
}

function part(classes: string, layer: Part | null = null, layout?: string): Part {
  const [names, props] = [new Set(classes.split(' ')), new Map<string, string>()];
  const dataset: DOMStringMap = layout === undefined ? {} : { layout };
  /** One compound selector: `.class`, `[data-name]`, `[data-name='value']` and `:not(.class)`, as the hooks write them. */
  const matchesOne = (selector: string): boolean =>
    [...selector.matchAll(/:not\(\.([\w-]+)\)|\.([\w-]+)|\[data-([\w-]+)(?:='(\w*)')?\]/g)].every(([, without, withClass, data, value]) => {
      if (without !== undefined) return !names.has(without);
      if (withClass !== undefined) return names.has(withClass);
      return data !== undefined && data in dataset && (value === undefined || dataset[data] === value);
    });
  return {
    classes: names,
    props,
    dataset,
    style: {
      setProperty: (name: string, value: string | null) => void props.set(name, value ?? ''),
      removeProperty: (name: string) => {
        const before = props.get(name) ?? '';
        props.delete(name);
        return before;
      },
    },
    matches: (selector) => selector.split(', ').some(matchesOne),
    closest: (selector) => (layer !== null && layer.matches(selector) ? layer : null),
  };
}

function page(layout: string, parts: readonly Part[]): StagePage {
  return { dataset: { layout }, querySelectorAll: (selector) => parts.filter((each) => each.matches(selector)) };
}

const CARRY: StageCarry = { scale: 1.05, x: -9.75, y: -22.1 };

/** Home's words leaving under a question: the backdrop, a label of the screen before, the scan corners and a pill that is not carried. */
function leavingHome() {
  const leaving = part('tq-layer is-leaving', null, 'home');
  const arriving = part('tq-layer', null, 'question');
  const [back, label, scan, pill] = [part('tq-back'), part('tq-label', leaving), part('tq-scan', arriving), part('tq-pill', arriving)];
  return { on: page('question', [leaving, arriving, back, label, scan, pill]), back, label, scan, pill };
}

/** The source view closing onto a verdict: its own words leaving, the verdict's arriving. */
function closing() {
  const [leaving, arriving] = [part('tq-layer is-leaving', null, 'source'), part('tq-layer is-after', null, 'verdict')];
  return { on: page('verdict', [leaving, arriving]), leaving, arriving };
}

/** How much a selector weighs against another of the same sheet: its classes and attributes. */
const weight = (selector: string): number => (selector.match(/\.[\w-]+|\[[^\]]+\]/g) ?? []).length;

describe('the carry of a door on its way between two stage boxes, on the page', () => {
  it('marks every carried part and gives it the carry as the stylesheet takes it, and leaves every other part alone', () => {
    const { on, back, label, scan, pill } = leavingHome();
    carryParts(on, CARRY);
    for (const carried of [back, label, scan]) expect('carried' in carried.dataset).toBe(true);
    // The backdrop holds the doorway's outlines; a label drawn for the screen before is taken from that screen's box.
    expect(Object.fromEntries(back.props)).toEqual(Object.fromEntries(Object.entries(carriedVars('question', CARRY, (selector) => selector === '.tq-back')).map(([name, value]) => [name, String(value)])));
    expect(Object.fromEntries(label.props)).toEqual(Object.fromEntries(Object.entries(carriedVars('question', CARRY, (selector) => selector === '.tq-label', 'home')).map(([name, value]) => [name, String(value)])));
    expect([...scan.props.keys()].toSorted()).toEqual(['--carry-k', '--carry-x', '--carry-y']);
    expect(label.props.get('--carry-k')).not.toBe(scan.props.get('--carry-k'));
    expect('carried' in pill.dataset).toBe(false);
    expect(pill.props.size).toBe(0);
  });

  it('follows the door frame by frame: the next carry replaces the last', () => {
    const { on, scan } = leavingHome();
    carryParts(on, CARRY);
    carryParts(on, { scale: 1.01, x: -1.5, y: -4 });
    expect(Object.fromEntries(scan.props)).toEqual({ '--carry-k': '1.01', '--carry-x': '-1.5px', '--carry-y': '-4px' });
  });

  it('leaves nothing of it on the page when the door has landed: no mark, and none of the properties it set', () => {
    const { on, back, label, scan } = leavingHome();
    carryParts(on, CARRY);
    expect([...back.props.keys()].toSorted()).toEqual([...CARRY_VARS].toSorted());
    carryParts(on, null);
    for (const carried of [back, label, scan]) {
      expect('carried' in carried.dataset).toBe(false);
      expect(carried.props.size).toBe(0);
    }
  });
});

describe('words that arrive while the door is on its way home from the source view', () => {
  it('wait: the arriving layer is marked, the leaving one is not', () => {
    const { on, leaving, arriving } = closing();
    holdWords(on, true);
    expect(arriving.dataset.waits).toBe('on');
    expect('waits' in leaving.dataset).toBe(false);
  });

  it('arrive when the door is near: the mark says the wait is over, and a second word that it is changes nothing', () => {
    const { on, arriving } = closing();
    holdWords(on, true);
    holdWords(on, true);
    holdWords(on, false);
    expect(arriving.dataset.waits).toBe('over');
    holdWords(on, false);
    expect(arriving.dataset.waits).toBe('over');
  });

  it('keep the mark when they are told to leave while they wait, so words that never showed are not flashed on their way out', () => {
    const { on, arriving } = closing();
    holdWords(on, true);
    // The source view is opened again before the door was near: the waiting words are now the leaving ones.
    arriving.classes.add('is-leaving');
    const next = part('tq-layer', null, 'source');
    holdWords(page('source', [arriving, next]), false);
    expect(arriving.dataset.waits).toBe('on');
    expect('waits' in next.dataset).toBe(false);
  });

  it('end their wait unseen when the door has gone ahead of them in the meantime, and are not let go to arrive', () => {
    const [leaving, arriving] = [part('tq-layer is-leaving', null, 'source'), part('tq-layer is-after', null, 'home')];
    const on = page('home', [leaving, arriving]);
    holdWords(on, true);
    // A check is opened while Home's words still wait, and the browser is known to say yes: the door leaves for the next screen.
    arriving.classes.add('is-out');
    holdWords(on, false);
    expect(arriving.dataset.waits).toBe('missed');
    holdWords(on, false);
    expect(arriving.dataset.waits).toBe('missed');
  });
});

describe('the stylesheet turns the marks into what is seen', () => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles', 'frame.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((rule) => ({ selector: (rule[1] ?? '').trim(), body: rule[2] ?? '' }));
  const bodyOf = (selector: string): string => {
    const found = rules.filter((rule) => rule.selector === selector);
    expect(found, selector).toHaveLength(1);
    return found[0]?.body ?? '';
  };
  /** The motion sheet, which is read after this one: a rule of this sheet holds over one of that only by its weight. */
  const motion = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles', 'motion.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

  it('moves each carried part by the carry, and only while it is marked', () => {
    // Every part `carryParts` marks has its rule, under the mark.
    expect(CARRIED.split(', ').toSorted()).toEqual(['.tq-back', '.tq-label', '.tq-scan']);
    for (const selector of ['.tq-back[data-carried] > .tq-finder', '.tq-scan[data-carried]', '.tq-label[data-carried]']) {
      const body = bodyOf(selector);
      for (const name of ['--carry-k', '--carry-x', '--carry-y']) expect(body, `${selector} reads ${name}`).toContain(`var(${name})`);
      expect(body, selector).toMatch(/translate:/);
    }
    // The finder and the corners take the scale too; a label keeps its size.
    expect(bodyOf('.tq-back[data-carried] > .tq-finder')).toMatch(/scale: var\(--carry-k\)/);
    expect(bodyOf('.tq-scan[data-carried]')).toMatch(/scale: var\(--carry-k\)/);
    expect(bodyOf('.tq-label[data-carried]')).not.toMatch(/scale:/);
    // No rule reads the carry without the mark: a settled page is drawn without it.
    for (const rule of rules.filter(({ body }) => /--carry-[kxy]/.test(body))) expect(rule.selector).toContain('[data-carried]');
  });

  it('keeps waiting words undrawn and not yet arriving, over every arrival the motion sheet gives a layer, and leaves their controls to be pressed', () => {
    const body = bodyOf(".tq-root > .tq-frame > .tq-layer[data-waits='on']");
    expect(body).toMatch(/opacity: 0/);
    expect(body).toMatch(/animation: none/);
    // A press lands as it did before the words waited: the chip that opens the source view again is there to be pressed.
    expect(body).not.toMatch(/visibility|pointer-events|display/);
    // Let go, they rise at once: the 80 ms an arrival gives the words before it has long passed.
    expect(bodyOf(".tq-root > .tq-frame > .tq-layer[data-waits='over']").trim()).toBe('animation-delay: 0s;');
    // Three classes and an attribute: more than any `.tq-layer` rule of styles/motion.css that sets an arrival, so the arrival starts only when the mark is off.
    const arrivals = [...motion.matchAll(/([^{}]+)\{[^{}]*animation:[^{}]*\}/g)].flatMap((rule) => (rule[1] ?? '').split(',').map((selector) => selector.trim())).filter((selector) => selector.startsWith('.tq-layer') && !selector.includes('is-leaving'));
    expect(arrivals.length).toBeGreaterThanOrEqual(3);
    for (const selector of arrivals) expect(weight(selector), selector).toBeLessThan(weight(".tq-root > .tq-frame > .tq-layer[data-waits='on']"));
  });

  it('keeps words unseen whose wait ended with the door gone ahead of them, over the fade the motion sheet gives words that are out', () => {
    const missed = ".tq-root > .tq-frame > .tq-layer.is-out[data-waits='missed']";
    const body = bodyOf(missed);
    expect(body).toMatch(/opacity: 0/);
    expect(body).toMatch(/animation: none/);
    // The motion sheet is read after this one, so the rule holds by its weight alone, on a layer that leaves as on one that stays.
    const fades = [...motion.matchAll(/([^{}]+)\{[^{}]*animation:[^{}]*\}/g)].flatMap((rule) => (rule[1] ?? '').split(',').map((selector) => selector.trim())).filter((selector) => selector.includes('.is-out'));
    expect(fades.length).toBeGreaterThanOrEqual(2);
    for (const selector of fades) expect(weight(selector), selector).toBeLessThan(weight(missed));
    // Without the mark of having been gone ahead of, the words are drawn by the motion sheet again.
    for (const rule of rules.filter(({ selector }) => selector.includes("[data-waits='missed']"))) expect(rule.selector).toContain('.is-out');
  });

  it('holds the pieces of a seated layer back with it, and starts each from the beginning of its part when the wait is over', () => {
    // A swap gives every arriving piece an arrival of its own (styles/motion.css `data-swap`), which would run out unseen under a waiting layer.
    const PIECES = ':is([data-swap], [data-ink])';
    const held = `.tq-root > .tq-frame > .tq-layer[data-waits='on']:not(.is-leaving) ${PIECES}`;
    const letGo = `.tq-root > .tq-frame > .tq-layer[data-waits='over']:not(.is-leaving) ${PIECES}`;
    expect(bodyOf(held).trim()).toBe('animation: none;');
    expect(bodyOf(letGo).split(';').map((line) => line.trim()).filter((line) => line !== '')).toEqual(['animation-delay: 0s', 'animation-duration: var(--in-ms)']);
    // One length is right for every part a swap of words gives an arriving piece: each lasts the arrival, and only the time a piece is shut to a press counts the wait as well, which is over.
    const lengths = [...motion.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((rule) => (rule[1] ?? '').includes(":not(.is-leaving)[data-seated='plain']"))
      .flatMap((rule) => [...(rule[2] ?? '').matchAll(/tq-[\w-]+ (calc\((?:[^()]|\([^()]*\))*\)|var\([^()]*\))/g)].map((part) => part[1]));
    expect(new Set(lengths)).toEqual(new Set(['var(--in-ms)', 'calc(var(--wait, 0ms) + var(--in-ms))']));
    // Heavier than every rule of the motion sheet that gives an arriving piece its part, which is read after this sheet.
    const parts = [...motion.matchAll(/([^{}]+)\{[^{}]*animation:[^{}]*\}/g)].flatMap((rule) => (rule[1] ?? '').split(',').map((selector) => selector.trim())).filter((selector) => selector.includes(':not(.is-leaving)') && /\[data-(swap|ink)/.test(selector));
    expect(parts.length).toBeGreaterThanOrEqual(6);
    for (const selector of parts) expect(weight(selector), selector).toBeLessThan(weight(held));
  });
});
