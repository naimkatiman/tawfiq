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
 * The citation chip: one small tappable line, as wide as the way out beside it. A citation too
 * long for its half at the Small size breaks onto a second row inside its own 44 px (cook
 * rounds 10 and 12), so it is never set smaller to fit and the way out never moves. The status
 * after the dot is never cut, because that is where the word draft is. Room and words both
 * scale with the frame unit, so one measure after the fonts arrive holds at every width.
 *
 * Two rows break one of two ways. `whole`: the source name keeps the first row to itself and
 * the status takes the second, so a reference ("Phone compass") is never split. `balanced`: a
 * name too long for one row breaks between its words, and the status stays with its last.
 */
interface ChipProps {
  readonly chip: ChipModel;
  readonly send: Send;
  /** The chip's width, in frame pixels: the half of the row the pill beside it leaves. */
  readonly room: number;
  /** Laid out by its container (the foot of a slab) and not at the dock's own coordinates. */
  readonly flow?: boolean;
}

type TwoRows = 'whole' | 'balanced';

export function Chip({ chip, send, room, flow = false }: ChipProps) {
  const cut = chip.text.lastIndexOf(CHIP_JOIN);
  const name = cut === -1 ? chip.text : chip.text.slice(0, cut);
  const status = cut === -1 ? '' : chip.text.slice(cut);
  // Which citation needed two rows, and how they break. A new citation is measured afresh.
  const [twoFor, setTwoFor] = useState<{ readonly text: string; readonly two: TwoRows } | null>(null);
  const two = twoFor?.text === chip.text ? twoFor.two : null;
  // Drawn at the Done pill's 44 px, on its row (`CHIP`): one footer pill, one height, one baseline.
  const style: Style = { '--t': CHIP.top, '--h': height(CHIP), '--l': CHIP.left, '--max': room };
  const ref = useFitChip<HTMLButtonElement>(chip.text, room, two === null ? (nameFits) => setTwoFor({ text: chip.text, two: nameFits ? 'whole' : 'balanced' }) : undefined);
  // The citation is the way to the sources, not the way out: its words are Mist, so the way out leads the row.
  return (
    <button ref={ref} type="button" className={cx('tq-chip tq-cite tq-small is-mist', !flow && 'tq-at', two !== null && 'is-two')} style={style} onClick={() => send({ type: 'openSource', focus: chip.opens })}>
      {two !== null ? (
        <span className={cx('tq-chip-words', two === 'whole' && 'is-whole')}>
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

/** One line, then one row: the chip in the left half and the way out in the right, one width, on one baseline on every verdict and sealed screen. */
export function Dock({ line, chip, pill, send }: DockProps) {
  return (
    <>
      {line === null ? null : (
        <p className="tq-dockline tq-body is-mist tq-dimmable" style={DOCK_LINE_FOOT}>
          {line.text}
        </p>
      )}
      {chip === null ? null : <Chip chip={chip} send={send} room={DOCK.chipRoom(pill.box)} />}
      <Pill label={pill.label} style={at(pill.box)} primary onPress={() => send({ type: 'leave' })} />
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
