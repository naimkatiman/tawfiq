/**
 * Everything behind the door, back to front (spec section 5): the camera image or the Ink
 * stage, the scrim with its window on the doorway, and the two panels that keep text off raw
 * camera. All of it is full bleed. The WebGL canvas sits above this, so the door is never dimmed.
 */
import type { ReactNode } from 'react';
import type { Backdrop as BackdropModel } from '../../contract';
import { feedVars, scrimVars } from '../place';
import { useLast } from './hooks';

interface BackdropProps {
  readonly backdrop: BackdropModel;
  /** The `<video>` or the still `<canvas>`, supplied by the app. It is shown only behind a camera backdrop. */
  readonly feed: ReactNode;
}

export function Backdrop({ backdrop, feed }: BackdropProps) {
  const camera = backdrop.kind === 'camera';
  const glow = backdrop.kind === 'ink' ? backdrop.glow : null;
  // The image keeps the size it was drawn at while it fades out, so it never jumps as it leaves.
  const scrim = useLast(camera ? backdrop.scrim : null);
  return (
    <div className="tq-back" aria-hidden="true">
      {/* The feed stays mounted across screens: remounting a video restarts it. */}
      <div className="tq-feed" data-on={camera} data-whole={scrim === 'framing'} style={scrim === null ? undefined : feedVars(scrim)}>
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
      <div className="tq-falloff" data-on={glow === 'falloff' || glow === 'proceed'}>
        <div className="tq-grain" />
      </div>
    </div>
  );
}
