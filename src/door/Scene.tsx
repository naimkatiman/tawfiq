/**
 * What runs inside the canvas: startup, the frame loop and the cross-dissolve (dissolve.ts).
 *
 * The canvas renders on demand. A frame is drawn when a prop changes and for as long as
 * `tick` says the door is moving, and never otherwise: at rest nothing is drawn (gate G13).
 * Everything a frame changes is a transform or a uniform, set straight on the three objects
 * with no React render in between.
 */
import { addEffect, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { NeutralToneMapping, type PerspectiveCamera } from 'three';
import type { DoorBeat, DoorPose, PlinthDoor } from '../contract';
import type { Box } from '../contract/stage';
import { applyPose, buildDoorRig, setTier, trianglesDrawn, visibleMeshes } from './assembly';
import { Door } from './Door';
import { dissolveFrame } from './dissolve';
import { drive, startDriver, tick, type Driver, type StageSource } from './driver';
import type { Framing } from './framing';
import { handFree, handLeave, handStands, type HandOffsets } from './hand';
import { frameCamera, placeCamera } from './layout';
import { TIERS, type Tier } from './look';
import { DISSOLVE, VERDICT_POSES } from './motion';
import { settledPose } from './plan';
import { advancePress, pressForPose, pressStart, pressUp, pressedNow, type HeldPress } from './press';
import { bakeEnvironment, timeHiddenFrame, timeStartFrames, type BakedEnvironment } from './rig';
import { CLOCK_AT_START, runClock, startFrameClock, stepShare } from './spring';
import { useHand } from './useHand';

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
  /** Time hidden frames with the shadow map on, and settle the tier from them. */
  readonly probeTier: boolean;
  readonly cameraBehind: boolean;
  /** Round 15: the active mode, whose roundel leads by value and relief; null when not known. */
  readonly mode: PlinthDoor | null;
  readonly reducedMotion: boolean;
  /** Where the stage zone sits inside a canvas larger than it, or null when the canvas is the stage zone. */
  readonly stageBox: Box | null;
  /** Where this canvas's picture is drawn while its zone changes (framing.ts), once the stage has started it. */
  readonly framing: { readonly current: Framing | null };
  readonly onTier: (tier: Tier) => void;
  readonly onReady: (report: StageReport) => void;
  /** The pose says the canvas is to show nothing (S11), or to show again. */
  readonly onShown: (visible: boolean) => void;
  /** The first resolve has finished, at this average frame time. */
  readonly onResolved: (averageFrameMs: number) => void;
  readonly onFrame?: ((sample: FrameSample) => void) | undefined;
  readonly onSettled?: ((pose: DoorPose) => void) | undefined;
  /** The door has delivered its answer: called once per travel to a verdict, in the frame that draws the event (beat.ts). */
  readonly onBeat?: ((beat: DoorBeat) => void) | undefined;
  readonly onPress?: ((check: PlinthDoor) => void) | undefined;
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
  const press = useRef<HeldPress | null>(null);
  const frameClock = useMemo(startFrameClock, []);
  /** True when the door last drawn stands where a hand may take hold of it (hand.ts `handStands`). */
  const standing = useRef(false);
  const shown = useRef<DoorPose | null>(null);
  const visible = useRef(true);
  /** The pose shown when the running dissolve began, or null when none runs. */
  const dissolvingFrom = useRef<DoorPose | null>(null);
  const lastFrameMs = useRef<number | null>(null);
  const resolve = useRef({ done: false, sum: 0, frames: 0 });

  useLayoutEffect(() => {
    latest.current = props;
  });

  /**
   * Puts a pose on the graph, the camera and the rig. Through a dissolve the stage holds the
   * end pose and only the door changes: the outgoing door darkens, then the end door comes up.
   */
  const show = (pose: DoorPose, pressed: ReturnType<typeof pressedNow>, trailDeg: number, proud: number, hand: HandOffsets | null = null): DoorPose => {
    if (pose.dissolve >= 1) dissolvingFrom.current = null;
    else if (dissolvingFrom.current === null) {
      const { source } = latest.current;
      dissolvingFrom.current = shown.current ?? (source.kind !== 'pose' && source.state.from !== null ? settledPose(source.state.from) : null);
    }
    const frame = dissolveFrame(pose, dissolvingFrom.current);
    // Round 19: the trailing bar keeps its own angle only on the door the sim is moving, never on an outgoing one.
    const trailBoltDeg = frame.pose.boltDeg === pose.boltDeg ? trailDeg : frame.pose.boltDeg;
    // Round 26: the token's stand belongs to the door the sim is moving, never to an outgoing one (dissolve.ts `dissolveFrame`).
    const outgoing = pose.dissolve < DISSOLVE.swap && dissolvingFrom.current !== null && !pose.sealed;
    const tokenProud = outgoing ? 0 : proud;
    applyPose(rig, frame.pose, { tier: tier.current, cameraBehind: latest.current.cameraBehind, mode: latest.current.mode, pressed, lighting: frame.lighting, chroma: frame.chroma, pulse: frame.pulse, trailBoltDeg, tokenProud, hand });
    placeCamera(camera, frame.pose.camera);
    scene.environmentIntensity = frame.lighting.stage.env;
    return frame.pose;
  };

  // Startup: environment, programs, the hidden first frame and the tier. All before anything is visible.
  useLayoutEffect(() => {
    const started = performance.now();
    let environment: BakedEnvironment = bakeEnvironment(gl);
    scene.environment = environment.texture;
    const envMs = performance.now() - started;
    frameCamera(camera, { width: size.width, height: size.height }, latest.current.stageBox);
    driver.current ??= startDriver(latest.current.source, { reducedMotion: latest.current.reducedMotion });
    const first = tick(driver.current, performance.now());
    show(first.pose, null, first.trailDeg, first.proud);

    const compiling = performance.now();
    // r187 compiles for invisible meshes too, and gathers only visible lights: the Sun is on.
    gl.compile(scene, camera);
    const compileMs = performance.now() - compiling;
    const draw = (): void => gl.render(scene, camera);
    // The first frame links the programs and uploads the textures. It times the start; the tier is read off the frames after it.
    const { firstFrameMs, tier: probed } = timeStartFrames(gl, draw, latest.current.probeTier);

    const chosen = probed ?? tier.current;
    if (chosen !== tier.current) {
      tier.current = chosen;
      setTier(rig, chosen);
      gl.shadowMap.enabled = TIERS[chosen].shadowMap;
      gl.shadowMap.needsUpdate = true;
      gl.compile(scene, camera);
      // The new tier's programs are linked here, hidden, and not in the first frame anyone sees: the door's arrival starts on that frame.
      timeHiddenFrame(gl, draw);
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

  // Round 15: a change of mode moves a roundel and its light: one frame.
  useEffect(() => {
    invalidate();
  }, [props.mode, invalidate]);

  // A press ends wherever the pointer is lifted, on the canvas or off it. A roundel seated and still starts its way back from this moment.
  useEffect(() => {
    const release = (): void => {
      const held = press.current;
      if (held === null) return;
      press.current = { press: pressUp(held.press), clock: held.press.settled ? CLOCK_AT_START : held.clock };
      invalidate();
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, [invalidate]);

  // The loop hands every frame the display's time for it before it calls `useFrame` (spring.ts `FrameClock`).
  useEffect(() => addEffect((timestamp) => frameClock.hand(timestamp)), [frameClock]);

  // The door answers a hand only while it is live and has no answer on it (hand.ts).
  const handOptions = { reducedMotion: props.reducedMotion, cameraBehind: props.cameraBehind };
  const free = props.source.kind === 'live' && handFree(props.source.state, handOptions);
  const hand = useHand(rig, free, props.source.kind === 'live' ? handLeave(props.source.state, handOptions) : 'drop', standing);

  useFrame(() => {
    const now = performance.now();
    const drawnAt = frameClock.take(now);
    const current = latest.current;
    const ticked = tick(driver.current ?? startDriver(current.source, { reducedMotion: current.reducedMotion }), drawnAt);
    driver.current = ticked.driver;
    standing.current = handStands(ticked, standing.current, { reducedMotion: current.reducedMotion, cameraBehind: current.cameraBehind });
    const { pose } = ticked;

    press.current = pressForPose(press.current, pose.dissolve < 1 || pose.sealed);
    const held = press.current;
    if (held !== null && !held.press.settled) {
      const ran = runClock(held.clock, drawnAt);
      const advanced = advancePress(held.press, ran.steps);
      press.current = pressedNow(advanced) === null ? null : { press: advanced, clock: ran.clock };
    }
    const pressing = press.current !== null && !press.current.press.settled;
    const pressed = press.current === null ? null : pressedNow(press.current.press, stepShare(press.current.clock.remainderS));
    const handed = hand.frame(drawnAt);

    const drawn = show(pose, pressed, ticked.trailDeg, ticked.proud, handed.offsets);
    shown.current = pose;
    if (pose.visible !== visible.current) {
      visible.current = pose.visible;
      current.onShown(pose.visible);
    }

    const gliding = current.framing.current?.frame(drawn.camera, drawnAt) ?? false;

    const frameMs = lastFrameMs.current === null ? null : now - lastFrameMs.current;
    const again = ticked.again || pressing || handed.again || gliding;
    lastFrameMs.current = again ? now : null;
    current.onFrame?.({ frameMs, programs: gl.info.programs?.length ?? 0, settled: !again });
    if (ticked.beat !== null) current.onBeat?.(ticked.beat);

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

  const handlePressStart = (check: PlinthDoor, primary: boolean): void => {
    const begun = pressStart(press.current, check, { mode: latest.current.mode, primary });
    if (begun === press.current) return;
    press.current = begun;
    invalidate();
  };

  return <Door rig={rig} onPressStart={handlePressStart} onPress={(check) => latest.current.onPress?.(check)} onToken={() => latest.current.onToken?.()} />;
}
