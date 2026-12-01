import { describe, expect, it } from 'vitest';
import {
  createPerfRecorder,
  deviceLabel,
  installPerf,
  parsePerf,
  percentile,
  perfLineText,
  perfLines,
  type PerfHost,
  type PerfRecorder,
} from './perf';

/** Feeds a recorder frames whose gaps are exactly `gaps`, starting at 1000 ms. */
function feed(recorder: PerfRecorder, gaps: readonly number[], start = 1000): number {
  let at = start;
  recorder.frame(at);
  for (const gap of gaps) {
    at += gap;
    recorder.frame(at);
  }
  return at;
}

describe('percentile', () => {
  it('is nearest rank: the smallest value with at least p of the values at or below it', () => {
    const hundred = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(hundred, 0.95)).toBe(95);
    expect(percentile(hundred, 1)).toBe(100);
    expect(percentile(hundred, 0.01)).toBe(1);
    // 20 values, 19 of them 10 and one 100: 19 of 20 is exactly 95 percent, so the 19th value is the answer.
    expect(percentile([...Array.from({ length: 19 }, () => 10), 100], 0.95)).toBe(10);
    // 21 values: 95 percent of 21 is 19.95, so it needs the 20th.
    expect(percentile([...Array.from({ length: 19 }, () => 10), 50, 100], 0.95)).toBe(50);
  });

  it('does not depend on the order of its input and leaves it alone', () => {
    const values = [9, 1, 5, 3, 7];
    expect(percentile(values, 0.5)).toBe(5);
    expect(values).toEqual([9, 1, 5, 3, 7]);
  });

  it('is 0 for no values and rejects a p outside (0, 1]', () => {
    expect(percentile([], 0.95)).toBe(0);
    for (const p of [0, -0.1, 1.1, Number.NaN]) expect(() => percentile([1, 2], p)).toThrow(RangeError);
  });
});

describe('createPerfRecorder frames', () => {
  it('measures the gap between consecutive frames, so n frames give n - 1 times', () => {
    const recorder = createPerfRecorder({ state: 'food-proceed', device: 'android' });
    feed(recorder, [16, 17, 15, 40]);
    const { headline } = recorder.report();
    expect(headline.frames).toBe(4);
    expect(headline.max).toBe(40);
    expect(headline.p95).toBe(40);
  });

  it('reports nothing measured before two frames', () => {
    const recorder = createPerfRecorder({ state: 'home', device: 'desktop' });
    expect(recorder.report().headline).toEqual({ frames: 0, p95: 0, max: 0 });
    recorder.frame(10);
    expect(recorder.report().headline.frames).toBe(0);
    expect(recorder.report().withinBudget).toBe(false);
  });

  it('keeps the first run apart from runs 2 onward, and judges the steady runs', () => {
    const recorder = createPerfRecorder({ state: 'food-proceed', device: 'iphone' });
    feed(recorder, [60, 20]); // the first run pays for the compile: over budget
    recorder.beginRun();
    feed(recorder, [16, 16, 16], 5000);
    recorder.beginRun();
    feed(recorder, [15, 15], 9000);
    const report = recorder.report();
    expect(report.first).toEqual({ frames: 2, p95: 60, max: 60 });
    expect(report.steady).toEqual({ frames: 5, p95: 16, max: 16 });
    expect(report.headline).toBe(report.steady);
    expect(report.withinBudget).toBe(true);
  });

  it('never counts the gap between two runs as a frame', () => {
    const recorder = createPerfRecorder({ state: 's', device: 'd' });
    feed(recorder, [16]);
    recorder.beginRun();
    feed(recorder, [16], 90_000);
    expect(recorder.report().steady).toEqual({ frames: 1, p95: 16, max: 16 });
  });

  it('judges the first run when there is no other', () => {
    const recorder = createPerfRecorder({ state: 's', device: 'd' });
    feed(recorder, [16, 16]);
    const report = recorder.report();
    expect(report.steady).toBeNull();
    expect(report.headline.frames).toBe(2);
    expect(report.withinBudget).toBe(true);
  });

  it('applies the G14 budgets: p95 at most 16.7 and max at most 33', () => {
    const within = (gaps: readonly number[]): boolean => {
      const recorder = createPerfRecorder({ state: 's', device: 'd' });
      feed(recorder, gaps);
      return recorder.report().withinBudget;
    };
    // Floats: 16.7 added to a timestamp and taken off again is not exactly 16.7, so test either side of it.
    expect(within([16.6, 16.6])).toBe(true);
    expect(within([16.8, 16.8])).toBe(false);
    // 19 good frames and one at 33: p95 is the 19th (16), the max is 33 and passes.
    expect(within([...Array.from({ length: 19 }, () => 16), 33])).toBe(true);
    expect(within([...Array.from({ length: 19 }, () => 16), 33.1])).toBe(false);
  });

  it('ignores a clock that stands still, runs backward or is not a number', () => {
    const recorder = createPerfRecorder({ state: 's', device: 'd' });
    for (const at of [100, 100, 90, Number.NaN, -5, Number.POSITIVE_INFINITY, 116]) recorder.frame(at);
    // 100 -> 100 skipped, 90 resets the base, 116 - 90 = 26.
    expect(recorder.report().headline).toEqual({ frames: 1, p95: 26, max: 26 });
  });

  it('keeps no more than a bounded number of times', () => {
    const recorder = createPerfRecorder({ state: 's', device: 'd' });
    feed(recorder, Array.from({ length: 30_000 }, () => 16));
    expect(recorder.report().headline.frames).toBeLessThan(30_000);
    expect(recorder.report().headline.frames).toBeGreaterThan(1000);
  });
});

describe('createPerfRecorder other measurements', () => {
  it('keeps the startup marks, and a bad one is dropped', () => {
    const recorder = createPerfRecorder({ state: 's', device: 'd' });
    recorder.startup('geometry', 12.5);
    recorder.startup('env', Number.NaN);
    recorder.startup('compile', 80);
    expect(recorder.report().startup).toEqual({ geometry: 12.5, compile: 80 });
  });

  it('reports the p95 of decode and inference time, null with no samples', () => {
    const recorder = createPerfRecorder({ state: 's', device: 'd' });
    expect(recorder.report()).toMatchObject({ decodeP95: null, inferP95: null });
    for (let ms = 1; ms <= 100; ms += 1) recorder.sample('decode_ms', ms);
    recorder.sample('infer_ms', 30);
    recorder.sample('infer_ms', -1);
    expect(recorder.report()).toMatchObject({ decodeP95: 95, inferP95: 30 });
  });

  it('times open to question, and only with both marks in order', () => {
    const recorder = createPerfRecorder({ state: 's', device: 'd' });
    recorder.questionShown(500);
    expect(recorder.report().openToQuestionMs).toBeNull();
    recorder.opened(1000);
    recorder.questionShown(900);
    expect(recorder.report().openToQuestionMs).toBeNull();
    recorder.questionShown(1840);
    expect(recorder.report().openToQuestionMs).toBe(840);
    recorder.opened(5000);
    expect(recorder.report().openToQuestionMs).toBeNull();
  });

  it('carries the program counts, tone mapping and detector path', () => {
    const recorder = createPerfRecorder({ state: 's', device: 'd' });
    recorder.programs(4, 4);
    recorder.toneMapping('Neutral');
    recorder.detector('ponyfill');
    expect(recorder.report()).toMatchObject({
      programs: { before: 4, after: 4 },
      toneMapping: 'Neutral',
      detector: 'ponyfill',
    });
  });

  it('hands out a report that later measurements do not change', () => {
    const recorder = createPerfRecorder({ state: 's', device: 'd' });
    recorder.startup('geometry', 10);
    const before = recorder.report();
    recorder.startup('geometry', 99);
    recorder.programs(1, 2);
    expect(before.startup).toEqual({ geometry: 10 });
    expect(before.programs).toBeNull();
  });
});

describe('perfLines', () => {
  it('starts with the exact marker G14 reads', () => {
    const recorder = createPerfRecorder({ state: 'food-proceed', device: 'android' });
    feed(recorder, [12, 14, 13]);
    expect(perfLines(recorder.report())[0]).toBe('frametime food-proceed android p95=14.0 max=14.0 frames=3');
  });

  it('prints every field it has, one line each, after the marker', () => {
    const recorder = createPerfRecorder({ state: 'food-look', device: 'iphone', canvas: 'full' });
    feed(recorder, [40]);
    recorder.beginRun();
    feed(recorder, [10, 12], 7000);
    recorder.startup('geometry', 9.04);
    recorder.startup('first_frame', 210);
    recorder.sample('decode_ms', 21);
    recorder.sample('infer_ms', 33.33);
    recorder.opened(0);
    recorder.questionShown(4210);
    recorder.detector('native');
    recorder.programs(4, 4);
    recorder.toneMapping('Neutral');
    expect(perfLines(recorder.report())).toEqual([
      'frametime food-look iphone p95=12.0 max=12.0 frames=2 canvas=full',
      'first_run p95=40.0 max=40.0 frames=1',
      'startup: geometry=9.0 first_frame=210.0',
      'decode_ms p95=21.0',
      'infer_ms p95=33.3',
      'open_to_question_ms=4210.0',
      'detector=native',
      'programs before=4 after=4',
      'toneMapping=Neutral',
      'budget ok',
    ]);
  });

  it('says so when the budget is not met, and joins the lines with newlines', () => {
    const recorder = createPerfRecorder({ state: 's', device: 'd' });
    feed(recorder, [50]);
    const text = perfLineText(recorder.report());
    expect(text.split('\n').at(-1)).toBe('budget not met');
    expect(text).not.toContain(String.fromCharCode(0x2014));
  });
});

describe('parsePerf and deviceLabel', () => {
  it('is off without a perf parameter', () => {
    expect(parsePerf('')).toBeNull();
    expect(parsePerf('?shot=home')).toBeNull();
  });

  it('reads the state, the canvas mode and the device', () => {
    expect(parsePerf('?perf=food-proceed')).toEqual({ state: 'food-proceed', canvas: 'stage', device: null });
    expect(parsePerf('?perf=qibla-find&canvas=full&device=pixel-8')).toEqual({
      state: 'qibla-find',
      canvas: 'full',
      device: 'pixel-8',
    });
  });

  it('accepts only canvas=full and a plain device name', () => {
    expect(parsePerf('?perf=home&canvas=stage')?.canvas).toBe('stage');
    expect(parsePerf('?perf=home&canvas=FULL')?.canvas).toBe('stage');
    for (const device of ['has space', '<b>', 'x'.repeat(25), '']) {
      expect(parsePerf(`?perf=home&device=${encodeURIComponent(device)}`)?.device).toBeNull();
    }
  });

  it('rejects state names that are not plain slugs', () => {
    for (const state of ['', 'Has Space', '%3Cscript%3E', '-home']) expect(parsePerf(`?perf=${state}`)).toBeNull();
  });

  it('labels phones coarsely', () => {
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iphone');
    expect(deviceLabel('Mozilla/5.0 (Linux; Android 15; Pixel 8)')).toBe('android');
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('desktop');
  });
});

describe('installPerf', () => {
  interface FakeElement {
    textContent: string | null;
    style: { cssText: string };
    removed: boolean;
    remove(): void;
  }

  function fakeHost() {
    const elements: FakeElement[] = [];
    const timers = new Map<number, () => void>();
    let nextTimer = 1;
    const host = {
      document: {
        createElement: (): FakeElement => {
          const element: FakeElement = {
            textContent: null,
            style: { cssText: '' },
            removed: false,
            remove() {
              element.removed = true;
            },
          };
          elements.push(element);
          return element;
        },
        body: { append: () => undefined },
      },
      setInterval: (handler: () => void) => {
        timers.set(nextTimer, handler);
        return nextTimer++;
      },
      clearInterval: (id: number) => {
        timers.delete(id);
      },
    };
    return { host: host as unknown as PerfHost, elements, timers };
  }

  it('shows the line at once and sets window.__perf', () => {
    const { host, elements } = fakeHost();
    const recorder = createPerfRecorder({ state: 'food-proceed', device: 'android' });
    const handle = installPerf(host, recorder);
    expect(host.__perf).toBe(handle);
    expect(elements).toHaveLength(1);
    expect(elements[0]?.textContent).toContain('frametime food-proceed android');
    expect(elements[0]?.style.cssText).toContain('pointer-events:none');
    expect(elements[0]?.style.cssText).toContain('position:fixed');
  });

  it('records through the handle and redraws the line when it refreshes or the timer fires', () => {
    const { host, elements, timers } = fakeHost();
    const handle = installPerf(host, createPerfRecorder({ state: 's', device: 'd' }));
    feed(handle, [10, 10]);
    expect(elements[0]?.textContent).toContain('frames=0');
    handle.refresh();
    expect(elements[0]?.textContent).toContain('frames=2');
    handle.beginRun();
    feed(handle, [10], 9000);
    for (const tick of timers.values()) tick();
    expect(handle.line()).toBe(elements[0]?.textContent);
    expect(handle.report().first?.frames).toBe(2);
    expect(handle.report().steady?.frames).toBe(1);
  });

  it('removes the line, the timer and window.__perf on dispose', () => {
    const { host, elements, timers } = fakeHost();
    const handle = installPerf(host, createPerfRecorder({ state: 's', device: 'd' }));
    handle.dispose();
    expect(elements[0]?.removed).toBe(true);
    expect(timers.size).toBe(0);
    expect(host.__perf).toBeUndefined();
  });

  it('replaces an earlier install instead of stacking two lines', () => {
    const { host, elements, timers } = fakeHost();
    const first = installPerf(host, createPerfRecorder({ state: 'a', device: 'd' }));
    const second = installPerf(host, createPerfRecorder({ state: 'b', device: 'd' }));
    expect(elements[0]?.removed).toBe(true);
    expect(elements[1]?.removed).toBe(false);
    expect(timers.size).toBe(1);
    expect(host.__perf).toBe(second);
    first.dispose();
    expect(host.__perf).toBe(second);
  });
});

/** Compile-time only: the real window can be passed as the host. */
export const realHost = (): PerfHost => window;
