/**
 * Default branch for a switch over a discriminated union of the contract.
 *
 * The parameter type is `never`, so a switch that forgets a variant stops type-checking at
 * the call. That is how a new event, effect, phase, layout or door pose is forced through
 * every leaf that switches on it. At run time it only fires on data that bypassed the types
 * (a stale value read back from storage, for example), and then it must not pass silently.
 */
export function assertNever(value: never): never {
  throw new TypeError(`Unhandled variant: ${JSON.stringify(value)}`);
}
