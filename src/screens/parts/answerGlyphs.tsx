/**
 * The glyph of each answer of frame Q (cook round 15, lead decision). Section 5 drew a hollow
 * ring for the first answer and a solid disc for the second; with no words beside them every
 * critic read them as placeholders. Each answer now shows what it says, in the line of the other
 * glyphs (24 px grid, 2 px stroke, round ends): no letter, no word, no numeral and no colour.
 * Where both answers of a question can be one picture, the second adds to the first, so the pair
 * still reads as "not yet" and "something real in hand".
 */
import type { ReactElement } from 'react';
import type { Answer, QuestionId } from '../../contract';
import { Glyph } from './glyphs';

/** The four corners of a viewfinder: what the camera, or the eye, is looking at. */
const FRAME_CORNERS = (
  <path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5" />
);

/** Not there: the pack looked at, and nothing in view. */
function NothingInView() {
  return <Glyph className="tq-answer">{FRAME_CORNERS}</Glyph>;
}

/** I see it: an eye on what is in view. */
function SeenInView() {
  return (
    <Glyph className="tq-answer">
      {FRAME_CORNERS}
      <path d="M7.5 12c1.2-2 2.7-3 4.5-3s3.3 1 4.5 3c-1.2 2-2.7 3-4.5 3s-3.3-1-4.5-3z" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </Glyph>
  );
}

/** Only a thought: a thought bubble and its two trailing beads. */
function Thought() {
  return (
    <Glyph className="tq-answer">
      <path d="M9 15.5a3.25 3.25 0 0 1-.6-6.45A4 4 0 0 1 16 8a3.75 3.75 0 0 1 .25 7.5z" />
      <circle cx="7" cy="18.75" r="1.25" />
      <circle cx="4.75" cy="21.25" r=".5" fill="currentColor" />
    </Glyph>
  );
}

/** A real reason: a lens held up to look closer. */
function Reason() {
  return (
    <Glyph className="tq-answer">
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5 5" />
    </Glyph>
  );
}

/** Still praying: a figure in prostration, forehead on the ground. */
function Prostrating() {
  return (
    <Glyph className="tq-answer">
      <path d="M2.5 20h19" />
      <circle cx="5" cy="15.5" r="2.25" />
      <path d="M7.5 13.5L15 6l2 11.5h3" />
      <path d="M10 11.25l-.75 6.25" />
    </Glyph>
  );
}

/** After salam: a figure sitting back on its heels, saying the salam. */
function Salam() {
  return (
    <Glyph className="tq-answer">
      <path d="M2.5 20h19" />
      <circle cx="10.5" cy="5.5" r="2.25" />
      <path d="M10.5 9l1.5 7.5H4.5" />
      <path d="M11 11l-3.5 4.5" />
      <path d="M14.75 4a3 3 0 0 1 0 3.5M17.25 2.5a6 6 0 0 1 0 6.5" />
    </Glyph>
  );
}

/** Not sure: a balance with its two pans level. */
function Level() {
  return (
    <Glyph className="tq-answer">
      <path d="M12 5v14M8.5 19h7M5 8h14" />
      <path d="M5 8l-2.5 5.5h5zM19 8l-2.5 5.5h5z" />
    </Glyph>
  );
}

/** Sure: the balance tipped to one side. */
function Tipped() {
  return (
    <Glyph className="tq-answer">
      <path d="M12 5v14M8.5 19h7M5 10l14-4" />
      <path d="M5 10l-2.5 5.5h5zM19 6l-2.5 5.5h5z" />
    </Glyph>
  );
}

/** The dial's ring and its four marks. */
const DIAL = (
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 3.5v2M20.5 12h-2M12 20.5v-2M3.5 12h2" />
  </>
);

/** Not yet: the dial with no needle on it. */
function EmptyDial() {
  return <Glyph className="tq-answer">{DIAL}</Glyph>;
}

/** I tried: the dial with its needle set. */
function SetDial() {
  return (
    <Glyph className="tq-answer">
      {DIAL}
      <path d="M14.75 9.25L13 13l-3.75 1.75L11 11z" fill="currentColor" />
    </Glyph>
  );
}

const GLYPHS: { readonly [Id in QuestionId]: { readonly [A in Answer]: () => ReactElement } } = {
  'food.q.listed': { hollow: NothingInView, solid: SeenInView },
  'food.q.logo': { hollow: NothingInView, solid: SeenInView },
  'food.q.doubt': { hollow: Thought, solid: Reason },
  'prayer.q.finished': { hollow: Prostrating, solid: Salam },
  'prayer.q.sure': { hollow: Level, solid: Tipped },
  'qibla.q.tried': { hollow: EmptyDial, solid: SetDial },
};

export function AnswerGlyph({ questionId, answer }: { readonly questionId: QuestionId; readonly answer: Answer }) {
  const Drawn = GLYPHS[questionId][answer];
  return <Drawn />;
}
