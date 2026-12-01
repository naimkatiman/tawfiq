// Fetches product records from Open Food Facts into data/off-snapshot/products.json.
//
// This is the one script in the repository that talks to a third party. It is run by a
// person, by hand, after the owner has said yes to the fetch (spec 12.1, N2) and has named
// the contact address Open Food Facts asks for in the User-Agent (N4). It refuses to start
// without both.
//
//   node scripts/snapshot.mjs --yes --contact <address> <barcode> [<barcode> ...]
//   node scripts/snapshot.mjs --yes --contact <address> --codes <file>
//
//   --yes                the owner approved this fetch
//   --contact <address>  a real mailbox, sent as "tawfiq/<version> (<address>)"
//   --codes <file>       barcodes, one per line; a line starting with # is a note
//
// What it does: one GET per barcode, 4 seconds apart, through the same normalizeOff the app
// and the Worker use. Records already in the snapshot are kept, a fetched one replaces its
// older copy. It then sets the record count in data/off-snapshot/README.md and marks the
// snapshot as not yet compared with the packs. A person does that comparison and signs the
// line: the script cannot.
//
// Exit codes: 0 every barcode was found, 1 some were not, 2 refused to start.
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PRODUCTS_FILE = 'data/off-snapshot/products.json';
const README_FILE = 'data/off-snapshot/README.md';
const PACKAGE_FILE = 'package.json';
const OFF_PRODUCT_URL = 'https://world.openfoodfacts.org/api/v3/product/';
/** 15 reads a minute, the rate spec item U13 names. Slow on purpose: this is someone else's server. */
const PACE_MS = 4000;
const REQUEST_TIMEOUT_MS = 15_000;
const EXIT = Object.freeze({ ok: 0, incomplete: 1, refused: 2 });

const CONTACT_SHAPE = /^[^\s@()<>,;]+@[^\s@()<>,;]+\.[^\s@()<>,;.]+$/;
/** Reserved for documentation (RFC 2606). An address there reaches nobody. */
const PLACEHOLDER_DOMAIN = /@(?:[^@]*\.)?(?:example\.(?:com|org|net)|example|invalid|test|localhost)$/i;
const RECORDS_LINE = /^Records: .*$/m;
const COMPARED_LINE = /^Compared with the pack in hand: .*$/m;

const USAGE = `usage: node scripts/snapshot.mjs --yes --contact <address> [--codes <file>] [<barcode> ...]

  --yes                the owner approved this fetch from Open Food Facts
  --contact <address>  a real mailbox, sent in the User-Agent
  --codes <file>       barcodes, one per line; a line starting with # is a note
`;

/**
 * @param {readonly string[]} argv
 * @returns {{ help: boolean, yes: boolean, contact: string | null, codesFile: string | null, codes: string[], problems: string[] }}
 */
export function parseArgs(argv) {
  const args = { help: false, yes: false, contact: null, codesFile: null, codes: [], problems: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg === '--yes') args.yes = true;
    else if (arg === '--contact' || arg === '--codes') {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('--')) args.problems.push(`${arg} needs a value`);
      else {
        if (arg === '--contact') args.contact = value;
        else args.codesFile = value;
        index += 1;
      }
    } else if (arg.startsWith('-')) args.problems.push(`unknown option ${arg}`);
    else args.codes.push(arg);
  }
  return args;
}

/**
 * Why the script will not start, or null when it may. Checked before anything is loaded,
 * read or requested.
 * @param {ReturnType<typeof parseArgs>} args
 * @returns {string | null}
 */
export function refusal(args) {
  if (args.problems.length > 0) return args.problems.join('; ');
  if (!args.yes) return 'refused: this fetches from Open Food Facts. Run it only after the owner approved, and say so with --yes';
  if (args.contact === null) return 'refused: --contact <address> is required. Open Food Facts asks for a contact in the User-Agent';
  if (!CONTACT_SHAPE.test(args.contact)) return `refused: "${args.contact}" is not a mail address`;
  if (PLACEHOLDER_DOMAIN.test(args.contact)) return `refused: "${args.contact}" is a placeholder. Give a mailbox someone reads`;
  return null;
}

/** @param {string} text */
function codesInFile(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));
}

/** @param {string} version @param {string} contact */
export function userAgent(version, contact) {
  return `tawfiq/${version} (${contact})`;
}

/**
 * Loads the app's own TypeScript modules through the installed Vite, so the snapshot is
 * normalised by the code that will read it. No port is opened.
 */
async function loadFoodModules() {
  const { createServer } = await import('vite');
  const server = await createServer({
    root: ROOT,
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const barcode = await server.ssrLoadModule('/src/food/barcode.ts');
    const normalize = await server.ssrLoadModule('/src/food/normalize.ts');
    return { ...barcode, ...normalize };
  } finally {
    await server.close();
  }
}

/**
 * What the script touches outside itself. Tests pass their own.
 * @typedef {object} SnapshotIo
 * @property {(url: string, init: RequestInit) => Promise<Response>} fetch
 * @property {(file: string) => Promise<string>} readText paths are relative to the repository root
 * @property {(file: string, text: string) => Promise<void>} writeText
 * @property {(ms: number) => Promise<void>} sleep
 * @property {() => string} today an ISO date
 * @property {(line: string) => void} out
 * @property {(line: string) => void} err
 * @property {() => Promise<typeof import('../src/food/barcode') & typeof import('../src/food/normalize')>} loadFood
 */

/** @type {Readonly<SnapshotIo>} */
const SYSTEM = Object.freeze({
  fetch: (url, init) => globalThis.fetch(url, init),
  readText: (file) => readFile(resolve(ROOT, file), 'utf8'),
  writeText: (file, text) => writeFile(resolve(ROOT, file), text, 'utf8'),
  sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
  today: () => new Date().toISOString().slice(0, 10),
  out: (line) => {
    process.stdout.write(`${line}\n`);
  },
  err: (line) => {
    process.stderr.write(`${line}\n`);
  },
  loadFood: loadFoodModules,
});

/**
 * One request. Every way it can go wrong is a reason string, never a throw: the run goes on
 * to the next barcode and reports this one at the end.
 */
async function fetchOne(digits, gtin14, agent, io, food) {
  const url = `${OFF_PRODUCT_URL}${digits}?fields=${food.OFF_FIELDS}`;
  let body;
  try {
    const response = await io.fetch(url, {
      headers: { 'User-Agent': agent, Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    // Open Food Facts answers "not found" with a 404 and a JSON body, so the body decides.
    body = await response.json();
  } catch (error) {
    return { kind: 'failed', why: error instanceof Error ? `${error.name}: ${error.message}` : String(error) };
  }
  const reading = food.readOff(body);
  if (reading.kind === 'missing') return reading;
  if (reading.kind !== 'found') return { kind: 'failed', why: 'the answer was not a product record' };
  if (food.toGtin14(reading.record.code) !== gtin14) {
    return { kind: 'failed', why: `the answer was for ${reading.record.code}` };
  }
  return reading;
}

/** The records already in the snapshot, by 14 digit form. A broken file is an error, not an empty list. */
async function existingRecords(io, food) {
  const parsed = JSON.parse(await io.readText(PRODUCTS_FILE));
  if (!Array.isArray(parsed) || !parsed.every(food.isFoodRecord)) {
    throw new Error(`${PRODUCTS_FILE} does not hold a list of records. Fix or empty it first`);
  }
  const byGtin = new Map();
  for (const record of parsed) {
    const gtin14 = food.toGtin14(record.code);
    if (gtin14 === null) throw new Error(`${PRODUCTS_FILE} holds a record with the invalid code ${record.code}`);
    byGtin.set(gtin14, record);
  }
  return byGtin;
}

/** Checked before the first request, so a run never fetches what it then cannot record. */
function requireReadmeLines(readme) {
  if (!RECORDS_LINE.test(readme) || !COMPARED_LINE.test(readme)) {
    throw new Error(`${README_FILE} has lost its "Records:" or "Compared with the pack in hand:" line`);
  }
}

/** Sets the count and withdraws any earlier claim that a person compared the records. */
function updatedReadme(readme, count, today) {
  return readme
    .replace(RECORDS_LINE, `Records: ${count}`)
    .replace(COMPARED_LINE, `Compared with the pack in hand: not yet. Fetched ${today}. A person compares every record with its pack, then signs this line.`);
}

/**
 * @param {readonly string[]} argv
 * @param {Partial<SnapshotIo>} [overrides]
 * @returns {Promise<number>} the exit code
 */
export async function run(argv, overrides = {}) {
  const io = { ...SYSTEM, ...overrides };
  const args = parseArgs(argv);
  if (args.help) {
    io.out(USAGE);
    return EXIT.ok;
  }
  const refused = refusal(args);
  if (refused !== null) {
    io.err(`snapshot: ${refused}`);
    io.err(USAGE);
    return EXIT.refused;
  }

  const typed = [...args.codes, ...(args.codesFile === null ? [] : codesInFile(await io.readText(args.codesFile)))];
  if (typed.length === 0) {
    io.err('snapshot: refused: no barcodes given');
    return EXIT.refused;
  }
  const food = await io.loadFood();
  const invalid = typed.filter((code) => food.toGtin14(code) === null);
  if (invalid.length > 0) {
    io.err(`snapshot: refused: not a valid barcode (8, 12, 13 or 14 digits with a correct check digit): ${invalid.join(', ')}`);
    return EXIT.refused;
  }
  // One request per product: a UPC-A typed with and without its leading zero is one product.
  const wanted = [...new Set(typed.map((code) => food.toGtin14(code)))];

  const records = await existingRecords(io, food);
  const readme = await io.readText(README_FILE);
  requireReadmeLines(readme);
  const { version } = JSON.parse(await io.readText(PACKAGE_FILE));
  const agent = userAgent(version, args.contact);
  io.out(`snapshot: ${wanted.length} request(s) to world.openfoodfacts.org as "${agent}", ${PACE_MS / 1000} s apart`);

  const notFound = [];
  let found = 0;
  for (const [index, gtin14] of wanted.entries()) {
    if (index > 0) await io.sleep(PACE_MS);
    const digits = food.toQueryDigits(gtin14);
    const result = await fetchOne(digits, gtin14, agent, io, food);
    if (result.kind === 'found') {
      records.set(gtin14, result.record);
      found += 1;
      io.out(`  found    ${digits}  ${result.record.name ?? '(no product name)'}`);
    } else {
      notFound.push(digits);
      io.out(`  ${result.kind === 'missing' ? 'missing ' : 'failed  '} ${digits}${result.kind === 'failed' ? `  ${result.why}` : ''}`);
    }
  }

  if (found > 0) {
    const sorted = [...records.keys()].sort().map((gtin14) => records.get(gtin14));
    await io.writeText(PRODUCTS_FILE, `${JSON.stringify(sorted, null, 2)}\n`);
    await io.writeText(README_FILE, updatedReadme(readme, sorted.length, io.today()));
    io.out(`snapshot: wrote ${sorted.length} record(s) to ${PRODUCTS_FILE}`);
    io.out(`snapshot: next, a person compares every record with its pack and signs the line in ${README_FILE}`);
  } else {
    io.out('snapshot: nothing found, nothing written');
  }
  if (notFound.length > 0) io.err(`snapshot: not in the snapshot: ${notFound.join(', ')}`);
  return notFound.length === 0 ? EXIT.ok : EXIT.incomplete;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = await run(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`snapshot FAIL: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = EXIT.incomplete;
  }
}
