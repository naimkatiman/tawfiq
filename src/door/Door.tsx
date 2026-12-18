/**
 * The door inside a react-three-fiber canvas. The graph itself is built and posed by
 * `assembly.ts`. This component mounts it once, never remounts a mesh, and turns a pointer on
 * a roundel or on the token into the two things the app can hear: a press and a click.
 */
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect } from 'react';
import type { PlinthDoor } from '../contract';
import { disposeRig, hitPartOf, type DoorRig } from './assembly';

export interface DoorProps {
  /** The graph to mount, from `buildDoorRig`. The same object for the life of the canvas. */
  readonly rig: DoorRig;
  /** A pointer went down on a roundel. The canvas answers this at once by seating it. `primary`: the first finger, or the mouse. */
  readonly onPressStart?: (check: PlinthDoor, primary: boolean) => void;
  /** A roundel was clicked: bound to `click`, so a prompt it leads to opens inside the gesture (L24). */
  readonly onPress?: (check: PlinthDoor) => void;
  /** The token was clicked (S06 opens the source view from it). */
  readonly onToken?: () => void;
}

export function Door({ rig, onPressStart, onPress, onToken }: DoorProps) {
  // Disposing frees the GPU copies only. If React runs this effect again, three uploads them afresh.
  useEffect(() => () => disposeRig(rig), [rig]);

  const handleDown = (event: ThreeEvent<PointerEvent>): void => {
    const hit = hitPartOf(event.object);
    if (hit?.kind !== 'roundel') return;
    event.stopPropagation();
    onPressStart?.(hit.check, event.nativeEvent.isPrimary);
  };

  const handleClick = (event: ThreeEvent<MouseEvent>): void => {
    const hit = hitPartOf(event.object);
    if (hit === null) return;
    event.stopPropagation();
    if (hit.kind === 'roundel') onPress?.(hit.check);
    else onToken?.();
  };

  // `dispose={null}`: the graph is ours to dispose, in the effect above.
  return <primitive object={rig.root} dispose={null} onPointerDown={handleDown} onClick={handleClick} />;
}
