/**
 * The source view (S08): what an answer rests on, as rows. It is shown only on request, and
 * it is the one screen that names a school (L12).
 *
 * The rows are the entry's own data: nothing here words a source. What this file decides is
 * which rows fit. Section 5 gives the view 90 words, and an entry can hold more than that
 * (`prayer.doubt-after-salam` has six limits). So the rows are added in a fixed order, each
 * whole or not at all, while the budget holds:
 *
 *   always     the status sentences, the source rows, what the app saw of a record, the
 *              school, the routes to a person
 *   then       the governing text, the other "seen" sentences, the limits in file order,
 *              the long label of each source, the way to the ruleset
 *
 * Limits stop at the first that does not fit, so what a reader sees is the head of the list
 * the ruleset wrote, never a pick from it. A larger budget shows more with no change here.
 */
import {
  ITEM_SLOT,
  type Backdrop,
  type DoorSetting,
  type Doubt,
  type Entry,
  type EvidenceRow,
  type Filled,
  type GoverningText,
  type Lang,
  type ModelOf,
  type PhaseOf,
  type RulesetRow,
  type School,
  type ScreenModel,
} from '../contract';
import { withinBudget } from '../i18n/budget';
import { appText, howLabel } from '../i18n/strings';
import { isBlocked, maximLine } from '../ruleset/decide';
import { arrive, setting, stanceOf } from './doors';
import { INK, shared, tokenOf, type Frame } from './frame';
import { draftedByAgent, findAny, isDraftEntry, isUnreviewed, textIn } from './lines';
import { OTHER_SCHOOL, word } from './words';

type Source = ModelOf<'source'>;

/** Section 5: "up to three evidence rows". */
const MAX_EVIDENCE_ROWS = 3;

const schoolName = (school: School, lang: Lang): string => (school === 'shafii' ? appText('source.school', lang) : word(OTHER_SCHOOL[school], lang));

/** One row per source, without its long label. A source nobody opened is not shown as evidence (L10). */
function evidenceRows(entry: Entry, lang: Lang): readonly { readonly row: EvidenceRow; readonly label: string }[] {
  return entry.evidence.slice(0, MAX_EVIDENCE_ROWS).flatMap((item) => {
    const how = howLabel(item.how, lang);
    if (how === null) return [];
    const row: EvidenceRow = {
      short: lang === 'ms' ? (item.shortMs ?? item.short) : item.short,
      label: null,
      grade: item.grade ?? null,
      scope: item.scope ?? null,
      // Named only when the text belongs to a school other than the entry's own (E10).
      sourceSchool: item.sourceSchool === undefined || item.sourceSchool === entry.school ? null : schoolName(item.sourceSchool, lang),
      how,
      url: item.url,
    };
    return [{ row, label: item.label }];
  });
}

interface Governing {
  readonly governing: GoverningText;
  readonly translation: string | null;
}

/**
 * The text the answer rests on. A maxim the screens may show (L5, L22) comes with its copied
 * translation. Otherwise it is the passage the first source is cited for, in its own language.
 */
function governingOf(entry: Entry, lang: Lang): Governing | null {
  const translation = maximLine(entry, lang, 'full');
  if (entry.maxim !== null && entry.maxim.ar !== null && translation !== null) {
    return { governing: { text: entry.maxim.ar, script: 'ar' }, translation: translation.text };
  }
  const [first] = entry.evidence;
  if (first === undefined || first.quote === undefined) return null;
  return { governing: { text: first.quote, script: first.quoteLang ?? 'en' }, translation: null };
}

const plain = (text: string): Filled => ({ text, item: null });

/** The credit and caveat every food answer owes its record (section 9.6). */
function seenAlways(entry: Entry, doubt: Doubt | null, lang: Lang): readonly Filled[] {
  return entry.check === 'food' && doubt?.check === 'food' ? [plain(appText('source.seenFood', lang))] : [];
}

/** What else the app saw of this doubt. The record's own claim is shown here and never above a question. */
function seenMore(doubt: Doubt | null, lang: Lang): readonly Filled[] {
  if (doubt === null) return [];
  switch (doubt.check) {
    case 'food': {
      const { observation } = doubt;
      const listed = observation.kind === 'prohibited_listed' || observation.kind === 'unstated_source';
      const text = appText('source.seenListed', lang);
      return listed && text.includes(ITEM_SLOT) ? [{ text, item: observation.item }] : [];
    }
    case 'prayer':
      // The witness never changes a verdict (L15). Confirmed adds this one sentence, anything else adds nothing.
      return doubt.observation.witness === 'confirmed' ? [plain(appText('source.witness', lang))] : [];
    case 'qibla':
      if (doubt.observation.kind !== 'aligned') return [];
      // A phone that states no accuracy was only measured for steadiness, and the view says so (section 6.3).
      return [plain(appText('source.seenQibla', lang)), ...(doubt.accuracy === 'undeclared' ? [plain(word('source.noAccuracy', lang))] : [])];
    default:
      return [];
  }
}

type Step = (model: Source) => Source;

/** Applies each group in order. Inside a group a step that does not fit ends the group. */
function fill(start: Source, groups: readonly (readonly Step[])[]): Source {
  return groups.reduce((model, group) => {
    let filled = model;
    for (const step of group) {
      const next = step(filled);
      if (!withinBudget(next)) break;
      filled = next;
    }
    return filled;
  }, start);
}

const withLabel =
  (index: number, label: string): Step =>
  (model) => ({ ...model, evidence: model.evidence.map((row, i) => (i === index ? { ...row, label } : row)) });

/** The fixed status sentences: what no scholar has signed, and what no person has approved. */
function statusOf(entries: readonly Entry[], lang: Lang): readonly string[] {
  return [
    ...(entries.some(isUnreviewed) ? [appText('status.notFatwa', lang)] : []),
    ...(entries.some((entry) => draftedByAgent(entry, lang)) ? [appText('status.aiWording', lang)] : []),
  ];
}

/** The doubt and the entry a host screen is showing, when it shows one. */
function hostOf(under: PhaseOf<'source'>['under'], host: ScreenModel): { readonly id: Entry['id']; readonly doubt: Doubt | null } | null {
  if (under.at === 'handover') return { id: 'notice.handover', doubt: null };
  if (under.at === 'verdict' && host.layout === 'verdict') return { id: host.entryId, doubt: under.doubt };
  if (under.at === 'sealed' && under.decision !== null) return { id: under.decision.entryId, doubt: under.doubt };
  return null;
}

const settingOf = (model: ScreenModel): DoorSetting => {
  const { from: _from, arrival: _arrival, ...rest } = model.door;
  return rest;
};

/**
 * The view never shows the camera. Seen from back and up, the still would frame the half-size
 * door like a picture behind it, so the door stands on the Ink stage: flat for a stop, as its
 * verdict had it, the falloff for anything else. An Ink host keeps its own stage. Since cook
 * round 37 the stage draws flat with the same lift as the falloff (`liftOf` in place.ts).
 */
function stageOf(host: ScreenModel): Backdrop {
  if (host.backdrop.kind !== 'camera') return host.backdrop;
  return host.door.stance.pose === 'stop' ? { kind: 'ink', glow: 'flat' } : INK;
}

/** The host's door as the view shows it: seen from the source view, on the Ink stage and its floor, with no corridor (cook round 56). */
const viewOf = (host: ScreenModel): DoorSetting => ({ ...settingOf(host), view: 'source', backing: 'ink', corridor: false });

function blank(frame: Frame, topic: Source['topic'], focus: Source['focus'], door: Source['door'], host: ScreenModel, scope: readonly Entry[]): Source {
  const { state, lang } = frame;
  return {
    ...shared(lang, door, { backdrop: stageOf(host) }),
    layout: 'source',
    screen: 'S08',
    topic,
    focus,
    status: statusOf(scope, lang),
    governing: null,
    translation: null,
    evidence: [],
    seen: [],
    limits: [],
    school: null,
    routes: [],
    about: null,
    ruleset: null,
    sound: { on: state.sound, label: appText('aria.sound', lang) },
  };
}

function entryView(phase: PhaseOf<'source'>, entry: Entry, focus: Source['focus'], frame: Frame, host: ScreenModel): Source {
  const { lang } = frame;
  const shown = hostOf(phase.under, host);
  const own = shown !== null && shown.id === entry.id;
  const doubt = own ? shown.doubt : null;
  const before = viewOf(host);
  const token = tokenOf(isDraftEntry(entry, lang));
  // Over its own verdict only the camera travels. From the ruleset list it is a still preview: the pose, no color.
  const door = own
    ? arrive({ ...before, token }, settingOf(host))
    : arrive(setting(stanceOf(entry, { still: true }), token, { view: 'source' }), before, 'dissolve');
  const rows = evidenceRows(entry, lang);
  const governing = governingOf(entry, lang);
  const required: Source = {
    ...blank(frame, 'entry', focus, door, host, [entry]),
    evidence: rows.map(({ row }) => row),
    seen: seenAlways(entry, doubt, lang),
    school: entry.school === null ? null : schoolName(entry.school, lang),
    routes: entry.routes.map((route, i) => ({ label: textIn(route.label, lang, `${entry.id}.routes.${i}`), url: route.url })),
  };
  return fill(required, [
    governing === null ? [] : [(model) => ({ ...model, ...governing })],
    ...seenMore(doubt, lang).map((sentence): readonly Step[] => [(model) => ({ ...model, seen: [...model.seen, sentence] })]),
    entry.doNotAnswerWhen.map((limit, i): Step => {
      const text = textIn(limit, lang, `${entry.id}.doNotAnswerWhen.${i}`);
      return (model) => ({ ...model, limits: [...model.limits, text] });
    }),
    ...rows.map(({ label }, i): readonly Step[] => [withLabel(i, label)]),
    [(model) => ({ ...model, ruleset: { label: appText('source.ruleset', lang), entries: [] } })],
  ]);
}

/** Every entry and notice the reader may see, by its key phrase. A withheld entry is listed for a reviewer only. */
function rulesetRows({ state, lang, ruleset }: Frame): readonly RulesetRow[] {
  return [...ruleset.entries, ...ruleset.notices]
    .filter((entry) => state.review || !isBlocked(entry))
    .map((entry) => ({ id: entry.id, label: textIn(entry.key, lang, `${entry.id}.key`) }));
}

/** `host` is the model of the screen the view was opened from: its door stays, and its stage unless that was the camera. */
export function sourceModel(phase: PhaseOf<'source'>, frame: Frame, host: ScreenModel): Source {
  const { state, lang, ruleset } = frame;
  const { topic } = phase;
  if (topic.kind === 'entry') {
    const entry = findAny(ruleset, topic.id);
    const hosted = hostOf(phase.under, host)?.id === topic.id;
    // A withheld entry is read by a reviewer, or over the preview a reviewer was already shown (L5).
    if (entry !== null && (!isBlocked(entry) || state.review || hosted)) return entryView(phase, entry, topic.focus, frame, host);
  }
  const everything = [...ruleset.entries, ...ruleset.notices];
  const token = tokenOf(everything.some((entry) => isDraftEntry(entry, lang)));
  const door = arrive({ ...viewOf(host), token }, settingOf(host));
  const label = appText('source.ruleset', lang);
  if (topic.kind === 'ruleset') {
    return { ...blank(frame, 'ruleset', 'top', door, host, everything), ruleset: { label, entries: rulesetRows(frame) } };
  }
  return { ...blank(frame, 'about', 'top', door, host, everything), about: appText('source.about', lang), ruleset: { label, entries: [] } };
}
