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
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { assertNever, type AppEvent, type ScreenModel, type Witness } from '../contract';
import { airVars, rootVars, vars as varsOf } from './place';
import { followVars, stagedWait, stagingOf, swapKey, waitKept, type DoorWait } from './motion';
import { Question, Sealed, Verdict } from './parts/Answer';
import { Backdrop } from './parts/Backdrop';
import { Digits } from './parts/Digits';
import { Companion } from './parts/Companion';
import { Gate, Home, Sense, Start, TypeNumber, Watch } from './parts/Plain';
import { Handover, Source } from './parts/Slab';
import { TopBar } from './parts/TopBar';
import type { Send } from './parts/controls';
import { useCarry, useLast, useSwap } from './parts/hooks';
import { usePress } from './parts/usePress';
import { useSeats } from './parts/useSeats';
import { layerKey } from './swap';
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
   * Set while the door has yet to deliver the verdict it was sent for, and null from the frame it has. The words of
   * that verdict wait for the door: the key phrase lands in the frame of the door's answer and the rest follows.
   * Without it every screen arrives as words do.
   */
  readonly wait?: DoorWait | null;
  /** The door has gone ahead of this screen's words while the browser is asked (`LiveApp`): they leave, and take no press. */
  readonly ahead?: boolean;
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
    case 'companion':
      return <Companion model={model} send={send} />;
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
  /** What the door has yet to deliver (`ScreenProps.wait`). */
  readonly wait: DoorWait | null;
  /** The door has gone ahead of these words (`ScreenProps.ahead`). */
  readonly ahead?: boolean;
}

function Layer({ model, send, leaving = false, dissolve, after, wait, ahead = false }: LayerProps) {
  // How a layer arrives is settled when it mounts. A later change would restart its animation.
  const [arrival] = useState({ dissolve, after, staged: stagedWait(model.layout, wait), out: ahead });
  // Words that are out when their screen leaves stay out: they have left once, and do not come back to leave again.
  const [out, setOut] = useState(ahead);
  if (!leaving && out !== ahead) setOut(ahead);
  const gone = leaving || out;
  // Leaving words keep the wait they left in: a verdict left before the door answered does not land on its way out.
  const [left, setLeft] = useState(wait);
  const owed = waitKept(leaving, left, wait);
  if (owed !== left) setLeft(owed);
  return (
    <div
      className={cx(
        'tq-layer',
        leaving && 'is-leaving',
        (leaving ? dissolve : arrival.dissolve) && 'is-dissolve',
        arrival.after && 'is-after',
        ...stagingOf(arrival.staged, owed),
        out && 'is-out',
        out && arrival.out && 'is-unseen',
      )}
      style={arrival.staged === null ? undefined : varsOf(followVars(arrival.staged))}
      data-layout={model.layout}
      aria-hidden={gone || undefined}
      inert={gone}
    >
      <Body model={model} send={gone ? IDLE : send} />
    </div>
  );
}

export function Screen({ model, dispatch, stage = null, feed = null, still = false, readWitness, wait = null, ahead = false }: ScreenProps) {
  const vars = useMemo(rootVars, []);
  // Cook round 54: a question and S09's choice draw the door in a smaller stage box, set in one frame; the door carries its picture there (src/door/glide.ts).
  const air = useMemo(() => airVars(model.layout), [model.layout]);
  const swap = useSwap(model, still);
  // Each placed piece of the two screens takes its own part in the swap (src/screens/swap.ts).
  const frame = useSeats<HTMLElement>(swap, model);
  const root = useRef<HTMLDivElement | null>(null);
  // What the page draws in register with the door is carried with its picture, and words wait for a door on its way home (parts/hooks.ts).
  useCarry(root);
  // Every control shows its press from the frame the finger lands (src/screens/press.ts).
  usePress(root);
  const { top } = model;
  // The note of S11 leaves after a few seconds. The control keeps it as its name.
  const touchName = useLast(model.layout === 'watch' ? model.note : null);
  return (
    <div
      ref={root}
      className={cx('tq-root', still && 'is-still')}
      style={air === null ? vars : { ...vars, ...air }}
      lang={model.lang}
      data-screen={model.screen}
      data-layout={model.layout}
    >
      <Backdrop backdrop={model.backdrop} layout={model.layout} feed={feed} corridor={model.door.corridor} />
      <div className="tq-stage" data-visible={model.door.visible}>
        {stage}
      </div>
      {model.layout === 'watch' ? (
        // S11: any touch ends the session. The whole screen is the control, and it says so once.
        <button type="button" className="tq-touch" aria-label={touchName ?? undefined} onClick={() => dispatch({ type: 'endSession', witness: readWitness?.() ?? 'none' })} />
      ) : null}
      <main ref={frame} className="tq-frame">
        {top === null ? null : <TopBar top={top} send={dispatch} closing={model.layout === 'source' ? CLOSE_SOURCE : LEAVE} dissolve={swap.dissolve} />}
        {/* The leaving words keep the key they had, so they fade as they were: an answered question still shows its answer. */}
        {swap.previous === null ? null : <Layer key={layerKey(swap.turn - 1, swapKey(swap.previous))} model={swap.previous} send={IDLE} leaving dissolve={swap.dissolve} after={false} wait={wait} />}
        <Layer key={layerKey(swap.turn, swapKey(model))} model={model} send={dispatch} dissolve={swap.dissolve} after={swap.previous !== null} wait={wait} ahead={ahead} />
        <Digits model={model.layout === 'type' ? model : null} send={dispatch} />
      </main>
      <p className="tq-hidden" role="status" aria-live="polite">
        {model.announce}
      </p>
    </div>
  );
}
