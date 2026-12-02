/**
 * Frame Q (S03, S12, S19) and frame V with its sealed repeat (S04 to S07, S13, S15, S20 to
 * S22): the two screens where the person and the ruleset speak.
 */
import { useState } from 'react';
import type { Answer, ModelOf, QuestionId } from '../../contract';
import { QUESTION, SEALED, VERDICT, type Box } from '../../contract/stage';
import { at, type Style } from '../place';
import { ASKED, DONE, EAR, LEAVE, answerBox } from '../targets';
import { Dock, DraftLine, type Send } from './controls';
import { EarGlyph } from './glyphs';
import { useFitFilled } from './hooks';
import { FilledLine, FitHeading, FitLine, cx } from './text';

const RING: Style = { '--mark': QUESTION.ring.diameter, '--stroke': QUESTION.ring.stroke };
const DISC: Style = { '--mark': QUESTION.disc.diameter };
const LEADING: Style = { '--leading': ASKED.leading };
const EAR_SEAT: Style = { '--ear': EAR.seat, '--ear-gap': EAR.gap };

interface SocketProps {
  readonly answer: Answer;
  readonly label: string;
  readonly box: Box;
  /** The answer already given to this question, if any. */
  readonly picked: Answer | null;
  readonly onAnswer: (answer: Answer) => void;
}

/**
 * A socket and its label: one control. A hollow ring is "not there, not yet, only in the
 * mind", a solid disc is "something real in hand", and the two share one footprint so neither
 * draws the eye. The answer commits on `click`, which a finger that slid off never sends (L16).
 */
function Socket({ answer, label, box, picked, onAnswer }: SocketProps) {
  return (
    <button
      type="button"
      className="tq-at tq-socket"
      style={at(answerBox(box))}
      data-picked={picked === null ? undefined : picked === answer ? 'this' : 'other'}
      disabled={picked !== null}
      onClick={() => onAnswer(answer)}
    >
      <span className="tq-well">{answer === 'hollow' ? <span className="tq-ring" style={RING} /> : <span className="tq-disc" style={DISC} />}</span>
      <span className="tq-socket-label tq-body is-strong">{label}</span>
    </button>
  );
}

export function Question({ model, send }: { readonly model: ModelOf<'question'>; readonly send: Send }) {
  // The answer cannot be changed. The machine ignores a second one, and the sockets stop taking a press.
  const [given, setGiven] = useState<{ readonly questionId: QuestionId; readonly answer: Answer } | null>(null);
  const picked = given !== null && given.questionId === model.questionId ? given.answer : null;
  const heading = useFitFilled<HTMLHeadingElement>(`${model.question.text} ${model.question.item ?? ''}`);
  const onAnswer = (answer: Answer): void => {
    if (picked !== null) return;
    setGiven({ questionId: model.questionId, answer });
    send({ type: 'answer', questionId: model.questionId, answer });
  };
  const rows = model.subject === null ? ASKED.alone : ASKED.withSubject;
  // Speaks the question and both labels through a voice on the phone, inside this tap (L24).
  // It sits beside the draft line, in the quiet group under the question, so the question keeps
  // its centred rag and the ear never reads as a third answer (cook round 11; section 5 set it
  // at (195, 746), round 9 at the end of the question's last line).
  const ear =
    model.speak === null ? null : (
      <button type="button" className="tq-icon tq-seated tq-ear" aria-label={model.speak} onClick={() => send({ type: 'speak' })}>
        <EarGlyph />
      </button>
    );
  return (
    <>
      {/* A one-line question stands on its second row, so what follows it keeps its distance. */}
      <h1
        ref={heading}
        className={cx('tq-at tq-question tq-centre is-foot', model.question.item === null && 'tq-balance')}
        style={{ ...at(rows.question), ...LEADING }}
      >
        <FilledLine value={model.question} />
      </h1>
      {/* The question leads. The product name and the draft line under it are one quieter group; the name gives way with an ellipsis like any record phrase. */}
      {model.subject === null ? null : (
        <p className="tq-at tq-body is-mist tq-centre" style={at(ASKED.withSubject.subject)}>
          <span className="tq-filled">
            <span className="tq-filled-item">{model.subject}</span>
          </span>
        </p>
      )}
      {model.draft === null && ear === null ? null : (
        <p className="tq-at tq-asked-foot tq-small is-mist is-snug" style={{ ...at(rows.draft), ...EAR_SEAT }}>
          {ear === null ? null : <span className="tq-ear-twin" aria-hidden="true" />}
          {model.draft === null ? null : <span className="tq-asked-draft">{model.draft}</span>}
          {ear}
        </p>
      )}
      <Socket answer="hollow" label={model.hollow} box={QUESTION.hollowSocket} picked={picked} onAnswer={onAnswer} />
      <Socket answer="solid" label={model.solid} box={QUESTION.solidSocket} picked={picked} onAnswer={onAnswer} />
    </>
  );
}

export function Verdict({ model, send }: { readonly model: ModelOf<'verdict'>; readonly send: Send }) {
  return (
    // After 8 s the rest and the dock line step back. The key, the chip and the draft line never do.
    <div className="tq-group" data-dimmed={model.dimmed}>
      <FitHeading text={model.key} className="tq-key tq-centre" style={at(VERDICT.key)} />
      {model.rest === null ? null : <FitLine text={model.rest} className="tq-line is-mist tq-centre tq-dimmable" style={at(VERDICT.rest)} />}
      <DraftLine text={model.draft} style={at(VERDICT.draft)} />
      <Dock line={model.dock} chip={model.chip} pill={{ label: model.done, box: DONE }} send={send} />
    </div>
  );
}

export function Sealed({ model, send }: { readonly model: ModelOf<'sealed'>; readonly send: Send }) {
  return (
    <div className="tq-group">
      <FitHeading text={model.title} className="tq-sealed tq-centre" style={at(SEALED.title)} />
      <FitLine text={model.time} className="tq-lead is-strong is-mist tq-centre tq-figures" style={at(SEALED.time)} />
      <DraftLine text={model.draft} style={at(VERDICT.draft)} />
      <Dock line={model.dock} chip={model.chip} pill={{ label: model.leave, box: LEAVE }} send={send} />
    </div>
  );
}
