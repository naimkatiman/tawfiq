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
import { RULESET } from '../ruleset/ruleset';
import { SHOT_SLUGS, longestFoodFixture, stateForSlug } from '../shot/fixtures';
import { describeScreen } from './model';
import { DIGITS_INPUT_ID, Screen } from './Screen';
import { Hyphened } from './parts/text';
import { FOOT_OUT, SCAN } from './targets';
import { BOTH, everyState, finished } from './support';

const EM_DASH = String.fromCharCode(0x2014);

const draw = (model: ScreenModel): string => renderToStaticMarkup(createElement(Screen, { model, dispatch: () => undefined, still: true }));

const ENTITIES: Readonly<Record<string, string>> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'", '&#39;': "'" };
const decode = (html: string): string => html.replace(/&(?:amp|lt|gt|quot|#x27|#39);/g, (entity) => ENTITIES[entity] ?? entity);

/** The text a person can read: the markup without its tags. */
/** A hyphen drawn narrower (`Hyphened`) is still its word's hyphen: its two spans are not word breaks. */
const joinHyphens = (markup: string): string =>
  markup.replace(/<span class="tq-hyphen">-<\/span>/g, '-').replace(/<span class="tq-word">([^<]*)<\/span>/g, '$1');
const readable = (markup: string): string => decode(joinHyphens(markup).replace(/<[^>]*>/g, '\uE000'));
/** Every `aria-label` and `placeholder`: what is said or shown without being a text node. */
const named = (markup: string): readonly string[] => [...markup.matchAll(/(?:aria-label|placeholder)="([^"]*)"/g)].map((match) => decode(match[1] ?? ''));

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
        else expect(names, `${label}: ${entry.slot}`).toContain(entry.text);
      }
    }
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
    for (const { model, markup, label } of ALL) {
      const scan = /<svg class="tq-at tq-scan"[^>]*aria-hidden="true"[^>]*><path d="[^"]+"><\/path><\/svg>/;
      if (model.screen === 'S02') expect(markup, label).toMatch(scan);
      else expect(markup.includes('tq-scan'), label).toBe(false);
    }
  });

  // Cook round 62: the corners carry weight, round ended, on the scan box.
  it('draws the corners of S02 with their stroke and round ends, on the scan box', () => {
    for (const { model, markup, label } of ALL) {
      if (model.screen !== 'S02') continue;
      const svg = /<svg class="tq-at tq-scan"[^>]*>/.exec(markup)?.[0] ?? '';
      expect(svg, label).toContain(`stroke-width="${SCAN.stroke}"`);
      expect(svg, label).toContain('stroke-linecap="round"');
      expect(svg, label).toContain(`--w:${SCAN.box.right - SCAN.box.left}`);
    }
  });

  // Cook round 62: the finder stays mounted on every screen, so it fades with the camera image, and is on behind S02 alone.
  it('lays the scan view\'s shade over the camera image of S02 alone, with no words in it (cook round 62)', () => {
    for (const { model, markup, label } of ALL) {
      const finder = /<svg class="tq-finder" data-on="(true|false)"[^>]*aria-hidden="true"[^>]*>(.*?)<\/svg>/.exec(markup);
      expect(finder, label).not.toBeNull();
      expect(finder?.[1], label).toBe(String(model.screen === 'S02'));
      expect(finder?.[2], label).not.toMatch(/<text|<foreignObject/);
      expect([...(finder?.[2] ?? '').matchAll(/<path [^>]*fill-rule="evenodd"/g)], label).toHaveLength(2);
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
