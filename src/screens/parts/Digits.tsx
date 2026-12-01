/**
 * The numeric field of S26 and its button.
 *
 * The field is mounted on every screen and only shown on S26. It has to be: the tap that opens
 * S26 must focus it in the same call stack (L24), before React has rendered the new screen,
 * or iOS will not raise the keyboard. So the app's `focusInput` effect finds it by
 * `DIGITS_INPUT_ID` at any time. While hidden it cannot be reached by touch, by Tab or by a
 * screen reader.
 */
import { useState, type FormEvent } from 'react';
import { GTIN14_LENGTH, type ModelOf } from '../../contract';
import { at } from '../place';
import { NUMBER } from '../targets';
import type { Send } from './controls';

/** The id the `focusInput` effect looks up. */
export const DIGITS_INPUT_ID = 'tawfiq-digits';

const NOT_A_DIGIT = /\D/g;

interface DigitsProps {
  /** The S26 model while that screen is showing, null on every other screen. */
  readonly model: ModelOf<'type'> | null;
  readonly send: Send;
}

export function Digits({ model, send }: DigitsProps) {
  const [digits, setDigits] = useState('');
  const open = model !== null;
  // Leaving S26 empties the field, so the next visit does not start on an old number.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) setDigits('');
  }
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (open) send({ type: 'submitDigits', digits });
  };
  return (
    <form className="tq-digits" data-open={open} onSubmit={submit} aria-hidden={!open} noValidate>
      <input
        id={DIGITS_INPUT_ID}
        className="tq-at tq-field tq-line tq-figures"
        style={at(NUMBER.field)}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={GTIN14_LENGTH}
        value={digits}
        placeholder={model?.label ?? ''}
        aria-label={model?.label}
        aria-invalid={model !== null && model.error !== null}
        tabIndex={open ? 0 : -1}
        // A pasted or autofilled value may hold spaces or dashes: only digits are kept.
        onChange={(event) => setDigits(event.target.value.replace(NOT_A_DIGIT, '').slice(0, GTIN14_LENGTH))}
      />
      <button type="submit" className="tq-at tq-pill tq-small" style={at(NUMBER.submit)} tabIndex={open ? 0 : -1} disabled={!open}>
        {model?.submit ?? ''}
      </button>
    </form>
  );
}
