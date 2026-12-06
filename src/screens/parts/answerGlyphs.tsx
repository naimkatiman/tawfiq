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
 * Cook round 18 drew the hollow answer's picture a step lighter on an outline tile and the
 * solid one's on a filled tile; both critics read the filled tile as an answer already chosen.
 * Cook round 19 (lead decision): both tiles are one neutral tile and both pictures are drawn at
 * the one weight (`STROKE`), so the two answers differ by their picture alone.
 * Cook round 20 (lead decision): the two poses of S12 are round 18's figures again (round 19's
 * redraw lost: its pointed nose read as a beak and the prostrate head as a ball apart from the
 * body), at round 18's `POSE` weight, drawn about 15% over round 18's size (`ANSWER_POSE`), and
 * each centred optically in its tile (`Drawn`'s `shift`). Cook round 63 redrew the Still praying
 * pose as a person in sujud in the seated figure's system (`Sujud`); After salam keeps round 18's.
 * `Sujud` keeps its head apart from the body on purpose, round 19's loss notwithstanding: all three
 * round 62 critics read round 18's fused head as a ramp, a tent or an A, and `Sujud` won S12 2 to 1
 * blind as drawn, though both critics who chose it asked for the head tucked against the arm
 * (cook/defects-r100.md S12). Cook round 64 drew that tuck (the head joined to the arm, the nose
 * dropped) and it lost S12 0 to 3 blind: "Y's nosed, separate head already reads better"
 * (cook/defects-r102.md S12), so the head stays apart and the nose stays.
 */
import type { ReactElement, ReactNode } from 'react';
import type { Answer, QuestionId } from '../../contract';

const STROKE = 2.75;
const POSE = 3.25;

/** The weight a picture is drawn at. */
interface Drawing {
  readonly weight: number;
}

/**
 * A pose is drawn on the 24 px grid where its figure stands, and `shift` moves it, in grid px,
 * so the middle of its ink (stroke included) lands on the middle of the box, a little low for
 * the figure whose mass is low.
 */
function Drawn({ children, weight, pose = false, shift }: { readonly children: ReactNode; readonly weight: number; readonly pose?: boolean; readonly shift?: readonly [number, number] }) {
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
      {shift === undefined ? children : <g transform={`translate(${shift[0]} ${shift[1]})`}>{children}</g>}
    </svg>
  );
}

/** A solid part: filled, with no line round it. */
const SOLID = { fill: 'currentColor', stroke: 'none' } as const;

/**
 * Cook round 19 (lead decision): the two answers of S03 are one mark, the label looked for on the
 * pack, as a rounded square: struck through when it is not there, checked when it is. Round 17's
 * viewfinder corners, with and without an eye in them, read as two bracket shapes and needed
 * their words.
 */
const MARK = <rect x="4.25" y="4.25" width="15.5" height="15.5" rx="3.5" />;

/** Not there: the mark struck through, corner to corner and past them. */
function NothingInView({ weight }: Drawing) {
  return (
    <Drawn weight={weight}>
      {MARK}
      <path d="M2.75 2.75l18.5 18.5" />
    </Drawn>
  );
}

/** I see it: the same mark, checked. */
function SeenInView({ weight }: Drawing) {
  return (
    <Drawn weight={weight}>
      {MARK}
      <path d="M8.25 12.25l2.6 2.6 5-5.6" />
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
 * Still praying, cook round 63: a person in sujud drawn as `Salam` is drawn, with its head and
 * nose, its line, its fill and its ground line. The knees and shins lie on the ground line, the
 * hips are the highest point, and the back slopes from them down to the shoulders, aimed at the
 * head, which rests on the floor ahead of the knees. The nose is `Salam`'s mirrored: the face
 * turned the way the body faces, down at the floor. The arm comes straight down from the shoulder
 * to the hand on the floor beside the head, the palm down and the elbow raised as the sunnah has
 * it (Sahih Muslim 494, https://sunnah.com/muslim:494), the forearm never laid along the floor
 * (Sahih al-Bukhari 822, https://sunnah.com/bukhari:822). The head stands 0.54 clear of the neck
 * and 0.55 of the arm, about 1.8 px at `ANSWER_POSE`, so it stays its own shape at review size
 * (`Salam`'s 0.13 closes there): all three round 62 critics read round 18's figure, its head
 * fused into the back and the floor line, as a ramp, a tent or an A (r80 S12). Its ink runs x 0.4
 * to 23.6 and y 5.9 to 21.6, round 18's box, so it stands where that figure stood: it moves 1.5
 * up, the middle of its ink a quarter px under the grid's.
 */
function Sujud({ weight }: Drawing) {
  return (
    <Drawn weight={weight} pose shift={[0, -1.5]}>
      <circle {...SOLID} cx="3.875" cy="18.875" r="2.75" />
      <circle {...SOLID} cx="1.325" cy="19.875" r="0.95" />
      <path d="M7.5 15.55L16.25 7.5l1.25.75L16.25 20H22" />
      <path d="M8.8 14.35V20" />
    </Drawn>
  );
}

/**
 * After salam: one figure seated upright on its heels, facing left, its head turned over its
 * shoulder to the right to give the salam: the face's point is the only mark beside the head.
 * Round 18's drawing (cook round 20, lead decision). Cook round 18 (lead decision) drops round
 * 17's two sound arcs, which read as speaking. Its ink runs x 1.9 to 15.6 and y 1.75 to 21.6:
 * it moves 2.75 right and a quarter down, so the middle of its ink stands half a px left of the
 * axis, against the head and torso on its right, where its mass is.
 */
function Salam({ weight }: Drawing) {
  return (
    <Drawn weight={weight} pose shift={[2.75, 0.25]}>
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
  'prayer.q.finished': { hollow: Sujud, solid: Salam },
  'prayer.q.sure': { hollow: Level, solid: Tipped },
  'qibla.q.tried': { hollow: EmptyDial, solid: SetDial },
};

export function AnswerGlyph({ questionId, answer }: { readonly questionId: QuestionId; readonly answer: Answer }) {
  const Picture = GLYPHS[questionId][answer];
  return <Picture weight={STROKE} />;
}
