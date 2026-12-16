// Combined hackathon submission readiness audit: checks repository hygiene, required docs,
// CSP headers, pitch artifacts, G19 silent clips, and live human-gated status (zero fabrication).
//
//   node scripts/submission-check.mjs                 audit automated + report human-gated items
//   node scripts/submission-check.mjs --ci            clean CI runner mode (skips local-only judges/ and cook/)
//   node scripts/submission-check.mjs --json          machine-readable report
//   node scripts/submission-check.mjs --strict-human  also exit 1 if human-gated items remain pending
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkHeadersText } from './headers.mjs';
import { summarizeLedger } from './phone-lab.mjs';
import { auditReview } from './review-status.mjs';
import { loadSessions, summarizeSessions } from './validation-report.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const REPO_FILES = [
  'README.md',
  'LICENSE',
  'docs/index.html',
  'docs/plans/2026-11-30-tawfiq-v1-spec.md',
  'docs/review/scholar-review-packet.md',
  'docs/review/ustaz-review.html',
  'docs/review/clinician-review-packet.md',
  'docs/validation/user-study-protocol.md',
  'docs/validation/sessions.csv',
  'docs/validation/field-logger.html',
  'docs/validation/device-check.html',
  'docs/validation/device-checks.md',
  'docs/validation/device-checks.json',
  'docs/submission/HACKATHON_SUBMISSION.md',
];

const LOCAL_PITCH_EXPORTS = [
  'judges/Tawfiq.html',
  'judges/Presenter.md',
  'judges/Tawfiq-60s.mp4',
  'judges/Tawfiq-Judges.mp4',
];

const COMMITTED_G19_CLIPS = [
  'docs/validation/clips/clip-food-stop-notext.mp4',
  'docs/validation/clips/clip-prayer-result-notext.mp4',
  'docs/validation/clips/clip-food-ask-notext.mp4',
];

const LOCAL_G19_CLIPS = [
  'cook/stills/g19-clips/clip-food-stop-notext.mp4',
  'cook/stills/g19-clips/clip-prayer-result-notext.mp4',
  'cook/stills/g19-clips/clip-food-ask-notext.mp4',
];

const FORBIDDEN_TRACKED = [
  /^\.env($|\.(?!example|draft|review))/,
  /^\.dev\.vars$/,
  /^\.scratch-/,
  /^cook\//,
  /^\.unlazy\//,
];

export function parseArgs(argv) {
  const args = { ci: false, json: false, strictHuman: false };
  for (const raw of argv) {
    if (raw === '--ci') args.ci = true;
    else if (raw === '--json') args.json = true;
    else if (raw === '--strict-human') args.strictHuman = true;
    else throw new Error(`Unknown option ${raw}`);
  }
  return args;
}

function checkTrackedHygiene() {
  const res = spawnSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8', shell: false });
  if (res.status !== 0) return { ok: false, issues: ['git ls-files failed'] };
  const tracked = (res.stdout ?? '').split(/\r?\n/).filter(Boolean);
  const issues = tracked.filter((file) => FORBIDDEN_TRACKED.some((pattern) => pattern.test(file)));
  return { ok: issues.length === 0, issues };
}

function checkDistHeaders() {
  const path = join(ROOT, 'dist', '_headers');
  if (!existsSync(path)) return { ok: false, detail: 'dist/_headers missing (run pnpm build:review)' };
  const result = checkHeadersText(readFileSync(path, 'utf8'));
  return { ok: result.ok, detail: result.ok ? "connect-src 'self' verified" : result.problems.join('; ') };
}

function checkOffSnapshotConsistency() {
  const jsonPath = join(ROOT, 'data', 'off-snapshot', 'products.json');
  const readmePath = join(ROOT, 'data', 'off-snapshot', 'README.md');
  if (!existsSync(jsonPath) || !existsSync(readmePath)) return { ok: false, detail: 'snapshot files missing' };
  const records = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const readme = readFileSync(readmePath, 'utf8');
  const match = /^Records:\s*(\d+)/m.exec(readme);
  const stated = match ? Number(match[1]) : -1;
  const ok = Array.isArray(records) && stated === records.length;
  return { ok, count: Array.isArray(records) ? records.length : -1, detail: ok ? `${records.length} records (matches README)` : `mismatch: products.json=${records.length}, README=${stated}` };
}

function checkWorkerContact() {
  const workerPath = join(ROOT, 'worker', 'index.ts');
  const text = readFileSync(workerPath, 'utf8');
  const placeholder = text.includes('.invalid') || text.includes('CONTACT_PENDING_N4');
  return { placeholder, detail: placeholder ? 'placeholder mailbox still present in worker/index.ts (owner action N4)' : 'real Open Food Facts contact email configured in worker/index.ts' };
}

function checkFiles(paths) {
  const missing = [];
  const present = [];
  for (const rel of paths) {
    const abs = join(ROOT, rel);
    if (!existsSync(abs) || statSync(abs).size === 0) missing.push(rel);
    else present.push(rel);
  }
  return { ok: missing.length === 0, present, missing };
}

async function runAudit({ ci = false } = {}) {
  const repoFiles = checkFiles(REPO_FILES);
  const committedClips = checkFiles(COMMITTED_G19_CLIPS);
  const localPitch = ci ? { ok: true, present: [], missing: [] } : checkFiles(LOCAL_PITCH_EXPORTS);
  const localClips = ci ? { ok: true, present: [], missing: [] } : checkFiles(LOCAL_G19_CLIPS);
  const headers = checkDistHeaders();
  const hygiene = checkTrackedHygiene();
  const snapshot = checkOffSnapshotConsistency();
  const workerContact = checkWorkerContact();

  const review = await auditReview({ checkUrls: false });
  const sessionsLoaded = loadSessions();
  const validation = sessionsLoaded.ok ? summarizeSessions(sessionsLoaded.sessions) : null;
  const devices = summarizeLedger();

  const automatedChecks = [
    { id: 'repo_files', ok: repoFiles.ok, detail: repoFiles.ok ? `${repoFiles.present.length}/${REPO_FILES.length} present` : `missing: ${repoFiles.missing.join(', ')}` },
    { id: 'g19_clips_hosted', ok: committedClips.ok, detail: committedClips.ok ? `${committedClips.present.length}/${COMMITTED_G19_CLIPS.length} non-empty MP4 clips in docs/validation/clips/` : `missing: ${committedClips.missing.join(', ')}` },
    {
      id: 'local_pitch_exports',
      ok: localPitch.ok,
      detail: ci
        ? 'skipped in --ci (untracked local presentation exports)'
        : (localPitch.ok ? `${localPitch.present.length}/${LOCAL_PITCH_EXPORTS.length} local presentation files present` : `missing locally: ${localPitch.missing.join(', ')}`),
    },
    {
      id: 'g19_clips_local',
      ok: localClips.ok,
      detail: ci
        ? 'skipped in --ci (gitignored cook/ build output)'
        : (localClips.ok ? `${localClips.present.length}/${LOCAL_G19_CLIPS.length} non-empty MP4 clips in cook/stills/g19-clips/` : `missing: ${localClips.missing.join(', ')}`),
    },
    { id: 'dist_headers', ok: headers.ok, detail: headers.detail },
    { id: 'git_hygiene', ok: hygiene.ok, detail: hygiene.ok ? 'no secrets, scratch, or cook/ files tracked' : `forbidden tracked files: ${hygiene.issues.join(', ')}` },
    { id: 'off_snapshot', ok: snapshot.ok, detail: snapshot.detail },
    { id: 'sessions_csv_schema', ok: sessionsLoaded.ok, detail: sessionsLoaded.ok ? 'valid CSV header and rows' : sessionsLoaded.problems.join('; ') },
    { id: 'device_ledger_schema', ok: devices.ok, detail: devices.ok ? 'valid device ledger JSON' : devices.error },
  ];

  const humanGates = [
    {
      id: 'scholar_priority1',
      done: review.summary.priority1Unapproved === 0,
      detail: `Priority 1 Prayer Hero strings approved: ${review.summary.priority1Approved}/${review.summary.priority1Reachable} (total G21 reachable: ${review.summary.rulesetStringsReachableApproved}/${review.summary.rulesetStringsReachable})`,
    },
    {
      id: 'user_study_20',
      done: Boolean(validation?.targetMet && validation?.g19.gatePassed),
      detail: validation
        ? `Participants: ${validation.totalParticipants}/${validation.targetRange[0]}-${validation.targetRange[1]}, Gate G19=${validation.g19.gatePassed ? 'pass' : 'pending'}`
        : 'sessions.csv invalid',
    },
    {
      id: 'physical_phones',
      done: Boolean(devices.ok && devices.verifiedDevices === devices.totalDevices),
      detail: devices.ok ? `Physical devices verified: ${devices.verifiedDevices}/${devices.totalDevices} (iPhone + Android)` : 'device ledger unreadable',
    },
    {
      id: 'worker_contact_n4',
      done: !workerContact.placeholder,
      detail: workerContact.detail,
    },
  ];

  return {
    automatedOk: automatedChecks.every((check) => check.ok),
    humanComplete: humanGates.every((gate) => gate.done),
    automatedChecks,
    humanGates,
  };
}

function formatText(report) {
  const lines = ['Tawfiq Hackathon Submission Readiness Audit', '', 'Automated repository & artifact checks:'];
  for (const check of report.automatedChecks) {
    lines.push(`  [${check.ok ? 'PASS' : 'FAIL'}] ${check.id.padEnd(22)} ${check.detail}`);
  }
  lines.push('', 'Human-gated credibility items (must be completed by real reviewers/testers):');
  for (const gate of report.humanGates) {
    lines.push(`  [${gate.done ? 'DONE' : 'OPEN'}] ${gate.id.padEnd(22)} ${gate.detail}`);
  }
  const openCount = report.humanGates.filter((gate) => !gate.done).length;
  lines.push(
    '',
    `submission check: automated=${report.automatedOk ? 'ok' : 'FAIL'}, human gates open=${openCount}/${report.humanGates.length}`,
  );
  return `${lines.join('\n')}\n`;
}

async function main(argv) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`submission-check FAIL: ${error.message}\n`);
    return 1;
  }

  const report = await runAudit({ ci: args.ci });
  if (args.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else process.stdout.write(formatText(report));

  if (!report.automatedOk) return 1;
  if (args.strictHuman && !report.humanComplete) return 1;
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2));
}
