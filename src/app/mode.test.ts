/** Round 16: the screen tells the door which check it belongs to (Stage `mode`). */
import { describe, expect, it } from 'vitest';
import { roundelsLive } from '../door/press';
import { SHOT_SLUGS, stateForSlug } from '../shot/fixtures';
import { modeOfPhase } from './mode';

const modeOf = (slug: string): string | null => modeOfPhase(stateForSlug(slug).phase).check;
const asks = (slug: string): boolean => modeOfPhase(stateForSlug(slug).phase).asking;

describe('the mode of a screen', () => {
  it('names the check of every check screen and none at home', () => {
    expect(modeOf('home')).toBeNull();
    for (const slug of ['food-look', 'food-question', 'food-proceed', 'food-stop', 'food-ask', 'food-type', 'food-lookup', 'sealed']) expect(modeOf(slug)).toBe('food');
    for (const slug of ['prayer-start', 'prayer-framing', 'prayer-watch', 'prayer-doubt', 'prayer-result', 'prayer-loading']) expect(modeOf(slug)).toBe('prayer');
    for (const slug of ['qibla-find', 'qibla-estimate', 'qibla-aligned']) expect(modeOf(slug)).toBe('qibla');
  });

  // A roundel opens a check from Home and from nowhere else (machine.ts `atHome`), so only there does one move under a thumb.
  it('leaves the roundels buttons at home and on no other screen', () => {
    for (const slug of SHOT_SLUGS) expect(roundelsLive(modeOfPhase(stateForSlug(slug).phase).check), slug).toBe(stateForSlug(slug).phase.at === 'home');
    expect(SHOT_SLUGS.filter((slug) => roundelsLive(modeOfPhase(stateForSlug(slug).phase).check))).toEqual(['home']);
  });

  it('gives a source view the mode of the screen it was opened over', () => {
    const source = stateForSlug('source');
    if (source.phase.at !== 'source') throw new Error('the source shot is a source view');
    expect(modeOfPhase(source.phase).check).toBe(modeOfPhase(source.phase.under).check);
  });

  // Round 26, lead decision: the token stands proud on every unfired question, and nowhere else.
  it('says a question is open on the question screens only', () => {
    for (const slug of ['food-question', 'prayer-doubt', 'prayer-sure', 'qibla-question', 'food-question-ms']) expect(asks(slug), slug).toBe(true);
    for (const slug of ['home', 'food-look', 'food-lookup', 'food-type', 'food-stop', 'food-ask', 'sealed', 'source', 'qibla-find', 'prayer-result']) expect(asks(slug), slug).toBe(false);
  });

  it('answers for every shot state without throwing', () => {
    for (const slug of SHOT_SLUGS) expect(() => modeOf(slug)).not.toThrow();
  });
});
