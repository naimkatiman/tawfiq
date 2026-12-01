/**
 * What a review build was opened for, read from the query string (spec sections 5 and 7.3,
 * gates G11 to G15).
 *
 *   ?shot=<slug>&t=<ms>[&lang=ms][&item=longest]   one screen, frozen (the shot harness)
 *   ?perf=<state>[&canvas=full][&device=<name>]     the perf line of G14
 *   ?live=<opening>                                  a check opened with no tap (G12b)
 *   ?review=1                                        reviewer mode (D3)
 *
 * This module is part of the review chunk. The public build does not hold it (L19).
 */
import { isLang, type AppEvent, type Lang } from '../../contract';
import { parsePerf, type PerfRequest } from '../../shot/perf';
import { parseShot, type Shot } from '../../shot/shot';

/**
 * The events that open a check as a person would, sent with no tap. Chrome's fake camera
 * needs no gesture, which is the only place this is used. The consent comes last and is
 * ignored when it was given on an earlier run.
 */
export const LIVE_OPENINGS = {
  'food-look': [{ type: 'openCheck', check: 'food' }, { type: 'consent' }],
  'qibla-find': [{ type: 'openCheck', check: 'qibla' }, { type: 'consent' }],
  // Filmed build only. In the default build the roundel opens the doubt and the rest is ignored.
  'prayer-framing': [{ type: 'openCheck', check: 'prayer' }, { type: 'chooseCount', intended: 4 }, { type: 'consent' }],
} as const satisfies Readonly<Record<string, readonly AppEvent[]>>;

export type LiveOpening = keyof typeof LIVE_OPENINGS;

export const isLiveOpening = (value: unknown): value is LiveOpening => typeof value === 'string' && Object.hasOwn(LIVE_OPENINGS, value);

export type ReviewRequest =
  | {
      readonly kind: 'shot';
      readonly shot: Shot;
      /** Renders the state in this language, whatever language the state itself is in (the layout pass). */
      readonly lang: Lang | null;
      /** The longest record phrase the fixtures hold, in place of the default one. */
      readonly longest: boolean;
    }
  | { readonly kind: 'perf'; readonly perf: PerfRequest }
  | { readonly kind: 'live'; readonly review: boolean; readonly open: LiveOpening | null };

const REVIEW_ON = '1';
const LONGEST_ITEM = 'longest';

/** A shot wins over perf mode, and perf mode over the live app, so one address means one thing. */
export function readRequest(search: string): ReviewRequest {
  const params = new URLSearchParams(search);
  const shot = parseShot(search);
  if (shot !== null) {
    const lang = params.get('lang');
    return { kind: 'shot', shot, lang: isLang(lang) ? lang : null, longest: params.get('item') === LONGEST_ITEM };
  }
  const perf = parsePerf(search);
  if (perf !== null) return { kind: 'perf', perf };
  const open = params.get('live');
  return { kind: 'live', review: params.get('review') === REVIEW_ON, open: isLiveOpening(open) ? open : null };
}
