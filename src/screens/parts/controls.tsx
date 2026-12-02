/**
 * The pressable pieces more than one layout uses: the pill, the citation chip, and the dock
 * of a verdict, a sealed repeat and a handover, which is the same three things each time.
 */
import { useState } from 'react';
import type { AppEvent, Chip as ChipModel, DockLine } from '../../contract';
import { height, type Box } from '../../contract/stage';
import { at, type Style } from '../place';
import { CHIP, DOCK, DOCK_LINE_AT } from '../targets';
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
  /** Called when the words at the Small size do not fit `room` on one row, so the dock can let the chip take two. */
  readonly cramped?: () => void;
  /** Two rows inside the same 44 px: the source name may break between its words, the status stays whole. */
  readonly two?: boolean;
}

export function Chip({ chip, send, room, flow = false, cramped, two = false }: ChipProps) {
  const cut = chip.text.lastIndexOf(CHIP_JOIN);
  const name = cut === -1 ? chip.text : chip.text.slice(0, cut);
  const status = cut === -1 ? '' : chip.text.slice(cut);
  // Drawn at the Done pill's 44 px, on its row (`CHIP`): one footer pill, one height, one baseline.
  const style: Style = { '--t': CHIP.top, '--h': height(CHIP), '--l': CHIP.left, '--max': room };
  const ref = useFitChip<HTMLButtonElement>(chip.text, room, cramped);
  // The citation is the way to the sources, not the way out: its words are Mist, so the way out leads the row.
  return (
    <button ref={ref} type="button" className={cx('tq-chip tq-small is-mist', !flow && 'tq-at', two && 'is-two')} style={style} onClick={() => send({ type: 'openSource', focus: chip.opens })}>
      {two ? (
        <span className="tq-chip-words">
          <Hyphened text={name} />
          <span className="tq-chip-status">{status}</span>
        </span>
      ) : (
        <>
          <span className="tq-chip-name">
            <Hyphened text={name} />
          </span>
          <span className="tq-chip-status">{status}</span>
        </>
      )}
      <ChevronGlyph />
    </button>
  );
}

/** The dock line stands on its bottom edge, so a line that needs two rows grows upward and the row under it stays put. */
const DOCK_LINE_FOOT: Style = { '--b': DOCK_LINE_AT.bottom };

interface DockProps {
  readonly line: DockLine | null;
  readonly chip: ChipModel | null;
  readonly pill: { readonly label: string; readonly box: Box };
  readonly send: Send;
}

/**
 * One line, then one row: the chip in the left slot and the way out in the right, on one
 * baseline on every verdict and sealed screen. A chip too long for its slot at the Small size
 * breaks onto a second row inside its own 44 px, so the citation is never set smaller to fit
 * and the way out never moves (cook round 10).
 */
export function Dock({ line, chip, pill, send }: DockProps) {
  // Which chip needed two rows. A new chip is measured afresh.
  const [twoFor, setTwoFor] = useState<string | null>(null);
  const two = chip !== null && twoFor === chip.text;
  return (
    <>
      {line === null ? null : (
        <p className="tq-dockline tq-body is-mist tq-dimmable" style={DOCK_LINE_FOOT}>
          {line.text}
        </p>
      )}
      {chip === null ? null : <Chip chip={chip} send={send} room={DOCK.chipRoom(pill.box)} two={two} cramped={two ? undefined : () => setTwoFor(chip.text)} />}
      <Pill label={pill.label} style={at(pill.box)} primary onPress={() => send({ type: 'leave' })} />
    </>
  );
}

/** `snug`: a box only as tall as the words, its line set to that height (frame Q). */
export function DraftLine({ text, style, snug = false }: { readonly text: string | null; readonly style: Style; readonly snug?: boolean }) {
  if (text === null) return null;
  return (
    <p className={cx('tq-at tq-small is-mist tq-centre', snug && 'is-snug')} style={style}>
      {text}
    </p>
  );
}
