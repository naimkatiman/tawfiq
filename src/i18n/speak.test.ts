import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canSpeak, speak } from './speak';

interface FakeVoice {
  readonly name: string;
  readonly lang: string;
  readonly localService: boolean;
  readonly default: boolean;
}

const voice = (name: string, lang: string, localService: boolean, isDefault = false): FakeVoice => ({
  name,
  lang,
  localService,
  default: isDefault,
});

class FakeUtterance {
  voice: FakeVoice | null = null;
  lang = '';
  constructor(readonly text: string) {}
}

let spoken: FakeUtterance[];
let cancelled: number;

function install(voices: readonly FakeVoice[]): void {
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => voices,
    speak: (utterance: FakeUtterance) => spoken.push(utterance),
    cancel: () => {
      cancelled += 1;
    },
  });
}

beforeEach(() => {
  spoken = [];
  cancelled = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('canSpeak', () => {
  it('is false when the browser has no speech synthesis at all', () => {
    expect(canSpeak('en')).toBe(false);
    expect(canSpeak('ms')).toBe(false);
  });

  it('is false while the voice list is still empty', () => {
    install([]);
    expect(canSpeak('en')).toBe(false);
  });

  it('is true for a local voice in the language', () => {
    install([voice('Samantha', 'en-US', true)]);
    expect(canSpeak('en')).toBe(true);
    expect(canSpeak('ms')).toBe(false);
  });

  it('is false for a remote voice, however well it matches', () => {
    install([voice('Google Bahasa Malaysia', 'ms-MY', false), voice('Google US English', 'en-US', false)]);
    expect(canSpeak('en')).toBe(false);
    expect(canSpeak('ms')).toBe(false);
  });

  it('matches the language by its primary subtag, with a dash or an underscore, in any case', () => {
    install([voice('A', 'ms_MY', true)]);
    expect(canSpeak('ms')).toBe(true);
    install([voice('B', 'MS-my', true)]);
    expect(canSpeak('ms')).toBe(true);
  });

  it('does not take Indonesian for Malay, nor a longer tag that merely starts with the letters', () => {
    install([voice('Damayanti', 'id-ID', true), voice('Odd', 'msx-XX', true)]);
    expect(canSpeak('ms')).toBe(false);
  });
});

describe('speak', () => {
  it('speaks each text in turn with the local voice named on the utterance', () => {
    const local = voice('Samantha', 'en-GB', true);
    install([voice('Remote', 'en-US', false), local]);
    expect(speak(['Record lists lard. On your pack?', 'Not there', 'I see it'], 'en')).toBe(true);
    expect(spoken.map((u) => u.text)).toEqual(['Record lists lard. On your pack?', 'Not there', 'I see it']);
    for (const utterance of spoken) {
      expect(utterance.voice).toBe(local);
      expect(utterance.lang).toBe('en-GB');
    }
  });

  it('cancels what is still being spoken before it starts', () => {
    install([voice('Samantha', 'en-US', true)]);
    speak(['One'], 'en');
    expect(cancelled).toBe(1);
  });

  it('prefers the default voice among the local ones', () => {
    const first = voice('First', 'en-US', true);
    const preferred = voice('Preferred', 'en-GB', true, true);
    install([first, preferred]);
    speak(['One'], 'en');
    expect(spoken[0]?.voice).toBe(preferred);
  });

  it('speaks in the language asked for, not the first voice found', () => {
    const malay = voice('Amira', 'ms-MY', true);
    install([voice('Samantha', 'en-US', true), malay]);
    speak(['Sudah cuba mencarinya?'], 'ms');
    expect(spoken[0]?.voice).toBe(malay);
  });

  it('says nothing and returns false with no local voice, so no text can reach a remote one', () => {
    install([voice('Remote', 'en-US', false)]);
    expect(speak(['Anything'], 'en')).toBe(false);
    expect(spoken).toEqual([]);
    expect(cancelled).toBe(0);
  });

  it('says nothing and returns false without speech synthesis', () => {
    expect(speak(['Anything'], 'en')).toBe(false);
  });

  it('skips blank texts and returns false when nothing is left to say', () => {
    install([voice('Samantha', 'en-US', true)]);
    expect(speak(['', '   '], 'en')).toBe(false);
    expect(spoken).toEqual([]);
    expect(speak(['', 'Done'], 'en')).toBe(true);
    expect(spoken.map((u) => u.text)).toEqual(['Done']);
  });

  it('speaks synchronously, before any await, so the tap still counts as its gesture (L24)', () => {
    install([voice('Samantha', 'en-US', true)]);
    void Promise.resolve().then(() => undefined);
    speak(['Now'], 'en');
    expect(spoken).toHaveLength(1);
  });
});
