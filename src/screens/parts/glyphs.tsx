/**
 * The five glyphs of the interface. Each is drawn here so no icon package is needed, takes
 * the color of the text around it, and is hidden from a screen reader: the control that holds
 * it carries the name.
 */
import type { ReactNode } from 'react';

function Glyph({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  return (
    <svg
      className={className === undefined ? 'tq-glyph' : `tq-glyph ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function CloseGlyph() {
  return (
    <Glyph>
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </Glyph>
  );
}

/** Points the way a row or a chip opens. */
export function ChevronGlyph() {
  return (
    <Glyph className="tq-chevron">
      <path d="M9.5 6.5L15 12l-5.5 5.5" />
    </Glyph>
  );
}

/** The ear of the speak control: the question is read aloud, by a voice on the phone. */
export function EarGlyph() {
  return (
    <Glyph>
      <path d="M6 9.5a6 6 0 0 1 12 0c0 2.7-1.7 3.9-3 5.2-.9.9-1.5 1.7-1.5 3.05a2.75 2.75 0 0 1-5.2 1.25" />
      <path d="M9.5 9.5a2.5 2.5 0 0 1 5 0" />
    </Glyph>
  );
}

/**
 * The privacy mark (cook round 11): a lens, an outer ring round a pupil. The pupil is filled
 * while a camera or a sensor is live and empty when off, the same two forms as the disc and the
 * ring. Drawn on its own 14 px grid, so its strokes land on whole pixels at the frame unit.
 */
export function LensGlyph({ live }: { readonly live: boolean }) {
  return (
    <svg className="tq-lens" viewBox="0 0 14 14" fill="none" stroke="currentColor" aria-hidden="true" focusable="false">
      <circle cx="7" cy="7" r="6.25" strokeWidth="1.5" />
      <circle cx="7" cy="7" r={live ? 2.75 : 2.4} strokeWidth={live ? 0 : 1.2} fill={live ? 'currentColor' : 'none'} />
    </svg>
  );
}

/** Hollow while sound is off, solid with a wave while it is on: the same two forms as the ring and the disc. */
export function SpeakerGlyph({ on }: { readonly on: boolean }) {
  return (
    <Glyph>
      <path d="M4.5 9.75h3L12 6.25v11.5l-4.5-3.5h-3z" fill={on ? 'currentColor' : 'none'} />
      {on ? <path d="M15.5 9a4.25 4.25 0 0 1 0 6M18 6.75a7.5 7.5 0 0 1 0 10.5" /> : null}
    </Glyph>
  );
}
