/**
 * Back (src/app/back.ts), driven on the real machine with a history that behaves as Chrome's
 * does: `pushState` cuts the forward entries, and `back()` is answered later with a `popstate`
 * that lands where the history stood when `back()` was called. An entry pushed between the call
 * and its answer is lost: measured in Chrome, `history.back(); history.pushState(b, '')` ends one
 * entry back with `b` gone.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SETTLED_EVENTS, type AppEvent, type AppState } from '../contract';
import { BACK_ENTRY, backEvent, backListeners, createBack, isBackEntry, type Back } from './back';
import { OPEN_PRAYER, prayerDone, stop } from './machine.testkit';
import { GTIN, rig, type Rig } from './testkit';

type At = AppState['phase']['at'];

/** The page as it was opened: the one entry the app did not write. */
const OPENED = null;

interface Browser {
  readonly back: Back;
  /** Every entry of the history, the page's own first. */
  readonly entries: unknown[];
  /** Which entry the page stands on. */
  index(): number;
  /** Every event the back rule sent to the app. */
  readonly sent: AppEvent[];
  /** A person steps back or forward. The browser answers at once here: the tests of its lateness use `late`. */
  step(by: -1 | 1): void;
  /** Delivers the `popstate` of the `history.back()` the app has asked for. */
  late(): void;
}

/** A `history.back()` the browser has not answered yet: the history as it stood at the call, and the entry one step back in it. */
interface Asked {
  readonly entries: readonly unknown[];
  readonly target: number;
}

function browser(r: Rig, standing = false): Browser {
  const entries: unknown[] = standing ? [OPENED, BACK_ENTRY] : [OPENED];
  let at = entries.length - 1;
  const asked: Asked[] = [];
  const sent: AppEvent[] = [];
  const land = (by: number): void => {
    at += by;
    back.popped(isBackEntry(entries[at]));
  };
  const back = createBack({
    at: () => r.state().phase.at,
    send: (event) => {
      sent.push(event);
      r.send(event);
      // What `LiveApp` does after every change of phase.
      back.moved();
    },
    readWitness: () => 'none',
    push: () => {
      entries.splice(at + 1, entries.length, BACK_ENTRY);
      at += 1;
    },
    drop: () => {
      asked.push({ entries: [...entries], target: at - 1 });
    },
    standing,
  });
  return {
    back,
    entries,
    index: () => at,
    sent,
    step: (by) => land(by),
    late: () => {
      for (const { entries: then, target } of asked.splice(0)) {
        entries.splice(0, entries.length, ...then);
        land(target - at);
      }
    },
  };
}

/** Sends app events as a press on the screen would, and tells the back rule the phase may have changed. */
function press(r: Rig, b: Browser, ...events: readonly AppEvent[]): void {
  r.send(...events);
  b.back.moved();
}

/** Every phase, checked by the compiler: a phase added to the app has to be named here. */
const PHASES: Readonly<Record<At, true>> = {
  home: true,
  consent: true,
  waiting: true,
  denied: true,
  foodLook: true,
  foodType: true,
  foodLookup: true,
  prayerStart: true,
  prayerLoading: true,
  prayerFraming: true,
  prayerWatch: true,
  qiblaFind: true,
  question: true,
  verdict: true,
  sealed: true,
  handover: true,
  source: true,
  companion: true,
};
const ALL_PHASES = Object.keys(PHASES) as readonly At[];

describe('backEvent', () => {
  it('is the event of the control drawn on the screen: close the source view, end a filmed prayer, leave everything else', () => {
    expect(backEvent('source', () => 'none')).toEqual({ type: 'closeSource' });
    expect(backEvent('prayerWatch', () => 'confirmed')).toEqual({ type: 'endSession', witness: 'confirmed' });
    expect(backEvent('question', () => 'none')).toEqual({ type: 'leave' });
    expect(backEvent('foodLook', () => 'none')).toEqual({ type: 'leave' });
  });

  it('is nothing at Home, where going back leaves the app', () => {
    expect(backEvent('home', () => 'none')).toBeNull();
  });

  it('sends a verdict and a sealed screen only an event they accept (L14)', () => {
    const settled: readonly string[] = SETTLED_EVENTS;
    for (const at of ['verdict', 'sealed'] as const) expect(settled).toContain(backEvent(at, () => 'none')?.type);
  });

  it('adds no event of its own on any phase', () => {
    const known = ['leave', 'closeSource', 'endSession'];
    for (const at of ALL_PHASES) {
      const event = backEvent(at, () => 'none');
      if (at === 'home') expect(event).toBeNull();
      else expect(known).toContain(event?.type);
    }
  });
});

describe('the one history entry', () => {
  it('is written when the app leaves Home and carries no address', () => {
    const r = rig();
    const b = browser(r);
    b.back.moved();
    expect(b.entries).toEqual([OPENED]);
    press(r, b, OPEN_PRAYER);
    expect(r.state().phase.at).toBe('question');
    expect(b.entries).toEqual([OPENED, BACK_ENTRY]);
    // The entry is a mark and nothing else: no screen, no answer, no address to come back to.
    expect(BACK_ENTRY).toEqual({ tawfiq: 'away' });
  });

  it('stays one entry however many screens a check passes through', () => {
    const r = rig();
    const b = browser(r);
    b.back.moved();
    press(r, b, OPEN_PRAYER);
    press(r, b, { type: 'answer', questionId: 'prayer.q.finished', answer: 'solid' });
    press(r, b, { type: 'answer', questionId: 'prayer.q.sure', answer: 'hollow' });
    expect(r.state().phase.at).toBe('verdict');
    press(r, b, { type: 'openSource', focus: 'top' });
    expect(r.state().phase.at).toBe('source');
    expect(b.entries).toEqual([OPENED, BACK_ENTRY]);
  });

  it('is taken off again when the app comes Home by its own control', () => {
    const r = rig();
    const b = browser(r);
    press(r, b, OPEN_PRAYER);
    press(r, b, { type: 'leave' });
    expect(r.state().phase.at).toBe('home');
    b.late();
    expect(b.index()).toBe(0);
    // The browser's answer to that is not a press of back: nothing is sent.
    expect(b.sent).toEqual([]);
  });
});

describe('going back', () => {
  it('leaves a question for Home', () => {
    const r = rig();
    const b = browser(r);
    press(r, b, OPEN_PRAYER);
    b.step(-1);
    expect(b.sent).toEqual([{ type: 'leave' }]);
    expect(r.state().phase.at).toBe('home');
    expect(b.index()).toBe(0);
  });

  it('closes the source view onto the verdict under it, and the next step back leaves the verdict', () => {
    const r = rig();
    const b = browser(r);
    b.back.moved();
    prayerDone(r);
    press(r, b, { type: 'openSource', focus: 'top' });
    b.step(-1);
    expect(b.sent).toEqual([{ type: 'closeSource' }]);
    expect(r.state().phase.at).toBe('verdict');
    // Still away from Home, so the entry is back and the next step is the app's again.
    expect(b.index()).toBe(1);
    b.step(-1);
    expect(b.sent).toEqual([{ type: 'closeSource' }, { type: 'leave' }]);
    expect(r.state().phase.at).not.toBe('verdict');
  });

  it('sends a verdict nothing but leave, and never an event the verdict refuses (L14)', () => {
    const r = rig();
    const b = browser(r);
    b.back.moved();
    stop(r, GTIN);
    b.back.moved();
    expect(r.state().phase.at).toBe('verdict');
    b.step(-1);
    b.late();
    const settled: readonly string[] = SETTLED_EVENTS;
    expect(b.sent.length).toBeGreaterThan(0);
    for (const event of b.sent) expect(settled).toContain(event.type);
  });

  it('never comes back into a verdict: forward after leaving one lands Home and stays Home', () => {
    const r = rig();
    const b = browser(r);
    b.back.moved();
    prayerDone(r);
    b.back.moved();
    b.step(-1);
    b.late();
    const home = r.state().phase.at;
    expect(['home', 'handover']).toContain(home);
    if (home === 'handover') {
      b.step(-1);
      b.late();
    }
    expect(r.state().phase.at).toBe('home');
    const sentBefore = b.sent.length;
    // The forward entry is still there. It means "away" and nothing more.
    b.step(1);
    expect(r.state().phase.at).toBe('home');
    expect(b.sent.length).toBe(sentBefore);
    // The app, being Home, drops it again.
    b.late();
    expect(b.index()).toBe(0);
    expect(r.state().phase.at).toBe('home');
  });

  it('does not mistake its own tidying for a step back when a check opens before the browser answers', () => {
    const r = rig();
    const b = browser(r);
    press(r, b, OPEN_PRAYER);
    press(r, b, { type: 'leave' });
    // Home asked the browser to drop the entry. Before it answers, the next check opens.
    press(r, b, OPEN_PRAYER);
    expect(b.entries).toEqual([OPENED, BACK_ENTRY, BACK_ENTRY]);
    b.late();
    // The answer lands on the page's own entry, off the app's, exactly as a person's step back would. It is not one.
    expect(r.state().phase.at).toBe('question');
    expect(b.sent).toEqual([]);
    // The entry written for the new check went with the answer, so it is written again.
    expect(b.entries).toEqual([OPENED, BACK_ENTRY]);
    expect(b.index()).toBe(1);
    // And the way back still works from there.
    b.step(-1);
    expect(r.state().phase.at).toBe('home');
  });

  it('drops an entry left over from a reload in the middle of a check', () => {
    const r = rig();
    const b = browser(r, true);
    expect(b.index()).toBe(1);
    b.back.moved();
    b.late();
    expect(b.index()).toBe(0);
    expect(b.sent).toEqual([]);
  });
});

describe('Escape', () => {
  it('presses the same way back, and the entry is tidied as for any return Home', () => {
    const r = rig();
    const b = browser(r);
    press(r, b, OPEN_PRAYER);
    b.back.escaped();
    expect(b.sent).toEqual([{ type: 'leave' }]);
    expect(r.state().phase.at).toBe('home');
    b.late();
    expect(b.index()).toBe(0);
  });

  it('does nothing at Home', () => {
    const r = rig();
    const b = browser(r);
    b.back.moved();
    b.back.escaped();
    expect(b.sent).toEqual([]);
    expect(b.entries).toEqual([OPENED]);
  });
});

describe('the listeners of the page', () => {
  interface Heard {
    readonly popped: boolean[];
    escapes: number;
  }

  function listen(): { readonly heard: Heard; readonly on: ReturnType<typeof backListeners> } {
    const heard: Heard = { popped: [], escapes: 0 };
    const back: Back = { moved: () => undefined, popped: (onEntry) => void heard.popped.push(onEntry), escaped: () => void (heard.escapes += 1) };
    return { heard, on: backListeners(back) };
  }

  it('tell the rule of every step of the history, and whether it landed on the entry of the app or off it', () => {
    const { heard, on } = listen();
    on.popstate({ state: null });
    on.popstate({ state: { ...BACK_ENTRY } });
    on.popstate({ state: { other: 'page' } });
    expect(heard.popped).toEqual([false, true, false]);
    expect(heard.escapes).toBe(0);
  });

  it('press the way back for Escape, once for a key held down, and for no other key', () => {
    const { heard, on } = listen();
    on.keydown({ key: 'Escape', repeat: false });
    on.keydown({ key: 'Escape', repeat: true });
    on.keydown({ key: 'Enter', repeat: false });
    on.keydown({ key: 'Backspace', repeat: false });
    expect(heard.escapes).toBe(1);
    expect(heard.popped).toEqual([]);
  });
});

describe('the binding to the browser (LiveApp)', () => {
  const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'LiveApp.tsx'), 'utf8');

  it('writes its entry with no address, so nothing of a check reaches the query string (L19)', () => {
    const writes = [...source.matchAll(/history\.(pushState|replaceState)\(([^)]*)\)/g)].map((match) => match[2]);
    expect(writes).toEqual(["BACK_ENTRY, ''"]);
  });

  it('binds both listeners to the window, tells the rule of every change of phase, and asks nothing else of the history', () => {
    expect(source).toMatch(/const \{ popstate, keydown \} = backListeners\(back\);/);
    expect(source).toMatch(/window\.addEventListener\('popstate', popstate\)/);
    expect(source).toMatch(/window\.addEventListener\('keydown', keydown\)/);
    expect(source).toMatch(/useEffect\(\(\) => \{\s*back\.moved\(\);\s*\}, \[back, phase\]\);/);
    expect(source).not.toMatch(/history\.(go|forward)\(/);
  });
});
