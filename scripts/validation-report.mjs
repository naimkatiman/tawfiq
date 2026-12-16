// Summarizes real-world Muslim user validation sessions from docs/validation/sessions.csv.
// Zero external dependencies; validates every row and computes Gate G19 + comprehension metrics.
//
//   node scripts/validation-report.mjs [--file <path>] [--markdown | --json] [--strict]
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_FILE = resolve(ROOT, 'docs', 'validation', 'sessions.csv');
const TARGET_MIN = 20;
const TARGET_MAX = 30;
const G19_SAMPLE = 5;

const EXPECTED_COLUMNS = [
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

const ENUMS = {
  lang: new Set(['en', 'ms']),
  device_os: new Set(['ios', 'android', 'desktop']),
  waswas_experience: new Set(['often', 'sometimes', 'rarely']),
  yesNo: new Set(['yes', 'no']),
  second_tap_reaction: new Set(['helped_walk_away', 'neutral', 'frustrating', 'confused']),
  would_help_walk_away: new Set(['yes', 'maybe', 'no']),
};

export function parseArgs(argv) {
  const args = { file: DEFAULT_FILE, format: 'text', strict: false };
  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    if (raw === '--file') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) throw new Error('--file needs a path');
      args.file = resolve(process.cwd(), next);
      i += 1;
    } else if (raw === '--markdown') {
      args.format = 'markdown';
    } else if (raw === '--json') {
      args.format = 'json';
    } else if (raw === '--strict') {
      args.strict = true;
    } else {
      throw new Error(`Unknown option ${raw}`);
    }
  }
  return args;
}

/** RFC 4180 CSV parser supporting quoted fields, embedded commas, and escaped double quotes. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"' && field === '') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (quoted) throw new Error('unterminated quoted CSV field');
  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) rows.push(row);
  }
  return rows;
}

function validateScore(value, allowBlank, label, problems) {
  if (value === '') {
    if (!allowBlank) problems.push(`${label} is required`);
    return null;
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 5) {
    problems.push(`${label} must be an integer 1..5, got "${value}"`);
    return null;
  }
  return num;
}

function validateEnum(value, allowed, allowBlank, label, problems) {
  if (value === '') {
    if (!allowBlank) problems.push(`${label} is required`);
    return '';
  }
  if (!allowed.has(value)) problems.push(`${label} must be one of ${[...allowed].join('|')}, got "${value}"`);
  return value;
}

export function loadSessions(filePath = DEFAULT_FILE) {
  if (!existsSync(filePath)) return { ok: false, problems: [`missing file: ${filePath}`], sessions: [] };
  const raw = parseCsv(readFileSync(filePath, 'utf8'));
  if (raw.length === 0) return { ok: false, problems: ['CSV file has no header row'], sessions: [] };
  const [header, ...body] = raw;
  const problems = [];
  if (header.length !== EXPECTED_COLUMNS.length || EXPECTED_COLUMNS.some((col, idx) => header[idx] !== col)) {
    problems.push(`unexpected CSV header; expected ${EXPECTED_COLUMNS.join(',')}`);
    return { ok: false, problems, sessions: [] };
  }

  const seenIds = new Set();
  const sessions = [];
  for (let i = 0; i < body.length; i += 1) {
    const cells = body[i];
    const line = `row ${i + 2}`;
    if (cells.length !== EXPECTED_COLUMNS.length) {
      problems.push(`${line}: expected ${EXPECTED_COLUMNS.length} columns, found ${cells.length}`);
      continue;
    }
    const record = Object.fromEntries(EXPECTED_COLUMNS.map((col, idx) => [col, cells[idx]]));
    if (!/^[A-Za-z0-9_-]{2,24}$/.test(record.participant_id)) problems.push(`${line}: invalid participant_id "${record.participant_id}"`);
    else if (seenIds.has(record.participant_id)) problems.push(`${line}: duplicate participant_id "${record.participant_id}"`);
    seenIds.add(record.participant_id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(record.date)) problems.push(`${line}: date must be YYYY-MM-DD, got "${record.date}"`);
    validateEnum(record.lang, ENUMS.lang, false, `${line}.lang`, problems);
    validateEnum(record.device_os, ENUMS.device_os, false, `${line}.device_os`, problems);
    validateEnum(record.waswas_experience, ENUMS.waswas_experience, false, `${line}.waswas_experience`, problems);
    validateEnum(record.g19_proceed_ok, ENUMS.yesNo, true, `${line}.g19_proceed_ok`, problems);
    validateEnum(record.g19_stop_ok, ENUMS.yesNo, true, `${line}.g19_stop_ok`, problems);
    validateEnum(record.g19_ask_ok, ENUMS.yesNo, true, `${line}.g19_ask_ok`, problems);
    validateEnum(record.prayer_flow_ok, ENUMS.yesNo, false, `${line}.prayer_flow_ok`, problems);
    validateEnum(record.source_opened, ENUMS.yesNo, false, `${line}.source_opened`, problems);
    validateEnum(record.second_tap_reaction, ENUMS.second_tap_reaction, false, `${line}.second_tap_reaction`, problems);
    validateEnum(record.referral_understood, ENUMS.yesNo, false, `${line}.referral_understood`, problems);
    validateEnum(record.draft_notice_understood, ENUMS.yesNo, false, `${line}.draft_notice_understood`, problems);
    validateEnum(record.would_help_walk_away, ENUMS.would_help_walk_away, false, `${line}.would_help_walk_away`, problems);
    const calmScore = validateScore(record.calm_score_1_5, false, `${line}.calm_score_1_5`, problems);
    const bmScore = validateScore(record.bm_natural_1_5, true, `${line}.bm_natural_1_5`, problems);
    sessions.push({ ...record, calmScore, bmScore });
  }
  return { ok: problems.length === 0, problems, sessions };
}

function countBy(items, keyFn) {
  const counts = {};
  for (const item of items) {
    const key = keyFn(item);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

function average(values) {
  if (values.length === 0) return null;
  const total = values.reduce((sum, value) => sum + value, 0);
  return Math.round((total / values.length) * 100) / 100;
}

function median(values) {
  if (values.length === 0) return null;
  const ordered = values.toSorted((a, b) => a - b);
  const mid = Math.floor(ordered.length / 2);
  return ordered.length % 2 === 0 ? (ordered[mid - 1] + ordered[mid]) / 2 : ordered[mid];
}

function rateOf(items, predicate) {
  const passed = items.filter(predicate).length;
  const total = items.length;
  return { passed, total, pct: total === 0 ? null : Math.round((passed / total) * 1000) / 10 };
}

export function summarizeSessions(sessions) {
  const g19Rows = sessions.filter((row) => row.g19_proceed_ok !== '' && row.g19_stop_ok !== '' && row.g19_ask_ok !== '');
  const g19FirstFive = g19Rows.slice(0, G19_SAMPLE);
  const g19 = {
    recorded: g19Rows.length,
    firstFiveProceed: rateOf(g19FirstFive, (row) => row.g19_proceed_ok === 'yes'),
    firstFiveStop: rateOf(g19FirstFive, (row) => row.g19_stop_ok === 'yes'),
    firstFiveAsk: rateOf(g19FirstFive, (row) => row.g19_ask_ok === 'yes'),
    allProceed: rateOf(g19Rows, (row) => row.g19_proceed_ok === 'yes'),
    allStop: rateOf(g19Rows, (row) => row.g19_stop_ok === 'yes'),
    allAsk: rateOf(g19Rows, (row) => row.g19_ask_ok === 'yes'),
    gatePassed:
      g19FirstFive.length >= G19_SAMPLE &&
      g19FirstFive.filter((row) => row.g19_proceed_ok === 'yes').length === G19_SAMPLE &&
      g19FirstFive.filter((row) => row.g19_stop_ok === 'yes').length === G19_SAMPLE &&
      g19FirstFive.filter((row) => row.g19_ask_ok === 'yes').length >= 4,
  };

  const calmScores = sessions.map((row) => row.calmScore).filter((value) => value !== null);
  const bmScores = sessions.map((row) => row.bmScore).filter((value) => value !== null);
  const frictions = sessions
    .map((row) => row.friction_note)
    .filter((note) => note !== '' && note.toLowerCase() !== 'none');
  const quotes = sessions
    .filter((row) => row.quote !== '')
    .map((row) => ({ participant_id: row.participant_id, lang: row.lang, quote: row.quote }));

  return {
    totalParticipants: sessions.length,
    targetRange: [TARGET_MIN, TARGET_MAX],
    targetMet: sessions.length >= TARGET_MIN,
    byLang: countBy(sessions, (row) => row.lang),
    byDevice: countBy(sessions, (row) => row.device_os),
    byWaswasExperience: countBy(sessions, (row) => row.waswas_experience),
    g19,
    prayerFlowCompleted: rateOf(sessions, (row) => row.prayer_flow_ok === 'yes'),
    sourceOpened: rateOf(sessions, (row) => row.source_opened === 'yes'),
    referralUnderstood: rateOf(sessions, (row) => row.referral_understood === 'yes'),
    draftNoticeUnderstood: rateOf(sessions, (row) => row.draft_notice_understood === 'yes'),
    secondTapReactions: countBy(sessions, (row) => row.second_tap_reaction),
    wouldHelpWalkAway: countBy(sessions, (row) => row.would_help_walk_away),
    calmScore: { mean: average(calmScores), median: median(calmScores), n: calmScores.length },
    bmNaturalScore: { mean: average(bmScores), median: median(bmScores), n: bmScores.length },
    frictionNotes: frictions,
    quotes,
  };
}

function fmtRate(rate) {
  return rate.total === 0 ? '0/0 (pending)' : `${rate.passed}/${rate.total} (${rate.pct}%)`;
}

function formatText(summary) {
  const lines = [
    `Tawfiq Field Validation Summary (${summary.totalParticipants}/${summary.targetRange[0]}-${summary.targetRange[1]} Muslim users)`,
  ];
  if (summary.totalParticipants === 0) {
    lines.push(
      '  Status  : No user sessions recorded yet in docs/validation/sessions.csv.',
      '  Protocol: Follow docs/validation/user-study-protocol.md and append real sessions.',
      '  G19     : Pending 5 unseen participants (clips: pnpm shots --clip food-stop,prayer-result,food-ask --text off).',
      '',
      `validation status: 0/${summary.targetRange[0]} participants recorded (field study pending)`,
    );
    return `${lines.join('\n')}\n`;
  }
  lines.push(
    `  Languages      : ${JSON.stringify(summary.byLang)}`,
    `  Devices        : ${JSON.stringify(summary.byDevice)}`,
    `  Gate G19 (n=${summary.g19.recorded}): proceed=${fmtRate(summary.g19.firstFiveProceed)}, stop=${fmtRate(summary.g19.firstFiveStop)}, ask=${fmtRate(summary.g19.firstFiveAsk)} -> ${summary.g19.gatePassed ? 'PASS' : 'PENDING/FAIL'}`,
    `  Prayer flow ok : ${fmtRate(summary.prayerFlowCompleted)}`,
    `  Source opened  : ${fmtRate(summary.sourceOpened)}`,
    `  Referral clear : ${fmtRate(summary.referralUnderstood)}`,
    `  Draft clear    : ${fmtRate(summary.draftNoticeUnderstood)}`,
    `  Second tap     : ${JSON.stringify(summary.secondTapReactions)}`,
    `  Walk away help : ${JSON.stringify(summary.wouldHelpWalkAway)}`,
    `  Calm score     : mean=${summary.calmScore.mean ?? 'n/a'}, median=${summary.calmScore.median ?? 'n/a'} (n=${summary.calmScore.n})`,
    `  BM naturalness : mean=${summary.bmNaturalScore.mean ?? 'n/a'}, median=${summary.bmNaturalScore.median ?? 'n/a'} (n=${summary.bmNaturalScore.n})`,
    `  Friction notes : ${summary.frictionNotes.length}`,
    '',
    `validation status: ${summary.totalParticipants}/${summary.targetRange[0]} participants recorded, G19=${summary.g19.gatePassed ? 'pass' : 'pending'}`,
  );
  return `${lines.join('\n')}\n`;
}

export function formatMarkdown(summary) {
  if (summary.totalParticipants === 0) {
    return [
      '## Field Study Status',
      '',
      `0 of ${summary.targetRange[0]}-${summary.targetRange[1]} target Muslim user sessions recorded in \`docs/validation/sessions.csv\`. Field testing is pending.`,
      '',
    ].join('\n');
  }
  const lines = [
    `## Field Study Results (n = ${summary.totalParticipants})`,
    '',
    '| Metric | Result |',
    '|---|---|',
    `| Participants | ${summary.totalParticipants} (EN: ${summary.byLang.en ?? 0}, BM: ${summary.byLang.ms ?? 0}) |`,
    `| Gate G19 silent clips (first 5) | Proceed ${fmtRate(summary.g19.firstFiveProceed)}, Stop ${fmtRate(summary.g19.firstFiveStop)}, Ask ${fmtRate(summary.g19.firstFiveAsk)} |`,
    `| Completed prayer doubt flow unassisted | ${fmtRate(summary.prayerFlowCompleted)} |`,
    `| Opened source citation view | ${fmtRate(summary.sourceOpened)} |`,
    `| Understood referral ("Ask in person.") | ${fmtRate(summary.referralUnderstood)} |`,
    `| Understood draft disclaimer | ${fmtRate(summary.draftNoticeUnderstood)} |`,
    `| Second-tap helped walk away | ${summary.secondTapReactions.helped_walk_away ?? 0}/${summary.totalParticipants} |`,
    `| Calmness rating (1-5) | Mean ${summary.calmScore.mean ?? 'n/a'}, Median ${summary.calmScore.median ?? 'n/a'} |`,
  ];
  if (summary.bmNaturalScore.n > 0) {
    lines.push(`| Bahasa Melayu naturalness (1-5) | Mean ${summary.bmNaturalScore.mean}, Median ${summary.bmNaturalScore.median} (n=${summary.bmNaturalScore.n}) |`);
  }
  if (summary.quotes.length > 0) {
    lines.push('', '### Participant Quotes', '');
    for (const item of summary.quotes.slice(0, 5)) {
      lines.push(`- ${item.participant_id} (${item.lang}): "${item.quote}"`);
    }
  }
  return `${lines.join('\n')}\n`;
}

function main(argv) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`validation-report FAIL: ${error.message}\n`);
    return 1;
  }

  let loaded;
  try {
    loaded = loadSessions(args.file);
  } catch (error) {
    process.stderr.write(`validation-report FAIL: ${error.message}\n`);
    return 1;
  }
  if (!loaded.ok) {
    process.stderr.write(`validation-report FAIL:\n${loaded.problems.map((problem) => `  ${problem}`).join('\n')}\n`);
    return 1;
  }

  const summary = summarizeSessions(loaded.sessions);
  if (args.format === 'json') process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  else if (args.format === 'markdown') process.stdout.write(formatMarkdown(summary));
  else process.stdout.write(formatText(summary));

  if (args.strict && (!summary.targetMet || !summary.g19.gatePassed)) return 1;
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
