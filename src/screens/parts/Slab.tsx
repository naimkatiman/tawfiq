/**
 * The Slate slab of the source view (S08) and of the handover notice (S16), which shares its
 * layout: the door stands above (seated on the slab's edge in S08, `SOURCE_VIEW`), and the
 * slab holds rows, no paragraphs.
 */
import { Fragment, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { EvidenceRow, Filled, ModelOf, RouteRow } from '../../contract';
import { SOURCE } from '../../contract/stage';
import { vars } from '../place';
import { SOURCE_VIEW } from '../targets';
import { Chip, WayOut, type Send } from './controls';
import { ChevronGlyph, SpeakerGlyph } from './glyphs';
import { useSlabCut } from './hooks';
import { FilledLine, Hyphened } from './text';

const SLAB = vars({
  '--slab-t': SOURCE.slabTop,
  '--slab-r': SOURCE.slabRadius,
  '--row': SOURCE.rowHeight,
  '--foot-t': SOURCE.footer.top,
  '--foot-h': SOURCE.footer.bottom - SOURCE.footer.top,
});
/** The source view's slab rises only to just under the door, which stands larger there (`SOURCE_VIEW`). */
const SOURCE_SLAB = vars({ ...SLAB, '--slab-t': SOURCE_VIEW.slabTop });

/** A bracketed gloss in a quote ("[to eat]"): kept on one line, so the quote never breaks inside it. */
const GLOSS = /(\[[^\]]*\])/;

/**
 * A run of short sentences that may break only between them: the draft status reads
 * "Draft. Not a fatwa." over "No scholar has reviewed it.", never with a word left over.
 */
function Sentences({ text }: { readonly text: string }) {
  const parts = text.split(/(?<=[.!?]) (?=\S)/);
  return (
    <>
      {parts.map((part, i) => (
        // One string's sentences, in order: an index key is stable. The space between two stays outside them, where the line may break.
        <Fragment key={i}>
          {i === 0 ? null : ' '}
          <span className="tq-word">{part}</span>
        </Fragment>
      ))}
    </>
  );
}

function Quote({ text }: { readonly text: string }) {
  if (!GLOSS.test(text)) return <>{text}</>;
  return (
    <>
      {text.split(GLOSS).map((part, i) =>
        // The parts alternate: text, then a gloss. Index keys are stable for one string.
        i % 2 === 0 ? (
          part
        ) : (
          <span key={i} className="tq-word">
            {part}
          </span>
        ),
      )}
    </>
  );
}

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
 * the reference keeps the strong line to itself, and the rest leads the Small line of facts,
 * so the reference is not read twice and never breaks beside "Read in full".
 *
 * Cook round 19 (lead decision): the facts stand as a quiet line under the row and not inside
 * it, so the pressable row holds one line (the reference and the way it was read) and the
 * sound toggle beside it matches it in height and corner.
 */
function Evidence({ row, aside = null }: { readonly row: EvidenceRow; readonly aside?: ReactNode }) {
  const { label, short } = row;
  const folds = label !== null && label !== short && label.startsWith(short);
  // The reference keeps the punctuation that closes it ("IOCDF,"), so no word is split across the two lines.
  const cut = folds ? label.indexOf(' ', short.length) : -1;
  const reference = folds && cut !== -1 ? label.slice(0, cut) : folds ? label : short;
  const rest = folds && cut !== -1 ? label.slice(cut + 1) : null;
  const facts = [rest, folds ? null : label, row.grade, row.scope, row.sourceSchool].filter((fact): fact is string => fact !== null && fact !== '');
  // The way it was read sits on the reference's line, so the facts under the row keep its whole width.
  return (
    <li>
      <div className="tq-cite-pair">
        <Outside href={row.url} className="tq-row tq-row-link">
          <span className="tq-row-main">
            <span className="tq-row-head">
              <span className="tq-body is-strong">
                <Hyphened text={reference} />
              </span>
              <span className="tq-row-how tq-small">{row.how}</span>
            </span>
          </span>
          <ChevronGlyph />
        </Outside>
        {aside}
      </div>
      {facts.length === 0 ? null : (
        <p className="tq-row-facts tq-small is-mist">
          {facts.map((fact) => (
            <span key={fact}>
              <Hyphened text={fact} />
            </span>
          ))}
        </p>
      )}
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
 * What the app saw: one note under the source rows. The record's credit and what it lists are
 * read as one note, Small and Mist: it is provenance, under the source it qualifies, and it is
 * not a control, so it has no edge, no rule and no mark.
 */
function Seen({ sentences }: { readonly sentences: readonly Filled[] }) {
  if (sentences.length === 0) return null;
  return (
    <p className="tq-block tq-note tq-small is-mist tq-seen">
      {sentences.map((sentence, i) => (
        <span key={sentence.text}>
          {i === 0 ? null : ' '}
          <FilledLine value={sentence} />
        </span>
      ))}
    </p>
  );
}

/** What the pane holds, as one key: a change of rows measures its edges again. */
const contentOf = (model: ModelOf<'source'>): string =>
  JSON.stringify([model.topic, model.about, model.governing, model.status, model.evidence, model.seen, model.limits, model.school, model.routes, model.ruleset]);

export function Source({ model, send }: { readonly model: ModelOf<'source'>; readonly send: Send }) {
  const scroller = useSlabCut<HTMLDivElement>(contentOf(model));
  const routes = useRef<HTMLUListElement | null>(null);
  const { governing } = model;
  // The foot keeps the first status sentence, the one that says draft, on one quiet line. The rest leads the notes under the fold.
  const [standing = null, ...later] = model.status;
  // Opened from an ask verdict, the view starts at the rows that lead to a person (S06).
  useLayoutEffect(() => {
    const pane = scroller.current;
    if (pane === null) return;
    pane.scrollTop = model.focus === 'routes' && routes.current !== null ? routes.current.offsetTop : 0;
  }, [model.focus, model.topic, model.routes.length]);
  // Three synthesized cues, off by default. The toggle stands beside the first source row, a 44 px seat drawn as that row is (cook round 14), and in the foot when no row is shown.
  const sound = (
    <button type="button" className="tq-icon tq-slab-sound" aria-label={model.sound.label} aria-pressed={model.sound.on} onClick={() => send({ type: 'setSound', on: !model.sound.on })}>
      <SpeakerGlyph on={model.sound.on} />
    </button>
  );
  const cited = model.evidence.length > 0;
  return (
    <section className="tq-slab" style={SOURCE_SLAB} data-source="" data-cited={cited ? '' : undefined}>
      {/*
       * Three levels, as a reference card is set: the text the answer rests on at the Line size,
       * its translation, then the sources as rows that look pressable, then the notes. What shows
       * before any scroll is the text and its source row; the notes wait under the fold. The
       * status sentence that says draft stands in the foot, where it never scrolls away.
       */}
      <div className="tq-slab-pane" ref={scroller}>
        {model.about === null ? null : <p className="tq-block tq-line tq-balance">{model.about}</p>}
        {governing === null ? null : (
          <figure className="tq-block tq-governing">
            <blockquote className={governing.script === 'ar' ? 'tq-arabic tq-balance' : 'tq-line tq-balance'} lang={governing.script} dir={governing.script === 'ar' ? 'rtl' : 'ltr'}>
              {governing.script === 'ar' ? governing.text : <Quote text={governing.text} />}
            </blockquote>
            {model.translation === null ? null : <figcaption className="tq-lead is-mist tq-balance">{model.translation}</figcaption>}
          </figure>
        )}
        {cited ? (
          <ul className="tq-rows tq-cites">
            {model.evidence.map((row, i) => (
              <Evidence key={`${row.url} ${row.short}`} row={row} aside={i === 0 ? sound : null} />
            ))}
          </ul>
        ) : null}
        <Seen sentences={model.seen} />
        {model.limits.length === 0 ? null : (
          // Each limit is a case the answer does not cover: a plain sentence under the note, with no mark that could pass for a control.
          <ul className="tq-block tq-note tq-limits tq-small is-mist">
            {model.limits.map((limit) => (
              <li key={limit}>
                <Hyphened text={limit} />
              </li>
            ))}
          </ul>
        )}
        {/* The status sentences after the first close the notes, under the fold. */}
        {later.length === 0 ? null : <p className="tq-block tq-note tq-small is-mist">{later.join(' ')}</p>}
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
      {/* Section 5: the footer at y 744 to 800. The status is set like the draft line of every other screen: Small, Mist, never dimmed. The sound toggle stands beside the source row (above). */}
      <footer className="tq-slab-foot">
        <p className="tq-status tq-small is-mist">{standing === null ? null : <Sentences text={standing} />}</p>
        {cited ? null : sound}
      </footer>
    </section>
  );
}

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
      <footer className="tq-slab-foot">
        <Chip chip={model.chip} send={send} />
        <WayOut label={model.close} onPress={() => send({ type: 'leave' })} />
      </footer>
    </section>
  );
}
