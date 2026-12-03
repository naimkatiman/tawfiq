/**
 * The pressable pieces more than one layout uses: the pill, the citation chip, and the dock
 * of a verdict, a sealed repeat and a handover, which is the same three things each time.
 */
import type { AppEvent, Chip as ChipModel, DockLine } from '../../contract';
import { height } from '../../contract/stage';
import { at, reach, type Style } from '../place';
import { DOCK_HALF, DRAFT_ROW, FOOT_CHIP, FOOT_CHIP_BARE, FOOT_CHIP_HIT, FOOT_OUT, dockLineBand } from '../targets';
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

/** The dock line stands on the foot of the band between the plinth and the foot's top row (cook round 21), so a second row grows up toward the plinth. */
const DOCK_LINE_AT = { chip: at(dockLineBand(true)), bare: at(dockLineBand(false)) } as const;
/** The chip of a verdict's foot is drawn 28 px tall and takes a press over 44 (cook rounds 21 and 39). */
const CHIP_AT: Style = { ...at(FOOT_CHIP), ...reach(FOOT_CHIP_HIT, FOOT_CHIP) };
/** With no dock line over it, the chip takes the group's place under the floor shadow (cook round 39; centred under it in round 26). */
const BARE_CHIP_AT: Style = { ...at(FOOT_CHIP_BARE), ...reach(FOOT_CHIP_HIT, FOOT_CHIP_BARE) };
/** The way out, gutter to gutter on its row (cook round 25 restores round 22; round 23 inset it 16 px). */
const OUT_AT: Style = at(FOOT_OUT);

interface DockProps {
  readonly line: DockLine | null;
  readonly chip: ChipModel | null;
  /** The way out's label: Done, or Walk away on a sealed repeat. */
  readonly out: string;
  readonly send: Send;
}

/**
 * One line, then two rows (cook rounds 15, 17 and 18): the chip over the way out, one height, on
 * every verdict and sealed screen. The way out is the one filled pill of the foot, gutter to
 * gutter; the chip is a content-width outline on the Line edge with Mist words, so the pair has
 * one primary. With no chip the way out keeps its own row. The line is the foot's quiet note,
 * standing over the foot's top row (cook round 21; centred between the plinth and that row in
 * rounds 18 to 20).
 */
export function Dock({ line, chip, out, send }: DockProps) {
  return (
    <>
      {line === null ? null : (
        <p className="tq-at tq-dockline tq-body is-hush tq-dimmable" style={chip === null ? DOCK_LINE_AT.bare : DOCK_LINE_AT.chip}>
          {line.text}
        </p>
      )}
      {chip === null ? null : <Chip chip={chip} send={send} foot bare={line === null} />}
      <button type="button" className="tq-at tq-pill tq-body tq-foot is-primary" style={OUT_AT} onClick={() => send({ type: 'leave' })}>
        {out}
      </button>
    </>
  );
}

/**
 * The draft line of a verdict and a sealed repeat, on the draft row (`DRAFT_ROW`), in a box only
 * as tall as its words. Cook round 16 (lead decision): it takes the quiet line's `--hush`
 * (8.72:1 on Ink), a step under the Mist of the rest line, so every verdict reads key phrase,
 * then the line under it, then the note.
 */
const DRAFT_AT: Style = at(DRAFT_ROW);

/** `aside`: under a verdict's rest line the draft line is a step dimmer than `--hush` (cook round 23), so the key phrase and the rest line read first. */
export function DraftLine({ text, aside = false }: { readonly text: string | null; readonly aside?: boolean }) {
  if (text === null) return null;
  return (
    <p className={cx('tq-at tq-small is-note is-snug tq-centre', aside ? 'is-aside' : 'is-hush')} style={DRAFT_AT}>
      {text}
    </p>
  );
}
