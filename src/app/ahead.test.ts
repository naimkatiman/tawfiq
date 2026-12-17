/**
 * The door goes ahead of a wait for the browser (`doorAhead`). Held here: it is the door of the screen the machine
 * really goes to when the browser says yes, it stands on the Ink stage until a camera is behind it, and no state
 * but a wait has one, a verdict and a sealed repeat least of all (L13, L14). The words it went ahead of leave once.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AppState, DoorSetting, DoorState, Phase, PhaseOf } from '../contract';
import { PHASES, STATES } from '../contract/samples';
import { emptyStore } from '../guard/types';
import { RULESET } from '../ruleset/ruleset';
import { describeScreen } from '../screens/model';
import { Screen } from '../screens/Screen';
import { SHOT_SLUGS, stateForSlug } from '../shot/fixtures';
import { doorAhead, phaseAhead } from './ahead';
import { step, type StepCtx } from './machine';
import { T0, utcWall } from './testkit';

const CTX: StepCtx = { now: T0, phaseMs: 0, store: emptyStore(), ruleset: RULESET, filmed: true, wallTime: utcWall };
const at = (phase: Phase): AppState => ({ ...STATES.S01, phase });
const settingOf = ({ from: _from, arrival: _arrival, ...setting }: DoorState): DoorSetting => setting;

const WAITS: readonly (readonly [string, PhaseOf<'waiting'>, 'cameraStarted' | 'sensorsStarted'])[] = [
  ['food', { at: 'waiting', opening: { check: 'food' } }, 'cameraStarted'],
  ['a filmed prayer', { at: 'waiting', opening: { check: 'prayer', intended: 4 } }, 'cameraStarted'],
  ['qibla', { at: 'waiting', opening: { check: 'qibla' } }, 'sensorsStarted'],
];

describe('the door ahead of a wait for the browser', () => {
  it.each(WAITS)('names for %s the phase the machine goes to when the browser says yes', (_name, waiting, answer) => {
    expect(step(at(waiting), { type: answer }, CTX).state.phase).toEqual(phaseAhead(waiting));
  });

  it.each(WAITS)('is for %s the door of that screen, on the Ink stage', (_name, waiting) => {
    const ahead = doorAhead(at(waiting), RULESET);
    const opened = describeScreen(at(phaseAhead(waiting)), 'en', RULESET).door;
    expect(ahead).not.toBeNull();
    expect(settingOf(ahead ?? opened)).toEqual({ ...settingOf(opened), backing: 'ink' });
  });

  it('has moved off the door of the screen that is waiting, so the hold is a travel', () => {
    for (const [, waiting] of WAITS) {
      const resting = settingOf(describeScreen(at(waiting), 'en', RULESET).door);
      const ahead = doorAhead(at(waiting), RULESET);
      expect(ahead === null ? null : settingOf(ahead).stance).not.toEqual(resting.stance);
    }
  });

  it('leaves every state that is not a wait its own door', () => {
    for (const slug of SHOT_SLUGS) {
      const state = stateForSlug(slug);
      if (state.phase.at !== 'waiting') expect(doorAhead(state, RULESET), slug).toBeNull();
    }
    for (const phase of [PHASES.verdict, PHASES.sealed, PHASES.handover, PHASES.question]) expect(doorAhead(at(phase), RULESET)).toBeNull();
  });
});

describe('the words the door went ahead of', () => {
  const home = describeScreen(STATES.S01, 'en', RULESET);
  const draw = (ahead: boolean): string => renderToStaticMarkup(createElement(Screen, { model: home, dispatch: () => undefined, ahead }));

  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../screens/styles/motion.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector = '', block = '']) => [selector.trim().replace(/\s+/g, ' '), block.trim().replace(/\s+/g, ' ')] as const);

  it('take no press while the door is ahead, and are as they were when it is not', () => {
    expect(draw(false)).toMatch(/<div class="tq-layer" data-layout="home">/);
    expect(draw(true)).toMatch(/<div class="tq-layer is-out[^"]*" data-layout="home" aria-hidden="true" inert="">/);
  });

  it('leave by the one fade a leaving layer has, so a layer that was out does not come back to leave again', () => {
    const leaving = rules.find(([selector]) => selector === '.tq-layer.is-leaving')?.[1];
    // After every arrival and every leaving of the sheet, so none of them can restart the fade.
    expect(rules.at(-2)).toEqual(['.tq-frame > .tq-layer.is-out, .tq-frame > .tq-layer.is-out.is-leaving', leaving]);
    expect(leaving).toBe('animation: tq-fade-out var(--out-ms) linear both;');
  });

  it('leave a layer a swap has seated too: the fade is as heavy as the rule that stands that layer still, and after it', () => {
    // Every Home but the first arrived by a swap, and its layer then carries no animation of its own (`data-seated`).
    const selectors = rules.map(([selector]) => selector);
    const seated = selectors.indexOf('.tq-frame > .tq-layer[data-seated]');
    const out = selectors.indexOf('.tq-frame > .tq-layer.is-out, .tq-frame > .tq-layer.is-out.is-leaving');
    expect(rules[seated]?.[1]).toBe('animation: none;');
    expect(out).toBeGreaterThan(seated);
    const weight = (selector: string): number => (selector.match(/\.[\w-]+|\[[^\]]+\]/g) ?? []).length;
    expect(weight('.tq-frame > .tq-layer.is-out')).toBeGreaterThanOrEqual(weight('.tq-frame > .tq-layer[data-seated]'));
  });

  it('are out from their first frame, with no fade, when they are first drawn while the door is ahead', () => {
    // The language changed during the wait: these words were never on show, and a fade would show them.
    expect(draw(true)).toMatch(/<div class="tq-layer is-out is-unseen" data-layout="home"/);
    expect(draw(false)).not.toMatch(/is-unseen/);
    // The last rule of the sheet: it holds over the fade above, for a layer that is leaving as well.
    expect(rules.at(-1)).toEqual(['.tq-frame > .tq-layer.is-out.is-unseen', 'animation: none; opacity: 0;']);
  });
});
