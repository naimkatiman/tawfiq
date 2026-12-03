/** Round 16: the screen tells the door which check it belongs to (Stage `mode`). */
import { describe, expect, it } from 'vitest';
import { SHOT_SLUGS, stateForSlug } from '../shot/fixtures';
import { modeOfPhase } from './mode';

const modeOf = (slug: string): string | null => modeOfPhase(stateForSlug(slug).phase);

describe('the mode of a screen', () => {
  it('names the check of every check screen and none at home', () => {
    expect(modeOf('home')).toBeNull();
    for (const slug of ['food-look', 'food-question', 'food-proceed', 'food-stop', 'food-ask', 'food-type', 'food-lookup', 'sealed']) expect(modeOf(slug)).toBe('food');
    for (const slug of ['prayer-start', 'prayer-framing', 'prayer-watch', 'prayer-doubt', 'prayer-result', 'prayer-loading']) expect(modeOf(slug)).toBe('prayer');
    for (const slug of ['qibla-find', 'qibla-estimate', 'qibla-aligned']) expect(modeOf(slug)).toBe('qibla');
  });

  it('gives a source view the mode of the screen it was opened over', () => {
    const source = stateForSlug('source');
    if (source.phase.at !== 'source') throw new Error('the source shot is a source view');
    expect(modeOfPhase(source.phase)).toBe(modeOfPhase(source.phase.under));
  });

  it('answers for every shot state without throwing', () => {
    for (const slug of SHOT_SLUGS) expect(() => modeOf(slug)).not.toThrow();
  });
});
