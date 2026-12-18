/**
 * The layouts that are one message and a way on: home (S01), an instrument at work (S02, S10,
 * S14, S23, S24), a gate (S17, S18, S25), the number screen (S26) and the two screens of the
 * filmed build (S09, S11).
 */
import { PLINTH_DOORS, type ModelOf, type RakaatCount } from '../../contract';
import { CONSENT, DENIED, DOOR, HOME, LINE_WIDTH, height, width } from '../../contract/stage';
import { at, centredAt, reach, scanShowVars, vars } from '../place';
import { DOCK, GATE, HOME_LABEL, HOME_PILL, NUMBER, SCAN, SENSE, START, WATCH } from '../targets';
import { Pill, type Send } from './controls';
import { ChevronGlyph, LensGlyph } from './glyphs';
import { FitHeading, FitLine, Passing, cx } from './text';

const SOURCES_ROOM = vars({ '--max': LINE_WIDTH });

export function Home({ model, send }: { readonly model: ModelOf<'home'>; readonly send: Send }) {
  return (
    <>
      {/* The roundels are the 3D way in. These labels are the same four doors for a keyboard and a screen reader. */}
      <nav className="tq-labels">
        {PLINTH_DOORS.map((check, i) => (
          <button
            key={check}
            type="button"
            className="tq-at tq-label tq-lead is-strong"
            style={centredAt(DOOR.roundels[i]?.x ?? 0, HOME_LABEL.width, HOME_LABEL.hit)}
            onClick={() => send({ type: 'openCheck', check })}
          >
            {model.labels[check]}
          </button>
        ))}
      </nav>
      {/* The way to the sources, drawn as the citation chip of every verdict, the same capsule and chevron, with the Body words and Mist edge of the one way on under a door (cook round 13). */}
      <div className="tq-at tq-row-centre" style={at(HOME_PILL)}>
        <button type="button" className="tq-chip tq-body is-strong is-secondary" style={{ ...reach(HOME.pillHitHeight, HOME_PILL), ...SOURCES_ROOM }} onClick={() => send({ type: 'openSource', focus: 'top' })}>
          <span className="tq-chip-name">{model.sources}</span>
          <ChevronGlyph />
        </button>
      </div>
    </>
  );
}

/** The four corners of `SCAN`, each an arm along both edges with a round between them, in the box's own px. */
const SCAN_W = width(SCAN.box);
const SCAN_H = height(SCAN.box);
const SCAN_PATH = (() => {
  const { arm, radius: r } = SCAN;
  const inset = SCAN.stroke / 2;
  const [l, t, rt, b] = [inset, inset, SCAN_W - inset, SCAN_H - inset];
  return [
    `M${l} ${t + arm}V${t + r}a${r} ${r} 0 0 1 ${r} ${-r}H${l + arm}`,
    `M${rt - arm} ${t}H${rt - r}a${r} ${r} 0 0 1 ${r} ${r}V${t + arm}`,
    `M${rt} ${b - arm}V${b - r}a${r} ${r} 0 0 1 ${-r} ${r}H${rt - arm}`,
    `M${l + arm} ${b}H${l + r}a${r} ${r} 0 0 1 ${-r} ${-r}V${b - arm}`,
  ].join('');
})();
/** Cook round 64: the corners' box, and their clip's runs and the stage's air moves (place.ts `scanShowVars`). */
const SCAN_STYLE = { ...at(SCAN.box), ...scanShowVars() };

/**
 * Where the code goes, inside the door's opening (S02): four corners, value only, no words (cook round 19). Cook round
 * 64: `show` while the door looks with no read, so they come and go behind the leaves (styles/frame.css).
 */
function ScanCorners({ show }: { readonly show: boolean }) {
  return (
    <svg
      className="tq-at tq-scan"
      data-show={show}
      style={SCAN_STYLE}
      viewBox={`0 0 ${SCAN_W} ${SCAN_H}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={SCAN.stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={SCAN_PATH} />
    </svg>
  );
}

/**
 * How long the one line of a wait is held back (S23 "Getting ready", S24 "Looking it up"). The line is there so a slow
 * answer does not read as a hang, and an answer inside about 400 ms reads as the tap's own result and needs no words:
 * drawn from the start, they were half seen for four or five frames as the answer took their place. A lookup may take
 * 1500 ms and a first load far longer, so a real wait always gets its line.
 */
export const WAIT_GRACE_MS = 400;
const LATE = vars({ '--late-ms': `${WAIT_GRACE_MS}ms` });

export function Sense({ model, send }: { readonly model: ModelOf<'sense'>; readonly send: Send }) {
  // The dial turns the plinth, so its dock starts lower (S14).
  const dial = model.screen === 'S14';
  const dock = dial ? SENSE.dial : SENSE.flat;
  // A screen that is only a wait: nothing to do on it, and it leaves by itself.
  const wait = model.screen === 'S23' || model.screen === 'S24';
  return (
    <>
      {model.screen === 'S02' ? <ScanCorners show={model.door.stance.pose === 'looking' && model.door.stance.read === 'none'} /> : null}
      {/* The title of a step is set in the question's class (cook round 18), as frame Q's question is. The line of a wait arrives late (`WAIT_GRACE_MS`, styles/motion.css); a screen reader has it from the start. */}
      <FitHeading text={model.instruction} className={cx('tq-question tq-centre', wait && 'tq-late')} style={wait ? { ...at(SENSE.instruction), ...LATE } : at(SENSE.instruction)} />
      {/*
       * The hint says how to do what the instruction asks ("Move like this"): Lead under the headline, one group with it, in Mist so the headline leads (cook round 14; Porcelain in round 13 read as a second headline).
       * On the dial (S14, S14b) it is a step clearer, Porcelain at 90%, and the privacy words under the dial Porcelain at the Small size (cook round 19, lead decision): both read as small grey over the dial's floor. Size and weight keep them under the headline.
       */}
      <Passing text={model.hint} className={dial ? 'tq-lead is-clear tq-centre tq-one' : 'tq-lead is-mist tq-centre tq-one'} style={at(SENSE.hint)} />
      {/* Centred on the axis of the instruction and the pill, not on the gutter, so the bottom of the screen has one axis. Under the flat door the privacy words are the quiet line (`--hush`), a step under the pill's Porcelain word (cook round 19, lead decision; round 20's Mist lost to it side by side, cook round 21). */}
      <Passing text={model.note} className={dial ? 'tq-small tq-centre tq-one' : 'tq-small is-hush tq-centre tq-one'} style={at(dock.note)} />
      {model.link === null ? null : (
        // The way on with no camera: an outlined pill with a lit edge and its Porcelain word at the Body size (cook round 20; round 21's filled pill lost to it side by side, cook round 22), a step under the primary.
        <div className="tq-at tq-row-centre" style={at(dock.link)}>
          <button type="button" className="tq-pill tq-body is-strong tq-hug is-outlined" onClick={() => send({ type: 'typeNumber' })}>
            {model.link}
          </button>
        </div>
      )}
    </>
  );
}

const GATE_EVENT = { consent: { type: 'consent' }, typeNumber: { type: 'typeNumber' }, alreadyPrayed: { type: 'alreadyPrayed' } } as const;

export function Gate({ model, send }: { readonly model: ModelOf<'gate'>; readonly send: Send }) {
  const { action } = model;
  return (
    <>
      {model.screen === 'S17' ? (
        <>
          <FitHeading text={model.title} className="tq-question tq-centre" style={at(DENIED.title)} />
          {model.detail === null ? null : <FitLine text={model.detail} className="tq-body is-mist tq-centre" style={at(DENIED.detail)} />}
        </>
      ) : model.screen === 'S18' ? (
        // The one sentence of consent may take two lines. Everything else on a gate is one line.
        <h1 className="tq-at tq-lead is-strong tq-centre tq-balance" style={at(GATE.sentence)}>
          {model.title}
        </h1>
      ) : (
        <FitHeading text={model.title} className="tq-question tq-centre" style={at(GATE.line)} />
      )}
      {action === null ? null : action.act === 'consent' ? (
        // Nothing is requested before this tap, and the tap itself opens the browser prompts (L24).
        <button type="button" className="tq-at tq-button tq-body is-strong" style={at(CONSENT.button)} onClick={() => send(GATE_EVENT.consent)}>
          {action.label}
        </button>
      ) : (
        // The way on with no camera: the number field, or straight to the prayer doubt. A plain pill from the left gutter, as S09 draws "Already prayed" (cook round 15).
        <Pill label={action.label} style={at(DOCK.left)} hug onPress={() => send(GATE_EVENT[action.act])} />
      )}
      {model.back === null ? null : <Pill label={model.back} style={at(DOCK.right)} onPress={() => send({ type: 'back' })} />}
    </>
  );
}

/** S26. The field itself is `Digits`, which stays mounted so the tap that opens this screen can focus it. */
export function TypeNumber({ model, send }: { readonly model: ModelOf<'type'>; readonly send: Send }) {
  return (
    <>
      <h1 className="tq-hidden">{model.label}</h1>
      <Passing text={model.error} className="tq-small tq-centre tq-one" style={at(NUMBER.error)} />
      <Pill label={model.back} style={at(DOCK.right)} onPress={() => send({ type: 'back' })} />
    </>
  );
}

const COUNTS: readonly RakaatCount[] = [2, 3, 4];

const { seat } = START;
const TALLEST = Math.max(...COUNTS) * seat.bar;
/** Each stack's foot stands this far over the tile's inner foot, so the tallest stands `seat.head` under the tile's top edge and the three share one baseline (cook round 29). */
const TILE_EDGE = 1;
const STAIRS = vars({ '--tile-r': seat.radius, '--stair-gap': START.gap, '--foot': height(START.stairs) - TILE_EDGE - TALLEST - seat.head });
/** "Already prayed" is drawn 36 px tall and takes a press over 44, as the citation chip does. */
const PRAYED_REACH = reach(START.prayedHit, START.prayed);

/**
 * Departure (cook round 38, lead decision): a stack is one finished glyph, no longer n square bars, `base` wide as
 * round 23's footprint; its outer corners round at `OUTER`, its inner ones at `INNER`, as a round-joined line would.
 */
const OUTER = 3;
const INNER = 1.5;

type Point = readonly [number, number];

/** A closed path round `points` with every corner turned on an arc: `OUTER` where the line turns clockwise, `INNER` where it turns back. */
function rounded(points: readonly Point[]): string {
  const corners = points.map((corner, i) => {
    const before = points[(i + points.length - 1) % points.length] ?? corner;
    const after = points[(i + 1) % points.length] ?? corner;
    const into: Point = [corner[0] - before[0], corner[1] - before[1]];
    const out: Point = [after[0] - corner[0], after[1] - corner[1]];
    const outward = into[0] * out[1] - into[1] * out[0] > 0;
    const r = outward ? OUTER : INNER;
    const from: Point = [corner[0] - Math.sign(into[0]) * r, corner[1] - Math.sign(into[1]) * r];
    const to: Point = [corner[0] + Math.sign(out[0]) * r, corner[1] + Math.sign(out[1]) * r];
    return `L${from[0]} ${from[1]}A${r} ${r} 0 0 ${outward ? 1 : 0} ${to[0]} ${to[1]}`;
  });
  return `M${corners.join('').slice(1)}Z`;
}

/**
 * Cook round 51: critics counted round 38's staircase of two as one step (its low right tread
 * read as the floor) and called the three crude. A stack of n is now n slabs, `SLAB_GAP` apart, each `SLAB` thick, as
 * the hollow steps the count sets on the plinth stand (S10): widest at the foot, `base` wide, each slab over it `base / n`
 * narrower, a tread of `base / 2n` showing on both sides, so every slab is one count and none reads as the floor. The
 * stack of four keeps round 38's height, `4 * bar`, so the tallest still stands `seat.head` under the tile's top edge
 * and the three keep their one baseline; a stack is symmetric, so it stands on the tile's axis.
 */
const SLAB_GAP = 3;
const SLAB = (TALLEST - (Math.max(...COUNTS) - 1) * SLAB_GAP) / Math.max(...COUNTS);

/** How tall a stack of n stands. */
const stackHeight = (count: RakaatCount): number => count * SLAB + (count - 1) * SLAB_GAP;

/** The n slabs of a stack of n, from the foot up, each clockwise from the foot of its left side. */
export function treads(count: RakaatCount): readonly (readonly Point[])[] {
  const foot = stackHeight(count);
  const tread = seat.base / (2 * count);
  return Array.from({ length: count }, (_, k): readonly Point[] => {
    const bottom = foot - k * (SLAB + SLAB_GAP);
    const [left, right] = [k * tread, seat.base - k * tread];
    return [[left, bottom], [left, bottom - SLAB], [right, bottom - SLAB], [right, bottom]];
  });
}

/** A stack of n slabs on the shared foot, the front view of the steps the count sets on the plinth. */
function Stack({ count }: { readonly count: RakaatCount }) {
  const tall = stackHeight(count);
  return (
    <svg
      className="tq-stack"
      style={vars({ '--stack': seat.base, '--stack-h': tall })}
      viewBox={`0 0 ${seat.base} ${tall}`}
      aria-hidden="true"
      focusable="false"
    >
      <path d={treads(count).map(rounded).join('')} fill="currentColor" />
    </svg>
  );
}

export function Start({ model, send }: { readonly model: ModelOf<'start'>; readonly send: Send }) {
  const chosen = model.door.steps?.count ?? null;
  return (
    <>
      {/* The screen's title, where every instruction stands. It names the three counts under the door. */}
      <FitHeading id="tq-film" text={model.film} className="tq-question tq-centre" style={at(START.title)} />
      {/* Three tiles, one footprint and one fill until one is pressed, as frame Q's answers are (cook round 23). */}
      <div className="tq-at tq-stairs" style={{ ...at(START.stairs), ...STAIRS }} role="group" aria-labelledby="tq-film">
        {COUNTS.map((count) => (
          // The stack says its count by its shape: no numeral is shown or spoken (L15).
          <button key={count} type="button" className="tq-stair" aria-pressed={chosen === count} aria-labelledby="tq-film" onClick={() => send({ type: 'chooseCount', intended: count })}>
            <Stack count={count} />
          </button>
        ))}
      </div>
      {/* The other way on, and the lesser action: home's filled secondary pill as wide as its words, on the axis on the dock zone foot (cook rounds 23 and 41). */}
      <div className="tq-at tq-row-centre" style={at(START.prayed)}>
        <button type="button" className="tq-chip tq-body is-strong is-secondary is-lesser" style={PRAYED_REACH} onClick={() => send({ type: 'alreadyPrayed' })}>
          {model.prayed}
        </button>
      </div>
    </>
  );
}

export function Watch({ model }: { readonly model: ModelOf<'watch'> }) {
  return (
    <>
      <Passing text={model.note} className="tq-body is-mist tq-centre tq-one" style={at(WATCH.note)} />
      <span className="tq-at tq-privacy" style={vars({ ...at(WATCH.privacy), '--rest': WATCH.privacyOpacity })} data-privacy="live" aria-hidden="true">
        <LensGlyph live />
      </span>
    </>
  );
}
