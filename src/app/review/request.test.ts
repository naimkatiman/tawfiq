import { describe, expect, it } from 'vitest';
import { initialState } from '../../contract';
import { emptyStore } from '../../guard/types';
import { RULESET } from '../../ruleset/ruleset';
import { step } from '../machine';
import { T0, utcWall } from '../testkit';
import { LIVE_OPENINGS, isLiveOpening, readRequest } from './request';

describe('readRequest', () => {
  it('opens the live app when the address asks for nothing', () => {
    expect(readRequest('')).toEqual({ kind: 'live', review: false, open: null });
    expect(readRequest('?utm=x')).toEqual({ kind: 'live', review: false, open: null });
  });

  it('turns reviewer mode on for review=1 and for nothing else', () => {
    expect(readRequest('?review=1')).toEqual({ kind: 'live', review: true, open: null });
    for (const search of ['?review=0', '?review=true', '?review', '?review=11', '?Review=1']) {
      expect(readRequest(search), search).toMatchObject({ kind: 'live', review: false });
    }
  });

  it('reads a shot with its time, its language and the longest record phrase', () => {
    expect(readRequest('?shot=food-stop&t=220')).toEqual({ kind: 'shot', shot: { state: 'food-stop', timeMs: 220 }, lang: null, longest: false });
    expect(readRequest('?shot=home&lang=ms&item=longest')).toEqual({ kind: 'shot', shot: { state: 'home', timeMs: 0 }, lang: 'ms', longest: true });
    expect(readRequest('?shot=home&lang=fr&item=short')).toMatchObject({ lang: null, longest: false });
  });

  it('lets a shot win over perf mode, and perf mode over the live app', () => {
    expect(readRequest('?shot=home&perf=home&review=1').kind).toBe('shot');
    expect(readRequest('?perf=food-proceed&canvas=full&device=pixel7&live=food-look')).toEqual({
      kind: 'perf',
      perf: { state: 'food-proceed', canvas: 'full', device: 'pixel7' },
    });
  });

  it('opens a check with no tap only for an opening it knows', () => {
    expect(readRequest('?live=food-look')).toEqual({ kind: 'live', review: false, open: 'food-look' });
    expect(readRequest('?live=constructor')).toMatchObject({ open: null });
    expect(isLiveOpening('toString')).toBe(false);
    expect(isLiveOpening(4)).toBe(false);
  });
});

describe('the live openings', () => {
  const ctx = { now: T0, phaseMs: 0, store: emptyStore(), ruleset: RULESET, wallTime: utcWall };
  const run = (opening: keyof typeof LIVE_OPENINGS, filmed: boolean) =>
    LIVE_OPENINGS[opening].reduce(
      (out, event) => {
        const next = step(out.state, event, { ...ctx, filmed });
        return { state: next.state, effects: [...out.effects, ...next.effects.map((effect) => effect.type)] };
      },
      { state: initialState('en'), effects: [] as string[] },
    );

  it('reach the request for the camera or the sensors on a phone that was never asked before', () => {
    expect(run('food-look', false).effects).toContain('startCamera');
    expect(run('qibla-find', false).effects).toContain('startSensors');
    expect(run('prayer-framing', true).effects).toContain('startCamera');
  });

  it('start no camera for the prayer check in a build with no filmed path', () => {
    const out = run('prayer-framing', false);
    expect(out.effects).not.toContain('startCamera');
    expect(out.state.phase.at).toBe('question');
  });
});
