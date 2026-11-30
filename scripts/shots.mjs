// Renders one PNG per screen state at a fixed phone viewport, so every round compares identical framing.
// Usage: node scripts/shots.mjs --out cook/stills/r01 [--base http://localhost:5173] [--only S01,S02]
// Shot states live in scripts/shots.config.json. The app reads ?shot=<state>&t=<ms> and freezes there.
import { chromium } from 'playwright-core';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const args = { out: '', base: 'http://localhost:5173', only: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    if (key === '--out' && value) args.out = value;
    if (key === '--base' && value) args.base = value;
    if (key === '--only' && value) args.only = value.split(',');
  }
  if (!args.out) throw new Error('Missing --out <directory>');
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = JSON.parse(await readFile(join(here, 'shots.config.json'), 'utf8'));
  const shots = config.shots.filter((s) => args.only.length === 0 || args.only.includes(s.id));
  if (shots.length === 0) throw new Error('No shots selected');
  const outDir = resolve(args.out);
  await mkdir(outDir, { recursive: true });

  // System Chrome with a synthetic camera, so camera screens render without a real device or a prompt.
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });
  const failures = [];
  try {
    const context = await browser.newContext({
      viewport: config.viewport,
      deviceScaleFactor: config.deviceScaleFactor,
      isMobile: true,
      hasTouch: true,
      permissions: ['camera', 'geolocation'],
      geolocation: config.geolocation,
    });
    for (const shot of shots) {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      const url = `${args.base}/?shot=${encodeURIComponent(shot.state)}&t=${shot.t ?? 0}`;
      await page.goto(url, { waitUntil: 'networkidle' });
      // The app sets this flag once the frozen frame has been drawn.
      await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 }).catch(() => {
        errors.push('shot never signalled ready');
      });
      const file = join(outDir, `${shot.id}.png`);
      await page.screenshot({ path: file });
      await page.close();
      if (errors.length > 0) failures.push({ id: shot.id, errors });
      console.log(`${shot.id} ${shot.state} -> ${file}${errors.length ? ` (${errors.length} errors)` : ''}`);
    }
  } finally {
    await browser.close();
  }
  if (failures.length > 0) {
    for (const f of failures) console.error(`FAIL ${f.id}: ${f.errors.join(' | ')}`);
    process.exit(1);
  }
  console.log(`shots rendered: ${shots.length}, clean`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
