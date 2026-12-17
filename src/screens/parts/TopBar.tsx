/**
 * The top bar (spec section 5): the wordmark on S01 or the close control, the privacy mark
 * with no words while a camera or a sensor is live, and the one toggle that names the other
 * language. The close control and the toggle (and frame Q's ear, Answer.tsx) share one quiet
 * outline (`tq-quiet`); the lens has none.
 *
 * The bar stands outside the words that swap (Screen.tsx), so it never blinks with them. Its lead
 * is the one part that differs between Home and every other screen, and it changes as words do.
 */
import { useEffect, useRef, useState } from 'react';
import { WORDMARK, type AppEvent, type TopBar as TopBarModel } from '../../contract';
import { MOTION } from '../motion';
import { at } from '../place';
import { LAP_MS } from '../swap';
import { TOP } from '../targets';
import { CloseGlyph, StatusLensGlyph } from './glyphs';
import { cx } from './text';
import { reducedMotion } from './useSeats';

interface TopBarProps {
  readonly top: TopBarModel;
  readonly send: (event: AppEvent) => void;
  /** What the close control does: leave for home, or close the source view. */
  readonly closing: AppEvent;
  /** The screen arrives by the one cross-dissolve (L13): the lead is then the new one at once, with no motion of its own. */
  readonly dissolve: boolean;
}

export type Lead = TopBarModel['lead'];

const sameLead = (a: Lead, b: Lead): boolean => a.kind === b.kind && (a.kind !== 'close' || b.kind !== 'close' || a.label === b.label);

/**
 * How the lead changes kind. `words`: the old one leaves over the 80 ms and the new one comes in its place. `dissolve`:
 * reduced motion, where every arrival is the one 150 ms dissolve to its end state, so the new one is drawn at once and
 * the stylesheet dissolves it in. `cut`: inside the dissolve of L13 the new one is there at once, with no motion of its own.
 */
export type LeadChange = 'words' | 'dissolve' | 'cut';

/** The lead the bar holds on to. */
export interface HeldLead {
  readonly lead: Lead;
  /** It took the place of another, so it comes in. The lead the page opens with stands from the first frame. */
  readonly next: boolean;
}

export interface DrawnLead extends HeldLead {
  /** It is on its way out: the other kind takes its place when the wait is over. */
  readonly going: boolean;
}

/**
 * The lead to draw, given the one held and the one the model asks for. The wordmark and the close control stand in
 * one corner: if the one took the other's place in a single frame it would jump while everything under it fades.
 * The same control with another name (a change of language) is the same control, and nothing leaves.
 */
export function drawLead(held: HeldLead, lead: Lead, change: LeadChange): DrawnLead {
  const otherKind = held.lead.kind !== lead.kind;
  if (otherKind && change === 'words') return { ...held, next: false, going: true };
  if (sameLead(held.lead, lead)) return { ...held, going: false };
  return { lead, next: otherKind ? change === 'dissolve' : held.next, going: false };
}

/** How long the old lead is kept: the 80 ms of text out, less the lap every arriving word starts ahead by (src/screens/swap.ts). */
export const LEAD_OUT_MS = MOTION.textOutMs - LAP_MS;

function useLead(lead: Lead, change: LeadChange): DrawnLead {
  const [held, setHeld] = useState<HeldLead>({ lead, next: false });
  const drawn = drawLead(held, lead, change);
  if (!drawn.going && (drawn.lead !== held.lead || drawn.next !== held.next)) setHeld({ lead: drawn.lead, next: drawn.next });
  const latest = useRef(lead);
  useEffect(() => {
    latest.current = lead;
  }, [lead]);
  const { going } = drawn;
  useEffect(() => {
    if (!going) return undefined;
    const timer = setTimeout(() => setHeld({ lead: latest.current, next: true }), LEAD_OUT_MS);
    return () => clearTimeout(timer);
  }, [going]);
  return drawn;
}

export function TopBar({ top, send, closing, dissolve }: TopBarProps) {
  const { lead, going, next } = useLead(top.lead, dissolve ? 'cut' : reducedMotion() ? 'dissolve' : 'words');
  const swapping = cx(going && 'is-going', next && 'is-next');
  return (
    <header className="tq-top">
      {lead.kind === 'wordmark' ? (
        <p className={cx('tq-at tq-wordmark', swapping)} style={at(TOP.wordmark)}>
          {WORDMARK}
        </p>
      ) : (
        // A close control on its way out closes nothing: the screen it belonged to has gone.
        <button type="button" className={cx('tq-at tq-icon tq-quiet', swapping)} style={at(TOP.close)} aria-label={lead.label} inert={going} onClick={() => send(closing)}>
          <CloseGlyph />
        </button>
      )}
      {/* The lens shows only while a camera or a sensor is live, as a phone's camera light does; while nothing is live the bar has no lens (cook round 33). It says nothing aloud: the state is in the screen's own words. */}
      {top.privacy === 'live' ? (
        <span className="tq-at tq-indicator" style={at(TOP.privacy)} data-privacy="live" aria-hidden="true">
          <StatusLensGlyph />
        </span>
      ) : null}
      <button type="button" className="tq-at tq-toggle tq-quiet tq-small" style={at(TOP.toggle)} lang={top.toggle.to} onClick={() => send({ type: 'setLang', lang: top.toggle.to })}>
        {top.toggle.label}
      </button>
    </header>
  );
}
