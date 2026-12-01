/**
 * The four functions that more than one leaf calls across a leaf boundary, as types (spec
 * section 9.2). The leaf that owns one declares it against its type here, for example
 * `export const decide: Decide = ...`, so a drifted parameter or return type fails in the
 * owner's own file and not later in a leaf that calls it.
 */
import type { Answer, DecideOptions, Decision } from './decision';
import type { DoorPose, DoorState } from './door';
import type { Transition } from './effect';
import type { AppEvent } from './event';
import type { Lang } from './lang';
import type { ScreenModel } from './model';
import type { Observation } from './observation';
import type { Ruleset } from './ruleset';
import type { AppState } from './state';

/** `src/ruleset/decide.ts`. Pure and total: defined for every observation and every answer sequence. */
export type Decide = (o: Observation, a: readonly Answer[], r: Ruleset, opts: DecideOptions) => Decision;

/**
 * `src/screens/model.ts`. Pure. `lang` is passed apart from the state so the layout pass can
 * render one state in both languages.
 */
export type DescribeScreen = (appState: AppState, lang: Lang, ruleset: Ruleset) => ScreenModel;

/** `src/door/poses.ts`. Pure: the live door and shot mode both draw what this returns for `tMs`. */
export type PoseAt = (doorState: DoorState, tMs: number) => DoorPose;

/**
 * `src/app/machine.ts`. Pure, with the clock, the guard store and the ruleset in `ctx`. The
 * shape of `ctx` belongs to the app leaf, which is why it is a parameter here.
 */
export type Step<Ctx> = (state: AppState, event: AppEvent, ctx: Ctx) => Transition;
