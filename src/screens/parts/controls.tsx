/**
 * The pressable pieces more than one layout uses: the pill, the citation chip, and the dock
 * of a verdict, a sealed repeat and a handover, which is the same three things each time.
 */
import type { AppEvent, Chip as ChipModel, DockLine } from '../../contract';
import { height } from '../../contract/stage';
import { at, type Style } from '../place';
import { DOCK_HALF, DOCK_LINE_AT, DRAFT_ROW, FOOT_CHIP, FOOT_OUT } from '../targets';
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
 * is where the word draft is. In a verdict's foot it is a full row of its own (`FOOT_CHIP`),
 * as wide as the way out under it, its words at the Body size (cook round 15). In the foot of
 * a slab (S16) it is as wide as its words at the Small size, never narrower than half its row,
 * and Close takes what it leaves.
 */
export function Chip({ chip, send, foot = false }: { readonly chip: ChipModel; readonly send: Send; readonly foot?: boolean }) {
  const cut = chip.text.lastIndexOf(CHIP_JOIN);
  const name = cut === -1 ? chip.text : chip.text.slice(0, cut);
  const status = cut === -1 ? '' : chip.text.slice(cut);
  const ref = useFitChip<HTMLButtonElement>(chip.text);
  // The citation is the way to the sources, not the way out: its edge is the Line and its words a weight under the way out's (`.tq-cite`).
  return (
    <button
      ref={ref}
      type="button"
      className={cx('tq-chip tq-cite', foot ? 'tq-at tq-foot tq-body' : 'tq-small')}
      style={foot ? CHIP_AT : CITE}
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

/** The dock line stands on its bottom edge, so a line that needs two rows grows upward and the rows under it stay put. */
const DOCK_LINE_FOOT: Style = { '--b': DOCK_LINE_AT.bottom };
const CHIP_AT: Style = at(FOOT_CHIP);
const OUT_AT: Style = at(FOOT_OUT);

interface DockProps {
  readonly line: DockLine | null;
  readonly chip: ChipModel | null;
  /** The way out's label: Done, or Walk away on a sealed repeat. */
  readonly out: string;
  readonly send: Send;
}

/**
 * One line, then two rows on one grid: the chip over the way out, both gutter to gutter, one
 * height and one fill, on every verdict and sealed screen. The way out is told apart by its
 * Porcelain edge and the heavier weight of its word; with no chip it keeps its own row.
 */
export function Dock({ line, chip, out, send }: DockProps) {
  return (
    <>
      {line === null ? null : (
        <p className="tq-dockline tq-body is-hush tq-dimmable" style={DOCK_LINE_FOOT}>
          {line.text}
        </p>
      )}
      {chip === null ? null : <Chip chip={chip} send={send} foot />}
      <button type="button" className="tq-at tq-pill tq-body tq-foot is-primary" style={OUT_AT} onClick={() => send({ type: 'leave' })}>
        {out}
      </button>
    </>
  );
}

/** The draft line of a verdict and a sealed repeat, on the draft row of frame Q (`DRAFT_ROW`), in a box only as tall as its words. */
const DRAFT_AT: Style = at(DRAFT_ROW);

export function DraftLine({ text }: { readonly text: string | null }) {
  if (text === null) return null;
  return (
    <p className="tq-at tq-small is-mist is-note is-snug tq-centre" style={DRAFT_AT}>
      {text}
    </p>
  );
}
