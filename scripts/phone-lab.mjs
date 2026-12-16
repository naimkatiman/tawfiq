// Physical phone lab helper (spec 9.7 and Gate G14): Android USB `adb reverse`,
// iPhone LAN HTTPS static server under the exact CSP/Permissions headers, and device ledger audit.
//
//   node scripts/phone-lab.mjs                       inspect tools, LAN IPs, USB devices, and ledger
//   node scripts/phone-lab.mjs --android [--port N]  configure `adb reverse` for Android Chrome over USB
//   node scripts/phone-lab.mjs --iphone [--port N]   serve dist/ over self-signed HTTPS for iPhone Safari
//   node scripts/phone-lab.mjs --gen-cert-only       generate self-signed LAN cert in .scratch-phone-cert/ and exit
//   node scripts/phone-lab.mjs --check-ledger [--json] [--strict]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer as createHttpsServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { previewHeaders } from './headers.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = resolve(ROOT, 'dist');
const CERT_DIR = resolve(ROOT, '.scratch-phone-cert');
const LEDGER_FILE = resolve(ROOT, 'docs', 'validation', 'device-checks.json');
const DEFAULT_PORT = 4173;
const EXPO_DRAFT_URL = 'https://tawfiq-preview--ggv0nngmfh.expo.app/';

const MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.map': 'application/json; charset=utf-8',
});

export function parseArgs(argv) {
  const args = { mode: 'status', port: DEFAULT_PORT, json: false, strict: false };
  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    if (raw === '--status') args.mode = 'status';
    else if (raw === '--android') args.mode = 'android';
    else if (raw === '--iphone') args.mode = 'iphone';
    else if (raw === '--gen-cert-only') args.mode = 'gen-cert-only';
    else if (raw === '--check-ledger') args.mode = 'ledger';
    else if (raw === '--json') args.json = true;
    else if (raw === '--strict') args.strict = true;
    else if (raw === '--port') {
      const next = Number(argv[i + 1]);
      if (!Number.isInteger(next) || next < 1024 || next > 65535) throw new Error('--port must be an integer 1024..65535');
      args.port = next;
      i += 1;
    } else {
      throw new Error(`Unknown option ${raw}`);
    }
  }
  return args;
}

export function lanAddresses() {
  const found = [];
  const nets = networkInterfaces();
  for (const [name, entries] of Object.entries(nets)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) found.push({ iface: name, address: entry.address });
    }
  }
  return found;
}

function runTool(cmd, args) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', shell: false });
  return {
    found: res.error?.code !== 'ENOENT',
    status: res.status ?? 1,
    stdout: (res.stdout ?? '').trim(),
    stderr: (res.stderr ?? '').trim(),
    error: res.error ? res.error.message : null,
  };
}

function parseAdbDevices(stdout) {
  const devices = [];
  for (const line of stdout.split(/\r?\n/).slice(1)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const [serial, state] = trimmed.split(/\s+/);
    if (serial && state) devices.push({ serial, state });
  }
  return devices;
}

function ensureSelfSignedCert(ips) {
  mkdirSync(CERT_DIR, { recursive: true });
  const keyPath = join(CERT_DIR, 'key.pem');
  const certPath = join(CERT_DIR, 'cert.pem');
  const sanEntries = ['DNS:localhost', 'IP:127.0.0.1', ...ips.map((ip) => `IP:${ip.address}`)];
  const subjectAltName = `subjectAltName=${sanEntries.join(',')}`;
  const res = runTool('openssl', [
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-sha256',
    '-days',
    '7',
    '-nodes',
    '-keyout',
    keyPath,
    '-out',
    certPath,
    '-subj',
    '/CN=tawfiq-local-lab',
    '-addext',
    subjectAltName,
  ]);
  if (!res.found) throw new Error('openssl is not on PATH');
  if (res.status !== 0) throw new Error(`openssl failed (${res.status}): ${res.stderr || res.stdout}`);
  return { keyPath, certPath, sanEntries };
}

function printTestUrls(base) {
  const lines = [
    `  Live draft app   : ${base}/`,
    `  Reviewer preview : ${base}/?review=1`,
    `  G14 food-proceed : ${base}/?perf=food-proceed`,
    `  G14 food-look    : ${base}/?perf=food-look`,
    `  G14 qibla-find   : ${base}/?perf=qibla-find`,
    `  G14 prayer-frame : ${base}/?perf=prayer-framing`,
  ];
  return lines.join('\n');
}

export function summarizeLedger(filePath = LEDGER_FILE) {
  if (!existsSync(filePath)) return { ok: false, error: `missing ${filePath}` };
  const data = JSON.parse(readFileSync(filePath, 'utf8'));
  const devices = Object.entries(data.devices ?? {}).map(([key, device]) => {
    const g14 = Object.entries(device.g14 ?? {});
    const g14Done = g14.filter(([, row]) => row.status === 'pass' || row.status === 'fail').length;
    const g14Pass = g14.filter(([, row]) => row.status === 'pass').length;
    const checks = Object.entries(device.checks ?? {});
    const checksDone = checks.filter(([, row]) => row.status === 'pass' || row.status === 'fail' || row.status === 'na').length;
    const checksPass = checks.filter(([, row]) => row.status === 'pass').length;
    return {
      key,
      label: device.label,
      status: device.status,
      deviceModel: device.deviceModel,
      osVersion: device.osVersion,
      browserVersion: device.browserVersion,
      g14Done,
      g14Pass,
      g14Total: g14.length,
      checksDone,
      checksPass,
      checksTotal: checks.length,
    };
  });
  const verifiedDevices = devices.filter((device) => device.status === 'verified').length;
  return { ok: true, updatedAt: data.updatedAt, verifiedDevices, totalDevices: devices.length, devices };
}

function serveHttps(port, { keyPath, certPath }, ips) {
  if (!existsSync(join(DIST_DIR, 'index.html'))) {
    throw new Error('dist/index.html is missing. Run `pnpm build:review` first.');
  }
  const server = createHttpsServer(
    { key: readFileSync(keyPath), cert: readFileSync(certPath) },
    (req, res) => {
      const urlPath = new URL(req.url ?? '/', `https://localhost:${port}`).pathname;
      const decoded = decodeURIComponent(urlPath);
      const safeRel = decoded.replace(/^\/+/, '');
      let target = resolve(DIST_DIR, safeRel);
      if (!target.startsWith(DIST_DIR)) {
        res.writeHead(403, previewHeaders);
        res.end('Forbidden');
        return;
      }
      if (!existsSync(target) || statSync(target).isDirectory()) {
        target = join(DIST_DIR, 'index.html');
      }
      const ext = extname(target).toLowerCase();
      res.writeHead(200, {
        ...previewHeaders,
        'Content-Type': MIME[ext] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(readFileSync(target));
    },
  );
  server.listen(port, '0.0.0.0', () => {
    process.stdout.write(`Tawfiq iPhone HTTPS Lab serving dist/ on port ${port} (exact CSP + Permissions-Policy headers)\n`);
    for (const ip of ips) {
      process.stdout.write(`\nInterface ${ip.iface}:\n${printTestUrls(`https://${ip.address}:${port}`)}\n`);
    }
    process.stdout.write(`\nNotes for iPhone Safari (Spec U22):\n`);
    process.stdout.write('  1. Connect iPhone to the same Wi-Fi LAN.\n');
    process.stdout.write('  2. Open the https://<LAN-IP> URL above and accept the self-signed warning ("Show Details -> visit this website").\n');
    process.stdout.write(`  3. Record whether camera + Service Worker work (U22). If Safari blocks SW on self-signed TLS, use hosted HTTPS: ${EXPO_DRAFT_URL}\n`);
    process.stdout.write('  4. Press Ctrl+C to stop.\n');
  });
}

function main(argv) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`phone-lab FAIL: ${error.message}\n`);
    return 1;
  }

  const ips = lanAddresses();

  if (args.mode === 'ledger') {
    const ledger = summarizeLedger();
    if (!ledger.ok) {
      process.stderr.write(`phone-lab FAIL: ${ledger.error}\n`);
      return 1;
    }
    if (args.json) {
      process.stdout.write(`${JSON.stringify(ledger, null, 2)}\n`);
    } else {
      process.stdout.write(`Tawfiq Physical Device Ledger (${ledger.verifiedDevices}/${ledger.totalDevices} devices verified)\n`);
      for (const dev of ledger.devices) {
        process.stdout.write(
          `  [${dev.status.toUpperCase().padEnd(8)}] ${dev.label.padEnd(16)} G14 ${dev.g14Pass}/${dev.g14Total} pass  checks ${dev.checksPass}/${dev.checksTotal} pass  model=${dev.deviceModel ?? 'untested'}\n`,
        );
      }
      process.stdout.write(`device ledger: ${ledger.verifiedDevices}/${ledger.totalDevices} devices verified\n`);
    }
    if (args.strict && ledger.verifiedDevices < ledger.totalDevices) return 1;
    return 0;
  }

  if (args.mode === 'gen-cert-only') {
    const cert = ensureSelfSignedCert(ips);
    process.stdout.write(`phone-lab cert ok: ${cert.certPath} (${cert.sanEntries.join(', ')})\n`);
    return 0;
  }

  if (args.mode === 'android') {
    const devicesRes = runTool('adb', ['devices']);
    if (!devicesRes.found) {
      process.stderr.write('phone-lab FAIL: adb not found on PATH\n');
      return 1;
    }
    const devices = parseAdbDevices(devicesRes.stdout);
    const ready = devices.filter((item) => item.state === 'device');
    if (ready.length === 0) {
      process.stderr.write(
        `phone-lab: no authorized Android device over USB (saw: ${devices.length === 0 ? 'none' : devices.map((d) => `${d.serial}:${d.state}`).join(', ')}).\n` +
          'Enable USB debugging on the Android phone, connect USB, accept the RSA prompt, then re-run.\n',
      );
      return 1;
    }
    const rev = runTool('adb', ['reverse', `tcp:${args.port}`, `tcp:${args.port}`]);
    if (rev.status !== 0) {
      process.stderr.write(`phone-lab FAIL: adb reverse failed: ${rev.stderr || rev.stdout}\n`);
      return 1;
    }
    process.stdout.write(`adb reverse ok: tcp:${args.port} -> tcp:${args.port} (${ready.map((d) => d.serial).join(', ')})\n`);
    process.stdout.write('Ensure `pnpm build:review && pnpm preview` is running on this laptop, then open on Android Chrome:\n');
    process.stdout.write(`${printTestUrls(`http://localhost:${args.port}`)}\n`);
    return 0;
  }

  if (args.mode === 'iphone') {
    const cert = ensureSelfSignedCert(ips);
    serveHttps(args.port, cert, ips);
    return 0;
  }

  // Default: status mode
  const adb = runTool('adb', ['devices']);
  const openssl = runTool('openssl', ['version']);
  const devices = adb.found ? parseAdbDevices(adb.stdout) : [];
  const ledger = summarizeLedger();

  process.stdout.write('Tawfiq Physical Phone Lab Status\n');
  process.stdout.write(`  dist/ build  : ${existsSync(join(DIST_DIR, 'index.html')) ? 'present' : 'missing (run pnpm build:review)'}\n`);
  process.stdout.write(`  adb          : ${adb.found ? `installed (USB devices: ${devices.length === 0 ? 'none connected' : devices.map((d) => `${d.serial}:${d.state}`).join(', ')})` : 'not found'}\n`);
  process.stdout.write(`  openssl      : ${openssl.found ? openssl.stdout : 'not found'}\n`);
  process.stdout.write(`  LAN IPv4     : ${ips.length === 0 ? 'none' : ips.map((ip) => `${ip.iface}=${ip.address}`).join(', ')}\n`);
  process.stdout.write(`  Hosted draft : ${EXPO_DRAFT_URL}\n`);
  if (ledger.ok) {
    process.stdout.write(`  Device ledger: ${ledger.verifiedDevices}/${ledger.totalDevices} devices verified (docs/validation/device-checks.json)\n`);
  }
  process.stdout.write('\nCommands:\n');
  process.stdout.write(`  Android USB  : pnpm preview  (then)  node scripts/phone-lab.mjs --android --port ${args.port}\n`);
  process.stdout.write(`  iPhone LAN   : node scripts/phone-lab.mjs --iphone --port ${args.port}\n`);
  process.stdout.write('  Ledger audit : node scripts/phone-lab.mjs --check-ledger\n');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
