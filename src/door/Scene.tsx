/**
 * What runs inside the canvas: startup, the frame loop and the cross-dissolve.
 *
 * The canvas renders on demand. A frame is drawn when a prop changes and for as long as
 * `tick` says the door is moving, and never otherwise: at rest nothing is drawn (gate G13).
 * Everything a frame changes is a transform or a uniform, set straight on the three objects
 * with no React render in between.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { NeutralToneMapping, type PerspectiveCamera } from 'three';
import type { Check, DoorPose } from '../contract';
import type { Box } from '../contract/stage';
import { applyPose, buildDoorRig, setTier, trianglesDrawn, visibleMeshes } from './assembly';
import { Door } from './Door';
import { drive, startDriver, tick, type Driver, type StageSource } from './driver';
import { frameCamera, placeCamera } from './layout';
import { TIERS, environmentOf, type Tier } from './look';
import { DISSOLVE_DIP, VERDICT_POSES } from './motion';
import { settledPose } from './plan';
import { advancePress, pressDown, pressUp, pressedNow, type Press } from './press';
import { bakeEnvironment, chooseTier, timeHiddenFrame, type BakedEnvironment } from './rig';
import { takeSteps } from './spring';

/** What the stage knows once it is ready to be shown: the inputs of gates G14 and G15. */
export interface StageReport {
  readonly tier: Tier;
  readonly toneMapping: 'Neutral' | 'other';
  /** Shader programs after startup. A later frame must not report more (G15). */
  readonly programs: number;
  readonly triangles: number;
  readonly drawCalls: number;
  readonly startup: { readonly geometryMs: number; readonly envMs: number; readonly compileMs: number; readonly firstFrameMs: number };
}

/** One drawn frame, for the perf line. No sample is sent while the canvas is idle. */
export interface FrameSample {
  /** Time since the frame before it, or null for the first frame after rest. */
  readonly frameMs: number | null;
  readonly programs: number;
  /** True when this frame left the door at rest, so no frame follows it. */
  readonly settled: boolean;
}

export interface SceneProps {
  readonly source: StageSource;
  readonly tier: Tier;
  /** Time a hidden first frame with the shadow map on, and settle the tier from it. */
  readonly probeTier: boolean;
  readonly cameraBehind: boolean;
  readonly reducedMotion: boolean;
  /** Where the stage zone sits inside a canvas larger than it, or null when the canvas is the stage zone. */
  readonly stageBox: Box | null;
  /** The 2D canvas laid over the WebGL one, which holds the outgoing picture of a dissolve. */
  readonly overlay: RefObject<HTMLCanvasElement | null>;
  readonly onTier: (tier: Tier) => void;
  readonly onReady: (report: StageReport) => void;
  /** The pose says the canvas is to show nothing (S11), or to show again. */
  readonly onShown: (visible: boolean) => void;
  /** The first resolve has finished, at this average frame time. */
  readonly onResolved: (averageFrameMs: number) => void;
  readonly onFrame?: ((sample: FrameSample) => void) | undefined;
  readonly onSettled?: ((pose: DoorPose) => void) | undefined;
  readonly onPress?: ((check: Check) => void) | undefined;
  readonly onToken?: (() => void) | undefined;
}

/** A gap longer than this between two frames is a stall, not a frame time, and is left out of the average. */
const STALL_MS = 100;
/** Fewer frames than this say nothing about the device. */
const MIN_RESOLVE_FRAMES = 5;

export function Scene(props: SceneProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);

  // Built once. A tier chosen later changes the shadow flags of this graph and nothing else.
  const rig = useMemo(() => buildDoorRig(props.tier), []);

  const latest = useRef(props);
  const tier = useRef(props.tier);
  const asked = useRef(props.tier);
  const driver = useRef<Driver | null>(null);
  const press = useRef<{ press: Press; remainderS: number; lastMs: number | null } | null>(null);
  const shown = useRef<DoorPose | null>(null);
  const visible = useRef(true);
  const holdingPicture = useRef(false);
  const lastFrameMs = useRef<number | null>(null);
  const resolve = useRef({ done: false, sum: 0, frames: 0 });

  useLayoutEffect(() => {
    latest.current = props;
  });

  /** Puts a pose on the graph, the camera and the rig. */
  const show = (pose: DoorPose, pressed: ReturnType<typeof pressedNow>): void => {
    applyPose(rig, pose, { tier: tier.current, cameraBehind: latest.current.cameraBehind, pressed });
    placeCamera(camera, pose.camera);
    scene.environmentIntensity = environmentOf(pose.env);
  };

  /** Draws the outgoing pose once and keeps that picture on the overlay canvas. */
  const keepPicture = (from: DoorPose): boolean => {
    const canvas = latest.current.overlay.current;
    const context = canvas?.getContext('2d') ?? null;
    if (canvas === null || context === null) return false;
    show(from, null);
    gl.render(scene, camera);
    canvas.width = gl.domElement.width;
    canvas.height = gl.domElement.height;
    context.clearRect(0, 0, canvas.width, canvas.height);
    // The drawing buffer is still whole here: the browser has not composited this frame yet.
    context.drawImage(gl.domElement, 0, 0);
    return true;
  };

  /** The cross-dissolve: the outgoing picture fades out, then the end pose fades in. No part moves. */
  const dissolve = (pose: DoorPose): void => {
    const canvas = latest.current.overlay.current;
    if (pose.dissolve >= 1) {
      if (holdingPicture.current && canvas !== null) canvas.style.opacity = '0';
      holdingPicture.current = false;
      gl.domElement.style.opacity = '1';
      return;
    }
    if (!holdingPicture.current) {
      const { source } = latest.current;
      const from = shown.current ?? (source.kind !== 'pose' && source.state.from !== null ? settledPose(source.state.from) : null);
      holdingPicture.current = from !== null && keepPicture(from);
    }
    if (holdingPicture.current && canvas !== null) {
      // A dip through the stage, not a mix: the outgoing picture goes, then the end pose comes.
      // Mixed, a white door over a fired one held a beige for most of the 150 ms (S07).
      canvas.style.opacity = String(Math.max(0, 1 - pose.dissolve / DISSOLVE_DIP));
      gl.domElement.style.opacity = String(Math.max(0, (pose.dissolve - DISSOLVE_DIP) / (1 - DISSOLVE_DIP)));
    }
    // With nothing to dissolve from, the end pose fades in on its own.
    else gl.domElement.style.opacity = String(pose.dissolve);
  };

  // Startup: environment, programs, the hidden first frame and the tier. All before anything is visible.
  useLayoutEffect(() => {
    const started = performance.now();
    let environment: BakedEnvironment = bakeEnvironment(gl);
    scene.environment = environment.texture;
    const envMs = performance.now() - started;
    frameCamera(camera, { width: size.width, height: size.height }, latest.current.stageBox);
    driver.current ??= startDriver(latest.current.source, { reducedMotion: latest.current.reducedMotion });
    show(tick(driver.current, performance.now()).pose, null);

    const compiling = performance.now();
    // r187 compiles for invisible meshes too, and gathers only visible lights: the Sun is on.
    gl.compile(scene, camera);
    const compileMs = performance.now() - compiling;
    const firstFrameMs = timeHiddenFrame(gl, () => gl.render(scene, camera));

    const chosen = latest.current.probeTier ? chooseTier(firstFrameMs) : tier.current;
    if (chosen !== tier.current) {
      tier.current = chosen;
      setTier(rig, chosen);
      gl.shadowMap.enabled = TIERS[chosen].shadowMap;
      gl.shadowMap.needsUpdate = true;
      gl.compile(scene, camera);
      latest.current.onTier(chosen);
    }
    latest.current.onReady({
      tier: chosen,
      toneMapping: gl.toneMapping === NeutralToneMapping ? 'Neutral' : 'other',
      programs: gl.info.programs?.length ?? 0,
      triangles: trianglesDrawn(rig),
      drawCalls: visibleMeshes(rig).length,
      startup: { geometryMs: rig.geometryMs, envMs, compileMs, firstFrameMs },
    });
    invalidate();

    // r187 restores its GL state on this event and draws nothing. The baked environment is gone with the old context.
    const restored = (): void => {
      environment.dispose();
      environment = bakeEnvironment(gl);
      scene.environment = environment.texture;
      invalidate();
    };
    const canvas = gl.domElement;
    canvas.addEventListener('webglcontextrestored', restored);
    return () => {
      canvas.removeEventListener('webglcontextrestored', restored);
      scene.environment = null;
      environment.dispose();
    };
    // Startup runs once for a renderer. Size and props reach it through refs and the effects below.
  }, [gl, scene, camera, rig, invalidate]);

  // A tier handed down later is honoured, but it is the stage's job not to do that after startup.
  // Only a change of the prop counts: while the stage has not yet heard the tier startup chose,
  // the prop still names the old one, and acting on it would turn the shadows back on for a frame.
  useEffect(() => {
    if (props.tier === asked.current) return;
    asked.current = props.tier;
    if (props.tier === tier.current) return;
    tier.current = props.tier;
    setTier(rig, props.tier);
    gl.shadowMap.enabled = TIERS[props.tier].shadowMap;
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [props.tier, rig, gl, invalidate]);

  useEffect(() => {
    const options = { reducedMotion: props.reducedMotion };
    driver.current = driver.current === null ? startDriver(props.source, options) : drive(driver.current, props.source, options);
    invalidate();
  }, [props.source, props.reducedMotion, invalidate]);

  useEffect(() => {
    frameCamera(camera, { width: size.width, height: size.height }, props.stageBox);
    invalidate();
  }, [camera, size.width, size.height, props.stageBox, props.cameraBehind, invalidate]);

  // A press ends wherever the pointer is lifted, on the canvas or off it.
  useEffect(() => {
    const release = (): void => {
      if (press.current === null) return;
      press.current = { ...press.current, press: pressUp(press.current.press) };
      invalidate();
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, [invalidate]);

  useFrame(() => {
    const now = performance.now();
    const current = latest.current;
    const ticked = tick(driver.current ?? startDriver(current.source, { reducedMotion: current.reducedMotion }), now);
    driver.current = ticked.driver;
    const { pose } = ticked;

    const held = press.current;
    if (held !== null) {
      const taken = takeSteps(held.remainderS, held.lastMs === null ? 0 : (now - held.lastMs) / 1000);
      const advanced = advancePress(held.press, taken.steps);
      press.current = pressedNow(advanced) === null ? null : { press: advanced, remainderS: taken.remainderS, lastMs: advanced.settled ? null : now };
    }
    const pressing = press.current !== null && !press.current.press.settled;

    dissolve(pose);
    show(pose, pressedNow(press.current?.press ?? null));
    shown.current = pose;
    if (pose.visible !== visible.current) {
      visible.current = pose.visible;
      current.onShown(pose.visible);
    }

    const frameMs = lastFrameMs.current === null ? null : now - lastFrameMs.current;
    const again = ticked.again || pressing;
    lastFrameMs.current = again ? now : null;
    current.onFrame?.({ frameMs, programs: gl.info.programs?.length ?? 0, settled: !again });

    // The first travel to a verdict is the one resolve the tier rule times.
    const resolving = current.source.kind === 'live' && VERDICT_POSES.includes(current.source.state.stance.pose);
    if (!resolve.current.done && resolving) {
      if (frameMs !== null && frameMs < STALL_MS) resolve.current = { ...resolve.current, sum: resolve.current.sum + frameMs, frames: resolve.current.frames + 1 };
      if (!ticked.again && resolve.current.frames >= MIN_RESOLVE_FRAMES) {
        resolve.current = { ...resolve.current, done: true };
        current.onResolved(resolve.current.sum / resolve.current.frames);
      }
    }

    if (again) invalidate();
    else if (frameMs !== null) current.onSettled?.(pose);
  });

  const handlePressStart = (check: Check): void => {
    press.current = { press: pressDown(press.current?.press ?? null, check), remainderS: 0, lastMs: null };
    invalidate();
  };

  return <Door rig={rig} onPressStart={handlePressStart} onPress={(check) => latest.current.onPress?.(check)} onToken={() => latest.current.onToken?.()} />;
}
