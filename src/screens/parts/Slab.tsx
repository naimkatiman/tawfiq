/**
 * The Slate slab of the source view (S08) and of the handover notice (S16), which shares its
 * layout: the door stands at half size above, and the slab holds rows, no paragraphs.
 */
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import type { EvidenceRow, Filled, ModelOf, RouteRow } from '../../contract';
import { SEALED, SOURCE, VERDICT } from '../../contract/stage';
import { vars } from '../place';
import { DOCK } from '../targets';
import { Chip, type Send } from './controls';
import { ChevronGlyph, SpeakerGlyph } from './glyphs';
import { scrollOn, useSlabCut } from './hooks';
import { FilledLine, Hyphened, cx } from './text';

const SLAB = vars({
  '--slab-t': SOURCE.slabTop,
  '--slab-r': SOURCE.slabRadius,
  '--row': SOURCE.rowHeight,
  '--foot-t': SOURCE.footer.top,
  '--foot-h': SOURCE.footer.bottom - SOURCE.footer.top,
});
const FOOT_PILL = vars({ '--w': VERDICT.done.right - VERDICT.done.left, '--h': SEALED.leave.bottom - SEALED.leave.top });

/** A page that opens in a new tab, away from the app: the primary source, or a way to reach a person. */
function Outside({ href, className, children }: { readonly href: string; readonly className: string; readonly children: ReactNode }) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

/**
 * A source row is one citation line. A long label that only repeats the short one with more
 * after it ("Quran 2:173 (The Clear Quran as displayed)") is split where the reference ends:
 * the reference keeps the strong line to itself, and the rest leads the Small line of facts
 * under it, so the reference is not read twice and never breaks beside "Read in full".
 */
function Evidence({ row }: { readonly row: EvidenceRow }) {
  const { label, short } = row;
  const folds = label !== null && label !== short && label.startsWith(short);
  // The reference keeps the punctuation that closes it ("IOCDF,"), so no word is split across the two lines.
  const cut = folds ? label.indexOf(' ', short.length) : -1;
  const reference = folds && cut !== -1 ? label.slice(0, cut) : folds ? label : short;
  const rest = folds && cut !== -1 ? label.slice(cut + 1) : null;
  const facts = [rest, folds ? null : label, row.grade, row.scope, row.sourceSchool].filter((fact): fact is string => fact !== null && fact !== '');
  return (
    <li>
      <Outside href={row.url} className="tq-row tq-row-link">
        <span className="tq-row-main">
          <span className="tq-body is-strong">
            <Hyphened text={reference} />
          </span>
          {facts.length === 0 ? null : (
            <span className="tq-row-facts tq-small is-mist">
              {facts.map((fact) => (
                <span key={fact}>
                  <Hyphened text={fact} />
                </span>
              ))}
            </span>
          )}
        </span>
        <span className="tq-row-how tq-small is-mist">{row.how}</span>
        <ChevronGlyph />
      </Outside>
    </li>
  );
}

/** A link row for a page, a plain row for a sentence: "Ask your local imam" is a way to a person with no address. */
function Routes({ routes, anchor }: { readonly routes: readonly RouteRow[]; readonly anchor?: (element: HTMLUListElement | null) => void }) {
  if (routes.length === 0) return null;
  return (
    <ul className="tq-rows" ref={anchor}>
      {routes.map((route) => (
        <li key={route.label}>
          {route.url === null ? (
            <p className="tq-row tq-row-plain tq-body">
              <Hyphened text={route.label} />
            </p>
          ) : (
            <Outside href={route.url} className="tq-row tq-row-link tq-body is-strong">
              <span className="tq-row-main">
                <Hyphened text={route.label} />
              </span>
              <ChevronGlyph />
            </Outside>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * What the app saw: one plain row under the source rows, in the same ruled list, so the slab
 * is one text and one list. The record's credit and what it lists are read as one note, set
 * like the status line (Small, Mist): it is provenance, under the source it qualifies.
 */
function Seen({ sentences }: { readonly sentences: readonly Filled[] }) {
  if (sentences.length === 0) return null;
  return (
    <li>
      <p className="tq-row tq-row-plain tq-small is-mist tq-seen">
        <span>
          {sentences.map((sentence, i) => (
            <span key={sentence.text}>
              {i === 0 ? null : ' '}
              <FilledLine value={sentence} />
            </span>
          ))}
        </span>
      </p>
    </li>
  );
}

/** What the pane holds, as one key: a change of rows measures its edges again. */
const contentOf = (model: ModelOf<'source'>): string =>
  JSON.stringify([model.topic, model.about, model.governing, model.status, model.evidence, model.seen, model.limits, model.school, model.routes, model.ruleset]);

/**
 * Shown under the last whole row when the slab holds more than its pane: the chevron of every
 * source line, turned to point down, in a 44 px target. A tap moves the pane on. It is a mark
 * for the eye and the thumb, not a control of its own: the pane itself scrolls by touch, by
 * keyboard and for a screen reader, so nothing new is announced and no new words are needed.
 */
function More({ pane }: { readonly pane: RefObject<HTMLDivElement | null> }) {
  return (
    <span className="tq-icon tq-slab-more" aria-hidden="true" onClick={() => scrollOn(pane.current)}>
      <ChevronGlyph />
    </span>
  );
}

export function Source({ model, send }: { readonly model: ModelOf<'source'>; readonly send: Send }) {
  const scroller = useSlabCut<HTMLDivElement>(contentOf(model));
  const routes = useRef<HTMLUListElement | null>(null);
  const { governing } = model;
  // Opened from an ask verdict, the view starts at the rows that lead to a person (S06).
  useLayoutEffect(() => {
    const pane = scroller.current;
    if (pane === null) return;
    pane.scrollTop = model.focus === 'routes' && routes.current !== null ? routes.current.offsetTop : 0;
  }, [model.focus, model.topic, model.routes.length]);
  // Three synthesized cues, off by default. Seated beside the quiet status line, so the text the answer rests on keeps the whole measure.
  const sound = (
    <button type="button" className={cx('tq-icon tq-seated tq-slab-sound', !model.sound.on && 'is-mist')} aria-label={model.sound.label} aria-pressed={model.sound.on} onClick={() => send({ type: 'setSound', on: !model.sound.on })}>
      <SpeakerGlyph on={model.sound.on} />
    </button>
  );
  const noStatus = model.status.length === 0;
  return (
    <section className="tq-slab" style={SLAB} data-source="">
      <div className="tq-slab-pane" ref={scroller}>
        {/* With no status line the toggle keeps the slab's head. */}
        {noStatus ? sound : null}
        {/* The text the answer rests on is the headline here, then one quiet status line, then rows. */}
        {model.about === null ? null : <p className="tq-block tq-lead is-strong tq-balance">{model.about}</p>}
        {governing === null ? null : (
          <figure className="tq-block tq-governing">
            <blockquote className={governing.script === 'ar' ? 'tq-arabic tq-balance' : 'tq-lead is-strong tq-balance'} lang={governing.script} dir={governing.script === 'ar' ? 'rtl' : 'ltr'}>
              {governing.text}
            </blockquote>
            {model.translation === null ? null : <figcaption className="tq-lead is-mist tq-balance">{model.translation}</figcaption>}
          </figure>
        )}
        {noStatus ? null : (
          // Set like the draft line of every other screen: Small, Mist, never dimmed. Both sentences run as one line of text.
          <p className="tq-block tq-status tq-small is-mist">
            {sound}
            {model.status.join(' ')}
          </p>
        )}
        {model.evidence.length + model.seen.length === 0 ? null : (
          <ul className="tq-rows">
            {model.evidence.map((row) => (
              <Evidence key={`${row.url} ${row.short}`} row={row} />
            ))}
            <Seen sentences={model.seen} />
          </ul>
        )}
        {model.limits.length === 0 ? null : (
          // Each limit is a case the answer does not cover, set Small like the other notes under the sources. The hollow mark is the app's sign for "not".
          <ul className="tq-block tq-limits tq-small is-mist">
            {model.limits.map((limit) => (
              <li key={limit}>
                <Hyphened text={limit} />
              </li>
            ))}
          </ul>
        )}
        {model.school === null ? null : <p className="tq-block tq-body is-strong">{model.school}</p>}
        <Routes
          routes={model.routes}
          anchor={(element) => {
            routes.current = element;
          }}
        />
        {model.ruleset === null ? null : model.topic === 'ruleset' ? (
          <>
            <h1 className="tq-block tq-body is-strong">{model.ruleset.label}</h1>
            <ul className="tq-rows">
              {model.ruleset.entries.map((entry) => (
                <li key={entry.id}>
                  <button type="button" className="tq-row tq-row-link tq-body" onClick={() => send({ type: 'showTopic', topic: { kind: 'entry', id: entry.id, focus: 'top' } })}>
                    <span className="tq-row-main">{entry.label}</span>
                    <ChevronGlyph />
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <ul className="tq-rows">
            <li>
              <button type="button" className="tq-row tq-row-link tq-body is-strong" onClick={() => send({ type: 'showTopic', topic: { kind: 'ruleset' } })}>
                <span className="tq-row-main">{model.ruleset.label}</span>
                <ChevronGlyph />
              </button>
            </li>
          </ul>
        )}
      </div>
      <More pane={scroller} />
    </section>
  );
}

const FOOT_ROOM = DOCK.chipRoom(VERDICT.done);

export function Handover({ model, send }: { readonly model: ModelOf<'handover'>; readonly send: Send }) {
  const pane = useSlabCut<HTMLDivElement>(JSON.stringify([model.title, model.body, model.draft, model.routes]));
  return (
    <section className="tq-slab" style={SLAB} data-notice="">
      <div className="tq-slab-pane" ref={pane}>
        <h1 className="tq-question tq-balance">{model.title}</h1>
        <p className="tq-block tq-body is-mist">{model.body}</p>
        {model.draft === null ? null : <p className="tq-block tq-small is-mist">{model.draft}</p>}
        <Routes routes={model.routes} />
      </div>
      <More pane={pane} />
      <footer className="tq-slab-foot">
        <Chip chip={model.chip} send={send} room={FOOT_ROOM} flow />
        <button type="button" className="tq-pill tq-small tq-foot-pill" style={FOOT_PILL} onClick={() => send({ type: 'leave' })}>
          {model.close}
        </button>
      </footer>
    </section>
  );
}
