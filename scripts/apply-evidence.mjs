// Strictly validates and imports genuine human evidence exported from the Tawfiq field tools
// (ustaz-review.html, field-logger.html, device-check.html). Defaults to dry-run preview; pass
// --write to save changes. Refuses placeholders, AI reviewer names, or incomplete verifications.
//
//   node scripts/apply-evidence.mjs scholar  <signoff.json>      [--write]
//   node scripts/apply-evidence.mjs sessions <exported.csv>      [--write]
//   node scripts/apply-evidence.mjs device   <device-export.json> [--write]
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { summarizeLedger } from './phone-lab.mjs';
import { formatMarkdown, loadSessions, summarizeSessions } from './validation-report.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SESSIONS_FILE = resolve(ROOT, 'docs', 'validation', 'sessions.csv');
const LEDGER_FILE = resolve(ROOT, 'docs', 'validation', 'device-checks.json');
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const SESSION_COLS = [
  'participant_id',
  'date',
  'lang',
  'device_os',
  'waswas_experience',
  'g19_proceed_ok',
  'g19_stop_ok',
  'g19_ask_ok',
  'prayer_flow_ok',
  'source_opened',
  'second_tap_reaction',
  'referral_understood',
  'draft_notice_understood',
  'would_help_walk_away',
  'calm_score_1_5',
  'bm_natural_1_5',
  'friction_note',
  'quote',
];

const PITCH_CHECKS = [
  'pitchPrayerFirstTap',
  'pitchSecondTapSealed',
  'pitchSourceViewArabic',
  'pitchReferralFlow',
  'pitchMalayToggle',
];

const VALID_CHECK_STATUS = new Set(['pending', 'pass', 'fail', 'na']);
const VALID_G14_STATUS = new Set(['pending', 'pass', 'fail']);
const VALID_DEVICE_STATUS = new Set(['pending', 'verified', 'failed']);

const USAGE = `usage:
  node scripts/apply-evidence.mjs scholar  <signoff.json>       [--write]
  node scripts/apply-evidence.mjs sessions <exported.csv>       [--write]
  node scripts/apply-evidence.mjs device   <device-export.json> [--write]
`;

export function parseArgs(argv) {
  const args = { kind: null, input: null, write: false };
  for (const raw of argv) {
    if (raw === '--write') args.write = true;
    else if (raw === '--help' || raw === '-h') args.kind = 'help';
    else if (raw.startsWith('-')) throw new Error(`Unknown option ${raw}`);
    else if (args.kind === null) args.kind = raw;
    else if (args.input === null) args.input = raw;
    else throw new Error(`Unexpected extra argument ${raw}`);
  }
  return args;
}

function csvEscape(value) {
  const s = String(value ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function validateScholarSignoff(rec) {
  const errors = [];
  if (!rec || typeof rec !== 'object') return ['payload is not a JSON object'];
  const name = typeof rec.reviewerName === 'string' ? rec.reviewerName.trim() : '';
  const creds = typeof rec.credentials === 'string' ? rec.credentials.trim() : '';
  const date = typeof rec.reviewDate === 'string' ? rec.reviewDate.trim() : '';
  const verdict = typeof rec.verdict === 'string' ? rec.verdict.trim() : '';

  if (!name) errors.push('reviewerName is required');
  if (/^ai:/i.test(name)) errors.push('reviewerName cannot start with ai: (Engine Law L11)');
  if (!creds) errors.push('credentials (tauliah/institution) is required');
  if (!ISO_DATE.test(date)) errors.push('reviewDate must be YYYY-MM-DD');
  if (verdict !== 'approved' && verdict !== 'approved_with_edits') {
    errors.push(`verdict must be "approved" or "approved_with_edits" (got "${verdict || 'empty'}")`);
  }
  if (!Array.isArray(rec.questions) || rec.questions.length === 0) {
    errors.push('questions array is required');
  } else {
    const answered = rec.questions.filter((q) => q && q.decision && q.decision !== 'unanswered');
    if (answered.length === 0) errors.push('at least one scholar question (SQ) must be answered');
  }
  return errors;
}

function formatScholarRecord(rec) {
  const rows = rec.questions.map((q) => `| ${q.code} | ${q.decision} | ${q.note || '-'} |`).join('\n');
  const edits = rec.questions.filter((q) => q.decision === 'edit' || q.decision === 'hold');
  const lines = [
    `# Tawfiq Scholar Review Sign-Off (${rec.reviewDate})`,
    '',
    `- Ruleset version: \`${rec.rulesetVersion || '2026.11.30-draft2'}\``,
    `- Reviewer: ${rec.reviewerName.trim()}`,
    `- Credentials: ${rec.credentials.trim()}`,
    `- Date: ${rec.reviewDate.trim()}`,
    `- Scope: ${rec.scope || 'Priority 1: Prayer Hero'}`,
    `- Overall verdict: **${rec.verdict}**`,
    `- Notes: ${rec.notes?.trim() || 'none'}`,
    '',
    '## Question Decisions',
    '',
    '| Code | Decision | Note |',
    '|---|---|---|',
    rows,
    '',
    '## Next Step (Spec + Ruleset Lockstep)',
    '',
    edits.length > 0
      ? `1. Apply the requested edits/holds (${edits.map((e) => e.code).join(', ')}) in \`docs/plans/2026-11-30-tawfiq-v1-spec.md\` first, then mirror exact wording in \`src/ruleset/ruleset.ts\`.\n2. Set \`review: { status: 'signed', reviewer: '${rec.reviewerName.trim()}', date: '${rec.reviewDate.trim()}' }\` and \`approvedBy: '${rec.reviewerName.trim()}'\` only on approved entries.\n3. Run \`pnpm test\` and \`node scripts/review-status.mjs --priority1\`.`
      : `1. Record this sign-off in \`docs/plans/2026-11-30-tawfiq-v1-spec.md\`.\n2. Set \`review: { status: 'signed', reviewer: '${rec.reviewerName.trim()}', date: '${rec.reviewDate.trim()}' }\` and \`approvedBy: '${rec.reviewerName.trim()}'\` on the reviewed Priority 1 entries (\`prayer.doubt-after-salam\`, \`prayer.cannot\`, \`notice.sealed\`, \`notice.handover\`, \`prayer.q.finished\`, \`prayer.q.sure\`) in \`src/ruleset/ruleset.ts\`.\n3. Run \`pnpm test\` and \`node scripts/review-status.mjs --priority1\`.`,
  ];
  return `${lines.join('\n')}\n`;
}

export function applyScholar(inputPath, write) {
  const rec = JSON.parse(readFileSync(resolve(process.cwd(), inputPath), 'utf8'));
  const errors = validateScholarSignoff(rec);
  if (errors.length > 0) return { ok: false, errors };
  const target = resolve(ROOT, 'docs', 'review', `signoff-${rec.reviewDate.trim()}.md`);
  const md = formatScholarRecord(rec);
  if (write) writeFileSync(target, md, 'utf8');
  return {
    ok: true,
    written: write,
    target,
    summary: `Scholar sign-off valid: ${rec.reviewerName.trim()} (${rec.verdict}, ${rec.reviewDate.trim()})`,
    preview: md,
  };
}

export function applySessions(inputPath, write, targetPath = SESSIONS_FILE) {
  const existing = loadSessions(targetPath);
  if (!existing.ok) return { ok: false, errors: [`existing sessions.csv invalid: ${existing.problems.join('; ')}`] };
  const incoming = loadSessions(resolve(process.cwd(), inputPath));
  if (!incoming.ok) return { ok: false, errors: incoming.problems };
  if (incoming.sessions.length === 0) return { ok: false, errors: ['incoming CSV contains 0 participant rows'] };

  const seen = new Set(existing.sessions.map((row) => row.participant_id));
  const added = [];
  const skipped = [];
  for (const row of incoming.sessions) {
    if (seen.has(row.participant_id)) {
      skipped.push(row.participant_id);
      continue;
    }
    seen.add(row.participant_id);
    added.push(row);
  }
  const merged = [...existing.sessions, ...added];
  if (write && added.length > 0) {
    const csv = [
      SESSION_COLS.join(','),
      ...merged.map((row) => SESSION_COLS.map((col) => csvEscape(row[col])).join(',')),
    ].join('\n');
    writeFileSync(targetPath, `${csv}\n`, 'utf8');
  }
  const summary = summarizeSessions(merged);
  return {
    ok: true,
    written: write && added.length > 0,
    addedCount: added.length,
    skippedIds: skipped,
    totalCount: merged.length,
    markdown: formatMarkdown(summary),
  };
}

export function validateDevicePayload(payload, ledger) {
  const errors = [];
  if (!payload || typeof payload !== 'object') return ['payload is not a JSON object'];
  const slot = payload.slot;
  if (slot !== 'iphone' && slot !== 'android') errors.push('slot must be "iphone" or "android"');
  const dev = payload.device;
  if (!dev || typeof dev !== 'object') return [...errors, 'device object is required'];
  if (!dev.deviceModel || typeof dev.deviceModel !== 'string' || !dev.deviceModel.trim()) errors.push('device.deviceModel is required');
  if (!dev.osVersion || typeof dev.osVersion !== 'string' || !dev.osVersion.trim()) errors.push('device.osVersion is required');
  if (!dev.browserVersion || typeof dev.browserVersion !== 'string' || !dev.browserVersion.trim()) errors.push('device.browserVersion is required');
  if (!ISO_DATE.test(String(dev.measuredAt ?? ''))) errors.push('device.measuredAt must be YYYY-MM-DD');
  if (!VALID_DEVICE_STATUS.has(dev.status)) errors.push(`device.status must be pending|verified|failed (got "${dev.status}")`);

  const template = slot === 'iphone' || slot === 'android' ? ledger.devices?.[slot] : null;
  if (template) {
    for (const key of Object.keys(template.g14)) {
      const row = dev.g14?.[key];
      if (!row || !VALID_G14_STATUS.has(row.status)) errors.push(`g14.${key}.status must be pending|pass|fail`);
    }
    for (const key of Object.keys(template.checks)) {
      const row = dev.checks?.[key];
      if (!row || !VALID_CHECK_STATUS.has(row.status)) errors.push(`checks.${key}.status must be pending|pass|fail|na`);
    }
    if (dev.status === 'verified') {
      const missingPitch = PITCH_CHECKS.filter((k) => dev.checks?.[k]?.status !== 'pass');
      if (missingPitch.length > 0) {
        errors.push(`cannot mark status="verified" while pitch checks are not pass: ${missingPitch.join(', ')}`);
      }
    }
  }
  return errors;
}

export function applyDevice(inputPath, write, ledgerPath = LEDGER_FILE) {
  const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8'));
  const payload = JSON.parse(readFileSync(resolve(process.cwd(), inputPath), 'utf8'));
  const errors = validateDevicePayload(payload, ledger);
  if (errors.length > 0) return { ok: false, errors };

  const updated = {
    ...ledger,
    updatedAt: payload.device.measuredAt,
    devices: {
      ...ledger.devices,
      [payload.slot]: {
        ...ledger.devices[payload.slot],
        ...payload.device,
      },
    },
  };
  if (write) writeFileSync(ledgerPath, `${JSON.stringify(updated, null, 2)}\n`, 'utf8');
  return {
    ok: true,
    written: write,
    slot: payload.slot,
    status: payload.device.status,
    deviceModel: payload.device.deviceModel,
    ledgerSummary: write ? summarizeLedger(ledgerPath) : null,
  };
}

function main(argv) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`apply-evidence FAIL: ${error.message}\n${USAGE}`);
    return 1;
  }
  if (!args.kind || args.kind === 'help') {
    process.stdout.write(USAGE);
    return 0;
  }
  if (!args.input) {
    process.stderr.write(`apply-evidence FAIL: missing input file path\n${USAGE}`);
    return 1;
  }

  if (args.kind === 'scholar') {
    const res = applyScholar(args.input, args.write);
    if (!res.ok) {
      process.stderr.write(`apply-evidence scholar FAIL:\n  - ${res.errors.join('\n  - ')}\n`);
      return 1;
    }
    process.stdout.write(`${res.summary}\n`);
    process.stdout.write(res.written ? `wrote: ${res.target}\n` : `dry-run (pass --write to save ${res.target}):\n\n${res.preview}`);
    return 0;
  }

  if (args.kind === 'sessions') {
    const res = applySessions(args.input, args.write);
    if (!res.ok) {
      process.stderr.write(`apply-evidence sessions FAIL:\n  - ${res.errors.join('\n  - ')}\n`);
      return 1;
    }
    process.stdout.write(
      `sessions ${res.written ? 'updated' : 'dry-run'}: +${res.addedCount} new, ${res.skippedIds.length} duplicate(s) skipped, total=${res.totalCount}\n\n${res.markdown}`,
    );
    return 0;
  }

  if (args.kind === 'device') {
    const res = applyDevice(args.input, args.write);
    if (!res.ok) {
      process.stderr.write(`apply-evidence device FAIL:\n  - ${res.errors.join('\n  - ')}\n`);
      return 1;
    }
    process.stdout.write(
      `device ${res.written ? 'updated' : 'dry-run'}: slot=${res.slot} model="${res.deviceModel}" status=${res.status}\n`,
    );
    return 0;
  }

  process.stderr.write(`apply-evidence FAIL: unknown subcommand "${args.kind}"\n${USAGE}`);
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
