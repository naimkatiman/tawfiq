/**
 * The lead of the top bar (src/screens/parts/TopBar.tsx): the wordmark of Home and the close
 * control of every other screen stand in one corner, and this is how the one gives way to the other.
 */
import { describe, expect, it } from 'vitest';
import { MOTION } from './motion';
import { LEAD_OUT_MS, drawLead, type HeldLead, type Lead } from './parts/TopBar';
import { LAP_MS } from './swap';

const WORDMARK: Lead = { kind: 'wordmark' };
const CLOSE: Lead = { kind: 'close', label: 'Close' };
const TUTUP: Lead = { kind: 'close', label: 'Tutup' };

const opened: HeldLead = { lead: WORDMARK, next: false };

describe('the lead of the top bar', () => {
  it('stands from the first frame on the screen the page opens with', () => {
    expect(drawLead(opened, WORDMARK, 'words')).toEqual({ lead: WORDMARK, next: false, going: false });
  });

  it('leaves as words do when the other kind is asked for: the old one is still drawn, marked as going', () => {
    expect(drawLead(opened, CLOSE, 'words')).toEqual({ lead: WORDMARK, next: false, going: true });
    expect(drawLead({ lead: CLOSE, next: true }, WORDMARK, 'words')).toEqual({ lead: CLOSE, next: false, going: true });
  });

  it('is kept the 80 ms of text out less the lap, as every arriving word starts a lap early', () => {
    expect(LEAD_OUT_MS).toBe(MOTION.textOutMs - LAP_MS);
  });

  it('stops leaving if the screen comes back to the kind that is drawn', () => {
    const held: HeldLead = { lead: WORDMARK, next: false };
    expect(drawLead(held, CLOSE, 'words').going).toBe(true);
    expect(drawLead(held, WORDMARK, 'words').going).toBe(false);
  });

  it('is the same control under another name when the language changes: nothing leaves and nothing comes in again', () => {
    expect(drawLead({ lead: CLOSE, next: true }, TUTUP, 'words')).toEqual({ lead: TUTUP, next: true, going: false });
    expect(drawLead({ lead: CLOSE, next: false }, TUTUP, 'dissolve')).toEqual({ lead: TUTUP, next: false, going: false });
  });

  it('under reduced motion is the new one at once, marked to come in by the one dissolve: nothing leaves first', () => {
    // The old lead out over 80 ms and the new one in over 150 would end past the 150 ms every other piece keeps to.
    expect(drawLead(opened, CLOSE, 'dissolve')).toEqual({ lead: CLOSE, next: true, going: false });
    expect(drawLead({ lead: CLOSE, next: false }, WORDMARK, 'dissolve')).toEqual({ lead: WORDMARK, next: true, going: false });
  });

  it('inside the dissolve of a sealed repeat is the new one at once, with no motion of its own (L13)', () => {
    expect(drawLead(opened, CLOSE, 'cut')).toEqual({ lead: CLOSE, next: false, going: false });
    expect(drawLead({ lead: CLOSE, next: true }, WORDMARK, 'cut')).toEqual({ lead: WORDMARK, next: false, going: false });
  });
});
