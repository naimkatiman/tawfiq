/** The app's own clock values. Each is from spec section 5 or 8 unless it says PROPOSAL. */

/** The privacy words, and "Tap when done", leave after this long (S02, S10, S11, S14). */
export const NOTE_MS = 4_000;

/** With no touch, the rest and dock lines of a verdict go to 80% (frame V). */
export const DIM_MS = 8_000;

/** With no touch, a verdict or a sealed screen gives way to Home (frame V, section 8). */
export const HOME_MS = 30_000;

/**
 * S24 lasts at most 1500 ms, because the lookup aborts itself. Should its answer never come,
 * the screen is not left hanging: after this long the lookup counts as failed. PROPOSAL.
 */
export const LOOKUP_STALL_MS = 5_000;

/** How often the idle timer ticks while a phase has a deadline. Half a second is well inside every deadline's slack. */
export const TICK_MS = 500;

/**
 * S25 is for a browser prompt left unanswered. A camera or a sensor that is already allowed
 * starts in a fraction of a second, and "Answer the browser prompt" must not flash by on
 * the way: the screen before it stays up for this long first. PROPOSAL.
 */
export const PROMPT_GRACE_MS = 700;

/**
 * How long after the outline has lifted off the door the barcode reader is made ready (`warmUp`): past the door's
 * own opening and the arrival of the words, so compiling it takes no frame from either. PROPOSAL.
 */
export const WARM_AFTER_MS = 1_200;

/** The dial follows the heading at most this often (motion table, "Qibla yaw follow"). */
export const DIAL_UPDATES_PER_SECOND = 30;
