/**
 * Frame Q (S03, S12, S19) and frame V with its sealed repeat (S04 to S07, S13, S15, S20 to
 * S22): the two screens where the person and the ruleset speak.
 */
import { useState } from 'react';
import type { Answer, ModelOf, QuestionId } from '../../contract';
import { QUESTION, type Box } from '../../contract/stage';
import { at, vars, type Style } from '../place';
import { ANSWER_GLYPH, ANSWER_POSE, ASKED, EAR, SEALED_HEAD, VERDICT_HEAD, answerBox } from '../targets';
import { AnswerGlyph } from './answerGlyphs';
import { Dock, DraftLine, type Send } from './controls';
import { EarGlyph } from './glyphs';
import { useFitFilled } from './hooks';
import { FilledLine, FitHeading, FitLine, cx } from './text';

const LEADING: Style = { '--leading': ASKED.leading };
const EAR_AT: Style = at(EAR.box);
const TILE = vars({ '--glyph': ANSWER_GLYPH, '--pose': ANSWER_POSE });

/** Cook round 67 (type): the product name on frame Q in the question's Porcelain, at its weight (600), size and place; false draws today's line in Mist, pixel for pixel. */
export const PRODUCT_LEAD: boolean = false;

interface SocketProps {
  readonly questionId: QuestionId;
  readonly answer: Answer;
  readonly label: string;
  readonly box: Box;
  /** The answer already given to this question, if any. */
  readonly picked: Answer | null;
  readonly onAnswer: (answer: Answer) => void;
}

/**
 * A tile with its picture and its label inside it: one control, one target (cook round 22, lead
 * decision; the label stood under the tile in rounds 17 to 21). The tile shows the answer as a
 * picture (`AnswerGlyph`), and the two tiles share one footprint, one fill and one edge until
 * one is pressed (cook round 19, lead decision: round 18's filled tile for the solid answer read
 * as preselected), so the answers differ by their picture alone. The answer commits on `click`,
 * which a finger that slid off never sends (L16).
 */
function Socket({ questionId, answer, label, box, picked, onAnswer }: SocketProps) {
  return (
    <button
      type="button"
      className="tq-at tq-socket"
      style={{ ...at(answerBox(box)), ...TILE }}
      data-answer={answer}
      data-picked={picked === null ? undefined : picked === answer ? 'this' : 'other'}
      disabled={picked !== null}
      onClick={() => onAnswer(answer)}
    >
      <span className="tq-well">
        <AnswerGlyph questionId={questionId} answer={answer} />
      </span>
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
      {/* The question leads, and the product name is bound to it as its last row, at the strong weight in Mist (cook round 18). The draft line stands a step apart. The name gives way with an ellipsis like any record phrase. Departure (cook round 67, `PRODUCT_LEAD`): section 5 sets the name in Mist, a step between the question's Porcelain and the draft line's `--hush`, where critics read it as a stray subtitle; with the switch it drops `is-mist` and takes the question's Porcelain at the same weight, size and box. */}
      {model.subject === null ? null : (
        <p className={cx('tq-at tq-body is-strong', !PRODUCT_LEAD && 'is-mist', 'tq-centre')} style={at(ASKED.withSubject.subject)}>
          <span className="tq-filled">
            <span className="tq-filled-item">{model.subject}</span>
          </span>
        </p>
      )}
      {model.draft === null ? null : (
        <p className="tq-at tq-small is-hush is-note is-snug tq-centre" style={at(rows.draft)}>
          {model.draft}
        </p>
      )}
      {/*
       * Speaks the question and both labels through a voice on the phone, inside this tap (L24).
       * It stands in the top bar before the language toggle, so the question group keeps the axis
       * and the ear never reads as a third answer (cook round 12; section 5 set it at (195, 746),
       * round 9 at the end of the question, round 11 beside the draft line).
       */}
      {model.speak === null ? null : (
        <button type="button" className="tq-at tq-icon tq-quiet" style={EAR_AT} aria-label={model.speak} onClick={() => send({ type: 'speak' })}>
          <EarGlyph />
        </button>
      )}
      <Socket questionId={model.questionId} answer="hollow" label={model.hollow} box={QUESTION.hollowSocket} picked={picked} onAnswer={onAnswer} />
      <Socket questionId={model.questionId} answer="solid" label={model.solid} box={QUESTION.solidSocket} picked={picked} onAnswer={onAnswer} />
    </>
  );
}

export function Verdict({ model, send }: { readonly model: ModelOf<'verdict'>; readonly send: Send }) {
  return (
    // After 8 s the rest and the dock line step back. The key, the chip and the draft line never do.
    <div className="tq-group" data-dimmed={model.dimmed}>
      <FitHeading text={model.key} className="tq-key tq-centre" style={at(VERDICT_HEAD.key)} />
      {model.rest === null ? null : <FitLine text={model.rest} className="tq-line is-mist tq-centre tq-dimmable" style={at(VERDICT_HEAD.rest)} />}
      <DraftLine text={model.draft} aside />
      <Dock line={model.dock} chip={model.chip} out={model.done} send={send} />
    </div>
  );
}

export function Sealed({ model, send }: { readonly model: ModelOf<'sealed'>; readonly send: Send }) {
  return (
    <div className="tq-group">
      <FitHeading text={model.title} className="tq-sealed tq-centre" style={at(SEALED_HEAD.title)} />
      {/* The time is the new information: Porcelain at 90%, a step over the draft line under it (cook round 18; round 17 set it in Mist, and it read as a second grey note). Cook round 20: at the Lead's regular weight, not the strong one, so it no longer competes with the title over it. */}
      <FitLine text={model.time} className="tq-lead is-clear tq-centre tq-figures" style={at(SEALED_HEAD.time)} />
      <DraftLine text={model.draft} />
      <Dock line={model.dock} chip={model.chip} out={model.leave} send={send} />
    </div>
  );
}
