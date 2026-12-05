/**
 * L18 and L19, and the import boundaries the laws lean on (gate G04).
 *
 * L18: only digits leave the phone. The source holds one network call, in
 * `src/food/lookup.ts`, to `/api/food/` plus digits. This is a tripwire: the header policy and
 * the live network check are the enforcement.
 *
 * L19: the review flags stay out of the public build. The source is checked for who reads the
 * query string and who may import the review code, and then the app is bundled the way the
 * public build bundles it and the output is read: no shot mode, no perf mode, no reviewer
 * switch, no string of an entry the block rule withholds.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';
import { isBlocked } from '../ruleset/decide';
import { RULESET } from '../ruleset/ruleset';
import { stringsOf } from '../ruleset/strings';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = resolve(SRC, '..');

interface Source {
  /** Path under `src`, with forward slashes. */
  readonly path: string;
  readonly text: string;
}

function walk(dir: string): readonly string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

const SOURCES: readonly Source[] = walk(SRC).map((file) => ({ path: relative(SRC, file).split(sep).join('/'), text: readFileSync(file, 'utf8') }));
const BY_PATH = new Map(SOURCES.map((source) => [source.path, source]));

const under =
  (folder: string) =>
  (path: string): boolean =>
    path === folder || path.startsWith(`${folder}/`);

/** Every module a file names, static or dynamic, as a path under `src` when it is relative. */
function importsOf(source: Source): readonly string[] {
  const found = [...source.text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((match) => match[1] ?? '');
  return found.map((specifier) => (specifier.startsWith('.') ? posix.normalize(posix.join(posix.dirname(source.path), specifier)) : specifier));
}

/** The source file an import names, when it is one of ours. */
function fileOf(path: string): Source | null {
  return [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`].map((candidate) => BY_PATH.get(candidate)).find((source) => source !== undefined) ?? null;
}

/** Every source file loaded from `entry`, following static and dynamic imports. `skip` leaves an edge out. */
function reachable(entry: string, skip: (from: string, to: string) => boolean = () => false): readonly Source[] {
  const seen = new Map<string, Source>();
  const queue = [entry];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    const source = BY_PATH.get(next);
    if (source === undefined || seen.has(next)) continue;
    seen.set(next, source);
    for (const path of importsOf(source)) {
      const target = fileOf(path);
      if (target !== null && !skip(next, target.path)) queue.push(target.path);
    }
  }
  return [...seen.values()].sort((a, b) => a.path.localeCompare(b.path));
}

const REVIEW = 'app/review';
/** What a review build loads: everything. */
const APP = reachable('main.tsx');
/** What the public build loads: the same walk without the one import the build flag removes. */
const PUBLIC_APP = reachable('main.tsx', (from, to) => from === 'App.tsx' && under(REVIEW)(to));

const pathsOf = (sources: readonly Source[]): readonly string[] => sources.map((source) => source.path);
const pathsWith = (sources: readonly Source[], pattern: RegExp): readonly string[] => pathsOf(sources.filter((source) => pattern.test(source.text)));

describe('the walk these checks stand on', () => {
  it('reaches the whole app from the entry, and a smaller one without the review import', () => {
    expect(pathsOf(APP)).toEqual(
      expect.arrayContaining(['App.tsx', 'app/LiveApp.tsx', 'app/machine.ts', 'app/effects.ts', 'app/review/ShotApp.tsx', 'shot/fixtures.ts', 'door/Stage.tsx', 'screens/Screen.tsx', 'food/lookup.ts', 'guard/storage.ts']),
    );
    expect(APP.length).toBeGreaterThan(80);
    expect(PUBLIC_APP.length).toBeLessThan(APP.length);
    expect(pathsOf(PUBLIC_APP)).toEqual(expect.arrayContaining(['app/LiveApp.tsx', 'app/machine.ts', 'door/Stage.tsx', 'screens/Screen.tsx']));
  });
});

describe('L18: only digits leave the phone', () => {
  // Built from parts so this file does not itself hold the text it searches for.
  const FETCH_CALL = new RegExp(`\\b${'fetch'}\\s*\\(`, 'g');

  it('holds one network call in all of src, tests included, and it is the food lookup', () => {
    const calls = SOURCES.flatMap((source) => [...source.text.matchAll(FETCH_CALL)].map(() => source.path));
    expect(calls).toEqual(['food/lookup.ts']);
  });

  it('sends that call to /api/food/ plus digits, on this origin, with no cookie', () => {
    const lookup = BY_PATH.get('food/lookup.ts')?.text ?? '';
    const target = new RegExp(`\\b${'fetch'}\\s*\\(\\s*([^,]+),`).exec(lookup)?.[1]?.trim();
    expect(target).toBe("'/api/food/' + digits");
    expect(lookup).toMatch(/credentials:\s*'omit'/);
  });

  it('opens no other kind of connection, with one same-origin download named', () => {
    const OTHER_WAYS_OUT = /\b(WebSocket|EventSource|sendBeacon|RTCPeerConnection|importScripts|SharedWorker)\b/;
    expect(pathsWith(APP, OTHER_WAYS_OUT)).toEqual([]);
    // The filmed build's model download reports byte progress, which the one allowed call cannot (A5).
    // It refuses any address that is not on this origin.
    expect(pathsWith(SOURCES.filter((source) => !/\.test\.tsx?$/.test(source.path)), /\bnew XMLHttpRequest\b/)).toEqual(['prayer/download.ts']);
  });

  it('depends on no model SDK: the runtime packages are the ones spec 9.4 lists', () => {
    const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };
    expect(Object.keys(manifest.dependencies).sort()).toEqual([
      '@fontsource-variable/noto-naskh-arabic',
      '@fontsource-variable/plus-jakarta-sans',
      '@mediapipe/tasks-vision',
      '@react-three/fiber',
      'barcode-detector',
      'react',
      'react-dom',
      'three',
    ]);
    const MODEL_SDK = /openai|anthropic|generative-ai|genai|langchain|cohere|mistral|replicate|huggingface|ollama|bedrock|vertex|(^|\/)ai$|ai-sdk|nebius/i;
    const all = [...Object.keys(manifest.dependencies), ...Object.keys(manifest.devDependencies)];
    expect(all.filter((name) => MODEL_SDK.test(name))).toEqual([]);
  });
});

describe('the import boundaries', () => {
  it('keeps the sensing modules away from the ruleset, their tests included (L8)', () => {
    const sensing = SOURCES.filter((source) => ['food', 'prayer', 'qibla', 'camera'].some((folder) => under(folder)(source.path)));
    expect(sensing.length).toBeGreaterThan(20);
    expect(pathsOf(sensing.filter((source) => importsOf(source).some(under('ruleset'))))).toEqual([]);
  });

  it('keeps the door away from the screens, its tests included: the door draws what its state says', () => {
    const door = SOURCES.filter((source) => under('door')(source.path));
    expect(door.length).toBeGreaterThan(20);
    expect(door.flatMap((source) => importsOf(source).filter(under('screens')).map((path) => `${source.path} imports ${path}`))).toEqual([]);
  });

  it('keeps test data, test support and the removed helper package out of what the app loads', () => {
    const TEST_ONLY = /\.test\.tsx?$|(^|\/)(testkit|support)\.ts$|\.testkit\.ts$|^contract\/samples|^guard\/fixtures\.ts$|^door\/fixture\.ts$/;
    // The pattern is live: the files it is meant to catch exist.
    expect(pathsOf(SOURCES).filter((path) => TEST_ONLY.test(path)).length).toBeGreaterThan(40);
    expect(pathsOf(APP).filter((path) => TEST_ONLY.test(path))).toEqual([]);
    expect(pathsWith(SOURCES, /@react-three\/drei/)).toEqual([]);
  });

  it('writes to the console nowhere in the app', () => {
    expect(pathsWith(APP, /\bconsole\.(log|debug|info)\b/)).toEqual([]);
  });

  it('uses no em dash in this leaf', () => {
    const mine = SOURCES.filter((source) => under('app')(source.path) || source.path === 'App.tsx' || source.path === 'main.tsx');
    expect(mine.length).toBeGreaterThan(20);
    const EM_DASH = String.fromCharCode(0x2014);
    expect(pathsOf(mine.filter((source) => source.text.includes(EM_DASH)))).toEqual([]);
  });
});

describe('L19: the review flags, in the source', () => {
  const FULL_RULESET = /\bRULESET\b(?!_FOR_USERS)/;

  it('reads the query string in one module, and that module is part of the review code', () => {
    expect(pathsWith(APP, /\blocation\s*\.\s*(search|hash|href)\b/)).toEqual([`${REVIEW}/ReviewShell.tsx`]);
    // These parse a string they are handed. None of them reads where the page was opened from.
    expect([...pathsWith(APP, /\bURLSearchParams\b/)].sort()).toEqual([`${REVIEW}/request.ts`, 'shot/perf.ts', 'shot/shot.ts']);
  });

  it('enters the review code through one dynamic import that sits in the flag expression itself', () => {
    const app = BY_PATH.get('App.tsx')?.text ?? '';
    const flagged = /import\.meta\.env\.DEV \|\| import\.meta\.env\.VITE_REVIEW === '1' \? lazy\(\(\) => import\('\.\/app\/review\/ReviewShell'\)\) : null/;
    expect(app).toMatch(flagged);
    const ways = APP.filter((source) => !under(REVIEW)(source.path) && !under('shot')(source.path)).flatMap((source) =>
      importsOf(source)
        .filter((path) => under(REVIEW)(path) || under('shot')(path))
        .map((path) => `${source.path} imports ${path}`),
    );
    expect(ways).toEqual(['App.tsx imports app/review/ReviewShell']);
  });

  it('loads no review code, no shot mode and no reading of the query string once that import is gone', () => {
    expect(pathsOf(PUBLIC_APP).filter((path) => under(REVIEW)(path) || under('shot')(path))).toEqual([]);
    expect(pathsWith(PUBLIC_APP, /\blocation\s*\.\s*(search|hash|href)\b|\bURLSearchParams\b/)).toEqual([]);
  });

  it('names the full ruleset only in the ruleset folder and in the review code', () => {
    expect(pathsWith(PUBLIC_APP, FULL_RULESET).filter((path) => !under('ruleset')(path))).toEqual([]);
    const named = pathsWith(APP, FULL_RULESET).filter((path) => !under('ruleset')(path));
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((path) => !under(REVIEW)(path))).toEqual([]);
  });

  it('turns reviewer mode on from the review code and from nowhere else', () => {
    // Reviewer mode is one prop of the live app. The public root passes the literal false.
    const passes = pathsWith(PUBLIC_APP, /\breview=\{/);
    expect(passes).toEqual(['App.tsx']);
    expect(BY_PATH.get('App.tsx')?.text.match(/\breview=\{[^}]*\}/g)).toEqual(['review={false}']);
  });
});

describe('L19: the review flags, in the bundle', () => {
  const BUNDLE_TIMEOUT_MS = 120_000;

  interface Bundle {
    readonly code: string;
    readonly files: readonly string[];
  }

  /** The app bundled as `vite build --mode <mode>` bundles it, in memory. */
  async function bundleNow(mode: 'production' | 'review'): Promise<Bundle> {
    // Vitest runs with its own mode and NODE_ENV. Neither may leak into the build under test.
    const kept = Object.entries(process.env).filter(([name]) => name.startsWith('VITE_') || name === 'NODE_ENV');
    for (const [name] of kept) delete process.env[name];
    process.env.NODE_ENV = 'production';
    try {
      const result = await build({
        configFile: false,
        root: ROOT,
        mode,
        logLevel: 'silent',
        plugins: [react()],
        build: { write: false, rolldownOptions: { input: join(SRC, 'main.tsx') } },
      });
      const outputs = (Array.isArray(result) ? result : [result]).flatMap((output) => ('output' in output ? output.output : []));
      return { code: outputs.map((chunk) => ('code' in chunk ? chunk.code : '')).join('\n'), files: outputs.map((chunk) => chunk.fileName) };
    } finally {
      delete process.env.NODE_ENV;
      for (const [name, value] of kept) if (value !== undefined) process.env[name] = value;
    }
  }

  const built = new Map<string, Promise<Bundle>>();

  /** One build per mode, shared by the tests that read it. The builds run one after the other: each sets the environment. */
  function bundle(mode: 'production' | 'review'): Promise<Bundle> {
    const held = built.get(mode) ?? [...built.values()].reduce<Promise<unknown>>((last, next) => last.then(() => next), Promise.resolve()).then(() => bundleNow(mode));
    built.set(mode, held);
    return held;
  }

  /** As a bundler prints a string: escaped, between quotation marks. */
  const printed = (text: string): string => JSON.stringify(text).slice(1, -1);

  /** Names and strings that only the review code holds and that a minifier leaves as they are. */
  const REVIEW_ONLY = ['__shotReady', '__perf', '__live', 'location.search', 'Kaya spread'];
  const blocked = RULESET.entries.filter(isBlocked);
  const isWithheld = (owner: string): boolean => blocked.some((entry) => entry.id === owner);
  const shipped = new Set(
    stringsOf(RULESET)
      .filter((item) => !isWithheld(item.owner))
      .map((item) => item.authored.text),
  );
  /** The lines only a withheld entry holds. A line it shares with an entry that ships says nothing. */
  const withheld = [
    ...new Set(
      stringsOf(RULESET)
        .filter((item) => isWithheld(item.owner))
        .map((item) => item.authored.text),
    ),
  ].filter((text) => !shipped.has(text));

  it(
    'holds no shot mode, no perf mode, no reviewer switch and no withheld string in the public build',
    async () => {
      expect(blocked.map((entry) => entry.id)).toEqual(['food.real-doubt', 'food.logo-seen', 'food.only-a-thought']);
      expect(withheld).toEqual(expect.arrayContaining(['Logo seen.', 'Carry on.', 'A whisper is not a doubt.']));

      const open = await bundle('production');
      expect(open.files.filter((file) => /ReviewShell/.test(file))).toEqual([]);
      expect(REVIEW_ONLY.filter((mark) => open.code.includes(mark))).toEqual([]);
      expect(withheld.filter((text) => open.code.includes(printed(text)))).toEqual([]);
      // The app is in there: what it does ship can be found.
      expect(open.code).toContain('Not answered yet.');
      expect(open.code).toContain('/api/food/');
    },
    BUNDLE_TIMEOUT_MS,
  );

  it(
    'holds all of that in the review build, so the check above can tell the two apart',
    async () => {
      const review = await bundle('review');
      expect(review.files.some((file) => /ReviewShell/.test(file))).toBe(true);
      expect(REVIEW_ONLY.filter((mark) => !review.code.includes(mark))).toEqual([]);
      expect(withheld.filter((text) => !review.code.includes(printed(text)))).toEqual([]);
    },
    BUNDLE_TIMEOUT_MS,
  );

  it(
    'leaves the pose runtime and the filmed session out of a build made without the filmed flag',
    async () => {
      const open = await bundle('production');
      expect(open.files.filter((file) => /filmed|vision/i.test(file))).toEqual([]);
      expect(open.code).not.toContain('pose_landmarker');
    },
    BUNDLE_TIMEOUT_MS,
  );
});
