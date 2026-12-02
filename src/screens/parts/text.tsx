/**
 * Text pieces the layouts share. None of them holds a word of its own: every string is
 * handed in from the screen model.
 */
import type { ReactNode } from 'react';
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

/** The one heading of a screen, kept on one line the same way. */
export function FitHeading({ text, className, style }: LineProps) {
  const ref = useFit<HTMLHeadingElement>(text);
  return (
    <h1 ref={ref} className={cx('tq-at tq-fit', className)} style={style}>
      {text}
    </h1>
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
export function FilledLine({ value, tail = null }: { readonly value: Filled; readonly tail?: ReactNode }) {
  const [before, after] = value.text.split(ITEM_SLOT);
  if (value.item === null || before === undefined || after === undefined) {
    return tail === null ? <>{value.text}</> : (
      <span className="tq-asked">
        {value.text}
        {tail}
      </span>
    );
  }
  const gap = after.search(/\s/);
  const closing = gap === -1 ? after : after.slice(0, gap);
  const rest = gap === -1 ? '' : after.slice(gap).trim();
  // `tail` (the ear of frame Q) ends the last row of the sentence, so it is read with the question.
  return (
    <>
      <span className="tq-filled">
        <span className="tq-filled-fixed">{before}</span>
        <span className="tq-filled-item">{value.item}</span>
        <span className="tq-filled-fixed">{closing}</span>
        {rest.length > 0 ? null : tail}
      </span>
      {rest.length > 0 ? (
        <span className="tq-filled-rest">
          {` ${rest}`}
          {tail}
        </span>
      ) : null}
    </>
  );
}
