import type { Lang } from '../contract';

/**
 * Speech through the phone's own voices only. The Content-Security-Policy does not govern
 * the browser's speech service, and a remote voice would send the question text to a server,
 * so a voice counts only when `localService` is true and an utterance always carries it
 * explicitly. With no local voice for the language nothing is spoken and the ear control
 * stays hidden (section 5, frame Q).
 */

/** The primary language subtag: "ms-MY" and "ms_MY" are both "ms". */
function primarySubtag(tag: string): string {
  return tag.replace('_', '-').toLowerCase().split('-')[0] ?? '';
}

function synthesis(): SpeechSynthesis | null {
  return typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
}

function localVoice(lang: Lang): SpeechSynthesisVoice | null {
  const synth = synthesis();
  if (synth === null) return null;
  const candidates = synth.getVoices().filter((voice) => voice.localService && primarySubtag(voice.lang) === lang);
  return candidates.find((voice) => voice.default) ?? candidates[0] ?? null;
}

/**
 * True only for a voice with `localService === true` in this language. Browsers fill the
 * voice list late, so the first call can answer false; ask again on `voiceschanged`.
 */
export function canSpeak(lang: Lang): boolean {
  return localVoice(lang) !== null;
}

/**
 * Speaks each text in turn, replacing anything still being spoken. Call it inside the tap
 * that asked for it (L24): no await before it. Returns false, having spoken nothing, when
 * there is no local voice or nothing to say.
 */
export function speak(texts: readonly string[], lang: Lang): boolean {
  const synth = synthesis();
  const voice = localVoice(lang);
  const lines = texts.map((text) => text.trim()).filter((text) => text.length > 0);
  if (synth === null || voice === null || lines.length === 0) return false;
  synth.cancel();
  for (const line of lines) {
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    synth.speak(utterance);
  }
  return true;
}
