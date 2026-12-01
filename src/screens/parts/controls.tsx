/**
 * The pressable pieces more than one layout uses: the pill, the citation chip, and the dock
 * of a verdict, a sealed repeat and a handover, which is the same three things each time.
 */
import type { AppEvent, Chip as ChipModel, DockLine } from '../../contract';
import { DOCK_LINE, VERDICT, type Box } from '../../contract/stage';
import { at, reach, type Style } from '../place';
import { DOCK } from '../targets';
import { ChevronGlyph } from './glyphs';
import { useFitChip } from './hooks';
import { cx } from './text';

export type Send = (event: AppEvent) => void;

interface PillProps {
  readonly label: string;
  readonly style: Style;
  readonly onPress: () => void;
  /** A pill whose width follows its words, from the left slot of the dock. */
  readonly hug?: boolean;
  readonly submit?: boolean;
}

export function Pill({ label, style, onPress, hug = false, submit = false }: PillProps) {
  return (
    <button type={submit ? 'submit' : 'button'} className={cx('tq-at tq-pill tq-small', hug && 'tq-hug')} style={style} onClick={onPress}>
      {label}
    </button>
  );
}

/** The middle dot of `short · status` (L12). The chip is split there so the status never gives way to a long name. */
const CHIP_JOIN = ' · ';

/**
 * The citation chip: one small tappable line. A long one is set smaller first, and only past
 * that does the source name end in an ellipsis. The status after the dot is never cut,
 * because that is where the word draft is. Room and words both scale with the frame unit, so
 * one measure after the fonts arrive holds at every width.
 */
interface ChipProps {
  readonly chip: ChipModel;
  readonly send: Send;
  /** The widest the chip may grow, in frame pixels: up to the pill beside it. */
  readonly room: number;
  /** Laid out by its container (the foot of a slab) and not at the dock's own coordinates. */
  readonly flow?: boolean;
}

export function Chip({ chip, send, room, flow = false }: ChipProps) {
  const cut = chip.text.lastIndexOf(CHIP_JOIN);
  const name = cut === -1 ? chip.text : chip.text.slice(0, cut);
  const status = cut === -1 ? '' : chip.text.slice(cut);
  const style: Style = { ...at(VERDICT.chip), ...reach(VERDICT.chip.hitHeight, VERDICT.chip), '--l': VERDICT.chip.left, '--max': room };
  const ref = useFitChip<HTMLButtonElement>(chip.text);
  return (
    <button ref={ref} type="button" className={cx('tq-chip tq-small', !flow && 'tq-at')} style={style} onClick={() => send({ type: 'openSource', focus: chip.opens })}>
      <span className="tq-chip-name">{name}</span>
      <span className="tq-chip-status">{status}</span>
      <ChevronGlyph />
    </button>
  );
}

/** The dock line stands on its bottom edge, so a line that needs two rows grows upward and the row under it stays put. */
const DOCK_LINE_FOOT: Style = { '--b': DOCK_LINE.bottom };

interface DockProps {
  readonly line: DockLine | null;
  readonly chip: ChipModel | null;
  readonly pill: { readonly label: string; readonly box: Box };
  readonly send: Send;
}

/** One line, then one row: the chip in the left slot and the way out in the right. */
export function Dock({ line, chip, pill, send }: DockProps) {
  return (
    <>
      {line === null ? null : (
        <p className="tq-dockline tq-body is-mist tq-dimmable" style={DOCK_LINE_FOOT}>
          {line.text}
        </p>
      )}
      {chip === null ? null : <Chip chip={chip} send={send} room={DOCK.chipRoom(pill.box)} />}
      <Pill label={pill.label} style={at(pill.box)} onPress={() => send({ type: 'leave' })} />
    </>
  );
}

export function DraftLine({ text, style }: { readonly text: string | null; readonly style: Style }) {
  if (text === null) return null;
  return (
    <p className="tq-at tq-small is-mist tq-centre" style={style}>
      {text}
    </p>
  );
}
