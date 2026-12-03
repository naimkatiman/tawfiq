/**
 * The pressable pieces more than one layout uses: the pill, the citation chip, and the dock
 * of a verdict, a sealed repeat and a handover, which is the same three things each time.
 */
import type { AppEvent, Chip as ChipModel, DockLine } from '../../contract';
import { at, type Style } from '../place';
import { DOCK_GAP, DOCK_HALF, DOCK_LINE_AT, DOCK_ROW, DRAFT_ROW, FOOT_MIN } from '../targets';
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

/** Every footer pill is at least 44 px high, and a chip in a slab's foot is never narrower than half its row (`DOCK_HALF`). */
const FOOT_PILL: Style = { '--h': FOOT_MIN };
const CITE: Style = { ...FOOT_PILL, '--half': DOCK_HALF };

/**
 * The citation chip: one tappable line whose status after the dot is never cut, because that
 * is where the word draft is. In the foot of a slab (S16) it is as wide as its words at the
 * Small size, never narrower than half its row, and Close takes what it leaves. In a verdict's
 * foot (`foot`) it is the left half of the row (cook round 16): its words stay at 14 px and,
 * when they do not fit the half on one line, break onto two at the most even break (the name
 * over its status, or inside a name too long for one line), the status and the chevron kept
 * together, so nothing is ever set smaller or cut.
 */
export function Chip({ chip, send, foot = false }: { readonly chip: ChipModel; readonly send: Send; readonly foot?: boolean }) {
  const cut = chip.text.lastIndexOf(CHIP_JOIN);
  const name = cut === -1 ? chip.text : chip.text.slice(0, cut);
  const status = cut === -1 ? '' : chip.text.slice(cut);
  const ref = useFitChip<HTMLButtonElement>(foot ? '' : chip.text);
  const open = () => send({ type: 'openSource', focus: chip.opens });
  // The citation is the way to the sources, not the way out: its edge is the Line and its words a size and a weight under the way out's (`.tq-cite`).
  if (foot) {
    return (
      <button type="button" className="tq-chip tq-cite tq-foot" onClick={open}>
        {/* The space before the dot is an ordinary one, so a name that fills the line keeps it whole and the status goes under it. */}
        <span className="tq-chip-words">
          <Hyphened text={name} />
          {status === '' ? null : ' '}
          <span className="tq-chip-tail">
            <span className="tq-chip-status">{status.trimStart()}</span>
            <ChevronGlyph />
          </span>
        </span>
      </button>
    );
  }
  return (
    <button ref={ref} type="button" className="tq-chip tq-cite tq-small" style={CITE} onClick={open}>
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

/** The dock line stands on its bottom edge, so a line that needs two rows grows upward and the row under it stays put. */
const DOCK_LINE_FOOT: Style = { '--b': DOCK_LINE_AT.bottom };
const ROW: Style = { ...at(DOCK_ROW), '--gap': DOCK_GAP };

interface DockProps {
  readonly line: DockLine | null;
  readonly chip: ChipModel | null;
  /** The way out's label: Done, or Walk away on a sealed repeat. */
  readonly out: string;
  readonly send: Send;
}

/**
 * One line, then one row on every verdict and sealed screen (cook round 16): the chip in the
 * left half and the way out in the right, two equal halves of one Slate fill and one height.
 * The row stands on its top edge, so a chip of two lines grows it downward and the way out
 * grows with it. The way out is told apart by its Porcelain edge at full weight and its word
 * a size and a weight over the chip's; with no chip it keeps the right half.
 */
export function Dock({ line, chip, out, send }: DockProps) {
  return (
    <>
      {line === null ? null : (
        <p className="tq-dockline tq-body is-hush tq-dimmable" style={DOCK_LINE_FOOT}>
          {line.text}
        </p>
      )}
      <div className="tq-at tq-dock" style={ROW}>
        {chip === null ? null : <Chip chip={chip} send={send} foot />}
        <button type="button" className="tq-pill tq-body tq-foot is-primary" onClick={() => send({ type: 'leave' })}>
          {out}
        </button>
      </div>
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

export function DraftLine({ text }: { readonly text: string | null }) {
  if (text === null) return null;
  return (
    <p className="tq-at tq-small is-hush is-note is-snug tq-centre" style={DRAFT_AT}>
      {text}
    </p>
  );
}
