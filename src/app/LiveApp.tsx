/**
 * The app as a person uses it: the screen of `src/screens` over the door of `src/door`, drawn
 * from one state and fed by one store (spec 9.3).
 *
 * No answer is decided here. A press sends an event, `step` answers, and the model of the new
 * state is drawn. What this component adds is the page itself: the video and its still, the
 * idle timer, the tab going out of sight, the list of voices arriving late, the browser's way
 * back, and the clocks of the three moments the door moves with no new screen to move to
 * (`stageDoor`).
 */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { AppEvent, AppState, PlinthDoor, Ruleset } from '../contract';
import { Stage, useReducedMotion, type FrameSample, type StageProps, type StageReport } from '../door/Stage';
import { LOOKUP_TIMEOUT_MS } from '../food/lookup';
import { Screen } from '../screens/Screen';
import { MOTION } from '../screens/motion';
import { BACK_ENTRY, backListeners, createBack, isBackEntry } from './back';
import { tokenOpens, waitOf } from './beatWatch';
import { knownToStart, readStandings, warmUp } from './devices';
import { modelOf } from './doorEffects';
import type { Probe } from './ports';
import { hasDeadline } from './machine';
import { modeOfPhase } from './mode';
import { createSession, localVoices } from './session';
import { stageDoor } from './stageDoor';
import { dropStill } from './still';
import { DIAL_UPDATES_PER_SECOND, PROMPT_GRACE_MS, TICK_MS, WARM_AFTER_MS } from './timing';

/** What a review build may watch of a running app: perf mode and the live network check. */
export interface LiveProbe extends Probe {
  frame?(sample: FrameSample): void;
  ready?(report: StageReport): void;
  state?(state: AppState): void;
}

export interface LiveAppProps {
  readonly ruleset: Ruleset;
  /** Reviewer mode (D3). The public build always passes false: it has no way to say true (L19). */
  readonly review: boolean;
  /** Review builds only: events sent once at the start, to open a check with no tap. */
  readonly auto?: readonly AppEvent[] | undefined;
  readonly probe?: LiveProbe | undefined;
  /** Perf mode only: draws the stage some other way, on a full-bleed canvas (spec 4.3). */
  readonly renderStage?: ((props: StageProps) => ReactNode) | undefined;
}

const plainStage = (props: StageProps): ReactNode => <Stage {...props} />;

interface Held {
  /** The last state that was not a wait for the browser. */
  readonly before: AppState;
  /** The waiting state whose grace has run out, or null while none has. */
  readonly graceOver: AppState['phase'] | null;
}

/**
 * The state the screen shows. It is the app's state, except for the first moment of a wait
 * for the browser: S25 is for a prompt left unanswered, and a camera that is already allowed
 * starts sooner than its words could be read. Until the grace is over the screen before it
 * stays, in the language of now.
 */
function useShown(state: AppState): AppState {
  const waiting = state.phase.at === 'waiting';
  const [held, setHeld] = useState<Held>({ before: state, graceOver: null });
  if (!waiting && held.before !== state) setHeld({ before: state, graceOver: null });
  const { phase } = state;
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => setHeld((now) => ({ ...now, graceOver: phase })), PROMPT_GRACE_MS);
    return () => clearTimeout(timer);
  }, [waiting, phase]);
  if (!waiting || held.graceOver === phase) return state;
  return held.before.lang === state.lang ? held.before : { ...held.before, lang: state.lang };
}

/**
 * How long the lookup of S24 has been running, in ms, told as often as the dial is, and zero when none is. It counts
 * once, up to the lookup's own budget, and then its timer is gone: a page at rest runs nothing. Under reduced motion
 * it stays at zero: every change of the door is then a cross-dissolve, and a door that changed thirty times a second
 * would flicker.
 */
function useLookupMs(running: boolean, reducedMotion: boolean): number {
  const [sinceMs, setSinceMs] = useState(0);
  useEffect(() => {
    if (!running || reducedMotion) return undefined;
    const started = performance.now();
    const timer = setInterval(() => {
      const elapsed = Math.min(performance.now() - started, LOOKUP_TIMEOUT_MS);
      setSinceMs(elapsed);
      if (elapsed >= LOOKUP_TIMEOUT_MS) clearInterval(timer);
    }, 1000 / DIAL_UPDATES_PER_SECOND);
    return () => {
      clearInterval(timer);
      setSinceMs(0);
    };
  }, [running, reducedMotion]);
  // The time of a lookup that is over is no time: the count is put back after the screen that follows has been drawn once.
  return running ? sinceMs : 0;
}

export function LiveApp({ ruleset, review, auto, probe, renderStage = plainStage }: LiveAppProps) {
  const [{ store, runner, page }] = useState(() => createSession({ ruleset, review, probe }));
  const state = useSyncExternalStore(store.subscribe, store.getState);
  // The beat the door still owes. It is read in step with the door's frame, so the words of a verdict land in the frame of its answer.
  const owed = useSyncExternalStore(runner.beats.subscribe, runner.beats.owed);
  const wait = useMemo(() => (owed === null ? null : waitOf(owed)), [owed]);
  const shown = useShown(state);
  // The same model `step` read the door from when it made this state: it is not built twice.
  const model = modelOf(shown, ruleset);

  useEffect(() => () => runner.dispose(), [runner]);

  const [opening] = useState(auto);
  useEffect(() => {
    // Once, at the start: the list is a fixed part of the address the page was opened with.
    for (const event of opening ?? []) store.dispatch(event);
  }, [store, opening]);

  useEffect(() => {
    probe?.state?.(state);
  }, [probe, state]);

  // The one timer. It runs only while a tick could change something, so a page at rest does nothing at all.
  const ticking = hasDeadline(state);
  useEffect(() => {
    if (!ticking) return undefined;
    const timer = setInterval(() => store.dispatch({ type: 'idleTick' }), TICK_MS);
    return () => clearInterval(timer);
  }, [ticking, store]);

  useEffect(() => {
    const changed = (): void => {
      const hidden = document.visibilityState === 'hidden';
      // Out of sight the door draws nothing: its beat is neither missed nor given up on until the page is back.
      runner.beats.seen(!hidden);
      // A filmed prayer ends as a touch would end it, with the witness as it stood.
      if (hidden && store.getState().phase.at === 'prayerWatch') store.dispatch({ type: 'endSession', witness: runner.readWitness() });
      else store.dispatch({ type: 'visibility', hidden });
    };
    document.addEventListener('visibilitychange', changed);
    return () => document.removeEventListener('visibilitychange', changed);
  }, [store, runner]);

  // The browser's back, the phone's back gesture and Escape press the way back drawn on the screen (src/app/back.ts).
  const [back] = useState(() =>
    createBack({
      at: () => store.getState().phase.at,
      send: store.dispatch,
      readWitness: runner.readWitness,
      // No address is given, so the entry is this page as it was opened (L19).
      push: () => window.history.pushState(BACK_ENTRY, ''),
      drop: () => window.history.back(),
      standing: isBackEntry(window.history.state),
    }),
  );
  const { phase } = state;
  // The rule only keeps or drops its entry for where the app now stands, so telling it of a phase it has heard of changes nothing.
  useEffect(() => {
    back.moved();
  }, [back, phase]);
  useEffect(() => {
    const { popstate, keydown } = backListeners(back);
    window.addEventListener('popstate', popstate);
    window.addEventListener('keydown', keydown);
    return () => {
      window.removeEventListener('popstate', popstate);
      window.removeEventListener('keydown', keydown);
    };
  }, [back]);

  // Browsers fill the voice list late, and a verdict takes no event but its four (L14): so the
  // list is read when it changes and again on every return to Home.
  const atHome = state.phase.at === 'home';
  useEffect(() => {
    const report = (): void => store.dispatch({ type: 'voices', voice: localVoices() });
    report();
    if (typeof speechSynthesis === 'undefined' || typeof speechSynthesis.addEventListener !== 'function') return undefined;
    speechSynthesis.addEventListener('voiceschanged', report);
    return () => speechSynthesis.removeEventListener('voiceschanged', report);
  }, [store, atHome]);

  // A screen with no camera image behind it has no use for the still. It goes once the backdrop has faded over it.
  const overCamera = model.backdrop.kind === 'camera';
  useEffect(() => {
    if (overCamera) return undefined;
    const timer = setTimeout(() => dropStill(page.still), MOTION.stageMs);
    return () => clearTimeout(timer);
  }, [overCamera, page]);

  const press = useCallback((check: PlinthDoor): void => store.dispatch({ type: 'openCheck', check }), [store]);
  const token = useCallback((): void => {
    if (tokenOpens(store.getState().phase.at, runner.beats.owed())) store.dispatch({ type: 'openSource', focus: 'routes' });
  }, [store, runner]);
  const frame = useCallback(
    (sample: FrameSample): void => {
      page.doorMoving = !sample.settled;
      // A door that draws is on its way to its beat, however slowly.
      runner.beats.frame();
      probe?.frame?.(sample);
    },
    [page, probe, runner],
  );
  const setVideo = useCallback(
    (element: HTMLVideoElement | null): void => {
      page.video = element;
    },
    [page],
  );
  const setStill = useCallback(
    (element: HTMLCanvasElement | null): void => {
      page.still = element;
    },
    [page],
  );

  const reducedMotion = useReducedMotion(undefined);
  // The stage has drawn the door, standing shut under its outline (index.html). Once the outline has lifted, the door opens.
  const [drawn, setDrawn] = useState(false);
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    if (!drawn) return undefined;
    const timer = setTimeout(() => setArrived(true), MOTION.dissolveMs);
    return () => clearTimeout(timer);
  }, [drawn]);
  // A moment after the door is in place the reader the food check needs is made ready, whatever screen is then on
  // show: the reader is loaded once, so a check that has already begun shares the load.
  useEffect(() => {
    if (!arrived) return undefined;
    const timer = setTimeout(warmUp, WARM_AFTER_MS);
    return () => clearTimeout(timer);
  }, [arrived]);
  useEffect(readStandings, []);

  // Read each time a wait is drawn, not kept: the browser's word changes when a prompt is answered.
  const sure = phase.at === 'waiting' && knownToStart(phase.opening.check);
  const lookupMs = useLookupMs(phase.at === 'foodLookup', reducedMotion);
  const staged = useMemo(() => stageDoor({ state, shown, ruleset, arrived, sure, lookupMs, reducedMotion }), [state, shown, ruleset, arrived, sure, lookupMs, reducedMotion]);
  const ready = useCallback(
    (report: StageReport): void => {
      setDrawn(true);
      probe?.ready?.(report);
    },
    [probe],
  );

  const stage = renderStage({ state: staged.door, mode: modeOfPhase(staged.phase), tier: 'auto', cameraBehind: model.backdrop.kind === 'camera', onPress: press, onToken: token, onFrame: frame, onBeat: runner.beats.reached, onReady: ready });
  const feed = (
    <>
      <video ref={setVideo} playsInline muted autoPlay aria-hidden="true" />
      <canvas ref={setStill} hidden aria-hidden="true" />
    </>
  );
  return <Screen model={model} dispatch={store.dispatch} stage={stage} feed={feed} readWitness={runner.readWitness} wait={wait} ahead={staged.ahead} />;
}
