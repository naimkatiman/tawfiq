/**
 * The strings of a screen model, each with the role the laws need to know.
 *
 * Several laws quantify over "every string on a screen": the word budgets (L17), fixed text
 * (L8), no digit and no count (L15), no em dash. They have to agree on what a screen's
 * strings are, so that list is produced here, once, by a switch the compiler keeps
 * exhaustive. A field added to a model and not listed here fails `texts.test.ts`.
 */
import type { DockLine, Filled, RouteRow, ScreenModel } from './model';
import { assertNever } from './never';

export const TEXT_ROLES = [
  /** Copied verbatim from the ruleset file: verdict, question, notice and route wording (L8). */
  'ruleset',
  /** A fixed interface string from `src/i18n/strings.ts`. */
  'app',
  /** An evidence label or the chip. A digit is allowed here (L15). */
  'evidence',
  /** Source text quoted in the source view, and its translation. */
  'quote',
  /** The sealed time line, the one app string that holds a clock time. */
  'time',
  /** Data from a product record: the name, the listed item. Never counted. */
  'record',
  /** The language toggle. Never counted. */
  'nav',
  /** Read by a screen reader and not drawn: the live line, and the name of a control that is only a glyph. Never counted. */
  'aria',
] as const;
export type TextRole = (typeof TEXT_ROLES)[number];

export interface ScreenText {
  /** Where the string sits in the model, unique within one model. */
  readonly slot: string;
  readonly text: string;
  readonly role: TextRole;
}

const UNCOUNTED: readonly TextRole[] = ['record', 'nav', 'aria'];

/** Word counts leave out the language toggle and record data (section 5), and what is not drawn. */
export function isCounted(role: TextRole): boolean {
  return !UNCOUNTED.includes(role);
}

const one = (slot: string, role: TextRole, text: string | null): readonly ScreenText[] =>
  text === null ? [] : [{ slot, text, role }];

const each = (slot: string, role: TextRole, texts: readonly string[]): readonly ScreenText[] =>
  texts.map((text, i) => ({ slot: `${slot}.${i}`, text, role }));

/** The fixed part keeps its role and its slot marker. The record part is filed as record data. */
const filled = (slot: string, role: TextRole, value: Filled): readonly ScreenText[] => [
  ...one(slot, role, value.text),
  ...one(`${slot}.item`, 'record', value.item),
];

const dockLine = (line: DockLine | null): readonly ScreenText[] =>
  line === null ? [] : one('dock', line.kind === 'reviewer' ? 'app' : 'ruleset', line.text);

const routeRows = (rows: readonly RouteRow[]): readonly ScreenText[] =>
  rows.map((row, i) => ({ slot: `routes.${i}.label`, text: row.label, role: 'ruleset' }));

function bodyTexts(model: ScreenModel): readonly ScreenText[] {
  switch (model.layout) {
    case 'home':
      return [
        ...one('labels.food', 'app', model.labels.food),
        ...one('labels.prayer', 'app', model.labels.prayer),
        ...one('labels.qibla', 'app', model.labels.qibla),
        ...one('labels.daily', 'app', model.labels.daily),
        ...one('sources', 'app', model.sources),
      ];
    case 'sense':
      return [
        ...one('instruction', 'app', model.instruction),
        ...one('hint', 'app', model.hint),
        ...one('note', 'app', model.note),
        ...one('link', 'app', model.link),
      ];
    case 'question':
      return [
        ...one('subject', 'record', model.subject),
        ...filled('question', 'ruleset', model.question),
        ...one('hollow', 'ruleset', model.hollow),
        ...one('solid', 'ruleset', model.solid),
        ...one('draft', 'app', model.draft),
        ...one('speak', 'aria', model.speak),
      ];
    case 'verdict':
      return [
        ...one('key', 'ruleset', model.key),
        ...one('rest', 'ruleset', model.rest),
        ...one('draft', 'app', model.draft),
        ...dockLine(model.dock),
        ...one('chip', 'evidence', model.chip.text),
        ...one('done', 'app', model.done),
      ];
    case 'sealed':
      return [
        ...one('title', 'ruleset', model.title),
        ...one('time', 'time', model.time),
        ...one('draft', 'app', model.draft),
        ...dockLine(model.dock),
        ...one('chip', 'evidence', model.chip?.text ?? null),
        ...one('leave', 'app', model.leave),
      ];
    case 'source':
      return [
        ...each('status', 'app', model.status),
        ...one('governing', 'quote', model.governing?.text ?? null),
        ...one('translation', 'quote', model.translation),
        ...model.evidence.flatMap((row, i) => [
          ...one(`evidence.${i}.short`, 'evidence', row.short),
          ...one(`evidence.${i}.label`, 'evidence', row.label),
          ...one(`evidence.${i}.grade`, 'evidence', row.grade),
          ...one(`evidence.${i}.scope`, 'evidence', row.scope),
          ...one(`evidence.${i}.sourceSchool`, 'app', row.sourceSchool),
          ...one(`evidence.${i}.how`, 'app', row.how),
        ]),
        ...model.seen.flatMap((sentence, i) => filled(`seen.${i}`, 'app', sentence)),
        ...each('limits', 'ruleset', model.limits),
        ...one('school', 'app', model.school),
        ...routeRows(model.routes),
        ...one('about', 'app', model.about),
        ...one('ruleset.label', 'app', model.ruleset?.label ?? null),
        ...(model.ruleset?.entries ?? []).flatMap((row, i) => one(`ruleset.entries.${i}.label`, 'ruleset', row.label)),
        ...one('sound', 'aria', model.sound.label),
      ];
    case 'start':
      return [...one('film', 'app', model.film), ...one('prayed', 'app', model.prayed)];
    case 'watch':
      return one('note', 'app', model.note);
    case 'handover':
      return [
        ...one('title', 'ruleset', model.title),
        ...one('body', 'ruleset', model.body),
        ...one('draft', 'app', model.draft),
        ...routeRows(model.routes),
        ...one('chip', 'evidence', model.chip.text),
        ...one('close', 'app', model.close),
      ];
    case 'gate':
      return [
        ...one('title', 'app', model.title),
        ...one('detail', 'app', model.detail),
        ...one('action', 'app', model.action?.label ?? null),
        ...one('back', 'app', model.back),
      ];
    case 'type':
      return [
        ...one('label', 'app', model.label),
        ...one('error', 'app', model.error),
        ...one('submit', 'app', model.submit),
        ...one('back', 'app', model.back),
      ];
    case 'companion':
      return [
        ...one('title', 'app', model.title),
        ...one('draft', 'app', model.draft),
        ...one('close', 'app', model.close),
      ];
    default:
      return assertNever(model);
  }
}

/** Every string of the model, in reading order: the frame first, then the layout's own. */
export function textsOf(model: ScreenModel): readonly ScreenText[] {
  return [
    ...one('top.close', 'aria', model.top?.lead.kind === 'close' ? model.top.lead.label : null),
    ...one('toggle', 'nav', model.top?.toggle.label ?? null),
    ...bodyTexts(model),
    ...one('announce', 'aria', model.announce),
  ];
}
