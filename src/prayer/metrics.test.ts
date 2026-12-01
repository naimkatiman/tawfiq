import { describe, expect, it, vi } from 'vitest';
import { silenceMetrics } from './metrics';

/** Shaped like the sender inside the pose runtime: it queues events and posts them when flushed. */
class Sender {
  readonly posted: string[] = [];
  private queue: string[] = ['event'];
  flush(done?: () => void): void {
    this.posted.push(...this.queue);
    this.queue = [];
    done?.();
  }
  close(): void {
    this.flush();
  }
}

/** Shaped like the task the runtime hands back: the sender sits two levels in, under names that mean nothing. */
function task(sender: object | null = new Sender()) {
  return {
    h: { j: { HEAPU8: new Uint8Array(8), run: () => undefined } },
    L: [] as unknown[],
    J: 0,
    Ba: 'graph',
    F: undefined,
    o: { i: new Map<number, number>(), h: { W: 0 }, m: sender, C: { B: [1, 2] } },
  };
}

describe('silenceMetrics', () => {
  it('finds the sender and stops it posting', () => {
    const sender = new Sender();
    expect(silenceMetrics(task(sender))).toBe(1);
    sender.flush();
    sender.close();
    expect(sender.posted).toEqual([]);
  });

  it('still tells a caller of flush that it is done, so nothing waits on it', () => {
    const sender = new Sender();
    silenceMetrics(task(sender));
    const done = vi.fn();
    sender.flush(done);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('stops a flush that a timer inside the runtime set up beforehand', () => {
    vi.useFakeTimers();
    try {
      const sender = new Sender();
      setInterval(() => sender.flush(), 60_000);
      silenceMetrics(task(sender));
      vi.advanceTimersByTime(180_000);
      expect(sender.posted).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reports nothing silenced when there is no sender', () => {
    expect(silenceMetrics(task(null))).toBe(0);
    expect(silenceMetrics({})).toBe(0);
  });

  it('leaves alone an object that only closes, or only flushes', () => {
    const closes = { close: vi.fn() };
    const flushes = { flush: vi.fn() };
    const original = flushes.flush;
    expect(silenceMetrics({ a: { closes, flushes } })).toBe(0);
    expect(flushes.flush).toBe(original);
  });

  it('does not take the task itself, or its first level, for the sender', () => {
    const first = new Sender();
    const outer = { flush: vi.fn(), close: vi.fn(), o: first };
    const original = outer.flush;
    expect(silenceMetrics(outer)).toBe(0);
    expect(outer.flush).toBe(original);
    first.flush();
    expect(first.posted).toEqual(['event']);
  });

  it('silences every sender it finds', () => {
    const one = new Sender();
    const two = new Sender();
    expect(silenceMetrics({ o: { m: one }, p: { m: two } })).toBe(2);
    one.flush();
    two.flush();
    expect([...one.posted, ...two.posted]).toEqual([]);
  });

  it('does not walk into arrays or byte buffers', () => {
    const inArray = new Sender();
    expect(silenceMetrics({ list: [{ m: inArray }], o: { list: [inArray], bytes: new Uint8Array(4) } })).toBe(0);
  });

  it('reports a sender it cannot change as not silenced', () => {
    const frozen = Object.freeze(new Sender());
    expect(silenceMetrics({ o: { m: frozen } })).toBe(0);
  });
});
