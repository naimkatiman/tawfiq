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
import { TOP } from '../targets';
import { CloseGlyph, StatusLensGlyph } from './glyphs';
import { cx } from './text';

interface TopBarProps {
  readonly top: TopBarModel;
  readonly send: (event: AppEvent) => void;
  /** What the close control does: leave for home, or close the source view. */
  readonly closing: AppEvent;
  /** The screen arrives by the one cross-dissolve (L13): the lead is then the new one at once, with no motion of its own. */
  readonly dissolve: boolean;
}

type Lead = TopBarModel['lead'];

const sameLead = (a: Lead, b: Lead): boolean => a.kind === b.kind && (a.kind !== 'close' || b.kind !== 'close' || a.label === b.label);

interface DrawnLead {
  readonly lead: Lead;
  /** It is on its way out: the other kind takes its place once the 80 ms of text out are over. */
  readonly going: boolean;
  /** It took the place of another, so it comes in. The lead the page opens with stands from the first frame. */
  readonly next: boolean;
}

/**
 * The lead that is drawn. It is the model's, except while the kind before it leaves: the wordmark
 * and the close control stand in one corner, and they used to change places in a single frame
 * while everything under them faded.
 */
function useLead(lead: Lead, dissolve: boolean): DrawnLead {
  const [drawn, setDrawn] = useState<{ readonly lead: Lead; readonly next: boolean }>({ lead, next: false });
  const going = !dissolve && drawn.lead.kind !== lead.kind;
  // The same control with another name (a change of language) is the same control: nothing leaves.
  if (!going && !sameLead(drawn.lead, lead)) setDrawn({ lead, next: drawn.next && !dissolve });
  const latest = useRef(lead);
  useEffect(() => {
    latest.current = lead;
  }, [lead]);
  useEffect(() => {
    if (!going) return undefined;
    const timer = setTimeout(() => setDrawn({ lead: latest.current, next: true }), MOTION.textOutMs);
    return () => clearTimeout(timer);
  }, [going]);
  return { lead: drawn.lead, going, next: drawn.next && !going };
}

export function TopBar({ top, send, closing, dissolve }: TopBarProps) {
  const { lead, going, next } = useLead(top.lead, dissolve);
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
