import { describe, expect, it } from 'vitest';
import { SOUND_CUES } from '../contract';
import { type AudioContextLike, createSound } from './sound';

interface Event {
  readonly kind: 'set' | 'linear' | 'exp';
  readonly value: number;
  readonly time: number;
}

class FakeParam {
  value = 0;
  events: Event[] = [];
  setValueAtTime(value: number, time: number) {
    this.events.push({ kind: 'set', value, time });
  }
  linearRampToValueAtTime(value: number, time: number) {
    this.events.push({ kind: 'linear', value, time });
  }
  exponentialRampToValueAtTime(value: number, time: number) {
    this.events.push({ kind: 'exp', value, time });
  }
}

class FakeOsc {
  type = 'sine';
  frequency = new FakeParam();
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  target: unknown = null;
  connect(node: unknown) {
    this.target = node;
  }
  start(t: number) {
    this.startedAt = t;
  }
  stop(t: number) {
    this.stoppedAt = t;
  }
  /** The pitch the note starts at. */
  get hz(): number {
    return this.frequency.events[0]?.value ?? this.frequency.value;
  }
}

class FakeGain {
  gain = new FakeParam();
  target: unknown = null;
  connect(node: unknown) {
    this.target = node;
  }
}

class FakeContext {
  currentTime = 10;
  destination = { name: 'speakers' };
  state: 'running' | 'suspended' = 'running';
  resumes = 0;
  resumeFails = false;
  oscillators: FakeOsc[] = [];
  gains: FakeGain[] = [];
  createOscillator() {
    const osc = new FakeOsc();
    this.oscillators.push(osc);
    return osc;
  }
  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  resume(): Promise<void> {
    this.resumes += 1;
    if (this.resumeFails) return Promise.reject(new Error('blocked'));
    this.state = 'running';
    return Promise.resolve();
  }
}

const asContext = (ctx: FakeContext) => ctx as unknown as AudioContextLike;

function played(kind: (typeof SOUND_CUES)[number]) {
  const ctx = new FakeContext();
  const sound = createSound(() => asContext(ctx));
  sound.setEnabled(true);
  expect(sound.cue(kind)).toBe(true);
  return ctx;
}

describe('sound is off by default', () => {
  it('plays nothing and builds no audio context until it is switched on', () => {
    let built = 0;
    const sound = createSound(() => {
      built += 1;
      return asContext(new FakeContext());
    });
    expect(sound.enabled).toBe(false);
    for (const kind of SOUND_CUES) expect(sound.cue(kind)).toBe(false);
    expect(built).toBe(0);
  });

  it('goes quiet again when switched off', () => {
    const ctx = new FakeContext();
    const sound = createSound(() => asContext(ctx));
    sound.setEnabled(true);
    sound.setEnabled(false);
    expect(sound.cue('proceed')).toBe(false);
    expect(ctx.oscillators).toHaveLength(0);
  });
});

describe('switching on happens inside the tap', () => {
  it('builds the context and resumes it in the same call, as iOS requires', () => {
    const ctx = new FakeContext();
    ctx.state = 'suspended';
    const sound = createSound(() => asContext(ctx));
    sound.setEnabled(true);
    expect(ctx.resumes).toBe(1);
  });

  it('survives a resume that is refused', async () => {
    const ctx = new FakeContext();
    ctx.state = 'suspended';
    ctx.resumeFails = true;
    const sound = createSound(() => asContext(ctx));
    expect(() => sound.setEnabled(true)).not.toThrow();
    await Promise.resolve();
    expect(sound.enabled).toBe(true);
  });

  it('builds the context once however many cues play', () => {
    let built = 0;
    const ctx = new FakeContext();
    const sound = createSound(() => {
      built += 1;
      return asContext(ctx);
    });
    sound.setEnabled(true);
    sound.cue('proceed');
    sound.cue('stop');
    expect(built).toBe(1);
  });
});

describe('the three cues', () => {
  it('each sounds at least one note, routed through a gain to the speakers', () => {
    for (const kind of SOUND_CUES) {
      const ctx = played(kind);
      expect(ctx.oscillators.length).toBeGreaterThan(0);
      for (const osc of ctx.oscillators) {
        expect(ctx.gains).toContain(osc.target);
      }
      for (const gain of ctx.gains) expect(gain.target).toBe(ctx.destination);
    }
  });

  it('keeps every note inside the clock: starts now or later, stops after it starts, short overall', () => {
    for (const kind of SOUND_CUES) {
      const ctx = played(kind);
      for (const osc of ctx.oscillators) {
        expect(osc.startedAt).not.toBeNull();
        expect(osc.stoppedAt).not.toBeNull();
        expect(osc.startedAt as number).toBeGreaterThanOrEqual(ctx.currentTime);
        expect(osc.stoppedAt as number).toBeGreaterThan(osc.startedAt as number);
        expect((osc.stoppedAt as number) - ctx.currentTime).toBeLessThan(0.6);
      }
    }
  });

  it('stays quiet and ends silent, so a note never clicks at its edges', () => {
    for (const kind of SOUND_CUES) {
      const ctx = played(kind);
      for (const gain of ctx.gains) {
        const values = gain.gain.events.map((e) => e.value);
        expect(Math.max(...values)).toBeLessThanOrEqual(0.25);
        expect(values[0]).toBeLessThan(0.01);
        expect(values[values.length - 1]).toBeLessThan(0.01);
        // exponential ramps cannot reach zero, so no event may ask for it
        for (const e of gain.gain.events.filter((x) => x.kind === 'exp')) expect(e.value).toBeGreaterThan(0);
      }
    }
  });

  it('gives proceed a rising pitch, stop the lowest, and no two cues the same sound', () => {
    const proceed = played('proceed').oscillators.map((o) => o.hz);
    const stop = played('stop').oscillators.map((o) => o.hz);
    const ask = played('ask').oscillators.map((o) => o.hz);

    expect(proceed.length).toBeGreaterThan(1);
    expect(proceed[proceed.length - 1] as number).toBeGreaterThan(proceed[0] as number);
    expect(Math.max(...stop)).toBeLessThan(Math.min(...proceed, ...ask));

    const signature = (hz: number[]) => hz.join(',');
    expect(new Set([signature(proceed), signature(stop), signature(ask)]).size).toBe(3);
  });

  it('resumes a suspended context before playing', () => {
    const ctx = new FakeContext();
    const sound = createSound(() => asContext(ctx));
    sound.setEnabled(true);
    ctx.state = 'suspended';
    sound.cue('ask');
    expect(ctx.resumes).toBe(1);
  });
});

describe('sound failures', () => {
  it('returns false when the browser has no audio', () => {
    const sound = createSound(() => undefined);
    sound.setEnabled(true);
    expect(sound.cue('stop')).toBe(false);
    expect(sound.enabled).toBe(true);
  });

  it('returns false when the context constructor throws', () => {
    const sound = createSound(() => {
      throw new Error('too many contexts');
    });
    expect(() => sound.setEnabled(true)).not.toThrow();
    expect(sound.cue('proceed')).toBe(false);
  });

  it('returns false when building a note throws', () => {
    const ctx = new FakeContext();
    ctx.createOscillator = () => {
      throw new Error('closed');
    };
    const sound = createSound(() => asContext(ctx));
    sound.setEnabled(true);
    expect(sound.cue('proceed')).toBe(false);
  });

  it('tries again for a context after one failed attempt', () => {
    let fail = true;
    const ctx = new FakeContext();
    const sound = createSound(() => {
      if (fail) throw new Error('first try');
      return asContext(ctx);
    });
    sound.setEnabled(true);
    fail = false;
    expect(sound.cue('proceed')).toBe(true);
  });
});
