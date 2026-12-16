// Live audit of ruleset and UI string approval status, plus optional citation URL check.
//
//   node scripts/review-status.mjs                  human-readable summary
//   node scripts/review-status.mjs --priority1      highlight Priority 1 Prayer Hero sign-off items
//   node scripts/review-status.mjs --check-urls     live HTTP check on every evidence and route URL
//   node scripts/review-status.mjs --json           machine-readable JSON report
//   node scripts/review-status.mjs --strict         exit 1 if any reachable ruleset string is unapproved
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const URL_TIMEOUT_MS = 10_000;
const PRIORITY_1_OWNERS = new Set([
  'prayer.doubt-after-salam',
  'prayer.cannot',
  'notice.sealed',
  'notice.handover',
  'prayer.q.finished',
  'prayer.q.sure',
]);

/** Resolve extensionless relative TypeScript imports so Node 24 can load `src/` directly. */
function installTsResolver() {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file:')) {
        const base = resolve(dirname(fileURLToPath(context.parentURL)), specifier);
        for (const candidate of [`${base}.ts`, resolve(base, 'index.ts')]) {
          if (existsSync(candidate)) {
            return { shortCircuit: true, url: pathToFileURL(candidate).href };
          }
        }
      }
      return nextResolve(specifier, context);
    },
  });
}

export function parseArgs(argv) {
  const args = { json: false, priority1: false, checkUrls: false, strict: false };
  for (const raw of argv) {
    if (raw === '--json') args.json = true;
    else if (raw === '--priority1') args.priority1 = true;
    else if (raw === '--check-urls') args.checkUrls = true;
    else if (raw === '--strict') args.strict = true;
    else throw new Error(`Unknown option ${raw}`);
  }
  return args;
}

function collectUrls(ruleset) {
  const byUrl = new Map();
  const record = (url, owner, kind) => {
    if (!url) return;
    const list = byUrl.get(url) ?? [];
    list.push({ owner, kind });
    byUrl.set(url, list);
  };
  for (const holder of [...ruleset.entries, ...ruleset.notices]) {
    for (const item of holder.evidence) record(item.url, holder.id, 'evidence');
    for (const route of holder.routes) record(route.url, holder.id, 'route');
    for (const lang of ['en', 'ms']) {
      const source = holder.maxim?.full?.[lang]?.translationSource?.url;
      if (source) record(source, holder.id, `maxim.${lang}`);
    }
  }
  return [...byUrl.entries()].map(([url, refs]) => ({ url, refs }));
}

async function probeUrl(url) {
  const headers = { 'user-agent': 'tawfiq-review-audit/1.0', accept: 'text/html,application/xhtml+xml,*/*' };
  const attempt = async (method) => {
    const response = await fetch(url, { method, redirect: 'follow', headers, signal: AbortSignal.timeout(URL_TIMEOUT_MS) });
    return { status: response.status, ok: response.ok, finalUrl: response.url, method };
  };
  try {
    const head = await attempt('HEAD');
    if (head.ok || (head.status !== 405 && head.status !== 403 && head.status !== 400)) return head;
  } catch {
    // Fall through to GET: some government sites drop HEAD connections.
  }
  try {
    return await attempt('GET');
  } catch (error) {
    const cause = error && typeof error === 'object' && 'cause' in error && error.cause && typeof error.cause === 'object' && 'code' in error.cause
      ? String(error.cause.code)
      : error instanceof Error
        ? error.message
        : String(error);
    return { status: 0, ok: false, finalUrl: url, method: 'GET', error: cause };
  }
}

export async function auditReview({ checkUrls = false } = {}) {
  installTsResolver();
  const { RULESET } = await import(pathToFileURL(resolve(ROOT, 'src/ruleset/ruleset.ts')).href);
  const { isBlocked } = await import(pathToFileURL(resolve(ROOT, 'src/ruleset/decide.ts')).href);
  const { stringsOf, unapprovedStrings } = await import(pathToFileURL(resolve(ROOT, 'src/ruleset/strings.ts')).href);
  const { ENGLISH_ONLY, STRING_KEYS, STRINGS } = await import(pathToFileURL(resolve(ROOT, 'src/i18n/strings.ts')).href);

  const allRulesetStrings = stringsOf(RULESET);
  const reachable = allRulesetStrings.filter((item) => item.reaches);
  const unapprovedReachable = unapprovedStrings(RULESET);
  const priority1Strings = reachable.filter((item) => PRIORITY_1_OWNERS.has(item.owner));
  const priority1Unapproved = priority1Strings.filter((item) => item.authored.approvedBy === null);

  const entries = RULESET.entries.map((entry) => {
    const owned = allRulesetStrings.filter((item) => item.owner === entry.id);
    return {
      id: entry.id,
      check: entry.check,
      basis: entry.basis,
      blocked: isBlocked(entry),
      priority1: PRIORITY_1_OWNERS.has(entry.id),
      review: entry.review,
      stringsTotal: owned.length,
      stringsApproved: owned.filter((item) => item.authored.approvedBy !== null).length,
    };
  });

  const notices = RULESET.notices.map((notice) => {
    const owned = allRulesetStrings.filter((item) => item.owner === notice.id);
    return {
      id: notice.id,
      priority1: PRIORITY_1_OWNERS.has(notice.id),
      review: notice.review,
      stringsTotal: owned.length,
      stringsApproved: owned.filter((item) => item.authored.approvedBy !== null).length,
    };
  });

  let uiTotal = 0;
  let uiApproved = 0;
  for (const key of STRING_KEYS) {
    for (const lang of ['en', 'ms']) {
      const value = STRINGS[key][lang];
      if (value === null) continue;
      uiTotal += 1;
      if (value.approvedBy !== null) uiApproved += 1;
    }
  }

  const citations = collectUrls(RULESET);
  let urlChecks = null;
  if (checkUrls) {
    urlChecks = await Promise.all(
      citations.map(async ({ url, refs }) => ({
        url,
        owners: [...new Set(refs.map((ref) => ref.owner))],
        ...(await probeUrl(url)),
      })),
    );
  }

  return {
    version: RULESET.version,
    summary: {
      entriesTotal: entries.length,
      entriesReachingUsers: entries.filter((entry) => !entry.blocked).length,
      entriesBlocked: entries.filter((entry) => entry.blocked).length,
      entriesReviewed: entries.filter((entry) => entry.review.status !== 'unreviewed').length,
      noticesTotal: notices.length,
      noticesReviewed: notices.filter((notice) => notice.review.status !== 'unreviewed').length,
      rulesetStringsTotal: allRulesetStrings.length,
      rulesetStringsReachable: reachable.length,
      rulesetStringsReachableApproved: reachable.length - unapprovedReachable.length,
      rulesetStringsReachableUnapproved: unapprovedReachable.length,
      priority1Reachable: priority1Strings.length,
      priority1Approved: priority1Strings.length - priority1Unapproved.length,
      priority1Unapproved: priority1Unapproved.length,
      uiStringsTotal: uiTotal,
      uiStringsApproved: uiApproved,
      uiStringsUnapproved: uiTotal - uiApproved,
      uiEnglishOnlyKeys: [...ENGLISH_ONLY],
      uniqueCitationUrls: citations.length,
    },
    entries,
    notices,
    urlChecks,
  };
}

function formatText(report, { priority1 = false } = {}) {
  const { summary } = report;
  const lines = [
    `Tawfiq Review Status (ruleset ${report.version})`,
    `  Entries : ${summary.entriesReviewed}/${summary.entriesTotal} reviewed (${summary.entriesReachingUsers} user-facing, ${summary.entriesBlocked} blocked inference)`,
    `  Notices : ${summary.noticesReviewed}/${summary.noticesTotal} reviewed`,
    `  G21     : ${summary.rulesetStringsReachableApproved}/${summary.rulesetStringsReachable} reachable ruleset strings approved (${summary.rulesetStringsReachableUnapproved} unapproved)`,
    `  Priority1 Prayer Hero: ${summary.priority1Approved}/${summary.priority1Reachable} strings approved (${summary.priority1Unapproved} unapproved)`,
    `  UI copy : ${summary.uiStringsApproved}/${summary.uiStringsTotal} strings approved (${summary.uiEnglishOnlyKeys.length} English-only keys: ${summary.uiEnglishOnlyKeys.join(', ')})`,
    `  Sources : ${summary.uniqueCitationUrls} unique https URLs`,
    '',
  ];

  const rows = [...report.entries, ...report.notices].filter((item) => (!priority1 ? true : item.priority1));
  lines.push(priority1 ? 'Priority 1 Prayer Hero items:' : 'All entries and notices:');
  for (const item of rows) {
    const tag = 'blocked' in item && item.blocked ? 'BLOCKED ' : item.priority1 ? 'P1      ' : 'USER    ';
    const who = item.review.reviewer ?? 'unreviewed';
    lines.push(`  [${tag}] ${item.id.padEnd(26)} ${String(item.stringsApproved).padStart(2)}/${String(item.stringsTotal).padEnd(2)} strings  review=${item.review.status} (${who})`);
  }

  if (report.urlChecks !== null) {
    lines.push('', 'Live citation URL check:');
    for (const check of report.urlChecks) {
      const state = check.ok ? `OK ${check.status}` : `FAIL ${check.status}${check.error ? ` (${check.error})` : ''}`;
      lines.push(`  [${state.padEnd(8)}] ${check.url}  (${check.owners.join(', ')})`);
    }
  }

  lines.push(
    '',
    `review status: ${summary.rulesetStringsReachableUnapproved} reachable strings unapproved, P1 prayer ${summary.priority1Approved}/${summary.priority1Reachable}`,
  );
  return `${lines.join('\n')}\n`;
}

async function main(argv) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`review-status FAIL: ${error.message}\n`);
    return 1;
  }

  const report = await auditReview({ checkUrls: args.checkUrls });
  if (args.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(formatText(report, { priority1: args.priority1 }));
  }

  if (args.checkUrls && report.urlChecks?.some((item) => !item.ok)) {
    process.stderr.write('review-status WARN: one or more citation URLs failed live HTTP probe\n');
  }
  if (args.strict && report.summary.rulesetStringsReachableUnapproved > 0) {
    return 1;
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2));
}
