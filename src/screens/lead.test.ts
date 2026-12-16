/**
 * Cook round 67 (type, `PRODUCT_LEAD`): the product name on frame Q. Critics in every round from 60 to 66 read "Kaya
 * spread" on S03 as a grey subtitle, the weakest line of the header (cook/defects-r106.md S03: "set in the same light
 * grey weight as a subtitle", "semibold white or a chip, with the draft line visibly quieter"). It is set at the Body
 * strong weight already (600, `is-strong`), and in Mist (#c8cfd2, L* 82.7) it stood between the question's Porcelain
 * (L* 96.4) and the draft line's `--hush` (L* 71.3). With the switch it drops `is-mist` and takes the Porcelain the
 * question inherits from the root, at the same weight, size and box, so no line moves and its words, its one line and
 * its ellipsis stay as they were.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AppState, Lang } from '../contract';
import { RULESET } from '../ruleset/ruleset';
import { SHOT_SLUGS, longestFoodFixture, stateForSlug } from '../shot/fixtures';
import { describeScreen } from './model';
import { at } from './place';
import { Screen } from './Screen';
import { PRODUCT_LEAD } from './parts/Answer';
import { ASKED } from './targets';
import { BOTH, everyState, finished } from './support';

const ENTITIES: Readonly<Record<string, string>> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'", '&#39;': "'" };
const decode = (html: string): string => html.replace(/&(?:amp|lt|gt|quot|#x27|#39);/g, (entity) => ENTITIES[entity] ?? entity);
const escaped = (text: string): string => renderToStaticMarkup(createElement('b', null, text)).slice('<b>'.length, -'</b>'.length);

/** The subject row's style as React writes it: the box every product line stands in. */
const ROW_STYLE = /style="([^"]*)"/.exec(renderToStaticMarkup(createElement('p', { style: at(ASKED.withSubject.subject) })))?.[1] ?? '';
/** A product line as drawn: a paragraph that holds only a record phrase. The question's own phrase sits in its h1. */
const PRODUCT_LINE = /<p class="([^"]*)" style="([^"]*)"><span class="tq-filled"><span class="tq-filled-item">([^<]*)<\/span><\/span><\/p>/g;
const line = (className: string, name: string): string =>
  `<p class="${className}" style="${ROW_STYLE}"><span class="tq-filled"><span class="tq-filled-item">${escaped(name)}</span></span></p>`;
/** Today's line (cook round 18): Body at the strong weight, in Mist. */
const TODAY = 'tq-at tq-body is-strong is-mist tq-centre';
/** The lead: the same without the Mist, so it takes the root's Porcelain as the question does. */
const LEAD = 'tq-at tq-body is-strong tq-centre';

interface Drawn {
  readonly label: string;
  readonly lang: Lang;
  /** The product name of a question screen, null on any other. */
  readonly name: string | null;
  readonly draft: string | null;
  readonly lines: readonly { readonly html: string; readonly className: string; readonly style: string; readonly name: string }[];
  readonly markup: string;
}

/** Each distinct screen once, every state in both languages, as render.test.ts walks them. */
function drawn(states: readonly AppState[], ruleset = RULESET, langs: readonly Lang[] = BOTH): readonly Drawn[] {
  const distinct = new Map<string, Drawn>();
  for (const state of states) {
    for (const lang of langs) {
      const model = describeScreen(state, lang, ruleset);
      const what = JSON.stringify({ ...model, door: model.door.visible, backdrop: model.backdrop.kind });
      if (distinct.has(what)) continue;
      const markup = renderToStaticMarkup(createElement(Screen, { model, dispatch: () => undefined, still: true }));
      const lines = [...markup.matchAll(PRODUCT_LINE)].map(([html, className = '', style = '', name = '']) => ({ html, className, style, name: decode(name) }));
      const question = model.layout === 'question' ? model : null;
      distinct.set(what, { label: `${model.screen} ${lang} ${JSON.stringify(state.phase)}`, lang, name: question?.subject ?? null, draft: question?.draft ?? null, lines, markup });
    }
  }
  return [...distinct.values()];
}

const ALL = [
  ...drawn(SHOT_SLUGS.map((slug) => stateForSlug(slug))),
  ...drawn(SHOT_SLUGS.map((slug) => stateForSlug(slug, longestFoodFixture()))),
  ...drawn(everyState(RULESET)),
  ...drawn(everyState(finished(RULESET)), finished(RULESET), ['en']),
];
const NAMED = ALL.flatMap((screen) => (screen.name === null ? [] : [{ ...screen, name: screen.name }]));

const FRAME_CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles', 'frame.css'), 'utf8');
const TYPE_CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles', 'type.css'), 'utf8');
/** WCAG relative luminance of a palette token of frame.css. */
function luminance(token: string): number {
  const hex = new RegExp(`--${token}:\\s*#([0-9a-f]{6});`).exec(FRAME_CSS)?.[1];
  if (hex === undefined) throw new Error(`frame.css sets no --${token}`);
  const [r = 0, g = 0, b = 0] = [0, 2, 4].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** WCAG contrast on Ink. */
const onInk = (token: string): number => (luminance(token) + 0.05) / (luminance('ink') + 0.05);

describe('the product line on frame Q', () => {
  it('is drawn once on every food question that has a name, and on no other screen', () => {
    for (const { label, name, lines } of ALL) expect(lines.length, label).toBe(name === null ? 0 : 1);
    expect(NAMED.length).toBeGreaterThan(8);
    expect(new Set(NAMED.map(({ lang }) => lang))).toEqual(new Set(BOTH));
  });

  it.skipIf(PRODUCT_LEAD)("is today's line with PRODUCT_LEAD off: Body at the strong weight in Mist, markup unchanged", () => {
    for (const { label, name, lines } of NAMED) expect(lines[0]?.html, label).toBe(line(TODAY, name));
  });

  it.runIf(PRODUCT_LEAD)("takes the question's Porcelain with PRODUCT_LEAD on: only is-mist goes", () => {
    for (const { label, name, lines } of NAMED) expect(lines[0]?.html, label).toBe(line(LEAD, name));
  });

  it('keeps its box, its weight, its size and its words', () => {
    for (const { label, name, lines } of NAMED) {
      expect(lines[0]?.style, label).toBe(ROW_STYLE);
      expect(lines[0]?.className.split(' ').filter((cls) => cls !== 'is-mist'), label).toEqual(LEAD.split(' '));
      expect(lines[0]?.name, label).toBe(name);
    }
  });

  it('leaves the question in Porcelain and the draft line in the quiet line, each at its own weight', () => {
    for (const { label, draft, markup } of NAMED) {
      const question = /<h1[^>]*class="([^"]*tq-question[^"]*)"/.exec(markup)?.[1] ?? '';
      expect(question.split(' ').filter((cls) => cls.startsWith('is-')), label).toEqual(['is-foot']);
      expect(/<p class="(tq-at tq-small[^"]*)"/.exec(markup)?.[1], label).toBe(draft === null ? undefined : 'tq-at tq-small is-hush is-note is-snug tq-centre');
    }
  });

  it('only gains contrast, and the draft line stays quieter than the name', () => {
    // Without `is-mist` the line has no colour rule of its own and takes the root's, as the question does.
    expect(FRAME_CSS).toMatch(/\.tq-root \{[^}]*\r?\n {2}color: var\(--porcelain\);/);
    expect(onInk('porcelain')).toBeGreaterThan(onInk('mist'));
    expect(onInk('hush')).toBeLessThan(onInk(PRODUCT_LEAD ? 'porcelain' : 'mist'));
    // Spec 3.2: no letter-spacing.
    expect(TYPE_CSS).not.toMatch(/letter-spacing\s*:/);
  });
});
