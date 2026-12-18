/**
 * The stage: one transparent WebGL canvas with the door on it (spec section 4.3).
 *
 * It is given either a finished `DoorPose`, or a `DoorState` to travel to in real time, or a
 * `DoorState` with a time to freeze at, which is what a shot is. All three are drawn by the
 * same code from `poseAt`, so a still cannot differ from the motion it was cut from.
 *
 * The parent sizes and places it: the stage zone of `src/contract/stage.ts`, 390 by 524 CSS
 * px on the reference frame. Whatever is behind the door, the Ink backdrop or the camera
 * image, is the parent's too. This component only has to know which of the two it is.
 */
import { Canvas, type RootState } from '@react-three/fiber';
import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { NeutralToneMapping, PCFShadowMap, type PerspectiveCamera } from 'three';
import type { DoorBeat, DoorPose, DoorState, PlinthDoor } from '../contract';
import { STAGE_CARRY, STAGE_HOMING, type Box, type StageCarry } from '../contract/stage';
import { CAMERA, VIEWS } from './dims';
import type { StageSource } from './driver';
import { askOf, startFraming, watchViewport, type Framing } from './framing';
import { frameCamera } from './layout';
import { TIERS, type Tier } from './look';
import { shotDpr, startDpr, steppedDpr } from './rig';
import { modeOf } from './plan';
import { Scene, type FrameSample, type StageReport } from './Scene';

export type { FrameSample, StageReport } from './Scene';

/**
 * Round 16: what the screen tells the door that its state cannot: the check the screen belongs to, whose roundel
 * stands raised and leads the other two by value. Round 26: and whether a question is open, when the token stands
 * proud of its seat, as if ready to be held out (poses.ts `proudOf`).
 */
export interface StageMode {
  readonly check: PlinthDoor | null;
  readonly asking: boolean;
}

/** What to show: a pose as it is, or a state. A state with `timeMs` is frozen at that time. */
type StageWhat =
  | { readonly pose: DoorPose; readonly state?: undefined; readonly timeMs?: undefined }
  | { readonly state: DoorState; readonly timeMs?: number | undefined; readonly pose?: undefined };

export type StageProps = StageWhat & {
  /** `auto` times hidden frames and settles on High or Mid before anything is visible. */
  readonly tier: Tier | 'auto';
  /** A camera image is behind the doorway: no ground disc, no Beyond plane, no spill. */
  readonly cameraBehind: boolean;
  /** Defaults to the `prefers-reduced-motion` setting of the phone. */
  readonly reducedMotion?: boolean | undefined;
  /** Shot mode: draw at the device pixel ratio, up to 3, and never step it down. */
  readonly shot?: boolean | undefined;
  /**
   * Round 15: the screen's active mode, whose roundel stands raised and leads the other two by
   * value. Left out, the door reads it from the state where the state says it (plan.ts `modeOf`).
   */
  readonly mode?: StageMode | null | undefined;
  /** Perf mode only: where the stage zone sits inside a full-bleed canvas. */
  readonly stageBox?: Box | undefined;
  readonly onPress?: ((check: PlinthDoor) => void) | undefined;
  readonly onToken?: (() => void) | undefined;
  readonly onReady?: ((report: StageReport) => void) | undefined;
  readonly onFrame?: ((sample: FrameSample) => void) | undefined;
  readonly onSettled?: ((pose: DoorPose) => void) | undefined;
  /** The door has delivered its answer (beat.ts). The words and the cues of a verdict wait for this. */
  readonly onBeat?: ((beat: DoorBeat) => void) | undefined;
};

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION).matches;
}

export function useReducedMotion(override: boolean | undefined): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(REDUCED_MOTION);
    const changed = (): void => setReduced(query.matches);
    query.addEventListener('change', changed);
    return () => query.removeEventListener('change', changed);
  }, []);
  return override ?? reduced;
}

const devicePixelRatio = (): number => (typeof window === 'undefined' ? 1 : window.devicePixelRatio);

const FILL: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' };
/**
 * The canvas may stand outside its box while its picture travels to a new zone (glide.ts): the screen's own edge is
 * what cuts it, and only the canvas element takes a press (`handleCreated`), so a touch beside the picture, inside a box
 * that is for the moment larger than it, is never read as a touch on the door.
 */
const CANVAS_STYLE: CSSProperties = { ...FILL, overflow: 'visible', pointerEvents: 'none', touchAction: 'none' };
const GL_OPTIONS = { alpha: true, antialias: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping } as const;
/** The camera is placed by every pose. `manual` keeps fiber from resetting the lens the stage sets. */
const CAMERA_OPTIONS = { manual: true, fov: CAMERA.fovDeg, near: CAMERA.near, far: CAMERA.far, position: [...VIEWS.standard.position] as [number, number, number] };

export function Stage(props: StageProps) {
  const { tier: askedTier, cameraBehind, shot = false, stageBox = null, onReady, onFrame, onSettled, onBeat, onPress, onToken } = props;
  const reducedMotion = useReducedMotion(props.reducedMotion);

  // `auto` starts as High with the canvas hidden: its frames are timed with the shadow map on.
  const [tier, setTier] = useState<Tier>(askedTier === 'auto' ? 'high' : askedTier);
  const [stepped, setStepped] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState(true);

  useEffect(() => {
    if (askedTier !== 'auto') setTier(askedTier);
  }, [askedTier]);

  const dpr = shot ? shotDpr(devicePixelRatio()) : (stepped ?? startDpr(tier, devicePixelRatio()));

  const { pose, state, timeMs } = props;
  const mode = props.mode?.check ?? (state === undefined ? null : modeOf(state));
  const asking = props.mode?.asking ?? false;
  const source = useMemo<StageSource | null>(() => {
    if (pose !== undefined) return { kind: 'pose', pose };
    if (state === undefined) return null;
    return timeMs === undefined ? { kind: 'live', state, asking } : { kind: 'frozen', state, timeMs, asking };
  }, [pose, state, timeMs, asking]);

  // The parent has committed a screen, and with it the zone: the picture is carried from where it stood, before the browser paints.
  const frame = useRef<HTMLDivElement | null>(null);
  const framing = useRef<Framing | null>(null);
  const ask = askOf(state, timeMs, reducedMotion);
  const asked = useRef(ask);
  const boxed = useRef(stageBox);
  useLayoutEffect(() => {
    asked.current = ask;
    boxed.current = stageBox;
    framing.current?.rezone(ask);
  });

  // The canvas exists: from here on it keeps one size through a change of its zone (framing.ts).
  const handleCreated = useCallback((three: RootState): void => {
    if (frame.current === null) return;
    three.gl.domElement.style.pointerEvents = 'auto';
    framing.current = startFraming({
      wrapper: frame.current,
      canvas: three.gl.domElement,
      source: asked.current.source,
      fit: (viewport) => {
        three.setSize(viewport.width, viewport.height);
        frameCamera(three.get().camera as PerspectiveCamera, viewport, boxed.current);
      },
      follow: (carry) => frame.current?.dispatchEvent(new CustomEvent<StageCarry | null>(STAGE_CARRY, { bubbles: true, detail: carry })),
      wait: (homing) => frame.current?.dispatchEvent(new CustomEvent<boolean>(STAGE_HOMING, { bubbles: true, detail: homing })),
      invalidate: () => three.invalidate(),
    });
  }, []);

  // The viewport changes size: a canvas held at another box is back in its zone before the canvas's own measure of it counts.
  useEffect(() => {
    const stop = watchViewport(window, () => framing.current);
    return () => {
      stop();
      framing.current = null;
    };
  }, []);

  const handleReady = useCallback(
    (report: StageReport): void => {
      setReady(true);
      onReady?.(report);
    },
    [onReady],
  );

  // After the first resolve the pixel ratio may step down, once, on a frame where nothing moves.
  const handleResolved = useCallback(
    (averageFrameMs: number): void => {
      if (shot) return;
      setStepped((before) => {
        const current = before ?? startDpr(tier, devicePixelRatio());
        const next = steppedDpr(current, averageFrameMs, before !== null);
        return next === current ? before : next;
      });
    },
    [shot, tier],
  );

  if (source === null) return null;

  // One shadow type on every tier: the type is part of what three keys a program on.
  const shadows = { enabled: TIERS[tier].shadowMap, type: PCFShadowMap };
  const wrapper: CSSProperties = {
    position: 'relative',
    width: '100%',
    height: '100%',
    touchAction: 'none',
    // Hidden until the programs are compiled and the tier is settled, and whenever the pose shows nothing.
    visibility: ready && shown ? 'visible' : 'hidden',
  };

  return (
    <div ref={frame} style={wrapper} data-door-stage={ready ? 'ready' : 'starting'} data-door-tier={tier}>
      <Canvas frameloop="demand" dpr={dpr} shadows={shadows} gl={GL_OPTIONS} camera={CAMERA_OPTIONS} style={CANVAS_STYLE} onCreated={handleCreated}>
        <Scene
          source={source}
          tier={tier}
          probeTier={askedTier === 'auto'}
          cameraBehind={cameraBehind}
          mode={mode}
          reducedMotion={reducedMotion}
          stageBox={stageBox}
          framing={framing}
          onTier={setTier}
          onReady={handleReady}
          onShown={setShown}
          onResolved={handleResolved}
          onFrame={onFrame}
          onSettled={onSettled}
          onBeat={onBeat}
          onPress={onPress}
          onToken={onToken}
        />
      </Canvas>
    </div>
  );
}
