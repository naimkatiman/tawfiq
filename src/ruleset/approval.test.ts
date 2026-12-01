/**
 * Gate G21: no unapproved string reaches the public.
 *
 * `pnpm build` runs this file in the default mode, where it fails while any string a user can
 * reach has `approvedBy: null`. `pnpm build:draft`, `pnpm build:review` and `pnpm test` run it
 * in a mode whose `.env` file sets `VITE_DRAFT=1`, the same flag that puts the fixed draft line
 * on every verdict, question and handover screen. There it passes and only reports the count.
 *
 * That the draft line is on every such screen model is asserted where the models are built,
 * in `src/screens`: this folder comes before that one in the build order and may not import it.
 */
import { describe, expect, it } from 'vitest';
import { RULESET, RULESET_FOR_USERS } from './ruleset';
import { unapprovedStrings } from './strings';
import { mark } from './support';

const DRAFT_FLAG = '1';
const draftBuild: boolean = import.meta.env.VITE_DRAFT === DRAFT_FLAG;
const unapproved = unapprovedStrings(RULESET);

describe('approval of every string a user can reach', () => {
  it('reports how many strings no named human has approved', () => {
    expect(unapproved.every((item) => item.reaches && item.authored.approvedBy === null)).toBe(true);
    // A build with no reviewer mode carries `RULESET_FOR_USERS`. It reaches the same strings.
    expect(unapprovedStrings(RULESET_FOR_USERS).map((item) => item.path)).toEqual(unapproved.map((item) => item.path));
    // The marker of gate G21, in every mode.
    mark(`approval: ${unapproved.length} strings unapproved`);
  });

  it('lets an unapproved string out only in a build that prints the draft line', () => {
    const letOut = draftBuild ? [] : unapproved.map((item) => item.path);
    expect(
      letOut,
      'These strings reach users with approvedBy null and this build prints no draft line. The public build needs a named human on each (spec N3). Until then use build:draft or build:review.',
    ).toEqual([]);
  });
});
