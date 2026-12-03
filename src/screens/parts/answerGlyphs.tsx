/**
 * The mark of each answer of frame Q (cook round 16, lead decision): section 5's hollow ring for
 * the first answer ("not there, not yet, only in the mind") and its solid disc for the second
 * ("something real in hand"), the same two forms on every question, drawn in Porcelain at
 * `ANSWER_MARK` inside the socket. Round 15 drew a picture per answer; both critics read the
 * ring and the disc as saying more.
 */
import type { Answer } from '../../contract';
import { vars } from '../place';
import { ANSWER_MARK } from '../targets';

const RING = vars({ '--mark': ANSWER_MARK.ring, '--stroke': ANSWER_MARK.stroke });
const DISC = vars({ '--mark': ANSWER_MARK.disc });

export function AnswerMark({ answer }: { readonly answer: Answer }) {
  return answer === 'hollow' ? <span className="tq-answer tq-ring" style={RING} /> : <span className="tq-answer tq-disc" style={DISC} />;
}
