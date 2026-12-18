/**
 * The screen list of spec section 5 and the tables that hang off it. The expected values in
 * this file are read from the spec's headings ("S05 Food stop, slug `food-stop`"), not from
 * `screen.ts`.
 */
import { describe, expect, it } from 'vitest';
import { parseShot } from '../shot/shot';
import { ENTRY_CHECK, ENTRY_IDS, QUESTION_IDS } from './ids';
import {
  LAYOUT,
  LAYOUTS,
  QUESTION_SCREEN,
  SCREEN_IDS,
  SLUGS,
  VERDICT_SCREEN,
  isScreenId,
  screenOfSlug,
} from './screen';

describe('screen ids and slugs', () => {
  it('are S01 to S27 in order, with no gap', () => {
    expect(SCREEN_IDS).toHaveLength(27);
    SCREEN_IDS.forEach((id, i) => expect(id).toBe(`S${String(i + 1).padStart(2, '0')}`));
  });

  it('carry the slugs the spec gives in its headings', () => {
    const stated: readonly (readonly [string, string])[] = [
      ['S01', 'home'], ['S02', 'food-look'], ['S03', 'food-question'], ['S04', 'food-proceed'],
      ['S05', 'food-stop'], ['S06', 'food-ask'], ['S07', 'sealed'], ['S08', 'source'],
      ['S09', 'prayer-start'], ['S10', 'prayer-framing'], ['S11', 'prayer-watch'], ['S12', 'prayer-doubt'],
      ['S13', 'prayer-result'], ['S14', 'qibla-find'], ['S15', 'qibla-estimate'], ['S16', 'handover'],
      ['S17', 'denied'], ['S18', 'consent'], ['S19', 'qibla-question'], ['S20', 'prayer-ask'],
      ['S21', 'qibla-best'], ['S22', 'qibla-ask'], ['S23', 'prayer-loading'], ['S24', 'food-lookup'],
      ['S25', 'waiting'], ['S26', 'food-type'], ['S27', 'daily-companion'],
    ];
    expect(Object.entries(SLUGS).sort()).toEqual([...stated].sort());
  });

  it('use each slug once and resolve it back to its screen', () => {
    const slugs = Object.values(SLUGS);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const id of SCREEN_IDS) expect(screenOfSlug(SLUGS[id])).toBe(id);
  });

  it('resolve nothing else, including the shot variants that are not screen states', () => {
    for (const other of ['', 'Home', 'home ', 'food-ask-pending', 'prayer-sure', 'food-stop-ms', 'S05', 'toString']) {
      expect(screenOfSlug(other)).toBeNull();
    }
  });

  it('are slugs the shot parser of src/shot/shot.ts accepts unchanged', () => {
    for (const slug of Object.values(SLUGS)) {
      expect(parseShot(`?shot=${slug}&t=420`)).toEqual({ state: slug, timeMs: 420 });
    }
  });

  it('guard a screen id read from outside', () => {
    for (const id of SCREEN_IDS) expect(isScreenId(id)).toBe(true);
    for (const junk of ['S00', 'S28', 's01', 'S1', '', null, 1, 'home']) expect(isScreenId(junk)).toBe(false);
  });
});

describe('layouts', () => {
  it('give every screen one layout and use every layout', () => {
    expect(Object.keys(LAYOUT).sort()).toEqual([...SCREEN_IDS].sort());
    expect([...new Set(Object.values(LAYOUT))].sort()).toEqual([...LAYOUTS].sort());
    expect(new Set(LAYOUTS).size).toBe(LAYOUTS.length);
  });

  it('put the eight verdict screens on frame V and the three question screens on frame Q', () => {
    const on = (layout: string): readonly string[] => SCREEN_IDS.filter((id) => LAYOUT[id] === layout);
    expect(on('verdict')).toEqual(['S04', 'S05', 'S06', 'S13', 'S15', 'S20', 'S21', 'S22']);
    expect(on('question')).toEqual(['S03', 'S12', 'S19']);
    expect(on('sealed')).toEqual(['S07']);
    expect(on('source')).toEqual(['S08']);
    expect(on('handover')).toEqual(['S16']);
  });
});

describe('where a decision lands', () => {
  it('sends every entry to a verdict screen and every question to a question screen', () => {
    for (const id of ENTRY_IDS) expect(LAYOUT[VERDICT_SCREEN[id]], id).toBe('verdict');
    for (const id of QUESTION_IDS) expect(LAYOUT[QUESTION_SCREEN[id]], id).toBe('question');
  });

  it('uses the screen whose strings section 5 lists for that entry', () => {
    expect(VERDICT_SCREEN).toEqual({
      'food.logo-seen': 'S04',
      'food.only-a-thought': 'S04',
      'food.listed-prohibited': 'S05',
      'food.real-doubt': 'S05',
      'food.cannot': 'S06',
      'prayer.doubt-after-salam': 'S13',
      'qibla.estimate': 'S15',
      'prayer.cannot': 'S20',
      'qibla.best-estimate': 'S21',
      'qibla.cannot': 'S22',
    });
    expect(QUESTION_SCREEN).toEqual({
      'food.q.listed': 'S03',
      'food.q.logo': 'S03',
      'food.q.doubt': 'S03',
      'prayer.q.finished': 'S12',
      'prayer.q.sure': 'S12',
      'qibla.q.tried': 'S19',
    });
  });

  it('reaches every verdict and question screen from some id, and keeps each cannot entry on its own ask screen', () => {
    const verdictScreens = SCREEN_IDS.filter((id) => LAYOUT[id] === 'verdict');
    const questionScreens = SCREEN_IDS.filter((id) => LAYOUT[id] === 'question');
    expect([...new Set(Object.values(VERDICT_SCREEN))].sort()).toEqual(verdictScreens);
    expect([...new Set(Object.values(QUESTION_SCREEN))].sort()).toEqual(questionScreens);
    const askScreens = ENTRY_IDS.filter((id) => id.endsWith('.cannot')).map((id) => [ENTRY_CHECK[id], VERDICT_SCREEN[id]]);
    expect(askScreens).toEqual([['food', 'S06'], ['prayer', 'S20'], ['qibla', 'S22']]);
  });
});
