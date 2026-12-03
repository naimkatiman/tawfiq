/**
 * The top bar (spec section 5): the wordmark on S01 or the close control, the privacy mark
 * with no words, and the one toggle that names the other language. The close control and the
 * toggle (and frame Q's ear, Answer.tsx) share one quiet outline (`tq-quiet`); the lens has none.
 */
import { WORDMARK, type AppEvent, type TopBar as TopBarModel } from '../../contract';
import { at } from '../place';
import { TOP } from '../targets';
import { CloseGlyph, StatusLensGlyph } from './glyphs';

interface TopBarProps {
  readonly top: TopBarModel;
  readonly send: (event: AppEvent) => void;
  /** What the close control does: leave for home, or close the source view. */
  readonly closing: AppEvent;
}

export function TopBar({ top, send, closing }: TopBarProps) {
  return (
    <header className="tq-top">
      {top.lead.kind === 'wordmark' ? (
        <p className="tq-at tq-wordmark" style={at(TOP.wordmark)}>
          {WORDMARK}
        </p>
      ) : (
        <button type="button" className="tq-at tq-icon tq-quiet" style={at(TOP.close)} aria-label={top.lead.label} onClick={() => send(closing)}>
          <CloseGlyph />
        </button>
      )}
      {/* A lens whose pupil is filled while a camera or a sensor is live and empty when off. It says nothing aloud: the state is in the screen's own words. */}
      <span className="tq-at tq-indicator" style={at(TOP.privacy)} data-privacy={top.privacy} aria-hidden="true">
        <StatusLensGlyph live={top.privacy === 'live'} />
      </span>
      <button type="button" className="tq-at tq-toggle tq-quiet tq-small" style={at(TOP.toggle)} lang={top.toggle.to} onClick={() => send({ type: 'setLang', lang: top.toggle.to })}>
        {top.toggle.label}
      </button>
    </header>
  );
}
