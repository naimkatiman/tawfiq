/**
 * The line of a wait (17 Dec 2026). S23 and S24 are one line each and nothing to do: "Getting ready" while the pose
 * model loads, "Looking it up" while a barcode is looked up. The spec keeps the line so a slow network does not read
 * as a hang (section 5, S24). Drawn from the first frame it was noise on a fast answer: a paused-clock film of main
 * showed "Looking it up" at four fifths, three fifths, two fifths and a fifth of its ink over the four frames in which
 * an answer that came at once took its place, words nobody had been shown. The line is held back for `WAIT_GRACE_MS`
 * and then arrives as every word does. It is in the document from the start, so a screen reader hears what it heard.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ScreenId, ScreenModel } from '../contract';
import { LOOKUP_TIMEOUT_MS } from '../food/lookup';
import { RULESET } from '../ruleset/ruleset';
import { describeScreen } from './model';
import { MOTION } from './motion';
import { Screen } from './Screen';
import { WAIT_GRACE_MS } from './parts/Plain';
import { BOTH, everyState } from './support';

const WAITS: readonly ScreenId[] = ['S23', 'S24'];

const draw = (model: ScreenModel): string => renderToStaticMarkup(createElement(Screen, { model, dispatch: () => undefined, still: true }));

/** Every reachable state in both languages, drawn once per distinct screen and language. */
const DRAWN = (() => {
  const distinct = new Map<string, { readonly model: ScreenModel; readonly markup: string }>();
  for (const state of everyState(RULESET)) {
    for (const lang of BOTH) {
      const model = describeScreen(state, lang, RULESET);
      const markup = draw(model);
      distinct.set(`${model.screen} ${lang} ${markup}`, { model, markup });
    }
  }
  return [...distinct.values()];
})();

/** The opening tag of each element drawn with the late class. */
const lateTags = (markup: string): readonly string[] => [...markup.matchAll(/<[a-z0-9]+[^>]*class="[^"]*\btq-late\b[^"]*"[^>]*>/g)].map((match) => match[0]);

const MOTION_CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles', 'motion.css'), 'utf8').replace(/\/\*.*?\*\//gs, '');
const REDUCED = '@media (prefers-reduced-motion: reduce)';
/** The declarations of each `.tq-late` rule, split by whether it stands inside a reduced-motion block. */
const LATE_RULES = (() => {
  const rules: { readonly reduced: boolean; readonly body: string }[] = [];
  let depth = 0;
  let reducedAt: number | null = null;
  for (const piece of MOTION_CSS.matchAll(/([^{}]*)([{}])/g)) {
    const head = (piece[1] ?? '').trim();
    if (piece[2] === '}') {
      depth -= 1;
      if (reducedAt !== null && depth < reducedAt) reducedAt = null;
      continue;
    }
    depth += 1;
    if (head === REDUCED) reducedAt = depth;
    else if (head === '.tq-late') rules.push({ reduced: reducedAt !== null, body: MOTION_CSS.slice((piece.index ?? 0) + piece[0].length).split('}')[0]?.trim() ?? '' });
  }
  return rules;
})();

describe('the line of a wait', () => {
  it('is given no part when a swap seats the screen it arrives on, so no seat brings it in before its wait is over (parts/useSeats.ts)', () => {
    // The seats are measured on the page, which the suite has not got, so the hook is held to this by what it is written to do.
    const seats = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'parts', 'useSeats.ts'), 'utf8');
    expect(seats).toMatch(/const HELD_BACK = '\.tq-late';/);
    expect(seats).toMatch(/const comingPieces = piecesOf\(coming\)\.filter\(\(piece\) => !piece\.matches\(HELD_BACK\)\);/);
    // Leaving, every piece still arriving is frozen at its drawn opacity before unmark strips arrival attributes: a line still held back is not shown as it goes.
    expect(seats).toMatch(/freezeBeforeUnmark\(leavingPieces, \[\.\.\.going\.querySelectorAll<HTMLElement>\(MARKED\)\], \(element\) => getComputedStyle\(element\)\.opacity, now\);/);
    expect(seats).toMatch(/if \(drawnNow < 1\) element\.style\.setProperty\('opacity', String\(drawnNow\)\);/);
    // With none of it drawn it is no piece of the leaving screen: the heading that comes to its place does not wait for words nobody saw.
    expect(seats).toMatch(/return visibility !== 'hidden' && Number\(opacity\) > 0;/);
    expect(seats).toMatch(/const goingPieces = drawn\(going\) \? leavingPieces\.filter\(drawn\) : \[\];/);
    expect(MOTION_CSS).toMatch(/@keyframes tq-fade-out \{\s*to \{\s*opacity: 0;\s*\}\s*\}/);
  });

  it('is held back on S23 and S24 in both languages, and on no other screen', () => {
    const late = DRAWN.filter(({ markup }) => lateTags(markup).length > 0).map(({ model }) => `${model.screen} ${model.lang}`);
    expect(new Set(late)).toEqual(new Set(WAITS.flatMap((screen) => BOTH.map((lang) => `${screen} ${lang}`))));
  });

  it('is the screen\'s one heading, drawn where it was and in the document from the start', () => {
    for (const { model, markup } of DRAWN) {
      if (!WAITS.includes(model.screen) || model.layout !== 'sense') continue;
      const tags = lateTags(markup);
      expect(tags.length, model.screen).toBe(1);
      const [tag = ''] = tags;
      expect(tag.startsWith('<h1 '), tag).toBe(true);
      expect(tag, model.screen).toContain('class="tq-at tq-fit tq-question tq-centre tq-late"');
      expect(tag, model.screen).not.toContain('aria-hidden');
      expect(tag, model.screen).toContain(`--late-ms:${WAIT_GRACE_MS}ms`);
      expect(markup, model.screen).toContain(`${tag}${model.instruction}</h1>`);
      expect(markup.split('<h1').length - 1, model.screen).toBe(1);
    }
  });

  it('is held back longer than a swap of words takes, no longer than a tap may go unanswered, and is whole for most of a lookup that fails', () => {
    // Shorter than one swap (the old words out, the new in) would be no wait at all.
    expect(WAIT_GRACE_MS).toBeGreaterThan(MOTION.textOutMs + MOTION.textInMs);
    // About 400 ms is as long as a result still reads as the tap's own (the Doherty threshold). A wordless gap past it reads as a hang.
    expect(WAIT_GRACE_MS).toBeLessThanOrEqual(400);
    // A lookup that runs to its limit has shown its line, whole, for at least half of the wait.
    expect(WAIT_GRACE_MS + MOTION.textInMs).toBeLessThanOrEqual(LOOKUP_TIMEOUT_MS / 2);
  });

  it('arrives as words do after its wait, and rests drawn: the fill is backwards only, so a still shows the line (motion.css)', () => {
    const moving = LATE_RULES.filter((rule) => !rule.reduced);
    expect(moving.map((rule) => rule.body)).toEqual(['animation: tq-in var(--in-ms) cubic-bezier(0.2, 0, 0, 1) var(--late-ms) backwards;']);
  });

  it('keeps its wait under reduced motion and arrives by the cross-dissolve alone', () => {
    const reduced = LATE_RULES.filter((rule) => rule.reduced);
    expect(reduced.map((rule) => rule.body)).toEqual(['animation: tq-fade-in var(--dissolve-ms) linear var(--late-ms) backwards;']);
  });

  it('leaves the base rule of a still in charge: no late rule is marked important', () => {
    expect(LATE_RULES.length).toBe(2);
    for (const rule of LATE_RULES) expect(rule.body).not.toContain('!important');
    expect(MOTION_CSS).toMatch(/\.is-still \*[^{]*\{\s*animation: none !important;/);
  });
});
