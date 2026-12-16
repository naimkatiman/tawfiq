/**
 * The hand on the canvas of this scene: `handLoop.ts` given the canvas element, the rig and the camera, and told when
 * the door may no longer be moved by a hand.
 */
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { touchedAt, type DoorRig } from './assembly';
import type { HandLeave } from './hand';
import { startHandLoop, type HandLoop } from './handLoop';

/**
 * `free` says whether a hand may move the door the screen asks for (hand.ts `handFree`). When it turns false the hand
 * lets go, and `leave` says how the door gives it up (hand.ts `handLeave`).
 */
export function useHand(rig: DoorRig, free: boolean, leave: HandLeave): HandLoop {
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const asked = useRef(free);

  useLayoutEffect(() => {
    asked.current = free;
  });

  const loop = useMemo(() => startHandLoop({ free: () => asked.current, under: (x, y) => touchedAt(rig, camera, x, y), invalidate }), [rig, camera, invalidate]);

  useEffect(() => loop.listen(gl.domElement), [gl, loop]);

  useEffect(() => {
    if (!free) loop.leave(leave);
  }, [free, leave, loop]);

  return loop;
}
