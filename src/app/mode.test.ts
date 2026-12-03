/** Round 16: the screen tells the door which check it belongs to (Stage `mode`). */
import { describe, expect, it } from 'vitest';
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

  // Cook round 34, lead decision: home stands higher than every other screen, a source view opened from it included.
  it('says home on the home screen only', () => {
    const home = (slug: string): boolean | undefined => modeOfPhase(stateForSlug(slug).phase).home;
    expect(home('home')).toBe(true);
    for (const slug of SHOT_SLUGS.filter((slug) => slug !== 'home')) expect(home(slug), slug).toBe(false);
  });

  it('answers for every shot state without throwing', () => {
    for (const slug of SHOT_SLUGS) expect(() => modeOf(slug)).not.toThrow();
  });
});
