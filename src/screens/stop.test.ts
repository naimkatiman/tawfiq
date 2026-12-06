/**
 * Cook round 66 (type): a heading's full stop. Plus Jakarta Sans sets its stop 0.129 em clear of its own box at 800
 * (0.123 em at 700) and, among lower-case letters, kerns it only after f, r, v, w and y (or an accented y), so in a
 * heavy heading the stop stood about twice a letter gap off the last letter (cook/defects-r104.md S05, S06, S07 and
 * S13, defects-r100.md the same). Each full stop after a letter in a `FitHeading` is its own span (`Stopped`) and
 * type.css draws it closer, as `Hyphened` draws the hyphen narrower. The characters do not change, so a screen reader
 * and a copy read the same text.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AppState, Lang, Ruleset } from '../contract';
import { RULESET } from '../ruleset/ruleset';
import { SHOT_SLUGS, longestFoodFixture, stateForSlug } from '../shot/fixtures';
import { describeScreen } from './model';
import { Screen } from './Screen';
import { Stopped } from './parts/text';
import { BOTH, everyState, finished } from './support';

const ENTITIES: Readonly<Record<string, string>> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'", '&#39;': "'" };
const decode = (html: string): string => html.replace(/&(?:amp|lt|gt|quot|#x27|#39);/g, (entity) => ENTITIES[entity] ?? entity);
/** What a screen reader and a copy read: the markup's characters without its tags. */
const textOf = (markup: string): string => decode(markup.replace(/<[^>]*>/g, ''));

const stopped = (text: string): string => renderToStaticMarkup(createElement(Stopped, { text }));
const escaped = (text: string): string => renderToStaticMarkup(createElement('b', null, text)).slice('<b>'.length, -'</b>'.length);

/** A full stop after a letter, and not the first of an ellipsis: the stops this round draws closer. */
const SENTENCE_STOP = /(?<=\p{L})\.(?!\.)/gu;
const stopsIn = (text: string): number => [...text.matchAll(SENTENCE_STOP)].length;
/** How many stops a piece of markup draws as their own span. */
const spans = (html: string): number => html.split('class="tq-stop"').length - 1;

interface Heading {
  readonly label: string;
  /** The heading's classes after `tq-at tq-fit`. */
  readonly kind: string;
  /** Its markup inside the h1, and the characters of that markup. */
  readonly inner: string;
  readonly text: string;
  /** The whole screen, to count the stop spans outside the heading. */
  readonly markup: string;
}

const FIT_HEADING = /<h1[^>]*class="tq-at tq-fit ([^"]*)"[^>]*>(.*?)<\/h1>/s;

/** The one `FitHeading` of each distinct screen, every state in both languages, as render.test.ts walks them. */
function headings(states: readonly AppState[], ruleset: Ruleset = RULESET, langs: readonly Lang[] = BOTH): readonly Heading[] {
  const distinct = new Map<string, Heading>();
  for (const state of states) {
    for (const lang of langs) {
      const model = describeScreen(state, lang, ruleset);
      const what = JSON.stringify({ ...model, door: model.door.visible, backdrop: model.backdrop.kind });
      if (distinct.has(what)) continue;
      const markup = renderToStaticMarkup(createElement(Screen, { model, dispatch: () => undefined, still: true }));
      const found = FIT_HEADING.exec(markup);
      if (found === null) continue;
      const inner = found[2] ?? '';
      distinct.set(what, { label: `${model.screen} ${lang} ${JSON.stringify(state.phase)}`, kind: found[1] ?? '', inner, text: textOf(inner), markup });
    }
  }
  return [...distinct.values()];
}

const ALL = [
  ...headings(SHOT_SLUGS.map((slug) => stateForSlug(slug, longestFoodFixture()))),
  ...headings(everyState(RULESET)),
  ...headings(everyState(finished(RULESET)), finished(RULESET), ['en']),
];
const TEXTS = [...new Map(ALL.map((heading) => [`${heading.kind}|${heading.text}`, heading])).values()];

describe('a full stop after a letter (Stopped)', () => {
  it('is its own span, and nothing else is', () => {
    expect(stopped('Leave it.')).toBe('Leave it<span class="tq-stop">.</span>');
    expect(stopped('Hold flat. Turn slowly.')).toBe('Hold flat<span class="tq-stop">.</span> Turn slowly<span class="tq-stop">.</span>');
    expect(stopped('Kamera tidak dapat dimulakan.')).toBe('Kamera tidak dapat dimulakan<span class="tq-stop">.</span>');
  });

  it('leaves a line with no stop after a letter as it was: no stop, a question mark, a figure, an ellipsis', () => {
    for (const text of ['Ask someone', 'Is it listed on the pack?', 'Quran 2:173.', 'Wait...', 'E-number 1.5', "Shafi'i school"]) {
      expect(stopped(text), text).toBe(escaped(text));
    }
  });

  it('reads back as the heading it draws, character for character, in every state and both languages', () => {
    expect(TEXTS.length).toBeGreaterThan(30);
    expect(TEXTS.filter(({ text }) => stopsIn(text) > 0).length).toBeGreaterThan(20);
    for (const { text } of TEXTS) {
      expect(textOf(stopped(text)), text).toBe(text);
      expect(spans(stopped(text)), text).toBe(stopsIn(text));
    }
  });
});

describe('a heading (FitHeading)', () => {
  it('draws each of its full stops after a letter as its own span', () => {
    for (const { label, inner, text } of ALL) expect(inner, label).toBe(stopped(text));
  });

  it('holds every stop span of its screen: no line, chip or button under it changes', () => {
    for (const { label, inner, markup } of ALL) {
      expect(spans(markup), label).toBe(spans(inner));
      expect(spans(inner), label).toBe(stopsIn(textOf(inner)));
    }
  });
});

/**
 * What each heading stop stood off its word in Chrome at 390 px and 3x before round 66: the ink gap from the last
 * letter to the stop less the median ink gap between the letters of that word, in CSS px, at the heading's size. Read
 * with the stop in a span that has a margin, which breaks the face's own shaping there (a y loses its -0.04 em kern).
 */
const MEASURED: readonly { readonly kind: 'key' | 'sealed' | 'question'; readonly text: string; readonly word: string; readonly px: number; readonly size: number }[] = [
  { kind: 'key', text: 'About this way.', word: 'way', px: 3.18, size: 34 },
  { kind: 'key', text: 'Ask in person.', word: 'person', px: 3.62, size: 34 },
  { kind: 'key', text: 'Carry on.', word: 'on', px: 2.8, size: 34 },
  { kind: 'key', text: 'Leave it.', word: 'it', px: 3.08, size: 34 },
  { kind: 'key', text: 'Logo seen.', word: 'seen', px: 3.55, size: 34 },
  { kind: 'key', text: 'Not answered yet.', word: 'yet', px: 4.14, size: 34 },
  { kind: 'key', text: 'Prayer is done.', word: 'done', px: 2.55, size: 34 },
  { kind: 'key', text: 'Belum dijawab.', word: 'dijawab', px: 2.79, size: 34 },
  { kind: 'key', text: 'Lebih kurang ke sini.', word: 'sini', px: 2.97, size: 34 },
  { kind: 'key', text: 'Logo ada.', word: 'ada', px: 3.29, size: 34 },
  { kind: 'key', text: 'Solat sudah selesai.', word: 'selesai', px: 3.68, size: 34 },
  { kind: 'key', text: 'Tanya secara bersemuka.', word: 'bersemuka', px: 3.02, size: 27.62 },
  { kind: 'key', text: 'Teruskan.', word: 'Teruskan', px: 3.19, size: 34 },
  { kind: 'key', text: 'Tinggalkan.', word: 'Tinggalkan', px: 2.81, size: 34 },
  { kind: 'sealed', text: 'Already answered.', word: 'answered', px: 3.54, size: 30 },
  { kind: 'sealed', text: 'Sudah dijawab.', word: 'dijawab', px: 2.54, size: 30 },
  { kind: 'question', text: 'Camera cannot start.', word: 'start', px: 1.99, size: 22 },
  { kind: 'question', text: 'Camera is blocked.', word: 'blocked', px: 2.14, size: 22 },
  { kind: 'question', text: 'Hold flat. Turn slowly.', word: 'flat', px: 1.73, size: 22 },
  { kind: 'question', text: 'Hold flat. Turn slowly.', word: 'slowly', px: 1.42, size: 22 },
  { kind: 'question', text: 'Stand side-on. Step back.', word: 'on', px: 1.59, size: 22 },
  { kind: 'question', text: 'Stand side-on. Step back.', word: 'back', px: 0.84, size: 22 },
  { kind: 'question', text: 'Berdiri mengiring. Undur sedikit.', word: 'mengiring', px: 2.0, size: 21.81 },
  { kind: 'question', text: 'Berdiri mengiring. Undur sedikit.', word: 'sedikit', px: 1.75, size: 21.81 },
  { kind: 'question', text: 'Kamera disekat.', word: 'disekat', px: 1.73, size: 22 },
  { kind: 'question', text: 'Kamera tidak dapat dimulakan.', word: 'dimulakan', px: 1.1, size: 22 },
  { kind: 'question', text: 'Pegang rata. Pusing perlahan.', word: 'rata', px: 2.44, size: 22 },
  { kind: 'question', text: 'Pegang rata. Pusing perlahan.', word: 'perlahan', px: 1.63, size: 22 },
];

/** Within this much of its word's median letter gap, at 390 px. */
const WITHIN_PX = 1;

const TYPE_CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles', 'type.css'), 'utf8');
/** Each rule of type.css that names the stop: its selector and its declarations. */
const STOP_RULES = [...TYPE_CSS.matchAll(/([^{}/]+)\{([^{}]*)\}/g)]
  .map((rule) => ({ selector: (rule[1] ?? '').trim(), body: (rule[2] ?? '').trim() }))
  .filter(({ selector }) => selector.includes('.tq-stop'));
/** The em the stop gives back in a heading of this class. */
function kernOf(kind: 'key' | 'sealed' | 'question'): number {
  const own = STOP_RULES.find(({ selector }) => selector.includes(`.tq-${kind}`)) ?? STOP_RULES.find(({ selector }) => selector === '.tq-stop');
  const value = /^margin-inline-start:\s*(-?[\d.]+)em;$/.exec(own?.body ?? '')?.[1];
  return value === undefined ? Number.NaN : -Number(value);
}

describe('the stop kern (type.css)', () => {
  it('only takes back part of the stop box, in em, so it scales with the fit and every size', () => {
    expect(STOP_RULES.length).toBeGreaterThan(0);
    for (const { selector, body } of STOP_RULES) {
      expect(body, selector).toMatch(/^margin-inline-start:\s*-0\.\d+em;$/);
    }
    // Spec 3.2: no letter-spacing.
    expect(TYPE_CSS).not.toMatch(/letter-spacing\s*:/);
  });

  it('brings every heading stop within a pixel of its word median letter gap', () => {
    for (const { kind, text, word, px, size } of MEASURED) {
      const kern = kernOf(kind);
      expect(kern, kind).toBeGreaterThan(0);
      expect(Math.abs(px - kern * size), `${text} (${word})`).toBeLessThanOrEqual(WITHIN_PX);
    }
  });

  it('was measured on every letter that ends a heading word before a stop, in each class', () => {
    const measured = new Set(MEASURED.map(({ kind, word }) => `${kind} ${word.slice(-1)}`));
    for (const { kind, text } of TEXTS) {
      const cls = /tq-(key|sealed|question)/.exec(kind)?.[1];
      for (const match of text.matchAll(SENTENCE_STOP)) {
        const last = text[(match.index ?? 0) - 1] ?? '';
        expect(measured.has(`${cls} ${last}`), `${text}: ${cls} ${last}`).toBe(true);
      }
    }
  });
});
