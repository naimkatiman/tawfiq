/**
 * The glyphs of the interface. Each is drawn here so no icon package is needed, takes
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

/**
 * The ear of the speak control: the question is read aloud, by a voice on the phone. Cook round
 * 15: the helix runs down into a lobe and the inner fold curls back into the bowl, so the mark
 * reads as an ear and not as a question mark (round 14's open hook read as "help").
 */
export function EarGlyph() {
  return (
    <Glyph>
      <path d="M7 9.5a5.5 5.5 0 1 1 11 0c0 4-3.5 4.5-4 8a3 3 0 0 1-5.5 1.25" />
      <path d="M15 9.5a2.5 2.5 0 0 0-5 0c0 1.5 1.5 1.75 1.5 3.25a1.5 1.5 0 0 1-2.5 1.1" />
    </Glyph>
  );
}

/**
 * The privacy mark (cook round 11): a lens, an outer ring round a pupil. The pupil is filled
 * while a camera or a sensor is live and empty when off, the same two forms as the disc and the
 * ring. Drawn on its own 14 px grid, so its strokes land on whole pixels at the frame unit. Since
 * cook round 32 it is S11's lens only; the top bar draws `StatusLensGlyph`.
 */
export function LensGlyph({ live }: { readonly live: boolean }) {
  return (
    <svg className="tq-lens" viewBox="0 0 14 14" fill="none" stroke="currentColor" aria-hidden="true" focusable="false">
      <circle cx="7" cy="7" r="6.25" strokeWidth="1.5" />
      <circle cx="7" cy="7" r={live ? 2.75 : 2.4} strokeWidth={live ? 0 : 1.2} fill={live ? 'currentColor' : 'none'} />
    </svg>
  );
}

/**
 * The lens of the top bar (cook round 32): a status, drawn under the controls beside it. A 1 px
 * ring on its own 16 px grid, so the ring lands on whole pixels, round a filled pupil. Since cook
 * round 33 it is drawn only while a camera or a sensor is live, ring and pupil both lit
 * (Porcelain, controls.css).
 */
export function StatusLensGlyph() {
  return (
    <svg className="tq-lens" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="7.5" />
      <circle cx="8" cy="8" r="3.5" stroke="none" fill="currentColor" />
    </svg>
  );
}

/** Cook round 67 (glyphs): the speaker draws its two waves while sound is off too (`SpeakerGlyph`); false draws today's speaker, pixel for pixel. */
export const SPEAKER_WAVES: boolean = false;

/**
 * Hollow while sound is off, solid with a wave while it is on: the same two forms as the ring and
 * the disc. Cook round 18 (lead decision): the speaker is drawn about 20 px tall at a 2.25 px line
 * (round 17's stood 11 px tall at 2 px inside its seat and read as tiny and thin), centred while
 * off, and moved left to leave its wave room while on.
 *
 * Cook round 67 (`SPEAKER_WAVES`): critics in rounds 61 to 66 read the bare hollow cone as mute
 * ("a bare speaker cone with no waves reads as muted"), the platforms' mute icon. With the switch
 * the off state draws the on state's two wave arcs, laid out as the on state is, so it reads as
 * sound that can play; only the fill tells off from on, and the on state is unchanged.
 */
export function SpeakerGlyph({ on }: { readonly on: boolean }) {
  const waves = on || SPEAKER_WAVES;
  return (
    <svg className="tq-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={waves ? 'M2.5 8.75h4L13 3.5v17l-6.5-5.25h-4z' : 'M5.5 8.75h4L16 3.5v17l-6.5-5.25h-4z'} fill={on ? 'currentColor' : 'none'} />
      {waves ? <path d="M16.75 8.75a4.5 4.5 0 0 1 0 6.5M19.5 6a8.25 8.25 0 0 1 0 12" /> : null}
    </svg>
  );
}
