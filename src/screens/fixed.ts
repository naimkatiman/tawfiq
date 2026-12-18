/**
 * The screens whose words are the app talking about itself (spec section 5): home, the
 * instruments at work, the gates before a camera or a sensor, the number field, and the two
 * screens of the filmed build. Every string comes from `src/i18n/strings.ts`.
 */
import { assertNever, type Backdrop, type DoorSetting, type GateAction, type ModelOf, type Opening, type PhaseOf, type RakaatCount } from '../contract';
import { appText, type StringKey } from '../i18n/strings';
import { AT_REST, HELD, arrive, setting, tapped, type Token } from './doors';
import { INK, shared, tokenOf, topBar, type Frame } from './frame';
import { isDraftRuleset } from './lines';

/** These screens show no entry, so the token says whether anything in the ruleset is still a draft. */
const tokenFor = ({ ruleset, lang }: Frame): Token => tokenOf(isDraftRuleset(ruleset, lang));

const rest = (token: Token, patch: Partial<DoorSetting> = {}): DoorSetting => ({ ...AT_REST, ...patch, token });

/** The count tapped on S09, as hollow steps. It is the only count a screen may carry (L15). */
const steps = (count: RakaatCount | null): DoorSetting['steps'] => (count === null ? null : { count, hollow: true });

const LIVE_LOOK: Backdrop = { kind: 'camera', feed: 'live', scrim: 'looking' };
const LIVE_FRAMING: Backdrop = { kind: 'camera', feed: 'live', scrim: 'framing' };
const HELD_STILL: Backdrop = { kind: 'camera', feed: 'still', scrim: 'held' };

/** Each of the four framing conditions closes the leaves by a quarter (S10). */
const FRAMING_CONDITIONS = 4;

export function homeModel(frame: Frame): ModelOf<'home'> {
  const { lang } = frame;
  return {
    ...shared(lang, arrive(rest(tokenFor(frame)), null), { top: topBar(lang, 'off', 'wordmark') }),
    layout: 'home',
    screen: 'S01',
    labels: {
      food: appText('home.food', lang),
      prayer: appText('home.prayer', lang),
      qibla: appText('home.qibla', lang),
      daily: appText('home.daily', lang),
    },
    sources: appText('home.sources', lang),
  };
}

export function companionModel(phase: PhaseOf<'companion'>, frame: Frame): ModelOf<'companion'> {
  const { lang, ruleset } = frame;
  const draft = isDraftRuleset(ruleset, lang);
  const token = tokenOf(draft);
  // L21: color means a fired, reviewed ruling. Companion draft checks pose the ceramic door cleanly without firing color.
  const stance: DoorSetting['stance'] =
    phase.outcome === 'proceed'
      ? { pose: 'proceed', fired: false, light: false }
      : phase.outcome === 'stop'
        ? { pose: 'stop', fired: false }
        : phase.outcome === 'ask'
          ? { pose: 'ask', fired: false }
          : { pose: 'rest' };
  const door = arrive(setting(stance, token, { view: 'source', roundel: 'daily' }), rest(token));
  return {
    ...shared(lang, door),
    layout: 'companion',
    screen: 'S27',
    tab: phase.tab,
    outcome: phase.outcome,
    title: appText('companion.title', lang),
    draft: draft ? appText('draft.line', lang) : null,
    close: appText('action.close', lang),
  };
}

export function foodLookModel(phase: PhaseOf<'foodLook'>, frame: Frame): ModelOf<'sense'> {
  const { lang } = frame;
  const token = tokenFor(frame);
  const looking = (read: 'none' | 'first'): DoorSetting => setting({ pose: 'looking', read }, token, { backing: 'camera' });
  return {
    ...shared(lang, arrive(looking(phase.read), phase.read === 'first' ? looking('none') : rest(token)), { top: topBar(lang, 'live'), backdrop: LIVE_LOOK }),
    layout: 'sense',
    screen: 'S02',
    instruction: appText('food.look.instruction', lang),
    hint: null,
    note: phase.fresh ? appText('food.look.note', lang) : null,
    link: appText('food.look.type', lang),
  };
}

export function foodLookupModel(phase: PhaseOf<'foodLookup'>, frame: Frame): ModelOf<'sense'> {
  const { lang } = frame;
  const token = tokenFor(frame);
  // A scan arrives from the first read with a still behind it. A typed number arrives from S26, already held.
  const overStill = phase.via === 'scan';
  const door = overStill
    ? arrive(setting(HELD, token, { backing: 'camera' }), setting({ pose: 'looking', read: 'first' }, token, { backing: 'camera' }))
    : arrive(setting(HELD, token), setting(HELD, token));
  return {
    ...shared(lang, door, { backdrop: overStill ? HELD_STILL : INK }),
    layout: 'sense',
    screen: 'S24',
    instruction: appText('food.lookup', lang),
    hint: null,
    note: null,
    link: null,
  };
}

export function prayerLoadingModel(phase: PhaseOf<'prayerLoading'>, frame: Frame): ModelOf<'sense'> {
  const { lang } = frame;
  const token = tokenFor(frame);
  // The leaves close as bytes arrive: a hinge move driven by a real quantity, no spinner.
  return {
    ...shared(lang, arrive(setting({ pose: 'closing', progress: phase.progress, hint: false }, token), rest(token))),
    layout: 'sense',
    screen: 'S23',
    instruction: appText('prayer.loading', lang),
    hint: null,
    note: null,
    link: null,
  };
}

const FRAMING_HINT: Readonly<Record<NonNullable<PhaseOf<'prayerFraming'>['hint']>, StringKey>> = {
  sideways: 'prayer.frame.sideways',
  light: 'prayer.frame.light',
};

export function prayerFramingModel(phase: PhaseOf<'prayerFraming'>, frame: Frame): ModelOf<'sense'> {
  const { lang } = frame;
  const token = tokenFor(frame);
  // "Turn sideways" is acted by the door as well as said.
  const stance = { pose: 'closing', progress: phase.met / FRAMING_CONDITIONS, hint: phase.hint === 'sideways' } as const;
  return {
    ...shared(lang, arrive(setting(stance, token, { backing: 'camera', steps: steps(phase.intended) }), rest(token)), {
      top: topBar(lang, 'live'),
      backdrop: LIVE_FRAMING,
    }),
    layout: 'sense',
    screen: 'S10',
    instruction: appText('prayer.frame.instruction', lang),
    hint: phase.hint === null ? null : appText(FRAMING_HINT[phase.hint], lang),
    // Section 5 gives S10 the privacy words of S02, five and four words.
    note: phase.fresh ? appText('food.look.note', lang) : null,
    link: null,
  };
}

export function qiblaFindModel(phase: PhaseOf<'qiblaFind'>, frame: Frame): ModelOf<'sense'> {
  const { lang } = frame;
  const token = tokenFor(frame);
  // A compass that is not trusted gets the figure of eight, said and acted.
  const hint = !phase.trusted;
  return {
    ...shared(lang, arrive(setting({ pose: 'dial', deltaDeg: phase.deltaDeg, hint }, token), rest(token)), { top: topBar(lang, 'live') }),
    layout: 'sense',
    screen: 'S14',
    instruction: appText('qibla.find.instruction', lang),
    hint: hint ? appText('qibla.find.hint', lang) : null,
    // Section 5 shows the privacy words for the first 4 s. The dial has no other control below
    // it, so they stay while the sensors run and the dock is never an empty third (S14b).
    note: appText('qibla.find.note', lang),
    link: null,
  };
}

export function prayerStartModel(phase: PhaseOf<'prayerStart'>, frame: Frame): ModelOf<'start'> {
  const { lang } = frame;
  const token = tokenFor(frame);
  return {
    ...shared(lang, arrive(rest(token, { steps: steps(phase.intended) }), rest(token))),
    layout: 'start',
    screen: 'S09',
    film: appText('prayer.start.film', lang),
    prayed: appText('prayer.start.prayed', lang),
  };
}

export function prayerWatchModel(phase: PhaseOf<'prayerWatch'>, frame: Frame): ModelOf<'watch'> {
  const { lang } = frame;
  const token = tokenFor(frame);
  const shut = setting({ pose: 'shut' }, token, { backing: 'camera' });
  return {
    // Solid black: no bar, no door, and a canvas that renders nothing.
    ...shared(lang, arrive(setting({ pose: 'shut' }, token, { visible: false }), shut), { top: null, backdrop: { kind: 'black' } }),
    layout: 'watch',
    screen: 'S11',
    note: phase.fresh ? appText('prayer.watch.note', lang) : null,
  };
}

const CONSENT_SENTENCE: Readonly<Record<Opening['check'], StringKey>> = {
  food: 'consent.food',
  prayer: 'consent.prayer',
  qibla: 'consent.qibla',
};

export function consentModel(phase: PhaseOf<'consent'>, frame: Frame): ModelOf<'gate'> {
  const { lang } = frame;
  const token = tokenFor(frame);
  const { check } = phase.opening;
  // Nothing is requested before this tap: its handler opens the browser prompts (L24).
  const action: GateAction = { act: 'consent', label: appText(check === 'qibla' ? 'consent.findQibla' : 'consent.startCamera', lang) };
  return {
    ...shared(lang, arrive(rest(token, tapped(check)), rest(token))),
    layout: 'gate',
    screen: 'S18',
    title: appText(CONSENT_SENTENCE[check], lang),
    detail: null,
    action,
    back: null,
  };
}

export function waitingModel(phase: PhaseOf<'waiting'>, frame: Frame): ModelOf<'gate'> {
  const { lang } = frame;
  const token = tokenFor(frame);
  return {
    ...shared(lang, arrive(rest(token, tapped(phase.opening.check)), rest(token))),
    layout: 'gate',
    screen: 'S25',
    title: appText('waiting.title', lang),
    detail: null,
    action: null,
    back: appText('action.back', lang),
  };
}

export function deniedModel(phase: PhaseOf<'denied'>, frame: Frame): ModelOf<'gate'> {
  const { lang } = frame;
  const token = tokenFor(frame);
  const { check } = phase.opening;
  const words: readonly [StringKey, StringKey] =
    phase.fault === 'blocked' ? ['denied.blocked.title', 'denied.blocked.detail'] : ['denied.cannot.title', 'denied.cannot.detail'];
  // The way on that needs no camera: the typed number for food, the unfilmed doubt for prayer.
  const action = ((): GateAction => {
    switch (check) {
      case 'food':
        return { act: 'typeNumber', label: appText('food.look.type', lang) };
      case 'prayer':
        return { act: 'alreadyPrayed', label: appText('prayer.start.prayed', lang) };
      default:
        return assertNever(check);
    }
  })();
  return {
    ...shared(lang, arrive(setting({ pose: 'shut' }, token, tapped(check)), rest(token, tapped(check)))),
    layout: 'gate',
    screen: 'S17',
    title: appText(words[0], lang),
    detail: appText(words[1], lang),
    action,
    back: appText('action.back', lang),
  };
}

export function foodTypeModel(phase: PhaseOf<'foodType'>, frame: Frame): ModelOf<'type'> {
  const { lang } = frame;
  const token = tokenFor(frame);
  return {
    ...shared(lang, arrive(setting(HELD, token), setting({ pose: 'looking', read: 'none' }, token, { backing: 'camera' }))),
    layout: 'type',
    screen: 'S26',
    label: appText('type.label', lang),
    // A failed check digit shows the second line and keeps the field.
    error: phase.invalid ? appText('type.error', lang) : null,
    submit: appText('type.submit', lang),
    back: appText('action.back', lang),
  };
}
