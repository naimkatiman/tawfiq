/**
 * Text pieces the layouts share. None of them holds a word of its own: every string is
 * handed in from the screen model.
 */
import { ITEM_SLOT, type Filled } from '../../contract';
import type { Style } from '../place';
import { useFit, usePassing } from './hooks';

export const cx = (...names: readonly (string | false | null | undefined)[]): string => names.filter(Boolean).join(' ');

interface LineProps {
  readonly text: string;
  readonly className: string;
  readonly style: Style;
}

/** One line that must stay one line: it shrinks to its box before it would clip (spec 3.2, Key). */
export function FitLine({ text, className, style }: LineProps) {
  const ref = useFit<HTMLParagraphElement>(text);
  return (
    <p ref={ref} className={cx('tq-at tq-fit', className)} style={style}>
      {text}
    </p>
  );
}

/**
 * The one heading of a screen, kept on one line the same way. Each full stop after a letter in it is
 * drawn closer to that letter (`Stopped`, cook round 66). `id` lets a control take it as its name (S09).
 */
export function FitHeading({ text, className, style, id }: LineProps & { readonly id?: string }) {
  const ref = useFit<HTMLHeadingElement>(text);
  return (
    <h1 ref={ref} id={id} className={cx('tq-at tq-fit', className)} style={style}>
      <Stopped text={text} />
    </h1>
  );
}

/**
 * A full stop after a letter, and not the first of an ellipsis: a sentence's end, also inside a
 * heading of two. The pattern cannot tell that from a dot in an abbreviation or between letters
 * ("e.g.", "x.y") and takes the first dot of a spaced ellipsis ("Wait. . ."). Any script's letter
 * counts, though the margins were measured on Latin, and a stop after a combining mark gets no
 * span ("e" with U+0301), where a precomposed letter gets one.
 */
const SENTENCE_STOP = /(?<=\p{L})(\.)(?!\.)/u;

/**
 * A heading whose full stops sit as close as its letters. The face draws its stop's ink 0.129 em
 * into its box at 800 and, among lower-case letters, kerns it only after f, r, v, w and y (or an
 * accented y), so a heavy heading's stop stood about two letter gaps off its word (cook round 66).
 * Each one is drawn closer, as `Hyphened` draws the hyphen narrower. The characters are unchanged:
 * a screen reader and a copy read the same stop.
 */
export function Stopped({ text }: { readonly text: string }) {
  const parts = text.split(SENTENCE_STOP);
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 0 ? (
          part
        ) : (
          // The parts alternate: text, then a stop. Index keys are stable for one string.
          <span key={i} className="tq-stop">
            {part}
          </span>
        ),
      )}
    </>
  );
}

/** A word with a hyphen in it: "al-Talibin", "Al-Kafi", "E-number". */
const HYPHENED_WORD = /(\S*-\S*)/;

/**
 * Text whose hyphens read as hyphens. The face's hyphen is 0.44 em wide, wider than its space,
 * so "al-Talibin" read as a dash between two words. Each hyphen is drawn narrower, and a word
 * that holds one is kept whole on its line, so it never breaks after a bar that looks like a dash.
 * The characters are unchanged: a screen reader and a copy read the same hyphen.
 */
export function Hyphened({ text }: { readonly text: string }) {
  if (!text.includes('-')) return <>{text}</>;
  return (
    <>
      {text.split(HYPHENED_WORD).map((part, i) =>
        i % 2 === 0 ? (
          part
        ) : (
          // The parts alternate: text, then a hyphened word. Index keys are stable for one string.
          <span key={i} className="tq-word">
            {part.split('-').flatMap((piece, j) => (j === 0 ? [piece] : [<span key={`-${j}`} className="tq-hyphen">-</span>, piece]))}
          </span>
        ),
      )}
    </>
  );
}

/** A word that is only there for a while. It rises in, and leaves in 80 ms when it is taken away. */
export function Passing({ text, className, style }: { readonly text: string | null; readonly className: string; readonly style: Style }) {
  const shown = usePassing(text);
  if (shown.text === null) return null;
  return (
    <p className={cx('tq-at tq-passing', className, shown.leaving && 'is-going')} style={style} aria-hidden={shown.leaving || undefined}>
      {shown.text}
    </p>
  );
}

/**
 * A fixed sentence with record data in its slot. The record phrase is kept on the first line
 * and ends in an ellipsis when it is long. Whatever punctuation follows the slot stays with
 * it, and the rest of the sentence takes the next line.
 */
export function FilledLine({ value }: { readonly value: Filled }) {
  const [before, after] = value.text.split(ITEM_SLOT);
  if (value.item === null || before === undefined || after === undefined) return <>{value.text}</>;
  const gap = after.search(/\s/);
  const closing = gap === -1 ? after : after.slice(0, gap);
  const rest = gap === -1 ? '' : after.slice(gap).trim();
  return (
    <>
      <span className="tq-filled">
        <span className="tq-filled-fixed">{before}</span>
        <span className="tq-filled-item">{value.item}</span>
        <span className="tq-filled-fixed">{closing}</span>
      </span>
      {rest.length > 0 ? <span className="tq-filled-rest">{` ${rest}`}</span> : null}
    </>
  );
}
