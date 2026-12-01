/**
 * Perf mode (gates G13 to G15): the door doing real work on a real phone, with the result
 * line of `src/shot/perf.ts` on screen and `window.__perf` behind it.
 *
 *   ?perf=<a shot slug>     the door travels to that state five times; the first run after
 *                           load is reported apart. A state with no travel (`home`) just
 *                           stands, which is the idle check.
 *   ?perf=qibla-find        five seconds of a synthetic heading sweep on the dial.
 *   ?perf=food-look         the live app with the real camera and detector, and `decode_ms`.
 *   ?perf=prayer-framing    the filmed build's framing with the live pose model, and `infer_ms`.
 *
 * `&canvas=full` draws the stage on a full-bleed canvas, to be compared with the stage-sized one.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { AppState, DoorState } from '../../contract';
import type { Box } from '../../contract/stage';
import { Stage, type FrameSample, type StageProps, type StageReport } from '../../door/Stage';
import { RULESET } from '../../ruleset/ruleset';
import { Screen } from '../../screens/Screen';
import { describeScreen } from '../../screens/model';
import { stateForSlug } from '../../shot/fixtures';
import { createPerfRecorder, deviceLabel, installPerf, type PerfRecorder, type PerfRequest } from '../../shot/perf';
import { LiveApp, type LiveProbe } from '../LiveApp';
import { DIAL_UPDATES_PER_SECOND } from '../timing';
import { Standin } from './ShotApp';
import { LIVE_OPENINGS, isLiveOpening } from './request';

declare global {
  interface Window {
    /** Frames the door has drawn since the page loaded, travel or not: the idle check of G13 reads it twice. */
    __perfFrames?: () => number;
  }
}

/** G14: the first run after load, then runs 2 to 5. */
const RUNS = 5;
/** The door stands this long between two moves, so one run's last frame is not the next one's first. */
const HOLD_MS = 400;
const SWEEP_MS = 5_000;
/** The dial turns the door at most 85 degrees either way (S14). */
const SWEEP_DEG = 85;
const SWEEP_STATE = 'qibla-find';
const IGNORE = (): void => undefined;

/** The whole frame, measured from the stage zone the stage is mounted in. */
const FULL_BLEED: CSSProperties = { position: 'absolute', left: 0, top: 'calc(-1 * var(--stage-t) * var(--u))', width: '100%', height: 'calc(var(--fh) * var(--u))' };

/** The stage on a canvas as large as the frame, with the stage zone as a window inside it. */
function FullCanvas(props: StageProps) {
  const outer = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  useLayoutEffect(() => {
    const element = outer.current;
    const zone = element?.parentElement ?? null;
    if (element === null || zone === null) return undefined;
    const measure = (): void => {
      const full = element.getBoundingClientRect();
      const stage = zone.getBoundingClientRect();
      setBox({ left: stage.left - full.left, right: stage.right - full.left, top: stage.top - full.top, bottom: stage.bottom - full.top });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(zone);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={outer} style={FULL_BLEED}>
      {box === null ? null : <Stage {...props} stageBox={box} />}
    </div>
  );
}

interface Meter {
  /** While true, a drawn frame counts toward the run in hand. */
  readonly recording: { current: boolean };
  readonly ready: (report: StageReport) => void;
  readonly frame: (sample: FrameSample) => void;
  readonly isReady: boolean;
  readonly render: (props: StageProps) => ReactNode;
}

/** Feeds what the stage reports into the recorder: startup, tone mapping, the program count and frame times. */
function useMeter(recorder: PerfRecorder, full: boolean): Meter {
  const recording = useRef(false);
  const programs = useRef({ before: 0, after: 0 });
  const drawn = useRef(0);
  const [isReady, setReady] = useState(false);

  useEffect(() => {
    window.__perfFrames = () => drawn.current;
    return () => {
      delete window.__perfFrames;
    };
  }, []);

  const ready = useCallback(
    (report: StageReport): void => {
      recorder.startup('geometry', report.startup.geometryMs);
      recorder.startup('env', report.startup.envMs);
      recorder.startup('compile', report.startup.compileMs);
      recorder.startup('first_frame', report.startup.firstFrameMs);
      recorder.toneMapping(report.toneMapping);
      programs.current = { before: report.programs, after: report.programs };
      recorder.programs(report.programs, report.programs);
      setReady(true);
    },
    [recorder],
  );
  const frame = useCallback(
    (sample: FrameSample): void => {
      drawn.current += 1;
      // G15: a program made after startup shows as a count that grew, whenever it was made.
      if (sample.programs > programs.current.after) {
        programs.current = { ...programs.current, after: sample.programs };
        recorder.programs(programs.current.before, sample.programs);
      }
      if (recording.current) recorder.frame(performance.now());
    },
    [recorder],
  );
  const render = useCallback((props: StageProps): ReactNode => (full ? <FullCanvas {...props} /> : <Stage {...props} />), [full]);
  return { recording, ready, frame, isReady, render };
}

interface RowProps {
  readonly recorder: PerfRecorder;
  readonly full: boolean;
}

/** The door travels to one state, five times over. */
function Runs({ slug, recorder, full }: RowProps & { readonly slug: string }) {
  const meter = useMeter(recorder, full);
  const model = useMemo(() => {
    const state = stateForSlug(slug);
    return describeScreen(state, state.lang, RULESET);
  }, [slug]);
  const target = model.door;
  // Where the door of this screen comes from, standing there with no history of its own.
  const origin = useMemo<DoorState | null>(() => (target.from === null ? null : { ...target.from, from: null, arrival: 'travel' }), [target]);
  const [at, setAt] = useState<'origin' | 'target'>(origin === null ? 'target' : 'origin');
  const where = useRef(at);
  const runs = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const later = useCallback((act: () => void): void => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(act, HOLD_MS);
  }, []);
  const go = useCallback((next: 'origin' | 'target'): void => {
    where.current = next;
    setAt(next);
  }, []);
  const run = useCallback((): void => {
    // The first call of `beginRun` ends the first run, which is the one reported apart.
    if (runs.current > 0) recorder.beginRun();
    meter.recording.current = true;
    go('target');
  }, [recorder, meter.recording, go]);

  useEffect(() => {
    if (!meter.isReady) return undefined;
    // A state with nowhere to come from stands still: every frame it draws from here on is an idle render.
    if (origin === null) meter.recording.current = true;
    else later(run);
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, [meter.isReady, meter.recording, origin, later, run]);

  const settled = useCallback((): void => {
    if (origin === null) return;
    if (where.current === 'origin') {
      later(run);
      return;
    }
    if (!meter.recording.current) return;
    meter.recording.current = false;
    runs.current += 1;
    if (runs.current < RUNS) later(() => go('origin'));
  }, [origin, later, run, go, meter.recording]);

  const door = at === 'target' || origin === null ? target : origin;
  const stage = meter.render({ state: door, tier: 'auto', cameraBehind: model.backdrop.kind === 'camera', onReady: meter.ready, onFrame: meter.frame, onSettled: settled });
  return <Screen model={model} dispatch={IGNORE} still stage={stage} feed={<Standin />} />;
}

/** S14 with a heading that sweeps from side to side, as a person turning slowly would make it. */
function Sweep({ recorder, full }: RowProps) {
  const meter = useMeter(recorder, full);
  const [deltaDeg, setDeltaDeg] = useState(0);
  useEffect(() => {
    if (!meter.isReady) return undefined;
    const started = performance.now();
    meter.recording.current = true;
    const timer = setInterval(() => {
      const elapsed = performance.now() - started;
      if (elapsed >= SWEEP_MS) {
        clearInterval(timer);
        meter.recording.current = false;
        return;
      }
      setDeltaDeg(SWEEP_DEG * Math.sin((2 * Math.PI * elapsed) / SWEEP_MS));
    }, 1000 / DIAL_UPDATES_PER_SECOND);
    return () => clearInterval(timer);
  }, [meter.isReady, meter.recording]);

  const model = useMemo(() => {
    const state = stateForSlug(SWEEP_STATE);
    const swept: AppState = { ...state, phase: { at: 'qiblaFind', deltaDeg, trusted: true, windowed: false, fresh: false } };
    return describeScreen(swept, swept.lang, RULESET);
  }, [deltaDeg]);
  const stage = meter.render({ state: model.door, tier: 'auto', cameraBehind: false, onReady: meter.ready, onFrame: meter.frame });
  return <Screen model={model} dispatch={IGNORE} still stage={stage} />;
}

/** The app itself, opened with no tap, with the detector or the pose model timed as it works. */
function Live({ opening, recorder, full }: RowProps & { readonly opening: keyof typeof LIVE_OPENINGS }) {
  const meter = useMeter(recorder, full);
  const { recording, ready, frame } = meter;
  const opened = useRef(false);
  useEffect(() => {
    recording.current = true;
  }, [recording]);
  const probe = useMemo<LiveProbe>(
    () => ({
      detector: (path) => recorder.detector(path),
      decodeMs: (ms) => recorder.sample('decode_ms', ms),
      inferMs: (ms) => recorder.sample('infer_ms', ms),
      frame,
      ready,
      state: (state) => {
        const now = performance.now();
        // From the roundel to the question: the brief's five seconds.
        if (!opened.current && state.phase.at !== 'home') {
          opened.current = true;
          recorder.opened(now);
        }
        if (state.phase.at === 'question') recorder.questionShown(now);
      },
    }),
    [recorder, frame, ready],
  );
  return <LiveApp ruleset={RULESET} review={false} auto={LIVE_OPENINGS[opening]} probe={probe} renderStage={meter.render} />;
}

export function PerfApp({ request }: { readonly request: PerfRequest }) {
  const [recorder] = useState(() =>
    createPerfRecorder({ state: request.state, device: request.device ?? deviceLabel(navigator.userAgent), canvas: request.canvas }),
  );
  useEffect(() => {
    const handle = installPerf(window, recorder);
    return () => handle.dispose();
  }, [recorder]);

  const full = request.canvas === 'full';
  if (request.state === SWEEP_STATE) return <Sweep recorder={recorder} full={full} />;
  if (isLiveOpening(request.state)) return <Live opening={request.state} recorder={recorder} full={full} />;
  // An unknown state throws in `stateForSlug`, which shows as a page error.
  return <Runs slug={request.state} recorder={recorder} full={full} />;
}
