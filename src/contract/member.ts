/**
 * Builds the guard for a closed list of string literals.
 *
 * Values that come back from `localStorage`, a query string or a Worker response are
 * `unknown` until checked. An array lookup is used on purpose: a key lookup on an object
 * table would accept inherited names such as "constructor".
 */
export function memberOf<T extends string>(list: readonly T[]): (value: unknown) => value is T {
  const pool: readonly string[] = list;
  return (value: unknown): value is T => typeof value === 'string' && pool.includes(value);
}
