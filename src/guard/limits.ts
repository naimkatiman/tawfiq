/**
 * Every guard threshold, in one place (spec section 8). Each value marked PROPOSAL is a design
 * value awaiting a clinician (C1), not a sourced figure: change it here and nowhere else. The
 * only sourced number in the whole guard is the DSM wording "more than 1 hour per day", which
 * lives in the handover text and not here.
 */

const MINUTE_MS = 60_000;
export const DAY_MS = 24 * 60 * MINUTE_MS;

/** PROPOSAL awaiting a clinician. A food doubt stays sealed until the fact or the version changes, and is pruned after this. */
export const FOOD_SEAL_MS = 30 * DAY_MS;

/** PROPOSAL awaiting a clinician. Time window from the last prayer verdict or the end of a filmed session. */
export const PRAYER_WINDOW_MS = 10 * MINUTE_MS;

/** PROPOSAL awaiting a clinician. Time window from the last qibla verdict. */
export const QIBLA_WINDOW_MS = 20 * MINUTE_MS;

/** PROPOSAL awaiting a clinician. Repeats of one check in a local day that trigger the handover. */
export const HANDOVER_REPEATS_PER_DAY = 3;

/** PROPOSAL awaiting a clinician. Days with a repeat, among the last REPEAT_LOOKBACK_DAYS, that trigger the handover. */
export const HANDOVER_REPEAT_DAYS = 5;

/** PROPOSAL awaiting a clinician. The "last 7 days" of the repeat rule, today included. */
export const REPEAT_LOOKBACK_DAYS = 7;

/** PROPOSAL awaiting a clinician. Prayer pattern: the Nth opening of the prayer check in a local day triggers the handover. */
export const PRAYER_OPENINGS_PER_DAY = 3;

/** PROPOSAL awaiting a clinician. Stop pattern: stops on this many distinct food keys in a local day trigger the handover (for C5). */
export const STOP_KEYS_PER_DAY = 5;

/** PROPOSAL awaiting a clinician. Quiet cap: distinct food keys locked inside SCAN_CAP_WINDOW_MS that an ordinary shop may reach. */
export const SCAN_CAP_IN_WINDOW = 10;
export const SCAN_CAP_WINDOW_MS = 30 * MINUTE_MS;

/** PROPOSAL awaiting a clinician. Quiet cap: distinct food keys locked in one local day. */
export const SCAN_CAP_PER_DAY = 30;

/** PROPOSAL awaiting a clinician. Abandons of one question key in a local day that count as one repeat. */
export const ABANDONS_PER_REPEAT = 3;

/** PROPOSAL awaiting a clinician. After a handover, verdicts of that check are sealed and the notice is not shown again for this long. */
export const HANDOVER_QUIET_MS = 7 * DAY_MS;

/** Spec section 8: the facts cache holds 200 entries. */
export const FACTS_CACHE_MAX = 200;

/**
 * Storage bounds, not clinical values. They keep localStorage far from its quota, because a
 * failed write turns every verdict quiet (section 8, storage unavailable).
 */
export const SEALED_MAX = 300;
export const EVENTS_MAX = 200;

/** Repeat and opening events older than this can no longer fall inside the 7 day look-back, whatever the time zone. */
export const EVENT_RETAIN_MS = 9 * DAY_MS;

/** Scan and stop events older than this can no longer fall inside today or the cap window. */
export const SCAN_RETAIN_MS = 2 * DAY_MS;
