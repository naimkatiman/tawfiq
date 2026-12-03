/**
 * The pressable pieces more than one layout uses: the pill, the citation chip, and the dock
 * of a verdict, a sealed repeat and a handover, which is the same three things each time.
 */
import type { AppEvent, Chip as ChipModel, DockLine } from '../../contract';
import { height } from '../../contract/stage';
import { at, type Style } from '../place';
import { DOCK_GAP, DOCK_HALF, DOCK_LINE_AT, DOCK_ROW } from '../targets';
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

/** Every footer pill is 44 px high, and a chip is never narrower than half its row (`DOCK_ROW`, `DOCK_HALF`). */
const FOOT_PILL: Style = { '--h': height(DOCK_ROW) };
const CITE: Style = { ...FOOT_PILL, '--half': DOCK_HALF };

/**
 * The citation chip: one small tappable line, on one row at the Small size, as wide as its
 * words and never narrower than half its row (cook round 13). It is laid out by its row, the
 * dock or the foot of a slab, and the way out beside it takes what it leaves. The status after
 * the dot is never cut, because that is where the word draft is.
 */
export function Chip({ chip, send }: { readonly chip: ChipModel; readonly send: Send }) {
  const cut = chip.text.lastIndexOf(CHIP_JOIN);
  const name = cut === -1 ? chip.text : chip.text.slice(0, cut);
  const status = cut === -1 ? '' : chip.text.slice(cut);
  const ref = useFitChip<HTMLButtonElement>(chip.text);
  // The citation is the way to the sources, not the way out: its words and edge are a step under the way out's, so the way out leads the row (`.tq-cite`).
  return (
    <button ref={ref} type="button" className="tq-chip tq-cite tq-small" style={CITE} onClick={() => send({ type: 'openSource', focus: chip.opens })}>
      <span className="tq-chip-name">
        <Hyphened text={name} />
      </span>
      <span className="tq-chip-status">{status}</span>
      <ChevronGlyph />
    </button>
  );
}

/** The way out of a verdict, a sealed repeat or a handover: the primary pill of its row, which takes what the chip leaves. */
export function WayOut({ label, alone, onPress }: { readonly label: string; readonly alone: boolean; readonly onPress: () => void }) {
  return (
    <button type="button" className={cx('tq-pill tq-small tq-way-out is-primary', alone && 'is-alone')} style={FOOT_PILL} onClick={onPress}>
      {label}
    </button>
  );
}

/** The dock line stands on its bottom edge, so a line that needs two rows grows upward and the row under it stays put. */
const DOCK_LINE_FOOT: Style = { '--b': DOCK_LINE_AT.bottom };
const ROW: Style = { ...at(DOCK_ROW), '--gap': DOCK_GAP, '--half': DOCK_HALF };

interface DockProps {
  readonly line: DockLine | null;
  readonly chip: ChipModel | null;
  /** The way out's label: Done, or Walk away on a sealed repeat. */
  readonly out: string;
  readonly send: Send;
}

/** One line, then one row: the chip on the left and the way out on the right, one height, on one baseline on every verdict and sealed screen. */
export function Dock({ line, chip, out, send }: DockProps) {
  return (
    <>
      {line === null ? null : (
        <p className="tq-dockline tq-body is-hush tq-dimmable" style={DOCK_LINE_FOOT}>
          {line.text}
        </p>
      )}
      <div className="tq-at tq-dock" style={ROW}>
        {chip === null ? null : <Chip chip={chip} send={send} />}
        <WayOut label={out} alone={chip === null} onPress={() => send({ type: 'leave' })} />
      </div>
    </>
  );
}

export function DraftLine({ text, style }: { readonly text: string | null; readonly style: Style }) {
  if (text === null) return null;
  return (
    <p className="tq-at tq-small is-mist is-note tq-centre" style={style}>
      {text}
    </p>
  );
}
