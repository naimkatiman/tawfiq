/**
 * The snapshot folder and the script that fills it. Every run here is offline: the script
 * is handed a stand-in for the network, and the two runs of the real command line refuse
 * before any request and are started with the network call replaced by one that throws.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { parseArgs, refusal, run, userAgent } from '../../scripts/snapshot.mjs';
import * as barcode from './barcode';
import * as normalize from './normalize';
import { isFoodRecord, type FoodRecord } from './normalize';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const FOLDER = join(ROOT, 'data/off-snapshot');
const SCRIPT = join(ROOT, 'scripts/snapshot.mjs');
const CONTACT = 'contact@tawfiq.io';
const EAN13 = '4006381333931';
const EAN13_OTHER = '5901234123457';

const fileText = (name: string): string => readFileSync(join(FOLDER, name), 'utf8');

function record(code: string, name = 'Example product'): FoodRecord {
  return { code, name, brands: null, ingredients: ['Sugar, salt'], labels: [], states: ['en:ingredients-completed'] };
}

/** An Open Food Facts v3 answer for a found product, hand-written. */
const offFound = (code: string, name = 'Example product'): unknown => ({
  code,
  product: { code, product_name: name, ingredients_text: 'Sugar, salt', states_tags: ['en:ingredients-completed'] },
  result: { id: 'product_found' },
  status: 'success',
});
const offMissing = (code: string): unknown => ({ code, result: { id: 'product_not_found' }, status: 'failure', errors: [] });

const README = 'intro\n\nRecords: 0\nCompared with the pack in hand: signed by a person, 2026-12-01.\n\nmore\n';

/** A whole offline world for one run of the script. */
function world(options: { readonly products?: unknown; readonly answers?: Readonly<Record<string, () => Response>>; readonly readme?: string } = {}) {
  const files = new Map<string, string>([
    ['data/off-snapshot/products.json', JSON.stringify(options.products ?? [])],
    ['data/off-snapshot/README.md', options.readme ?? README],
    ['package.json', JSON.stringify({ version: '9.8.7' })],
    ['codes.txt', `# the demo packs\n${EAN13}\n\n  ${EAN13_OTHER}  \n`],
  ]);
  const requests: { url: string; init: RequestInit }[] = [];
  const written = new Map<string, string>();
  const lines: string[] = [];
  const sleeps: number[] = [];
  const io = {
    fetch: vi.fn(async (url: string, init: RequestInit) => {
      requests.push({ url, init });
      const digits = new URL(url).pathname.split('/').pop() ?? '';
      const answer = options.answers?.[digits];
      if (answer === undefined) throw new TypeError('no route to host');
      return answer();
    }),
    readText: async (file: string) => {
      const text = files.get(file);
      if (text === undefined) throw new Error(`no such file: ${file}`);
      return text;
    },
    writeText: async (file: string, text: string) => {
      written.set(file, text);
    },
    sleep: async (ms: number) => {
      sleeps.push(ms);
    },
    today: () => '2026-12-24',
    out: (line: string) => {
      lines.push(line);
    },
    err: (line: string) => {
      lines.push(line);
    },
    loadFood: vi.fn(async () => ({ ...barcode, ...normalize })),
  };
  return { io, requests, written, lines, sleeps };
}

const ok = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status });

describe('the snapshot folder as shipped', () => {
  it('holds an empty list of products', () => {
    expect(JSON.parse(fileText('products.json'))).toEqual([]);
  });

  it('states in its README the number of records that the list really holds', () => {
    const products: unknown = JSON.parse(fileText('products.json'));
    const count = /^Records: (\d+)$/m.exec(fileText('README.md'))?.[1];
    expect(count).toBe(String(Array.isArray(products) ? products.length : -1));
  });

  it('says in its README whether a person compared each record with the pack', () => {
    const readme = fileText('README.md');
    expect(readme).toMatch(/^Compared with the pack in hand: .+$/m);
    expect(readme).toMatch(/a person has held the pack and compared it with the record/);
  });

  it('holds only valid records, each with a valid barcode', () => {
    const products: unknown = JSON.parse(fileText('products.json'));
    expect(Array.isArray(products)).toBe(true);
    for (const product of Array.isArray(products) ? products : []) {
      expect(isFoodRecord(product)).toBe(true);
      expect(barcode.toGtin14((product as FoodRecord).code)).not.toBeNull();
    }
  });

  it('credits Open Food Facts with a link and names the license', () => {
    const attribution = fileText('ATTRIBUTION.md');
    expect(attribution).toContain('https://world.openfoodfacts.org');
    expect(attribution).toContain('Open Database License');
    const license = fileText('LICENSE-ODbL.md');
    expect(license).toContain('ODbL');
    expect(license).toContain('https://opendatacommons.org/licenses/odbl/1-0/');
  });

  it('ships the four files the spec lists and nothing else', () => {
    expect(readdirSync(FOLDER).sort()).toEqual(['ATTRIBUTION.md', 'LICENSE-ODbL.md', 'README.md', 'products.json']);
  });
});

describe('snapshot script: refusing to start', () => {
  const refusedRuns: readonly (readonly string[])[] = [
    [],
    [EAN13],
    ['--contact', CONTACT, EAN13],
    ['--yes', EAN13],
    ['--yes', '--contact'],
    ['--yes', '--contact', '--codes', 'codes.txt'],
    ['--yes', '--contact', 'not-an-address', EAN13],
    ['--yes', '--contact', 'someone@example.com', EAN13],
    ['--yes', '--contact', 'someone@mail.example.org', EAN13],
    ['--yes', '--contact', 'someone@host.invalid', EAN13],
    ['--yes', '--contact', 'two words@tawfiq.io', EAN13],
    ['--yes', '--contact', CONTACT, '--force', EAN13],
    ['--yes', '--contact', CONTACT],
    ['--yes', '--contact', CONTACT, '4006381333932'],
    ['--yes', '--contact', CONTACT, EAN13, 'abc'],
  ];

  it('makes no request, writes nothing and exits 2 for every incomplete command', async () => {
    for (const argv of refusedRuns) {
      const { io, requests, written } = world({ answers: { [EAN13]: ok(offFound(EAN13)) } });
      expect(await run(argv, io), argv.join(' ')).toBe(2);
      expect(requests, argv.join(' ')).toHaveLength(0);
      expect(written.size, argv.join(' ')).toBe(0);
    }
  });

  it('refuses for want of --yes before it looks at anything else, and loads nothing', async () => {
    const { io, lines } = world();
    await run(['--contact', CONTACT, EAN13], io);
    expect(lines.join('\n')).toContain('--yes');
    expect(io.loadFood).not.toHaveBeenCalled();
  });

  it('names the missing contact address', async () => {
    const { io, lines } = world();
    await run(['--yes', EAN13], io);
    expect(lines.join('\n')).toContain('--contact');
  });

  it('names the barcode that failed its check digit', async () => {
    const { io, lines } = world();
    await run(['--yes', '--contact', CONTACT, EAN13, '4006381333932'], io);
    expect(lines.join('\n')).toContain('4006381333932');
  });

  it('gives the reason through refusal() and none for a complete command', () => {
    expect(refusal(parseArgs(['--yes', '--contact', CONTACT, EAN13]))).toBeNull();
    expect(refusal(parseArgs([EAN13]))).toMatch(/--yes/);
    expect(refusal(parseArgs(['--yes']))).toMatch(/--contact/);
  });

  it('prints its usage and makes no request for --help', async () => {
    const { io, requests, lines } = world();
    expect(await run(['--help'], io)).toBe(0);
    expect(lines.join('\n')).toContain('--yes');
    expect(requests).toHaveLength(0);
  });

  it('refuses from the real command line too', () => {
    // The preload replaces the network call with one that throws, so this can never go out.
    const blocked = 'data:text/javascript,globalThis.fetch=()=>{throw new Error("network is off in tests")}';
    const before = fileText('products.json');
    const runs = [
      [],
      [EAN13],
      ['--yes', EAN13],
      ['--contact', CONTACT, EAN13],
      // Gets as far as loading the app's own modules through Vite, then stops at the check digit.
      ['--yes', '--contact', CONTACT, '4006381333932'],
    ];
    for (const argv of runs) {
      const child = spawnSync(process.execPath, ['--import', blocked, SCRIPT, ...argv], { cwd: ROOT, encoding: 'utf8' });
      expect(child.status, argv.join(' ')).toBe(2);
      expect(child.stderr, argv.join(' ')).toContain('refused');
      expect(child.stdout, argv.join(' ')).toBe('');
    }
    expect(fileText('products.json')).toBe(before);
  }, 30_000);
});

describe('snapshot script: an approved run', () => {
  const approved = ['--yes', '--contact', CONTACT];

  it('asks Open Food Facts for the spec fields, with the User-Agent it requires', async () => {
    const { io, requests } = world({ answers: { [EAN13]: ok(offFound(EAN13)) } });
    expect(await run([...approved, EAN13], io)).toBe(0);
    expect(requests).toHaveLength(1);
    expect(requests[0]?.url).toBe(
      `https://world.openfoodfacts.org/api/v3/product/${EAN13}?fields=code,product_name,brands,ingredients_text,ingredients_text_en,labels_tags,states_tags`,
    );
    expect(new Headers(requests[0]?.init.headers).get('User-Agent')).toBe(`tawfiq/9.8.7 (${CONTACT})`);
    expect(userAgent('0.1.0', CONTACT)).toBe(`tawfiq/0.1.0 (${CONTACT})`);
  });

  it('writes the normalised records, sorted, with the count and an unsigned comparison line', async () => {
    const { io, written } = world({ answers: { [EAN13]: ok(offFound(EAN13, '  Gummy   bears ')), [EAN13_OTHER]: ok(offFound(EAN13_OTHER, 'Wafer')) } });
    expect(await run([...approved, EAN13_OTHER, EAN13], io)).toBe(0);

    const products: unknown = JSON.parse(written.get('data/off-snapshot/products.json') ?? 'null');
    expect(products).toEqual([
      { code: EAN13, name: 'Gummy bears', brands: null, ingredients: ['Sugar, salt'], labels: [], states: ['en:ingredients-completed'] },
      { code: EAN13_OTHER, name: 'Wafer', brands: null, ingredients: ['Sugar, salt'], labels: [], states: ['en:ingredients-completed'] },
    ]);
    expect(written.get('data/off-snapshot/products.json')?.endsWith(']\n')).toBe(true);

    const readme = written.get('data/off-snapshot/README.md') ?? '';
    expect(readme).toContain('\nRecords: 2\n');
    expect(readme).toContain('Compared with the pack in hand: not yet. Fetched 2026-12-24.');
    expect(readme).not.toContain('signed by a person');
    expect(readme.startsWith('intro\n')).toBe(true);
    expect(readme.endsWith('\nmore\n')).toBe(true);
  });

  it('waits four seconds between requests and not after the last', async () => {
    const { io, sleeps, requests } = world({ answers: { [EAN13]: ok(offFound(EAN13)), [EAN13_OTHER]: ok(offFound(EAN13_OTHER)) } });
    await run([...approved, '--codes', 'codes.txt'], io);
    expect(requests).toHaveLength(2);
    expect(sleeps).toEqual([4000]);
  });

  it('sends one request for a UPC-A given with and without its leading zero', async () => {
    const { io, requests } = world({ answers: { '0036000291452': ok(offFound('0036000291452')) } });
    expect(await run([...approved, '036000291452', '0036000291452'], io)).toBe(0);
    expect(requests.map((request) => new URL(request.url).pathname)).toEqual(['/api/v3/product/0036000291452']);
  });

  it('keeps the records already there and replaces the one it fetched again', async () => {
    const { io, written } = world({
      products: [record(EAN13_OTHER, 'Kept'), record(EAN13, 'Old name')],
      answers: { [EAN13]: ok(offFound(EAN13, 'New name')) },
    });
    await run([...approved, EAN13], io);
    const products = JSON.parse(written.get('data/off-snapshot/products.json') ?? '[]') as FoodRecord[];
    expect(products.map((product) => [product.code, product.name])).toEqual([
      [EAN13, 'New name'],
      [EAN13_OTHER, 'Kept'],
    ]);
  });

  it('exits 1 and still writes what it found when a product is missing', async () => {
    const { io, written, lines } = world({ answers: { [EAN13]: ok(offFound(EAN13)), [EAN13_OTHER]: ok(offMissing(EAN13_OTHER), 404) } });
    expect(await run([...approved, EAN13, EAN13_OTHER], io)).toBe(1);
    expect(JSON.parse(written.get('data/off-snapshot/products.json') ?? '[]')).toHaveLength(1);
    expect(lines.join('\n')).toContain(EAN13_OTHER);
  });

  it('writes nothing when nothing was found', async () => {
    const answers = {
      [EAN13]: () => new Response('<html>busy</html>', { status: 503 }),
      [EAN13_OTHER]: ok(offFound(EAN13)),
    };
    const { io, written } = world({ answers });
    // One answer is not JSON, one is a record for other digits, one cannot be reached.
    expect(await run([...approved, EAN13, EAN13_OTHER, '73513537'], io)).toBe(1);
    expect(written.size).toBe(0);
  });

  it('stops before any request when the list on disk is not a list of records', async () => {
    const { io, requests } = world({ products: [{ code: 'x' }], answers: { [EAN13]: ok(offFound(EAN13)) } });
    await expect(run([...approved, EAN13], io)).rejects.toThrow(/does not hold a list of records/);
    expect(requests).toHaveLength(0);
  });

  it('stops before any request when the README has lost the lines it must rewrite', async () => {
    const { io, requests, written } = world({ readme: 'no markers here\n', answers: { [EAN13]: ok(offFound(EAN13)) } });
    await expect(run([...approved, EAN13], io)).rejects.toThrow(/README/);
    expect(requests).toHaveLength(0);
    expect(written.size).toBe(0);
  });
});
