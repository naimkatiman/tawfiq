/**
 * Shot mode freezes the app in a named screen state at a fixed animation time, so the
 * screenshot harness renders the identical frame every round. It is switched on by the
 * query string, for example "?shot=prayer-live&t=1800".
 */
export interface Shot {
  readonly state: string;
  readonly timeMs: number;
}

const STATE_PATTERN = /^[a-z0-9][a-z0-9-]{0,48}$/;

export function parseShot(search: string): Shot | null {
  const params = new URLSearchParams(search);
  const state = params.get('shot');
  if (state === null || !STATE_PATTERN.test(state)) return null;
  const time = Number(params.get('t'));
  return { state, timeMs: Number.isFinite(time) && time > 0 ? time : 0 };
}
