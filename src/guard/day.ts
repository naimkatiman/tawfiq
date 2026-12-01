/**
 * Local calendar days. The guards count "in a local day", so the person's own midnight is
 * the boundary, not UTC. Both helpers read the time zone of the device through `Date`.
 */

export function localDayKey(ms: number): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** Keys of `count` local days ending today, newest first. Stepped at noon so a 23 or 25 hour day cannot skip or repeat one. */
export function recentDayKeys(now: number, count: number): readonly string[] {
  const today = new Date(now);
  return Array.from({ length: count }, (_, back) =>
    localDayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - back, 12).getTime()),
  );
}
