/**
 * Everything behind the door, back to front (spec section 5): the camera image or the Ink
 * stage, the scrim with its window on the doorway, and the two panels that keep text off raw
 * camera. All of it is full bleed. The WebGL canvas sits above this, so the door is never dimmed.
 */
import type { ReactNode } from 'react';
import type { Backdrop as BackdropModel, ScreenModel } from '../../contract';
import { feedVars, liftOf, scrimVars } from '../place';
import { useLast } from './hooks';

interface BackdropProps {
  readonly backdrop: BackdropModel;
  /** The screen's layout: a still behind a question or a verdict takes the lift, the lookup's does not. */
  readonly layout: ScreenModel['layout'];
  /** The `<video>` or the still `<canvas>`, supplied by the app. It is shown only behind a camera backdrop. */
  readonly feed: ReactNode;
  /** Cook round 56: the door shows a scanned proceed's corridor (contract `DoorSetting.corridor`): the still goes at once, the room keeps its plain Ink. */
  readonly corridor: boolean;
}

export function Backdrop({ backdrop, layout, feed, corridor }: BackdropProps) {
  const camera = backdrop.kind === 'camera';
  const lift = liftOf(backdrop, layout, corridor);
  // The image keeps the size it was drawn at while it fades out, so it never jumps as it leaves.
  const scrim = useLast(camera ? backdrop.scrim : null);
  return (
    <div className="tq-back" aria-hidden="true">
      {/* The feed stays mounted across screens: remounting a video restarts it. */}
      {/* Cook round 56: a proceed over a scanned still lets the still go in the frame the verdict comes, so the corridor never */}
      {/* opens over it (the reduced-motion dissolve showed the code through the corridor for 130 ms). Measured against live, */}
      {/* the room outside the arch does not jump on that frame: round 54's larger door covers what the held scrim left of it. */}
      <div className="tq-feed" data-on={camera} data-cut={corridor} data-whole={scrim === 'framing'} style={scrim === null ? undefined : feedVars(scrim)}>
        {feed}
      </div>
      <div className="tq-scrim" data-on={camera} style={camera ? scrimVars(backdrop.scrim) : undefined}>
        <div className="tq-scrim-out" />
        <div className="tq-scrim-in" />
      </div>
      <div className="tq-black" data-on={backdrop.kind === 'black'} />
      <div className="tq-panel tq-panel-top" data-on={backdrop.kind !== 'black'} />
      <div className="tq-panel tq-panel-dock" data-on={backdrop.kind !== 'black'} />
      {/* Cook round 35: the Ink stage's lift lies over the panels, which are Ink on Ink here and hid its upper reach. */}
      {/* Cook round 35: a fired proceed keeps the same neutral lift; its green wash read as a glow and arrived before the door turned. */}
      {/* Cook round 37: the same lift on a stop's flat Ink and over a shut doorway's still (`liftOf`), above the scrim, outside the doorway. */}
      <div className="tq-falloff" data-on={lift !== null} data-over={lift === 'still'}>
        <div className="tq-grain" />
      </div>
    </div>
  );
}
