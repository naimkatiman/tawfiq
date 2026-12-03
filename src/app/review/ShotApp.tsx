/**
 * Shot mode (spec section 5, "Shot harness"): one screen state, built by hand from
 * `src/shot/fixtures.ts`, with the door frozen at a fixed time of its motion. No camera is
 * asked for: a procedural picture stands where the video would be. No storage is read and no
 * event changes anything, so the same address draws the same frame on every run.
 *
 * `window.__shotReady` turns true once the door's frame is drawn and the fonts are in.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Lang } from '../../contract';
import { TYPE } from '../../contract/stage';
import { Stage, type FrameSample } from '../../door/Stage';
import { RULESET } from '../../ruleset/ruleset';
import { Screen } from '../../screens/Screen';
import { describeScreen } from '../../screens/model';
import { longestFoodFixture, stateForSlug } from '../../shot/fixtures';
import type { Shot } from '../../shot/shot';
import { buildStandin } from '../../shot/standin';
import { modeOfPhase } from '../mode';

declare global {
  interface Window {
    /** Set once a shot can be photographed. */
    __shotReady?: boolean;
  }
}

const IGNORE = (): void => undefined;

const LATIN = '"Plus Jakarta Sans Variable"';
const NASKH = '"Noto Naskh Arabic Variable"';
/** A middle dot is in every chip, and it sits in the same file as the letters. */
const LATIN_SAMPLE = 'tawfiq ·';
const ARABIC_SAMPLE = 'دع ما يريبك';

/** One request per face is enough to bring a variable font in. Each weight is asked for so `check` passes for all of them. */
const FACES: readonly (readonly [font: string, sample: string])[] = [
  ...Object.values(TYPE)
    .filter((style) => style !== TYPE.arabic)
    .flatMap((style): (readonly [string, string])[] => [
      [`${style.weight} ${style.size}px ${LATIN}`, LATIN_SAMPLE],
      [`${style.strong} ${style.size}px ${LATIN}`, LATIN_SAMPLE],
    ]),
  [`${TYPE.arabic.weight} ${TYPE.arabic.size}px ${NASKH}`, ARABIC_SAMPLE],
];

/** Fonts load when text first asks for them, which may be after `fonts.ready` has already resolved: so they are asked for by name. */
async function fontsIn(): Promise<void> {
  const fonts = typeof document === 'undefined' ? undefined : document.fonts;
  if (fonts === undefined) return;
  // A face that fails to load leaves the fallback on screen. The harness checks for that itself (G11, "fonts ok").
  await Promise.all(FACES.map(([font, sample]) => fonts.load(font, sample).catch(() => [])));
  await fonts.ready;
}

const nextPaint = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** The stand-in for the camera image: fixed pixels at mean luminance 0.18, drawn cover-fit like the video. */
export function Standin() {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d') ?? null;
    if (element === null || context === null) return;
    const image = buildStandin();
    element.width = image.width;
    element.height = image.height;
    const pixels = context.createImageData(image.width, image.height);
    pixels.data.set(image.data);
    context.putImageData(pixels, 0, 0);
  }, []);
  return <canvas ref={canvas} aria-hidden="true" />;
}

export interface ShotAppProps {
  readonly shot: Shot;
  readonly lang: Lang | null;
  readonly longest: boolean;
}

export function ShotApp({ shot, lang, longest }: ShotAppProps) {
  // An unknown slug throws here, which the harness reports as a page error.
  const state = useMemo(() => (longest ? stateForSlug(shot.state, longestFoodFixture()) : stateForSlug(shot.state)), [shot.state, longest]);
  const model = useMemo(() => describeScreen(state, lang ?? state.lang, RULESET), [state, lang]);

  const [drawn, setDrawn] = useState(false);
  const frame = useCallback((sample: FrameSample): void => {
    // A frozen state settles in the frame it is drawn in.
    if (sample.settled) setDrawn(true);
  }, []);

  useEffect(() => {
    if (!drawn) return undefined;
    let live = true;
    void fontsIn()
      // Two paints: one for the text to be set again in the loaded face, one for it to reach the screen.
      .then(nextPaint)
      .then(nextPaint)
      .then(() => {
        if (live) window.__shotReady = true;
      });
    return () => {
      live = false;
    };
  }, [drawn]);

  const stage = <Stage state={model.door} mode={modeOfPhase(state.phase)} timeMs={shot.timeMs} tier="high" shot cameraBehind={model.backdrop.kind === 'camera'} onFrame={frame} />;
  return <Screen model={model} dispatch={IGNORE} still stage={stage} feed={<Standin />} />;
}
