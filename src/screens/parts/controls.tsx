/**
 * The pressable pieces more than one layout uses: the pill, the citation chip, and the dock
 * of a verdict, a sealed repeat and a handover, which is the same three things each time.
 */
import type { AppEvent, Chip as ChipModel, DockLine } from '../../contract';
import { height } from '../../contract/stage';
import { at, reach, type Style } from '../place';
import { DOCK_HALF, DRAFT_BARE, DRAFT_FOOT, DRAFT_GAP, FOOT_CHIP, FOOT_CHIP_BARE, FOOT_CHIP_HIT, FOOT_OUT, dockLineBand } from '../targets';
import { ChevronGlyph } from './glyphs';
import { useFitChip } from './hooks';
import { Hyphened, cx } from './text';

export type Send = (event: AppEvent) => void;

interface PillProps {
  readonly label: string;
  readonly style: Style;
  readonly onPress: () => void;
  /** A pill whose width follows its words, from the left slot of the dock. */
  readonly hug?: boolean;
  readonly submit?: boolean;
  /** The way out of a verdict (Done, Walk away): the one primary action of its dock. */
  readonly primary?: boolean;
}

export function Pill({ label, style, onPress, hug = false, submit = false, primary = false }: PillProps) {
  return (
    <button type={submit ? 'submit' : 'button'} className={cx('tq-at tq-pill tq-small', hug && 'tq-hug', primary && 'is-primary')} style={style} onClick={onPress}>
      {label}
    </button>
  );
}

/** The middle dot of `short · status` (L12). The chip is split there so the status never gives way to a long name. */
const CHIP_JOIN = ' · ';

/** Every footer pill is 44 px high, and a chip in a slab's foot is never narrower than half its row (`DOCK_HALF`). */
const FOOT_PILL: Style = { '--h': height(FOOT_OUT) };
const CITE: Style = { ...FOOT_PILL, '--half': DOCK_HALF };

/**
 * The citation chip: one tappable line whose status after the dot is never cut, because that
 * is where the word draft is. In a verdict's foot it stands on a row of its own (`FOOT_CHIP`),
 * a quiet pill as wide as its words at the Small size, centred over the way out and never wider
 * than the row (cook round 18; rounds 15 to 17 drew it as wide as the way out). In the foot of a
 * slab (S16) it is as wide as its words at the Small size, never narrower than half its row, and
 * Close takes what it leaves.
 */
export function Chip({ chip, send, foot = false, bare = false }: { readonly chip: ChipModel; readonly send: Send; readonly foot?: boolean; readonly bare?: boolean }) {
  const cut = chip.text.lastIndexOf(CHIP_JOIN);
  const name = cut === -1 ? chip.text : chip.text.slice(0, cut);
  const status = cut === -1 ? '' : chip.text.slice(cut);
  const ref = useFitChip<HTMLButtonElement>(chip.text);
  // The citation is the way to the sources, not the way out: an outline on the Line edge, its words a weight under the way out's (`.tq-cite`).
  return (
    <button
      ref={ref}
      type="button"
      className={cx('tq-chip tq-cite tq-small', foot && 'tq-at tq-foot')}
      style={foot ? (bare ? BARE_CHIP_AT : CHIP_AT) : CITE}
      onClick={() => send({ type: 'openSource', focus: chip.opens })}
    >
      <span className="tq-chip-name">
        <Hyphened text={name} />
      </span>
      <span className="tq-chip-status">{status}</span>
      <ChevronGlyph />
    </button>
  );
}

/** The way out of a handover (S16): the primary pill of the slab's foot, which takes what the chip leaves. */
export function WayOut({ label, onPress }: { readonly label: string; readonly onPress: () => void }) {
  return (
    <button type="button" className="tq-pill tq-small tq-way-out is-primary" style={FOOT_PILL} onClick={onPress}>
      {label}
    </button>
  );
}

/**
 * The dock line stands on the foot of the band between the plinth and the foot's top row (cook round 21), so a second row
 * grows up toward the plinth. Cook round 40: the draft line is the caption's first row, `DRAFT_GAP` over the line.
 */
const CAPTION_AT = { chip: { ...at(dockLineBand(true)), '--gap': DRAFT_GAP }, bare: { ...at(dockLineBand(false)), '--gap': DRAFT_GAP } } as const;
/** The chip of a verdict's foot is drawn 36 px tall and takes a press over 44 (cook round 21). */
const CHIP_AT: Style = { ...at(FOOT_CHIP), ...reach(FOOT_CHIP_HIT, FOOT_CHIP) };
/** With no dock line over it, the chip is centred between the floor shadow and the way out (cook round 26). */
const BARE_CHIP_AT: Style = { ...at(FOOT_CHIP_BARE), ...reach(FOOT_CHIP_HIT, FOOT_CHIP_BARE) };
/** The way out, gutter to gutter on its row (cook round 25 restores round 22; round 23 inset it 16 px). */
const OUT_AT: Style = at(FOOT_OUT);

interface DockProps {
  readonly line: DockLine | null;
  readonly chip: ChipModel | null;
  /** The way out's label: Done, or Walk away on a sealed repeat. */
  readonly out: string;
  /** The fixed draft line, or null once what is on screen is signed and approved. */
  readonly draft: string | null;
  readonly send: Send;
}

/**
 * One line, then two rows (cook rounds 15, 17 and 18): the chip over the way out, one height, on
 * every verdict and sealed screen. The way out is the one filled pill of the foot, gutter to
 * gutter; the chip is a content-width outline on the Line edge with Mist words, so the pair has
 * one primary. With no chip the way out keeps its own row. The line is the foot's quiet note,
 * standing over the foot's top row (cook round 21; centred between the plinth and that row in
 * rounds 18 to 20). Cook round 40: the draft line stands over all of it, the caption's first row
 * over a dock line, or `DRAFT_STEP` over a bare chip (`DRAFT_BARE`).
 */
export function Dock({ line, chip, out, draft, send }: DockProps) {
  return (
    <>
      {line === null ? (
        <DraftLine text={draft} row={chip === null ? DRAFT_BARE_AT.out : DRAFT_BARE_AT.chip} />
      ) : (
        <div className="tq-at tq-caption" style={chip === null ? CAPTION_AT.bare : CAPTION_AT.chip}>
          <DraftLine text={draft} caption />
          <p className="tq-dockline tq-body is-hush tq-dimmable">{line.text}</p>
        </div>
      )}
      {chip === null ? null : <Chip chip={chip} send={send} foot bare={line === null} />}
      <button type="button" className="tq-at tq-pill tq-body tq-foot is-primary" style={OUT_AT} onClick={() => send({ type: 'leave' })}>
        {out}
      </button>
    </>
  );
}

/**
 * The draft line of a question, a verdict and a sealed repeat, in a box only as tall as its words.
 * Cook round 16 (lead decision): it takes the quiet line's `--hush` (8.72:1 on Ink).
 * Departure (cook round 40, lead decision): one quiet caption line over the foot's controls, in one
 * place and one style on every screen: on the draft row (`DRAFT_FOOT`), or as the first row of the
 * caption over a dock line (`caption`), which puts it on the same row while the line is one row.
 * Rounds 18 to 39 stood it under the headline, and on a verdict a step dimmer (`--aside`).
 */
const DRAFT_AT: Style = at(DRAFT_FOOT);
const DRAFT_BARE_AT = { chip: at(DRAFT_BARE.chip), out: at(DRAFT_BARE.out) } as const;
const DRAFT_IN_CAPTION: Style = { '--h': height(DRAFT_FOOT) };

/** `row`: the draft row over a bare chip or a lone way out (`DRAFT_BARE`); `caption`: the first row of a dock line's caption. */
export function DraftLine({ text, row = DRAFT_AT, caption = false }: { readonly text: string | null; readonly row?: Style; readonly caption?: boolean }) {
  if (text === null) return null;
  return (
    <p className={cx('tq-small is-hush is-note is-snug tq-centre', !caption && 'tq-at')} style={caption ? DRAFT_IN_CAPTION : row}>
      {text}
    </p>
  );
}
