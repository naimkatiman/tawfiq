/**
 * The layouts that are one message and a way on: home (S01), an instrument at work (S02, S10,
 * S14, S23, S24), a gate (S17, S18, S25), the number screen (S26) and the two screens of the
 * filmed build (S09, S11).
 */
import { CHECKS, type ModelOf, type RakaatCount } from '../../contract';
import { CONSENT, DENIED, DOOR, HOME, LINE_WIDTH, PRAYER_START, QUESTION } from '../../contract/stage';
import { at, centredAt, reach, vars } from '../place';
import { DOCK, GATE, HOME_LABEL, HOME_PILL, NUMBER, SENSE, START, WATCH } from '../targets';
import { Pill, type Send } from './controls';
import { ChevronGlyph, LensGlyph } from './glyphs';
import { FitHeading, FitLine, Passing } from './text';

const SOURCES_ROOM = vars({ '--max': LINE_WIDTH });

export function Home({ model, send }: { readonly model: ModelOf<'home'>; readonly send: Send }) {
  return (
    <>
      {/* The roundels are the 3D way in. These labels are the same three doors for a keyboard and a screen reader. */}
      <nav className="tq-labels">
        {CHECKS.map((check, i) => (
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
      {/* The way to the sources, drawn as the citation chip of every verdict: the same capsule, words and chevron. */}
      <div className="tq-at tq-row-centre" style={at(HOME_PILL)}>
        <button type="button" className="tq-chip tq-small" style={{ ...reach(HOME.pillHitHeight, HOME_PILL), ...SOURCES_ROOM }} onClick={() => send({ type: 'openSource', focus: 'top' })}>
          <span className="tq-chip-name">{model.sources}</span>
          <ChevronGlyph />
        </button>
      </div>
    </>
  );
}

export function Sense({ model, send }: { readonly model: ModelOf<'sense'>; readonly send: Send }) {
  // The dial turns the plinth, so its dock starts lower (S14).
  const dock = model.screen === 'S14' ? SENSE.dial : SENSE.flat;
  return (
    <>
      <FitHeading text={model.instruction} className="tq-line tq-centre" style={at(SENSE.instruction)} />
      {/* The hint names what the door acts out, so it stands just under the door. */}
      <Passing text={model.hint} className="tq-body is-mist tq-centre tq-one" style={at(dock.hint)} />
      {/* Centred on the axis of the instruction and the pill, not on the gutter, so the bottom of the screen has one axis. It moves up when the hint passes. */}
      <Passing text={model.note} className="tq-small is-mist tq-centre tq-one" style={at(model.hint === null ? dock.note : dock.noteAfterHint)} />
      {model.link === null ? null : (
        // The way on with no camera: a pill like the one S17 offers, drawn at its full 44 px, with an edge that says it can be pressed.
        <div className="tq-at tq-row-centre" style={at(dock.link)}>
          <button type="button" className="tq-pill tq-small tq-hug is-secondary" onClick={() => send({ type: 'typeNumber' })}>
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
        <FitHeading text={model.title} className="tq-line tq-centre" style={at(GATE.line)} />
      )}
      {action === null ? null : action.act === 'consent' ? (
        // Nothing is requested before this tap, and the tap itself opens the browser prompts (L24).
        <button type="button" className="tq-at tq-button tq-body is-strong" style={at(CONSENT.button)} onClick={() => send(GATE_EVENT.consent)}>
          {action.label}
        </button>
      ) : action.act === 'alreadyPrayed' ? (
        // The same hollow ring as on S09: straight to the prayer doubt, with no camera.
        <button type="button" className="tq-at tq-ring-row tq-small is-mist" style={at(START.aside)} onClick={() => send(GATE_EVENT.alreadyPrayed)}>
          <span className="tq-ring" style={SMALL_RING} />
          {action.label}
        </button>
      ) : (
        <Pill label={action.label} style={at(DOCK.left)} hug onPress={() => send(GATE_EVENT.typeNumber)} />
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

/** The ring of S09 is the ring of frame Q at a smaller size, with the same share of stroke to diameter. */
const SMALL_RING = vars({
  '--mark': PRAYER_START.ring.diameter,
  '--stroke': Math.round((PRAYER_START.ring.diameter * QUESTION.ring.stroke) / QUESTION.ring.diameter),
});

/** The ring of S09 in its seat: the same mark as the answers of frame Q, at the seat's size. */
const SEAT_RING = vars({ '--mark': START.seat.ring, '--stroke': START.seat.stroke });
const SEAT = vars({ '--seat-r': START.seat.radius });
const RING_SEAT = vars({ '--seat-r': START.seat.radius, '--seat': START.seat.size });
const [WIDEST = 0] = PRAYER_START.barWidths;
const scaled = (px: number): number => px * START.seat.scale;

/** A stair stack drawn like the prayer roundel's glyph: bars with no gap, left aligned, widest at the bottom. */
function Stack({ count }: { readonly count: RakaatCount }) {
  // The widths are listed from the bottom bar up, and the stack is drawn top down.
  const bars = PRAYER_START.barWidths.slice(0, count).map((_, i, used) => used[used.length - 1 - i] ?? 0);
  return (
    <span className="tq-stack" style={vars({ '--bar': scaled(PRAYER_START.barHeight), '--stack': scaled(WIDEST) })}>
      {bars.map((barWidth) => (
        <span key={barWidth} className="tq-bar" style={vars({ '--bar-w': scaled(barWidth) })} />
      ))}
    </span>
  );
}

export function Start({ model, send }: { readonly model: ModelOf<'start'>; readonly send: Send }) {
  const chosen = model.door.steps?.count ?? null;
  return (
    <>
      {/* The screen's title, where every instruction stands. It names the seat of stairs under the door. */}
      <FitHeading id="tq-film" text={model.film} className="tq-line tq-centre" style={at(START.title)} />
      {/* One seat, three segments: the three ways to film a prayer are one control. */}
      <div className="tq-at tq-seat tq-stairs" style={{ ...at(START.stairs), ...SEAT }} role="group" aria-labelledby="tq-film">
        {COUNTS.map((count) => (
          // The stack says its count by its shape: no numeral is shown or spoken (L15).
          <button key={count} type="button" className="tq-stair" aria-pressed={chosen === count} aria-labelledby="tq-film" onClick={() => send({ type: 'chooseCount', intended: count })}>
            <Stack count={count} />
          </button>
        ))}
      </div>
      {/* The other way on, quieter, under the stairs: the ring in its seat and its words, one control. */}
      <div className="tq-at tq-row-centre" style={at(START.prayed)}>
        <button type="button" className="tq-ring-row tq-body is-strong" style={RING_SEAT} onClick={() => send({ type: 'alreadyPrayed' })}>
          <span className="tq-seat tq-ring-seat">
            <span className="tq-ring" style={SEAT_RING} />
          </span>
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
      <span className="tq-at tq-privacy" style={{ ...at(WATCH.privacy), opacity: WATCH.privacyOpacity }} data-privacy="live" aria-hidden="true">
        <LensGlyph live />
      </span>
    </>
  );
}
