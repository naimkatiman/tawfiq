/**
 * One screen, drawn from its model (spec section 5). The layers, back to front: the camera
 * image or the Ink stage, the scrim and the two panels, the 3D stage, then the words and the
 * controls, and a line a screen reader hears.
 *
 * This component owns no state of the app. It shows what `describeScreen` returned and sends
 * an event for every press. Each handler is bound to `click`, so `step` and the gesture
 * effects run in the same call stack as the tap (L24), and a finger that slid off sends
 * nothing (L16).
 *
 * The app supplies the two things this folder may not know about: `stage`, the 3D door (give
 * it `model.door`), and `feed`, the `<video>` or the still `<canvas>`.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { assertNever, type AppEvent, type DoorBeat, type ScreenModel, type Witness } from '../contract';
import type { BeatFeed } from '../door/beat';
import { airVars, reframes, rootVars, vars as varsOf } from './place';
import { followVars, stagedBeat, swapKey } from './motion';
import { Question, Sealed, Verdict } from './parts/Answer';
import { Backdrop } from './parts/Backdrop';
import { Digits } from './parts/Digits';
import { Gate, Home, Sense, Start, TypeNumber, Watch } from './parts/Plain';
import { Handover, Source } from './parts/Slab';
import { TopBar } from './parts/TopBar';
import type { Send } from './parts/controls';
import { useLanded, useLast, useReframe, useSwap } from './parts/hooks';
import { cx } from './parts/text';
import './styles.css';

export { DIGITS_INPUT_ID } from './parts/Digits';

export interface ScreenProps {
  readonly model: ScreenModel;
  /** Called inside the DOM click handler of the control that was pressed. */
  readonly dispatch: (event: AppEvent) => void;
  /** The 3D stage. It fills the stage zone and stays mounted from one screen to the next. */
  readonly stage?: ReactNode;
  /** The camera `<video>` or the still `<canvas>`: full bleed, object-fit cover. */
  readonly feed?: ReactNode;
  /** Shot mode: no entrance, no transition, so the frame is the same on every render. */
  readonly still?: boolean;
  /** The witness latch as it stands, read when a touch ends a filmed prayer (S11). */
  readonly readWitness?: () => Witness;
  /**
   * The door's beats (src/door/beat.ts). With it, the words of a verdict the door delivers wait for the door: the key
   * phrase lands in the frame of the door's event and the rest follows. Without it every screen arrives as words do.
   */
  readonly beats?: BeatFeed | null;
}

const LEAVE: AppEvent = { type: 'leave' };
const CLOSE_SOURCE: AppEvent = { type: 'closeSource' };

function Body({ model, send }: { readonly model: ScreenModel; readonly send: Send }) {
  switch (model.layout) {
    case 'home':
      return <Home model={model} send={send} />;
    case 'sense':
      return <Sense model={model} send={send} />;
    case 'question':
      return <Question model={model} send={send} />;
    case 'verdict':
      return <Verdict model={model} send={send} />;
    case 'sealed':
      return <Sealed model={model} send={send} />;
    case 'source':
      return <Source model={model} send={send} />;
    case 'start':
      return <Start model={model} send={send} />;
    case 'watch':
      return <Watch model={model} />;
    case 'handover':
      return <Handover model={model} send={send} />;
    case 'gate':
      return <Gate model={model} send={send} />;
    case 'type':
      return <TypeNumber model={model} send={send} />;
    default:
      return assertNever(model);
  }
}

const IDLE: Send = () => undefined;

interface LayerProps {
  readonly model: ScreenModel;
  readonly send: Send;
  /** The words of the screen before this one, on their way out. They take no press. */
  readonly leaving?: boolean;
  readonly dissolve: boolean;
  /** Whether other words are leaving as these arrive, which is when the arrival waits for them. */
  readonly after: boolean;
  /** The beat of the door these words wait for (`stagedBeat`), or null when they arrive as words do. */
  readonly beat: DoorBeat | null;
  readonly beats: BeatFeed | null;
}

function Layer({ model, send, leaving = false, dissolve, after, beat, beats }: LayerProps) {
  // How a layer arrives is settled when it mounts. A later change would restart its animation.
  const [arrival] = useState({ dissolve, after, beat });
  const landed = useLanded(arrival.beat, beats);
  const staged = arrival.beat !== null;
  return (
    <div
      className={cx('tq-layer', leaving && 'is-leaving', (leaving ? dissolve : arrival.dissolve) && 'is-dissolve', arrival.after && 'is-after', staged && 'is-staged', staged && landed && 'is-landed')}
      style={arrival.beat === null ? undefined : varsOf(followVars(arrival.beat))}
      data-layout={model.layout}
      aria-hidden={leaving || undefined}
      inert={leaving}
    >
      <Body model={model} send={leaving ? IDLE : send} />
    </div>
  );
}

export function Screen({ model, dispatch, stage = null, feed = null, still = false, readWitness, beats = null }: ScreenProps) {
  const vars = useMemo(rootVars, []);
  // Cook round 54: a question and S09's choice draw the door in a smaller stage box, set in one frame (`reframes`).
  const air = useMemo(() => airVars(model.layout), [model.layout]);
  const swap = useSwap(model, still);
  const reframe = swap.previous !== null && reframes(swap.previous.layout, model.layout);
  // Words wait for the door only where the door reports: a shot holds no previous screen, so it never waits.
  const beat = beats === null ? null : stagedBeat(swap.previous, model);
  useReframe(air);
  const { top } = model;
  // The note of S11 leaves after a few seconds. The control keeps it as its name.
  const touchName = useLast(model.layout === 'watch' ? model.note : null);
  return (
    <div
      className={cx('tq-root', still && 'is-still')}
      style={air === null ? vars : { ...vars, ...air }}
      lang={model.lang}
      data-screen={model.screen}
      data-layout={model.layout}
      data-reframe={reframe || undefined}
    >
      <Backdrop backdrop={model.backdrop} layout={model.layout} feed={feed} corridor={model.door.corridor} />
      <div className="tq-stage" data-visible={model.door.visible}>
        {stage}
      </div>
      {model.layout === 'watch' ? (
        // S11: any touch ends the session. The whole screen is the control, and it says so once.
        <button type="button" className="tq-touch" aria-label={touchName ?? undefined} onClick={() => dispatch({ type: 'endSession', witness: readWitness?.() ?? 'none' })} />
      ) : null}
      <main className="tq-frame">
        {top === null ? null : <TopBar top={top} send={dispatch} closing={model.layout === 'source' ? CLOSE_SOURCE : LEAVE} />}
        {/* The leaving words keep the key they had, so they fade as they were: an answered question still shows its answer. */}
        {swap.previous === null ? null : <Layer key={swapKey(swap.previous)} model={swap.previous} send={IDLE} leaving dissolve={swap.dissolve} after={false} beat={null} beats={beats} />}
        <Layer key={swapKey(model)} model={model} send={dispatch} dissolve={swap.dissolve} after={swap.previous !== null} beat={beat} beats={beats} />
        <Digits model={model.layout === 'type' ? model : null} send={dispatch} />
      </main>
      <p className="tq-hidden" role="status" aria-live="polite">
        {model.announce}
      </p>
    </div>
  );
}
