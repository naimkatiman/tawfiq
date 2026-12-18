// The one place the response-header policy lives (spec 9.6).
//
//   node scripts/headers.mjs                  write public/_headers
//   node scripts/headers.mjs --check [file]   verify a _headers file (default public/_headers)
//
// vite.config.ts imports `previewHeaders` so `vite preview` serves the same policy that
// Cloudflare serves from `_headers`; Vite's preview server does not read that file.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const CSP_DIRECTIVES = Object.freeze([
  ['default-src', "'self'"],
  // The one privacy guarantee a judge can read in a header: nothing but this origin.
  ['connect-src', "'self'"],
  ['img-src', "'self' data: blob:"],
  ['media-src', "'self' blob: mediastream:"],
  ['script-src', "'self' 'wasm-unsafe-eval'"],
  ['style-src', "'self' 'unsafe-inline'"],
  ['worker-src', "'self' blob:"],
  ['font-src', "'self'"],
  ['frame-ancestors', "'none'"],
]);

const PERMISSIONS = [
  'camera=(self)',
  'geolocation=(self)',
  'accelerometer=(self)',
  'gyroscope=(self)',
  'magnetometer=(self)',
].join(', ');

const CSP = CSP_DIRECTIVES.map(([name, value]) => `${name} ${value}`).join('; ');
const CSP_NAME = 'Content-Security-Policy';
const PERMISSIONS_NAME = 'Permissions-Policy';
const CACHE_CONTROL_NAME = 'Cache-Control';
// Keeps Workers' default revalidation while instructing edge proxies (Cloudflare Web Analytics) not to rewrite HTML.
const CACHE_CONTROL = 'public, max-age=0, must-revalidate, no-transform';
const ROUTE = '/*';

/** @type {Readonly<Record<string, string>>} */
export const previewHeaders = Object.freeze({
  [CSP_NAME]: CSP,
  [PERMISSIONS_NAME]: PERMISSIONS,
  [CACHE_CONTROL_NAME]: CACHE_CONTROL,
});

/** Cloudflare `_headers` text: one route, one indented line per header. */
export function renderHeadersFile() {
  const lines = Object.entries(previewHeaders).map(([name, value]) => `  ${name}: ${value}`);
  return `${ROUTE}\n${lines.join('\n')}\n`;
}

/** Header lines that sit under the `/*` route of a `_headers` text, by lower-case name. */
function headersUnderRoute(text) {
  const found = new Map();
  let inRoute = false;
  for (const raw of text.split(/\r?\n/)) {
    if (raw.trim() === '') continue;
    if (!/^\s/.test(raw)) {
      inRoute = raw.trim() === ROUTE;
      continue;
    }
    if (!inRoute) continue;
    const colon = raw.indexOf(':');
    if (colon < 0) continue;
    found.set(raw.slice(0, colon).trim().toLowerCase(), raw.slice(colon + 1).trim());
  }
  return found;
}

function parseDirectives(csp) {
  const map = new Map();
  for (const part of csp.split(';')) {
    const trimmed = part.trim();
    if (trimmed === '') continue;
    const space = trimmed.indexOf(' ');
    const name = space < 0 ? trimmed : trimmed.slice(0, space);
    map.set(name, space < 0 ? '' : trimmed.slice(space + 1).trim());
  }
  return map;
}

/**
 * Compares a `_headers` text with the policy above. Exact on purpose: a widened
 * connect-src or a script-src with unsafe-eval must fail, not merely be noticed.
 * @param {string} text
 * @returns {{ ok: boolean, problems: string[] }}
 */
export function checkHeadersText(text) {
  const problems = [];
  const headers = headersUnderRoute(text);

  const csp = headers.get(CSP_NAME.toLowerCase());
  if (csp === undefined) {
    problems.push(`no ${CSP_NAME} under ${ROUTE}`);
  } else {
    const actual = parseDirectives(csp);
    for (const [name, expected] of CSP_DIRECTIVES) {
      const got = actual.get(name);
      if (got === undefined) problems.push(`${name} is missing`);
      else if (got !== expected) problems.push(`${name} is "${got}", expected "${expected}"`);
    }
    for (const name of actual.keys()) {
      if (!CSP_DIRECTIVES.some(([known]) => known === name)) problems.push(`unexpected directive ${name}`);
    }
  }

  const permissions = headers.get(PERMISSIONS_NAME.toLowerCase());
  if (permissions === undefined) problems.push(`no ${PERMISSIONS_NAME} under ${ROUTE}`);
  else if (permissions !== PERMISSIONS) problems.push(`${PERMISSIONS_NAME} is "${permissions}", expected "${PERMISSIONS}"`);

  const cacheControl = headers.get(CACHE_CONTROL_NAME.toLowerCase());
  if (cacheControl === undefined) problems.push(`no ${CACHE_CONTROL_NAME} under ${ROUTE}`);
  else if (cacheControl !== CACHE_CONTROL) problems.push(`${CACHE_CONTROL_NAME} is "${cacheControl}", expected "${CACHE_CONTROL}"`);

  return { ok: problems.length === 0, problems };
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_FILE = resolve(ROOT, 'public', '_headers');

function runCli(args) {
  const checkAt = args.indexOf('--check');
  if (checkAt < 0) {
    mkdirSync(dirname(DEFAULT_FILE), { recursive: true });
    writeFileSync(DEFAULT_FILE, renderHeadersFile(), 'utf8');
    process.stdout.write(`headers written: public/_headers (${Object.keys(previewHeaders).length} headers on ${ROUTE})\n`);
    return 0;
  }
  const given = args[checkAt + 1];
  const file = given && !given.startsWith('--') ? resolve(process.cwd(), given) : DEFAULT_FILE;
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    process.stderr.write(`headers FAIL: cannot read ${file}: ${error.code ?? error.message}\n`);
    return 1;
  }
  const { ok, problems } = checkHeadersText(text);
  if (!ok) {
    process.stderr.write(`headers FAIL in ${file}:\n${problems.map((p) => `  ${p}`).join('\n')}\n`);
    return 1;
  }
  process.stdout.write("headers ok: connect-src 'self'\n");
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = runCli(process.argv.slice(2));
}
