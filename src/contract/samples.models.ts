/**
 * Test data: the 26 screen states as screen models, in English, with the strings section 5
 * of the spec lists for each. See `samples.ts` for why these exist and who may import them.
 *
 * A model here is what `describeScreen` should return for the matching entry of `STATES`,
 * as far as the spec states it. Where the spec leaves a choice open, the value is one that
 * the types allow, not a ruling on the choice.
 */
import type { DoorArrival, DoorSetting, DoorStance, DoorState } from './door';
import type { EntryId } from './ids';
import type { Backdrop, Chip, DockLine, ModelOf, ScreenModel, TopBar } from './model';
import { ITEM, PRODUCT, STANCES } from './samples';
import type { ScreenId, ScreenIn } from './screen';
import type { ScrimName } from './stage';

export const DRAFT_LINE = 'Draft. No scholar has reviewed this.';

const AT_REST: DoorSetting = {
  stance: STANCES.rest,
  form: 'live',
  token: 'hollow',
  view: 'standard',
  backing: 'ink',
  corridor: false,
  steps: null,
  roundel: null,
  visible: true,
};
const HELD: DoorSetting = { ...AT_REST, stance: STANCES.held };
const HELD_ON_STILL: DoorSetting = { ...HELD, backing: 'camera' };
const LOOKING: DoorSetting = { ...AT_REST, stance: { pose: 'looking', read: 'none' }, backing: 'camera' };
const ON_DIAL: DoorSetting = { ...AT_REST, stance: { pose: 'dial', deltaDeg: 0, hint: false } };
const STOPPED: DoorSetting = { ...AT_REST, stance: STANCES.stop, backing: 'camera' };

/** A door that travels from `from` on its hinges and rails. */
const door = (
  stance: DoorStance,
  patch: Partial<DoorSetting>,
  from: DoorSetting | null,
  arrival: DoorArrival = 'travel',
): DoorState => ({ ...AT_REST, ...patch, stance, from, arrival });

/** A door that moves no part: the picture of `from` dissolves into it (L13). */
const quiet = (stance: DoorStance, patch: Partial<DoorSetting>, from: DoorSetting): DoorState =>
  door(stance, patch, from, 'dissolve');

const INK: Backdrop = { kind: 'ink', glow: 'falloff' };
const still = (scrim: ScrimName): Backdrop => ({ kind: 'camera', feed: 'still', scrim });

const CLOSE: TopBar['lead'] = { kind: 'close', label: 'Close' };

const bar = (privacy: TopBar['privacy'], lead: TopBar['lead'] = CLOSE): TopBar => ({
  lead,
  privacy,
  toggle: { to: 'ms', label: 'Melayu' },
});

/** What every sample shares unless it says otherwise: English, close control, camera off, Ink stage. */
const FRAME = { lang: 'en', top: bar('off'), backdrop: INK, announce: null } as const;

interface VerdictParts {
  readonly screen: ScreenIn<'verdict'>;
  readonly entryId: EntryId;
  readonly key: string;
  readonly rest: string;
  readonly dock: DockLine | null;
  readonly chip: Chip;
  readonly door: DoorState;
  readonly backdrop?: Backdrop;
  readonly preview?: boolean;
  readonly dimmed?: boolean;
}

const verdict = (parts: VerdictParts): ModelOf<'verdict'> => ({
  ...FRAME,
  layout: 'verdict',
  preview: false,
  dimmed: false,
  draft: DRAFT_LINE,
  done: 'Done',
  announce: `${parts.key} ${parts.rest}`,
  ...parts,
});

const closing = (text: string): DockLine => ({ kind: 'closing', text });
const chip = (short: string, opens: Chip['opens'] = 'top'): Chip => ({ text: `${short} · draft`, opens });

export const MODELS: Readonly<Record<ScreenId, ScreenModel>> = {
  S01: {
    ...FRAME,
    layout: 'home',
    screen: 'S01',
    top: bar('off', { kind: 'wordmark' }),
    door: door(STANCES.rest, {}, null),
    labels: { food: 'Food', prayer: 'Prayer', qibla: 'Qibla', daily: 'Daily' },
    sources: 'Draft · sources',
  },
  S02: {
    ...FRAME,
    layout: 'sense',
    screen: 'S02',
    top: bar('live'),
    backdrop: { kind: 'camera', feed: 'live', scrim: 'looking' },
    door: door({ pose: 'looking', read: 'none' }, { backing: 'camera' }, AT_REST),
    instruction: 'Barcode through the door',
    hint: null,
    note: 'Camera stays on this phone',
    link: 'Type the number',
  },
  S03: {
    ...FRAME,
    layout: 'question',
    screen: 'S03',
    backdrop: still('held'),
    door: door(STANCES.held, { backing: 'camera' }, HELD_ON_STILL),
    questionId: 'food.q.listed',
    subject: PRODUCT,
    question: { text: 'Record lists {item}. On your pack?', item: ITEM },
    hollow: 'Not there',
    solid: 'I see it',
    draft: DRAFT_LINE,
    speak: 'Listen',
  },
  S04: verdict({
    screen: 'S04',
    entryId: 'food.logo-seen',
    preview: true,
    key: 'Logo seen.',
    rest: 'The certifier vouches.',
    dock: { kind: 'reviewer', text: 'Reviewer preview. Not shown to users.' },
    chip: chip('Al-Kafi 2048'),
    // Unsigned inference: the pose without a ruling's color (L21). Cook round 56: the open doorway shows the lit corridor
    // on the Ink stage, not the still; the door keeps its camera backing, so it stands on no floor.
    door: door({ pose: 'proceed', fired: false, light: true }, { backing: 'camera', corridor: true }, HELD_ON_STILL),
  }),
  S05: verdict({
    screen: 'S05',
    entryId: 'food.listed-prohibited',
    key: 'Leave it.',
    rest: 'Choose another.',
    dock: closing('It is listed on your pack.'),
    chip: chip('Quran 2:173'),
    backdrop: still('stop'),
    door: door(STANCES.stop, { backing: 'camera' }, HELD_ON_STILL),
  }),
  S06: verdict({
    screen: 'S06',
    entryId: 'food.cannot',
    key: 'Not answered yet.',
    rest: 'Could not look it up.',
    dock: closing("Product status is a certifier's call."),
    chip: chip('Al-Kafi 2048', 'routes'),
    door: door(STANCES.ask, {}, HELD),
  }),
  S07: {
    ...FRAME,
    layout: 'sealed',
    screen: 'S07',
    // Reached from the first barcode read, with the leaves still open: nothing travels (L13).
    door: quiet(STANCES.stop, { form: 'sealed' }, LOOKING),
    announce: 'Already answered.',
    title: 'Already answered.',
    time: '4:41 pm. Nothing has changed.',
    draft: DRAFT_LINE,
    dock: closing('It is listed on your pack.'),
    chip: chip('Quran 2:173'),
    leave: 'Walk away',
  },
  S08: {
    ...FRAME,
    layout: 'source',
    screen: 'S08',
    backdrop: still('stop'),
    // Only the camera travels: back and up until the door stands at half size.
    door: door(STANCES.stop, { view: 'source', backing: 'camera' }, STOPPED),
    topic: 'entry',
    focus: 'top',
    status: ['Draft. Not a fatwa. No scholar has reviewed it.', 'Wording drafted by AI. Not yet approved.'],
    governing: {
      text: 'He has only forbidden you [to eat] carrion, blood, swine, and what is slaughtered in the name of any other than Allah.',
      script: 'en',
    },
    translation: null,
    evidence: [
      { short: 'Quran 2:173', label: 'Quran, al-Baqarah 2:173', grade: null, scope: null, sourceSchool: null, how: 'Read in full', url: 'https://quran.com/2/173' },
    ],
    seen: [
      { text: "Open Food Facts record. Not checked against JAKIM's register.", item: null },
      { text: 'Record lists {item}. Source not stated.', item: ITEM },
    ],
    limits: ['The item is not on the pack in hand.'],
    school: null,
    routes: [{ label: 'Halal Malaysia Portal', url: 'https://www.halal.gov.my/' }],
    about: null,
    ruleset: { label: 'Read the ruleset', entries: [{ id: 'notice.handover', label: 'The app has answered this several times today.' }] },
    sound: { on: false, label: 'Sound' },
  },
  S09: {
    ...FRAME,
    layout: 'start',
    screen: 'S09',
    door: door(STANCES.rest, { steps: { count: 4, hollow: true } }, AT_REST),
    film: 'Film this prayer',
    prayed: 'Already prayed',
  },
  S10: {
    ...FRAME,
    layout: 'sense',
    screen: 'S10',
    top: bar('live'),
    backdrop: { kind: 'camera', feed: 'live', scrim: 'framing' },
    door: door(STANCES.closing, { backing: 'camera', steps: { count: 4, hollow: true } }, AT_REST),
    instruction: 'Stand side-on. Step back.',
    hint: 'Turn sideways',
    note: 'Camera stays on this phone',
    link: null,
  },
  S11: {
    ...FRAME,
    layout: 'watch',
    screen: 'S11',
    top: null,
    backdrop: { kind: 'black' },
    door: door(STANCES.shut, { visible: false }, { ...AT_REST, stance: STANCES.shut, backing: 'camera' }),
    note: 'Tap when done',
  },
  S12: {
    ...FRAME,
    layout: 'question',
    screen: 'S12',
    door: door(STANCES.held, {}, AT_REST),
    questionId: 'prayer.q.finished',
    subject: null,
    question: { text: 'Salam said, then the doubt came?', item: null },
    hollow: 'Still praying',
    solid: 'After salam',
    draft: DRAFT_LINE,
    speak: null,
  },
  S13: verdict({
    screen: 'S13',
    entryId: 'prayer.doubt-after-salam',
    key: 'Prayer is done.',
    rest: 'Do not repeat.',
    dock: null,
    chip: chip('Minhaj al-Talibin'),
    backdrop: { kind: 'ink', glow: 'proceed' },
    door: door(STANCES.proceed, {}, HELD),
  }),
  S14: {
    ...FRAME,
    layout: 'sense',
    screen: 'S14',
    top: bar('live'),
    door: door(STANCES.dial, {}, AT_REST),
    instruction: 'Hold flat. Turn slowly.',
    hint: 'Move like this',
    note: 'Stays on this phone',
    link: null,
  },
  S15: verdict({
    screen: 'S15',
    entryId: 'qibla.estimate',
    key: 'About this way.',
    rest: 'A phone estimate.',
    dock: closing('A phone compass can be off.'),
    chip: { text: 'Phone compass · draft', opens: 'top' },
    door: door(STANCES.estimate, {}, ON_DIAL),
  }),
  S16: {
    ...FRAME,
    layout: 'handover',
    screen: 'S16',
    // "No motion": the handover takes the place of a verdict or of the sealed screen.
    door: quiet(STANCES.ask, { form: 'sealed', view: 'source' }, STOPPED),
    announce: 'The app has answered this several times today.',
    title: 'The app has answered this several times today.',
    body: 'Scholars advise ignoring such thoughts. If doubts take over an hour a day, a clinician who treats OCD can help.',
    draft: DRAFT_LINE,
    routes: [
      { label: 'Islam and OCD (IOCDF)', url: 'https://iocdf.org/faith-ocd/living-with-ocd-religious-traditions/islam-and-ocd/' },
      { label: 'Ask your local imam or ustaz.', url: null },
    ],
    chip: chip('Irsyad Hukum 158'),
    close: 'Close',
  },
  S17: {
    ...FRAME,
    layout: 'gate',
    screen: 'S17',
    door: door(STANCES.shut, { roundel: 'food' }, { ...AT_REST, roundel: 'food' }),
    title: 'Camera cannot start.',
    detail: 'Another app may be using it.',
    action: { act: 'typeNumber', label: 'Type the number' },
    back: 'Back',
  },
  S18: {
    ...FRAME,
    layout: 'gate',
    screen: 'S18',
    door: door(STANCES.rest, { roundel: 'food' }, AT_REST),
    title: 'Only the barcode number is sent, to Open Food Facts.',
    detail: null,
    action: { act: 'consent', label: 'Start camera' },
    back: null,
  },
  S19: {
    ...FRAME,
    layout: 'question',
    screen: 'S19',
    door: door(STANCES.held, {}, ON_DIAL),
    questionId: 'qibla.q.tried',
    subject: null,
    question: { text: 'Did you try to find it?', item: null },
    hollow: 'Not yet',
    solid: 'I tried',
    draft: DRAFT_LINE,
    speak: null,
  },
  S20: verdict({
    screen: 'S20',
    entryId: 'prayer.cannot',
    key: 'Ask in person.',
    rest: 'Your local imam or ustaz.',
    dock: closing('The app does not answer this.'),
    chip: chip('Mukhtasar Tuhfat al-Muhtaj', 'routes'),
    dimmed: true,
    door: door(STANCES.ask, {}, HELD),
  }),
  S21: verdict({
    screen: 'S21',
    entryId: 'qibla.best-estimate',
    key: 'Pray',
    rest: 'toward your best estimate.',
    dock: null,
    chip: chip('Irsyad Hukum 382'),
    // Fired, but with the Beyond plane and the spill off: an open door must not pass for a direction.
    door: quiet({ pose: 'proceed', fired: true, light: false }, { form: 'sealed' }, HELD),
  }),
  S22: verdict({
    screen: 'S22',
    entryId: 'qibla.cannot',
    key: 'Ask someone',
    rest: 'here first.',
    dock: closing('A sure informant outranks an estimate.'),
    chip: chip('Irsyad Hukum 382', 'routes'),
    door: door(STANCES.ask, {}, HELD),
  }),
  S23: {
    ...FRAME,
    layout: 'sense',
    screen: 'S23',
    // No steps here: L15 allows the count on S09 and S10 only.
    door: door({ pose: 'closing', progress: 0.4, hint: false }, {}, AT_REST),
    instruction: 'Getting ready',
    hint: null,
    note: null,
    link: null,
  },
  S24: {
    ...FRAME,
    layout: 'sense',
    screen: 'S24',
    backdrop: still('held'),
    door: door(STANCES.held, { backing: 'camera' }, { ...LOOKING, stance: STANCES.looking }),
    instruction: 'Looking it up',
    hint: null,
    note: null,
    link: null,
  },
  S25: {
    ...FRAME,
    layout: 'gate',
    screen: 'S25',
    door: door(STANCES.rest, { roundel: 'qibla' }, AT_REST),
    title: 'Answer the browser prompt',
    detail: null,
    action: null,
    back: 'Back',
  },
  S26: {
    ...FRAME,
    layout: 'type',
    screen: 'S26',
    door: door(STANCES.held, {}, LOOKING),
    label: 'Type the barcode number',
    error: 'That number is not valid.',
    submit: 'Look up',
    back: 'Back',
  },
  S27: {
    ...FRAME,
    layout: 'companion',
    screen: 'S27',
    door: door(STANCES.rest, { view: 'source', roundel: 'daily' }, AT_REST),
    tab: 'times',
    outcome: null,
    title: 'Daily companion',
    draft: 'Draft. No scholar has reviewed this.',
    close: 'Close',
  },
};
