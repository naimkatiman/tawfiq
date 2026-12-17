/**
 * The glide of glide.ts put on the page: the box of the stage's own wrapper and the transform of its canvas.
 *
 * The stage calls `rezone` when its parent has committed a screen, before the browser paints, and the scene calls
 * `frame` on every frame it draws. Between the two the canvas always has one size, and its picture is drawn where the
 * glide says: the wrapper is given the box the canvas keeps when that is not the zone, the canvas element is moved and
 * scaled about its centre, and the renderer is fitted to a new size only in a frame where the picture is the same
 * before and after. Only the canvas element is transformed, never a box around it, so the size the canvas is measured
 * at is never a scaled one and a press on it lands where it is drawn. What the page draws in register with the door is
 * told, in the same frame, how far the picture still is from its place (contract `StageCarry`), and whether the words
 * of the screen are to wait for a door still on its way home (contract `STAGE_HOMING`).
 */
import type { DoorState } from '../contract';
import { height, width, type Box, type StageCarry } from '../contract/stage';
import type { View } from './dims';
import { canvasOf, carryOf, glideBetween, gliding, homing, lagOf, land, pictureOf, rezone, sameBox, standing, stepGlide, stray, type Glide } from './glide';
import { dialShare, sourceTravel, type Viewport } from './layout';
import { CLOCK_AT_START, runClock, stepShare, type StepClock } from './spring';

/** What the stage knows about the screen its parent has committed. */
export interface FramingAsk {
  /** The door is asked to stand in the source view. */
  readonly source: boolean;
  /** The door travels there. False when it arrives by its cross-dissolve, and the picture is then not carried by a spring. */
  readonly travels: boolean;
}

/**
 * What a stage asks of its framing for what it is given to show. Only a live door that arrives by its travel is
 * carried: a still (a state frozen at a time, a finished pose) stands where its zone draws it, and so does a door that
 * arrives by its cross-dissolve, by its own state (a sealed repeat, L13) or because the phone asks for reduced motion.
 */
export function askOf(state: DoorState | undefined, timeMs: number | undefined, reducedMotion: boolean): FramingAsk {
  return { source: state?.view === 'source', travels: state?.arrival === 'travel' && timeMs === undefined && !reducedMotion };
}

export interface Framing {
  /** The parent has committed a screen: the zone may have changed. */
  readonly rezone: (ask: FramingAsk) => void;
  /** The viewport has changed size: the picture stands in the zone as it now is. */
  readonly resize: () => void;
  /**
   * One drawn frame, with the camera's view in it, at the time the door's own frame is stepped on (spring.ts
   * `FrameClock`). True while the picture is still on its way by its own spring.
   */
  readonly frame: (view: View, nowMs: number) => boolean;
}

type Measured = Pick<Element, 'getBoundingClientRect'>;

/** What a framing needs of the page. Narrow, so a test can stand in for the two elements. */
export interface FramingParts {
  /** The stage's own box, which fills the zone its parent gives it. */
  readonly wrapper: Measured & { readonly parentElement: Measured | null; readonly style: Pick<CSSStyleDeclaration, 'left' | 'top' | 'width' | 'height'> };
  readonly canvas: { readonly parentElement: Measured | null; readonly style: Pick<CSSStyleDeclaration, 'transform'> };
  /** Whether the door stands in the source view as the framing starts. */
  readonly source: boolean;
  /** Gives the renderer and the lens a canvas of this size. The frame that follows draws it. */
  readonly fit: (viewport: Viewport) => void;
  /** Tells the page what to carry with the door in this frame, and null once when there is no more to carry. */
  readonly follow: (carry: StageCarry | null) => void;
  /** Tells the page that its words wait for the door in this frame, and once that they wait no longer. */
  readonly wait: (homing: boolean) => void;
  readonly invalidate: () => void;
}

const boxOf = (element: Measured): Box => {
  const rect = element.getBoundingClientRect();
  return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
};

const px = (value: number): string => `${value}px`;

/** A camera this far toward the dial view (layout.ts `dialShare`) is no longer on a travel to the source view or back: past rounding, and before a px of that turn shows. */
const OFF_THE_ARC = 1e-3;

export function startFraming({ wrapper, canvas, source, fit, follow, wait, invalidate }: FramingParts): Framing {
  /** The zone is the parent's element. The wrapper fills it, except while it holds a canvas of another box. */
  const zoneNow = (): Box => boxOf(wrapper.parentElement ?? wrapper);

  let glide: Glide = standing(zoneNow(), source);
  let travel = source ? 1 : 0;
  let fitted: Viewport = { width: width(glide.zone), height: height(glide.zone) };
  /** The clock of the spring, started with each glide: its first frame draws one step of it, as the door's first frame does. */
  let clock: StepClock = CLOCK_AT_START;
  let followed = false;
  /** Whether the door travels to where it was last asked to stand, and whether the page's words were told to wait for it. */
  let travels = true;
  let waited = false;

  /**
   * Puts the glide on the page: the wrapper's box, the renderer's size when the box has a new one, the canvas's
   * transform, and what the page carries. `share` is how far the frame stands past the spring's last whole step.
   */
  const show = (share = 0): void => {
    const drawn = glideBetween(glide, share);
    const box = canvasOf(glide);
    const held = sameBox(box, glide.zone) ? null : box;
    wrapper.style.left = held === null ? '' : px(held.left - glide.zone.left);
    wrapper.style.top = held === null ? '' : px(held.top - glide.zone.top);
    wrapper.style.width = held === null ? '100%' : px(width(held));
    wrapper.style.height = held === null ? '100%' : px(height(held));
    if (width(box) !== fitted.width || height(box) !== fitted.height) {
      fitted = { width: width(box), height: height(box) };
      // Measured as the canvas measures itself, on the box around it, which no transform touches.
      const around = (canvas.parentElement ?? wrapper).getBoundingClientRect();
      fit({ width: around.width, height: around.height });
    }
    const carry = carryOf(pictureOf(drawn, travel), box);
    canvas.style.transform = carry === null ? '' : `translate(${px(carry.x)}, ${px(carry.y)}) scale(${carry.scale})`;
    const lag = lagOf(drawn, travel);
    if (lag !== null || followed) follow(lag);
    followed = lag !== null;
    const away = travels && homing(glide, travel);
    if (away || waited) wait(away);
    waited = away;
  };

  return {
    rezone: (ask) => {
      const next = rezone(glide, { ...ask, zone: zoneNow() }, travel);
      // A dissolve that changes nothing of the picture still ends a wait: its words cross in at once (L13).
      const changed = next !== glide || (waited && !ask.travels);
      glide = next;
      travels = ask.travels;
      if (!changed) return;
      show();
      invalidate();
    },
    resize: () => {
      glide = standing(zoneNow(), glide.source);
      clock = CLOCK_AT_START;
      show();
      invalidate();
    },
    frame: (view, nowMs) => {
      travel = sourceTravel(view);
      const ran = runClock(clock, nowMs);
      const stepped = stepGlide(glide, ran.steps);
      glide = land(dialShare(view) > OFF_THE_ARC ? stray(stepped, travel) : stepped, travel);
      const again = gliding(glide);
      clock = again ? ran.clock : CLOCK_AT_START;
      show(stepShare(clock.remainderS));
      return again;
    },
  };
}

/** What following the viewport needs of the window. Narrow, so a test can stand in for it. */
export type Resizing = Pick<Window, 'addEventListener' | 'removeEventListener' | 'dispatchEvent'>;

/**
 * Has a framing follow the viewport, and returns what stops it. The canvas measures its own box on the same `resize`
 * event (react-use-measure inside the fiber canvas), ahead of this listener or after it as the two happened to be
 * registered, and what it measures it gives the renderer. A box measured while the wrapper was still held at another
 * size put the renderer back to that size for the 50 ms the measurer then waits before it looks again. So the hold is
 * let go first, and the measurer is made to look again at once, by a second event of the same name that this listener
 * lets pass.
 */
export function watchViewport(target: Resizing, framing: () => Framing | null): () => void {
  let remeasuring = false;
  const resized = (): void => {
    if (remeasuring) return;
    framing()?.resize();
    remeasuring = true;
    target.dispatchEvent(new Event('resize'));
    remeasuring = false;
  };
  target.addEventListener('resize', resized);
  return () => target.removeEventListener('resize', resized);
}
