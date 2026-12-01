/**
 * Perf mode (spec gate G14): the on-screen result line and `window.__perf`.
 *
 * G14 is judged on the phones, so the numbers are read off the screen and pasted into
 * `cook/ROUNDS.md`. A recorder takes what the app measures (frame times, startup marks, decode
 * and inference times, the shader program count) and turns it into a report and the lines G14
 * names. `scripts/frametime.mjs` reads the same report from `window.__perf.report()`.
 *
 * This file never reads `location`: whether perf mode exists at all is decided by the caller
 * from `import.meta.env.DEV` or `VITE_REVIEW` (L19), and the caller passes the query string in.
 */

/** G14 budgets for a frame that resolves a state, in ms. */
export const FRAME_P95_BUDGET_MS = 16.7;
export const FRAME_MAX_BUDGET_MS = 33;

/** The startup line of G14, in the order it is printed. */
export const STARTUP_MARKS = ['geometry', 'env', 'compile', 'first_frame'] as const;
export type StartupMark = (typeof STARTUP_MARKS)[number];

/** Timed work with a p95 of its own: the barcode decode and the pose inference. */
export const SAMPLE_NAMES = ['decode_ms', 'infer_ms'] as const;
export type SampleName = (typeof SAMPLE_NAMES)[number];

/** Which barcode path ran: `food/detector` reports it in perf mode (spec 9.2). */
export type DetectorPath = 'native' | 'ponyfill';

export type CanvasMode = 'stage' | 'full';

/** Most frame times kept, so a long session cannot grow without bound. */
const MAX_FRAMES = 20_000;
const MAX_SAMPLES = 5_000;
const DEVICE_PATTERN = /^[A-Za-z0-9._-]{1,24}$/;
const STATE_PATTERN = /^[a-z0-9][a-z0-9-]{0,48}$/;
/** Redraw rate of the on-screen line: slow, so writing it costs the frames it measures nothing. */
const REFRESH_MS = 1000;

export interface FrameStats {
  /** Frame times measured: the gaps between consecutive frames of one run. */
  readonly frames: number;
  readonly p95: number;
  readonly max: number;
}

export interface PerfReport {
  readonly state: string;
  readonly device: string;
  readonly canvas: CanvasMode;
  /** The first run after load, reported apart: it pays for shader and texture upload. */
  readonly first: FrameStats | null;
  /** Runs 2 onward, pooled. */
  readonly steady: FrameStats | null;
  /** `steady` when there is one, else `first`. The line and the budget use this. */
  readonly headline: FrameStats;
  readonly startup: Readonly<Partial<Record<StartupMark, number>>>;
  readonly decodeP95: number | null;
  readonly inferP95: number | null;
  readonly openToQuestionMs: number | null;
  readonly programs: { readonly before: number; readonly after: number } | null;
  readonly toneMapping: string | null;
  readonly detector: DetectorPath | null;
  /** Headline p95 and max inside the G14 budgets, with at least one frame measured. */
  readonly withinBudget: boolean;
}

export interface PerfRecorder {
  /** Starts a new run. The first call ends the first run, which is reported apart. */
  beginRun(): void;
  /** One rendered frame, `nowMs` from `performance.now()`. */
  frame(nowMs: number): void;
  startup(mark: StartupMark, ms: number): void;
  sample(name: SampleName, ms: number): void;
  /** The door opened a check, and the question appeared. Their difference is `open_to_question_ms`. */
  opened(nowMs: number): void;
  questionShown(nowMs: number): void;
  programs(before: number, after: number): void;
  toneMapping(name: string): void;
  detector(path: DetectorPath): void;
  report(): PerfReport;
}

export interface PerfInit {
  readonly state: string;
  readonly device: string;
  readonly canvas?: CanvasMode;
}

/** Nearest-rank percentile: the smallest value with at least `p` of the values at or below it. */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  if (!(p > 0 && p <= 1)) throw new RangeError(`Percentile must be above 0 and at most 1, received ${p}`);
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil(p * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1] ?? 0;
}

function statsOf(times: readonly number[]): FrameStats {
  return { frames: times.length, p95: percentile(times, 0.95), max: times.reduce((m, t) => Math.max(m, t), 0) };
}

const isTime = (value: number): boolean => Number.isFinite(value) && value >= 0;

export function createPerfRecorder({ state, device, canvas = 'stage' }: PerfInit): PerfRecorder {
  const runs: number[][] = [[]];
  let lastFrameAt: number | null = null;
  const startup: Partial<Record<StartupMark, number>> = {};
  const samples: Record<SampleName, number[]> = { decode_ms: [], infer_ms: [] };
  let openedAt: number | null = null;
  let openToQuestion: number | null = null;
  let programCounts: { before: number; after: number } | null = null;
  let tone: string | null = null;
  let path: DetectorPath | null = null;

  const current = (): number[] => runs[runs.length - 1] ?? [];
  const p95Of = (name: SampleName): number | null => (samples[name].length === 0 ? null : percentile(samples[name], 0.95));

  return {
    beginRun: () => {
      runs.push([]);
      lastFrameAt = null;
    },
    frame: (nowMs) => {
      if (!isTime(nowMs)) return;
      if (lastFrameAt !== null && nowMs > lastFrameAt && current().length < MAX_FRAMES) {
        current().push(nowMs - lastFrameAt);
      }
      lastFrameAt = nowMs;
    },
    startup: (mark, ms) => {
      if (isTime(ms)) startup[mark] = ms;
    },
    sample: (name, ms) => {
      if (isTime(ms) && samples[name].length < MAX_SAMPLES) samples[name].push(ms);
    },
    opened: (nowMs) => {
      if (isTime(nowMs)) {
        openedAt = nowMs;
        openToQuestion = null;
      }
    },
    questionShown: (nowMs) => {
      if (openedAt !== null && isTime(nowMs) && nowMs >= openedAt) openToQuestion = nowMs - openedAt;
    },
    programs: (before, after) => {
      programCounts = { before, after };
    },
    toneMapping: (name) => {
      tone = name;
    },
    detector: (next) => {
      path = next;
    },
    report: (): PerfReport => {
      const firstTimes = runs[0] ?? [];
      const restTimes = runs.slice(1).flat();
      const first = runs.length > 1 || firstTimes.length > 0 ? statsOf(firstTimes) : null;
      const steady = restTimes.length > 0 ? statsOf(restTimes) : null;
      const headline = steady ?? first ?? statsOf([]);
      return {
        state,
        device,
        canvas,
        first: first !== null && first.frames > 0 ? first : null,
        steady,
        headline,
        startup: { ...startup },
        decodeP95: p95Of('decode_ms'),
        inferP95: p95Of('infer_ms'),
        openToQuestionMs: openToQuestion,
        programs: programCounts === null ? null : { ...programCounts },
        toneMapping: tone,
        detector: path,
        withinBudget: headline.frames > 0 && headline.p95 <= FRAME_P95_BUDGET_MS && headline.max <= FRAME_MAX_BUDGET_MS,
      };
    },
  };
}

const one = (value: number): string => value.toFixed(1);

/**
 * The lines G14 reads. The first line is the marker `frametime <state> <device> p95=<n>
 * max=<n> frames=<n>` and has no other fields; everything else is a line of its own.
 */
export function perfLines(report: PerfReport): readonly string[] {
  const { headline } = report;
  const lines = [
    `frametime ${report.state} ${report.device} p95=${one(headline.p95)} max=${one(headline.max)} frames=${headline.frames}` +
      (report.canvas === 'full' ? ' canvas=full' : ''),
  ];
  if (report.first !== null && report.steady !== null) {
    lines.push(`first_run p95=${one(report.first.p95)} max=${one(report.first.max)} frames=${report.first.frames}`);
  }
  const marks = STARTUP_MARKS.filter((mark) => report.startup[mark] !== undefined);
  if (marks.length > 0) lines.push(`startup: ${marks.map((mark) => `${mark}=${one(report.startup[mark] ?? 0)}`).join(' ')}`);
  if (report.decodeP95 !== null) lines.push(`decode_ms p95=${one(report.decodeP95)}`);
  if (report.inferP95 !== null) lines.push(`infer_ms p95=${one(report.inferP95)}`);
  if (report.openToQuestionMs !== null) lines.push(`open_to_question_ms=${one(report.openToQuestionMs)}`);
  if (report.detector !== null) lines.push(`detector=${report.detector}`);
  if (report.programs !== null) lines.push(`programs before=${report.programs.before} after=${report.programs.after}`);
  if (report.toneMapping !== null) lines.push(`toneMapping=${report.toneMapping}`);
  lines.push(report.withinBudget ? 'budget ok' : 'budget not met');
  return lines;
}

export const perfLineText = (report: PerfReport): string => perfLines(report).join('\n');

export interface PerfRequest {
  readonly state: string;
  /** `canvas=full` exists only in perf mode (spec 4.3): the stage-sized canvas is the default. */
  readonly canvas: CanvasMode;
  readonly device: string | null;
}

/** Reads `?perf=<state>&canvas=full&device=<name>`. Null when perf mode is not asked for. */
export function parsePerf(search: string): PerfRequest | null {
  const params = new URLSearchParams(search);
  const state = params.get('perf');
  if (state === null || !STATE_PATTERN.test(state)) return null;
  const device = params.get('device');
  return {
    state,
    canvas: params.get('canvas') === 'full' ? 'full' : 'stage',
    device: device !== null && DEVICE_PATTERN.test(device) ? device : null,
  };
}

/** A coarse device label for the line when the person did not pass one. */
export function deviceLabel(userAgent: string): string {
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'iphone';
  if (/Android/.test(userAgent)) return 'android';
  return 'desktop';
}

export interface PerfHandle extends PerfRecorder {
  /** The text of the on-screen line. */
  line(): string;
  /** Rewrites the on-screen line now. It also runs once a second. */
  refresh(): void;
  /** Removes the line and the timer and takes `window.__perf` away. */
  dispose(): void;
}

declare global {
  interface Window {
    __perf?: PerfHandle;
  }
}

/** The parts of `window` that `installPerf` touches, so a test can stand in for it. */
export interface PerfHost {
  readonly document: {
    createElement(tag: 'pre'): HTMLPreElement;
    readonly body: { append(node: HTMLPreElement): void };
  };
  setInterval(handler: () => void, ms: number): number;
  clearInterval(id: number): void;
  __perf?: PerfHandle;
}

const LINE_STYLE = [
  'position:fixed',
  'left:0',
  'bottom:0',
  'margin:0',
  'padding:6px 8px',
  'z-index:2147483647',
  'pointer-events:none',
  'white-space:pre',
  'font:11px/14px ui-monospace,monospace',
  'color:#F3F5F4',
  'background:rgba(11,15,18,0.8)',
].join(';');

/**
 * Shows the result line over the page and sets `window.__perf`. A second install replaces
 * the first. The line takes no touches and sits outside the layout, so it moves nothing.
 */
export function installPerf(host: PerfHost, recorder: PerfRecorder): PerfHandle {
  host.__perf?.dispose();
  const element = host.document.createElement('pre');
  element.style.cssText = LINE_STYLE;
  host.document.body.append(element);

  const line = (): string => perfLineText(recorder.report());
  const refresh = (): void => {
    element.textContent = line();
  };
  refresh();
  const timer = host.setInterval(refresh, REFRESH_MS);

  const handle: PerfHandle = {
    ...recorder,
    line,
    refresh,
    dispose: () => {
      host.clearInterval(timer);
      element.remove();
      if (host.__perf === handle) delete host.__perf;
    },
  };
  host.__perf = handle;
  return handle;
}
