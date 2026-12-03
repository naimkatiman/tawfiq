/**
 * The picture of each answer of frame Q. Cook round 15 drew one per answer, and both critics
 * read them where round 16's ring and disc "mean nothing"; round 17 (lead decision) brings them
 * back, redrawn at the weight of the plinth roundels' glyphs: a 2.75 px line on the 24 px grid
 * (about 6.9 px at `ANSWER_GLYPH`), round ends, and solid masses where a part is a thing in
 * hand (a head, an eye, a needle, a loaded pan). No letter, no word, no numeral and no colour.
 * Where both answers of a question can be one picture, the second adds to the first, and the
 * first stays hollow where the second is solid, as section 5's ring and disc were: "not yet"
 * against "something real in hand".
 *
 * Cook round 18 (lead decision): the hollow answer's picture is drawn a step lighter
 * (`LIGHT`), on a tile that is only an outline, and the solid answer's at the full weight on a
 * filled tile, so the two answers differ in weight as well as in shape. The two poses of S12 are
 * drawn larger (`ANSWER_POSE`) and heavier (`POSE`), both answers alike.
 */
import type { ReactElement, ReactNode } from 'react';
import type { Answer, QuestionId } from '../../contract';

const STROKE = 2.75;
const LIGHT = 2.25;
const POSE = 3.25;

/** The weight a picture is drawn at, and whether it is one of the two poses. */
interface Drawing {
  readonly weight: number;
}

function Drawn({ children, weight, pose = false }: { readonly children: ReactNode; readonly weight: number; readonly pose?: boolean }) {
  return (
    <svg
      className={pose ? 'tq-glyph tq-answer is-pose' : 'tq-glyph tq-answer'}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={pose ? POSE : weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** A solid part: filled, with no line round it. */
const SOLID = { fill: 'currentColor', stroke: 'none' } as const;

/** The four corners of a viewfinder: what the camera, or the eye, is looking at. */
const FRAME_CORNERS = <path d="M3.5 8.5V5.5a2 2 0 0 1 2-2h3M15.5 3.5h3a2 2 0 0 1 2 2v3M20.5 15.5v3a2 2 0 0 1-2 2h-3M8.5 20.5h-3a2 2 0 0 1-2-2v-3" />;

/** Not there: the pack looked at, and nothing in view. */
function NothingInView({ weight }: Drawing) {
  return <Drawn weight={weight}>{FRAME_CORNERS}</Drawn>;
}

/** I see it: a solid eye, its pupil open, in the same frame. */
function SeenInView({ weight }: Drawing) {
  return (
    <Drawn weight={weight}>
      {FRAME_CORNERS}
      <path {...SOLID} fillRule="evenodd" d="M6 12c1.6-2.9 3.6-4.4 6-4.4s4.4 1.5 6 4.4c-1.6 2.9-3.6 4.4-6 4.4S7.6 14.9 6 12zm6 2.1a2.1 2.1 0 1 0 0-4.2 2.1 2.1 0 0 0 0 4.2z" />
    </Drawn>
  );
}

/** Only a thought: a hollow thought bubble and its two trailing beads. */
function Thought({ weight }: Drawing) {
  return (
    <Drawn weight={weight}>
      <path d="M8.75 15a3.25 3.25 0 0 1-.5-6.45A4.25 4.25 0 0 1 16.25 7.5 3.75 3.75 0 0 1 16.25 15z" />
      <circle {...SOLID} cx="6.25" cy="18.75" r="1.6" />
      <circle {...SOLID} cx="3.25" cy="21.25" r="1.1" />
    </Drawn>
  );
}

/** A real reason: a lens held up to look closer, its handle the heavier stroke. */
function Reason({ weight }: Drawing) {
  return (
    <Drawn weight={weight}>
      <circle cx="10" cy="10" r="6" />
      <path d="M14.5 14.5l5.5 5.5" strokeWidth="3.75" />
    </Drawn>
  );
}

/**
 * Still praying: a figure in prostration, low and long, its forehead, hands and shins on the
 * ground. The two figures stand on their own feet and shins and need no ground line (cook round
 * 17), so the low, long pose and the upright one part at a glance.
 */
function Prostrating({ weight }: Drawing) {
  return (
    <Drawn weight={weight} pose>
      <circle {...SOLID} cx="4.75" cy="17.5" r="2.75" />
      <path d="M7.75 15.75L14.75 7.5l2.5 12.5h4.75" />
      <path d="M10 13l-.75 7" />
      <path d="M2 20h7.25" />
    </Drawn>
  );
}

/**
 * After salam: one figure seated upright on its heels, facing left, its head turned over its
 * shoulder to the right to give the salam: the face's point is the only mark beside the head.
 * Cook round 18 (lead decision) drops round 17's two sound arcs, which read as speaking.
 */
function Salam({ weight }: Drawing) {
  return (
    <Drawn weight={weight} pose>
      <circle {...SOLID} cx="11.25" cy="4.5" r="2.75" />
      <circle {...SOLID} cx="13.8" cy="5.5" r="0.95" />
      <path d="M11.5 9l1 9H5" />
      <path d="M12.5 18l1.5 2H3.5" />
      <path d="M11.75 11.5l-3.75 4.75" />
    </Drawn>
  );
}

/** The post of the balance and its foot. */
const POST = <path d="M12 4.5v15.5M7.5 20h9" />;

/** Not sure: the balance level, both pans hollow. */
function Level({ weight }: Drawing) {
  return (
    <Drawn weight={weight}>
      {POST}
      <path d="M4.5 8h15" />
      <path d="M4.5 8l-2.5 6h5zM19.5 8l-2.5 6h5z" strokeWidth="2.25" />
    </Drawn>
  );
}

/** Sure: the balance tipped hard to one side, the low pan solid with what weighs it down. */
function Tipped({ weight }: Drawing) {
  return (
    <Drawn weight={weight}>
      {POST}
      <path d="M4.5 12.5L19.5 3.5" />
      <path d="M4.5 12.5l-2.75 6.5h5.5z" fill="currentColor" strokeWidth="2.25" />
      <path d="M19.5 3.5l-2.5 6h5z" strokeWidth="2.25" />
    </Drawn>
  );
}

/** The dial's ring and its four marks. */
const DIAL = (
  <>
    <circle cx="12" cy="12" r="8.75" />
    <path d="M12 3.25v2.5M20.75 12h-2.5M12 20.75v-2.5M3.25 12h2.5" />
  </>
);

/** Not yet: the dial with no needle on it. */
function EmptyDial({ weight }: Drawing) {
  return <Drawn weight={weight}>{DIAL}</Drawn>;
}

/** I tried: the dial with its solid needle set. */
function SetDial({ weight }: Drawing) {
  return (
    <Drawn weight={weight}>
      {DIAL}
      <path {...SOLID} d="M16.25 7.75L13.6 13.6 7.75 16.25 10.4 10.4z" />
    </Drawn>
  );
}

const GLYPHS: { readonly [Id in QuestionId]: { readonly [A in Answer]: (drawing: Drawing) => ReactElement } } = {
  'food.q.listed': { hollow: NothingInView, solid: SeenInView },
  'food.q.logo': { hollow: NothingInView, solid: SeenInView },
  'food.q.doubt': { hollow: Thought, solid: Reason },
  'prayer.q.finished': { hollow: Prostrating, solid: Salam },
  'prayer.q.sure': { hollow: Level, solid: Tipped },
  'qibla.q.tried': { hollow: EmptyDial, solid: SetDial },
};

export function AnswerGlyph({ questionId, answer }: { readonly questionId: QuestionId; readonly answer: Answer }) {
  const Picture = GLYPHS[questionId][answer];
  return <Picture weight={answer === 'hollow' ? LIGHT : STROKE} />;
}
