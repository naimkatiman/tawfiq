/**
 * Three synthesized cues, no audio files. Off by default: the app answers a doubt and a
 * chime that rewards the answer would invite checking again, so a person opts in from the
 * source view footer.
 *
 * Browsers start an `AudioContext` suspended until a tap. `setEnabled(true)` is called from
 * the toggle's own tap, so the context is built and resumed there, and a later cue from a
 * detector tick or a lookup result finds it running.
 */
import type { SoundCue } from '../contract';

export interface AudioParamLike {
  setValueAtTime(value: number, time: number): unknown;
  linearRampToValueAtTime(value: number, time: number): unknown;
  exponentialRampToValueAtTime(value: number, time: number): unknown;
}

export interface OscillatorLike {
  type: OscillatorType;
  readonly frequency: AudioParamLike;
  connect(node: unknown): unknown;
  start(when: number): void;
  stop(when: number): void;
}

export interface GainLike {
  readonly gain: AudioParamLike;
  connect(node: unknown): unknown;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly destination: unknown;
  readonly state: string;
  resume(): Promise<void>;
  createOscillator(): OscillatorLike;
  createGain(): GainLike;
}

interface Note {
  readonly hz: number;
  /** Seconds after the cue starts. */
  readonly at: number;
  readonly seconds: number;
  readonly wave: 'sine' | 'triangle';
}

/**
 * Proceed: two notes a fifth apart, rising. Stop: one low, short thud. Ask: two level
 * notes, a knock that neither rises nor falls. Pitch, not loudness, tells them apart.
 */
export const CUE_SCORES: Readonly<Record<SoundCue, readonly Note[]>> = {
  proceed: [
    { hz: 440, at: 0, seconds: 0.1, wave: 'sine' },
    { hz: 660, at: 0.09, seconds: 0.16, wave: 'sine' },
  ],
  stop: [{ hz: 110, at: 0, seconds: 0.22, wave: 'triangle' }],
  ask: [
    { hz: 392, at: 0, seconds: 0.09, wave: 'sine' },
    { hz: 392, at: 0.14, seconds: 0.09, wave: 'sine' },
  ],
};

/** Quiet on purpose: this plays beside a phone held at arm's length in a shop or a mosque. */
const PEAK_GAIN = 0.12;
const ATTACK_SECONDS = 0.01;
/** Exponential ramps cannot reach zero. At this level the note is inaudible and cannot click. */
const SILENT_GAIN = 0.0001;
/** The oscillator outlives the envelope by a hair so the tail is never cut. */
const STOP_MARGIN_SECONDS = 0.02;

export interface Sound {
  readonly enabled: boolean;
  /** Call from the toggle's tap handler. */
  setEnabled(on: boolean): void;
  /** True when a cue was scheduled. */
  cue(kind: SoundCue): boolean;
}

export function createSound(getContext: () => AudioContextLike | undefined): Sound {
  let enabled = false;
  let context: AudioContextLike | undefined;

  function ensureContext(): AudioContextLike | undefined {
    if (context === undefined) {
      try {
        context = getContext();
      } catch {
        // Some browsers cap live contexts. A later tap may succeed, so nothing is remembered.
        return undefined;
      }
    }
    if (context !== undefined && context.state === 'suspended') {
      context.resume().catch(() => undefined);
    }
    return context;
  }

  function schedule(ctx: AudioContextLike, note: Note): void {
    const start = ctx.currentTime + note.at;
    const end = start + note.seconds;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = note.wave;
    osc.frequency.setValueAtTime(note.hz, start);
    gain.gain.setValueAtTime(SILENT_GAIN, start);
    gain.gain.linearRampToValueAtTime(PEAK_GAIN, start + ATTACK_SECONDS);
    gain.gain.exponentialRampToValueAtTime(SILENT_GAIN, end);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(end + STOP_MARGIN_SECONDS);
  }

  return {
    get enabled(): boolean {
      return enabled;
    },
    setEnabled(on) {
      enabled = on;
      if (on) ensureContext();
    },
    cue(kind) {
      if (!enabled) return false;
      const ctx = ensureContext();
      if (ctx === undefined) return false;
      try {
        for (const note of CUE_SCORES[kind]) schedule(ctx, note);
        return true;
      } catch {
        return false;
      }
    },
  };
}

function browserContext(): AudioContextLike | undefined {
  if (typeof window === 'undefined') return undefined;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctor === undefined ? undefined : new Ctor();
}

const browserSound = createSound(browserContext);

export function setSoundEnabled(on: boolean): void {
  browserSound.setEnabled(on);
}

export function cue(kind: SoundCue): boolean {
  return browserSound.cue(kind);
}
