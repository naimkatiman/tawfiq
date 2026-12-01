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

/** The one heading of a screen, kept on one line the same way. */
export function FitHeading({ text, className, style }: LineProps) {
  const ref = useFit<HTMLHeadingElement>(text);
  return (
    <h1 ref={ref} className={cx('tq-at tq-fit', className)} style={style}>
      {text}
    </h1>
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
      {rest.length > 0 ? <span className="tq-filled-rest"> {rest}</span> : null}
    </>
  );
}
