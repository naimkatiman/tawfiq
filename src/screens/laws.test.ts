/**
 * Gate G04, the screen-model half: laws L8, L11, L12, L15 and L21 of spec section 1, and the
 * draft-line half of G21. Two more are asserted here because they are about what a person can
 * read: the block rule as it shows on a screen (L5) and the one-color rule of section 3.1.
 *
 * "For all" is enumeration: every phase the app can be in, found by playing every answer
 * sequence through `decide`, with and without review, in both languages, on the ruleset as it
 * ships and on copies in which a person has signed and approved.
 */
import { describe, expect, it } from 'vitest';
import {
  PRAYER_OBSERVATIONS,
  hueOf,
  textsOf,
  type Entry,
  type Lang,
  type Ruleset,
  type ScreenModel,
  type ScreenText,
} from '../contract';
import { appText } from '../i18n/strings';
import { isBlocked } from '../ruleset/decide';
import { RULESET, RULESET_FOR_USERS } from '../ruleset/ruleset';
import { describeScreen } from './model';
import { BOTH, approveAll, authoredIn, casesOf, entryIdOf, entryOf, finished, must, signAll, stateAt, where, type Case } from './support';
import { clockTime } from './time';

const SHIPPED = casesOf(RULESET);
const SIGNED_ONLY = casesOf(signAll(RULESET));
const APPROVED_ONLY = casesOf(approveAll(RULESET));
const FINISHED = casesOf(finished(RULESET));
const ALL: readonly Case[] = [...SHIPPED, ...SIGNED_ONLY, ...APPROVED_ONLY, ...FINISHED, ...casesOf(RULESET_FOR_USERS)];

const FIXED = new WeakMap<Ruleset, ReadonlySet<string>>();
/** Every authored string of a ruleset, found by shape. */
function fixedOf(ruleset: Ruleset): ReadonlySet<string> {
  const known = FIXED.get(ruleset) ?? new Set(authoredIn(ruleset).map((authored) => authored.text));
  FIXED.set(ruleset, known);
  return known;
}
const role = (model: ScreenModel, wanted: ScreenText['role']): readonly ScreenText[] => textsOf(model).filter((entry) => entry.role === wanted);

describe('L8: fixed text', () => {
  it('every ruleset string on a screen is identical to a string of the ruleset file', () => {
    for (const item of ALL) {
      const fixed = fixedOf(item.ruleset);
      for (const entry of role(item.model, 'ruleset')) {
        if (!fixed.has(entry.text)) expect.fail(`${where(item)} ${entry.slot}: "${entry.text}" is not a string of the ruleset`);
      }
    }
  });

  it('the key, the rest, the question and both answers are in the language of the screen', () => {
    const spoken = (ruleset: Ruleset, lang: Lang): ReadonlySet<string> =>
      new Set([...ruleset.entries, ...ruleset.notices, ...ruleset.questions, ruleset.reasons].flatMap((holder) => authoredInLang(holder, lang)));
    const byLang = { en: spoken(RULESET, 'en'), ms: spoken(RULESET, 'ms') };
    for (const { lang, model } of SHIPPED) {
      const inLang = byLang[lang];
      const slots = model.layout === 'verdict' ? ['key', 'rest'] : model.layout === 'question' ? ['question', 'hollow', 'solid'] : [];
      for (const entry of textsOf(model).filter((candidate) => slots.includes(candidate.slot))) expect(inLang.has(entry.text), `${model.screen} ${lang} ${entry.slot}`).toBe(true);
    }
  });

  it('the sealed time line is a ruleset line with only its time slot filled', () => {
    const lines = SHIPPED.filter(({ model }) => model.layout === 'sealed');
    expect(lines.length).toBeGreaterThan(0);
    for (const item of lines) {
      if (item.model.layout !== 'sealed' || item.state.phase.at !== 'sealed') continue;
      const time = clockTime(item.state.phase.time, item.lang);
      const fixed = fixedOf(item.ruleset);
      expect(item.model.time.includes(time), where(item)).toBe(true);
      expect(fixed.has(item.model.time.replace(time, '{time}')), where(item)).toBe(true);
    }
  });

  it('record data never sits inside a fixed string', () => {
    for (const item of ALL) {
      for (const entry of textsOf(item.model)) {
        if (entry.role !== 'record') must(!entry.text.includes('lard') && !entry.text.includes('Kaya'), () => `${where(item)} ${entry.slot}: ${entry.text}`);
      }
    }
  });

  it('no source file of this folder holds a verdict, question or reason string', () => {
    const sources = import.meta.glob<string>(['./**/*.ts', './**/*.tsx', './**/*.css', '!./**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
    expect(Object.keys(sources).length).toBeGreaterThan(5);
    const wording = [...RULESET.entries, ...RULESET.notices].flatMap((entry) => authoredIn([entry.key, entry.rest, entry.closing, entry.maxim]));
    const asked = [...authoredIn(RULESET.questions), ...authoredIn(RULESET.reasons)];
    // A one-word string such as "Pray" would match ordinary prose, so only phrases are searched for.
    const phrases = [...new Set([...wording, ...asked].map((authored) => authored.text))].filter((text) => text.trim().includes(' '));
    expect(phrases.length).toBeGreaterThan(40);
    // As a string or as text between tags: a phrase inside a sentence of a comment is not a copy.
    const opens = ["'", '"', '`', '>'];
    for (const [path, code] of Object.entries(sources)) {
      for (const phrase of phrases) {
        expect(opens.some((open) => code.includes(`${open}${phrase}`)), `${path} holds "${phrase}"`).toBe(false);
      }
    }
  });
});

function authoredInLang(holder: unknown, lang: Lang): readonly string[] {
  if (typeof holder !== 'object' || holder === null) return [];
  const direct = (holder as Readonly<Record<string, unknown>>)[lang];
  const own = typeof direct === 'object' && direct !== null && 'text' in direct && typeof direct.text === 'string' ? [direct.text] : [];
  return [...own, ...Object.values(holder).flatMap((inner) => authoredInLang(inner, lang))];
}

describe('L5 on a screen: a withheld entry is never read without review', () => {
  it('no string of a blocked entry is on any screen when review is off', () => {
    const blocked = RULESET.entries.filter(isBlocked);
    expect(blocked.map((entry) => entry.id)).toEqual(['food.real-doubt', 'food.logo-seen', 'food.only-a-thought']);
    const open = new Set(authoredIn([RULESET.entries.filter((entry) => !isBlocked(entry)), RULESET.notices, RULESET.questions, RULESET.reasons]).map((authored) => authored.text));
    const withheld = authoredIn(blocked).map((authored) => authored.text).filter((text) => !open.has(text));
    expect(withheld.length).toBeGreaterThan(6);
    for (const item of SHIPPED.filter(({ state }) => !state.review)) {
      const shown = new Set(textsOf(item.model).map((entry) => entry.text));
      for (const text of withheld) expect(shown.has(text), `${where(item)}: ${text}`).toBe(false);
    }
  });

  it('a preview always carries the reviewer line and never a color', () => {
    const previews = SHIPPED.filter(({ model }) => model.layout === 'verdict' && model.preview);
    expect(previews.length).toBeGreaterThan(0);
    for (const item of previews) {
      if (item.model.layout !== 'verdict') continue;
      expect(item.state.review, where(item)).toBe(true);
      expect(item.model.dock, where(item)).toEqual({ kind: 'reviewer', text: appText('reviewer.line', item.lang) });
      const hue = hueOf(item.model.door.stance);
      expect(hue === 'proceed' || hue === 'stop', where(item)).toBe(false);
    }
  });
});

describe('L11 and G21: authorship and the draft mark', () => {
  const marked = (model: ScreenModel): boolean => model.layout === 'verdict' || model.layout === 'question' || model.layout === 'handover' || model.layout === 'sealed';

  it('today every verdict, question, handover and sealed screen carries the fixed draft line', () => {
    const screens = SHIPPED.filter(({ model }) => marked(model));
    expect(screens.length).toBeGreaterThan(100);
    for (const item of screens) {
      const line = 'draft' in item.model ? item.model.draft : null;
      expect(line, where(item)).toBe(appText('draft.line', item.lang));
    }
  });

  it('the fixed draft line is the sentence section 5 prints', () => {
    expect(appText('draft.line', 'en')).toBe('Draft. No scholar has reviewed this.');
    expect(appText('draft.line', 'ms')).toBe('Draf. Belum disemak ulama.');
  });

  it('today every chip says draft and every token is hollow', () => {
    for (const item of SHIPPED) {
      expect(item.model.door.token, where(item)).toBe('hollow');
      const chip = 'chip' in item.model ? item.model.chip : null;
      if (chip !== null) expect(chip.text.endsWith(item.lang === 'en' ? ' · draft' : ' · draf'), `${where(item)}: ${chip.text}`).toBe(true);
    }
  });

  it('a signature without approved strings, or approved strings without a signature, is still a draft', () => {
    for (const item of [...SIGNED_ONLY, ...APPROVED_ONLY].filter(({ model }) => marked(model))) {
      const line = 'draft' in item.model ? item.model.draft : null;
      expect(line, where(item)).toBe(appText('draft.line', item.lang));
      expect(item.model.door.token, where(item)).toBe('hollow');
    }
  });

  it('once every entry is signed and every string approved, no screen says draft and the token is solid', () => {
    for (const item of FINISHED) {
      expect(item.model.door.token, where(item)).toBe('solid');
      if ('draft' in item.model) expect(item.model.draft, where(item)).toBeNull();
      const chip = 'chip' in item.model ? item.model.chip : null;
      if (chip !== null) expect(/draf/i.test(chip.text), where(item)).toBe(false);
      if (item.model.layout === 'source') expect(item.model.status, where(item)).toEqual([]);
    }
  });

  it('the source view of a draft entry opens with both fixed status sentences', () => {
    for (const item of SHIPPED) {
      if (item.model.layout !== 'source') continue;
      expect(item.model.status, where(item)).toEqual([appText('status.notFatwa', item.lang), appText('status.aiWording', item.lang)]);
    }
  });

  it('every string this folder adds of its own has an author and no approver that is an agent', async () => {
    const { WORDS } = await import('./words');
    const own = authoredIn(WORDS);
    expect(own.length).toBeGreaterThan(8);
    for (const authored of own) {
      expect(authored.author.trim().length, authored.text).toBeGreaterThan(0);
      expect(authored.approvedBy === null || !authored.approvedBy.startsWith('ai:'), authored.text).toBe(true);
    }
  });
});

describe('L12: the citation chip and the school', () => {
  it('the chip is the short name of the first source, a middle dot and the status', () => {
    let chips = 0;
    for (const item of ALL) {
      const chip = 'chip' in item.model ? item.model.chip : null;
      const id = entryIdOf(item.model, item.state);
      if (chip === null || id === null) continue;
      const [first] = entryOf(item.ruleset, id).evidence;
      if (first === undefined) throw new Error(`${id} has no evidence`);
      const short = item.lang === 'ms' ? (first.shortMs ?? first.short) : first.short;
      const [name, status, ...more] = chip.text.split(' · ');
      expect(name, where(item)).toBe(short);
      expect(more, where(item)).toEqual([]);
      expect(status === undefined ? '' : status, where(item)).toMatch(/^\p{Ll}+$/u);
      chips += 1;
    }
    expect(chips).toBeGreaterThan(200);
  });

  it("the chip of an ask verdict opens the source view at its routes, every other chip at the top", () => {
    for (const item of SHIPPED) {
      if (item.model.layout !== 'verdict') continue;
      expect(item.model.chip.opens, where(item)).toBe(entryOf(item.ruleset, item.model.entryId).kind === 'ask' ? 'routes' : 'top');
    }
  });

  it("no screen names a school except the source view: the school row of a Shafi'i entry, a source row of another school, and the about sentence", () => {
    const names = /shafi|syafi|hanafi|maliki|hanbali|madhhab|mazhab/i;
    let named = 0;
    for (const item of ALL) {
      for (const entry of textsOf(item.model)) {
        if (!names.test(entry.text)) continue;
        named += 1;
        must(item.model.layout === 'source', () => `${where(item)} ${entry.slot} names a school: ${entry.text}`);
        if (item.model.layout !== 'source') continue;
        const id = entryIdOf(item.model, item.state);
        if (entry.slot === 'school') expect(id !== null && entryOf(item.ruleset, id).school, where(item)).toBe('shafii');
        else if (entry.slot === 'about') expect(item.model.topic, where(item)).toBe('about');
        else expect(entry.slot, `${where(item)}: ${entry.text}`).toMatch(/^evidence\.\d\.sourceSchool$/);
      }
    }
    expect(named).toBeGreaterThan(0);
  });

  it('the school row is shown exactly for an entry of a named school', () => {
    for (const item of SHIPPED) {
      if (item.model.layout !== 'source') continue;
      const id = entryIdOf(item.model, item.state);
      const school = id === null ? null : entryOf(item.ruleset, id).school;
      expect(item.model.school, where(item)).toBe(school === 'shafii' ? appText('source.school', item.lang) : null);
    }
  });
});

describe('L15: no count is shown', () => {
  it('only S09 and S10 carry steps, and those are the intended count, hollow', () => {
    let counted = 0;
    for (const item of ALL) {
      const { steps, from } = item.model.door;
      const allowed = item.model.screen === 'S09' || item.model.screen === 'S10';
      if (!allowed) must(steps === null && (from === null || from.steps === null), () => `${where(item)} carries a count`);
      else if (steps !== null) {
        const { phase } = item.state;
        must(steps.hollow, () => `${where(item)} shows filled steps`);
        must((phase.at === 'prayerStart' || phase.at === 'prayerFraming') && phase.intended === steps.count, () => `${where(item)} shows a count nobody chose`);
        counted += 1;
      }
    }
    expect(counted).toBeGreaterThan(0);
  });

  it('no string holds a digit except the sealed time, an evidence label, a quote and record data', () => {
    const exempt: readonly ScreenText['role'][] = ['time', 'evidence', 'quote', 'record'];
    for (const item of ALL) {
      for (const entry of textsOf(item.model)) {
        if (!exempt.includes(entry.role)) must(!/\p{N}/u.test(entry.text), () => `${where(item)} ${entry.slot} holds a digit: ${entry.text}`);
        if (entry.role !== 'record') must(!/[%°]/.test(entry.text), () => `${where(item)} ${entry.slot} holds a percent or a degree sign: ${entry.text}`);
      }
    }
  });

  it('a prayer verdict reads the same whatever the camera witnessed', () => {
    for (const lang of BOTH) {
      const models = PRAYER_OBSERVATIONS.map((observation) =>
        describeScreen(
          stateAt({ at: 'verdict', doubt: { check: 'prayer', observation, answers: ['solid', 'hollow'] }, decision: { type: 'verdict', entryId: 'prayer.doubt-after-salam', preview: false }, form: 'first', firstMaxim: false, dimmed: false }),
          lang,
          RULESET,
        ),
      );
      expect(new Set(models.map((model) => JSON.stringify(model))).size).toBe(1);
    }
  });

  it('the witness adds one sentence to the source view when confirmed, and nothing otherwise', () => {
    const view = (witness: 'confirmed' | 'unconfirmed' | 'none'): ScreenModel =>
      describeScreen(
        stateAt({
          at: 'source',
          topic: { kind: 'entry', id: 'prayer.doubt-after-salam', focus: 'top' },
          under: { at: 'verdict', doubt: { check: 'prayer', observation: { check: 'prayer', filmed: true, intended: 4, witness }, answers: ['solid', 'hollow'] }, decision: { type: 'verdict', entryId: 'prayer.doubt-after-salam', preview: false }, form: 'first', firstMaxim: false, dimmed: false },
        }),
        'en',
        RULESET,
      );
    const seen = (model: ScreenModel): readonly string[] => (model.layout === 'source' ? model.seen.map((sentence) => sentence.text) : []);
    expect(seen(view('confirmed'))).toEqual(["The camera saw every rak'ah. The ruling does not rest on it."]);
    expect(seen(view('unconfirmed'))).toEqual([]);
    expect(seen(view('none'))).toEqual([]);
  });
});

describe('L21: color means a ruling', () => {
  const rules = (entry: Entry): boolean => entry.basis !== 'app' && !isBlocked(entry);

  it('green and vermilion are on the door only for an entry that may carry a ruling', () => {
    let fired = 0;
    for (const item of ALL) {
      const hue = hueOf(item.model.door.stance);
      if (hue !== 'proceed' && hue !== 'stop') continue;
      const id = entryIdOf(item.model, item.state);
      expect(id, where(item)).not.toBeNull();
      if (id === null) continue;
      const entry = entryOf(item.ruleset, id);
      expect(rules(entry), `${where(item)}: ${entry.id} is ${entry.basis}`).toBe(true);
      expect(entry.kind, where(item)).toBe(hue);
      fired += 1;
    }
    expect(fired).toBeGreaterThan(50);
  });

  it('an entry of basis app never fires a ruling color: the estimate takes the pose and stays pale', () => {
    for (const item of ALL) {
      if (item.model.layout !== 'verdict' || item.model.entryId !== 'qibla.estimate') continue;
      expect(item.model.door.stance, where(item)).toEqual({ pose: 'estimate' });
      expect(item.model.backdrop, where(item)).toEqual({ kind: 'ink', glow: 'falloff' });
    }
  });

  it('a ruling shown as a verdict is fired, so the pose and the color cannot disagree', () => {
    for (const item of SHIPPED) {
      if (item.model.layout !== 'verdict') continue;
      const entry = entryOf(item.ruleset, item.model.entryId);
      const { stance } = item.model.door;
      if (entry.kind === 'ask') expect(stance, where(item)).toEqual({ pose: 'ask', fired: true });
      else if (stance.pose === 'proceed' || stance.pose === 'stop') expect(stance.fired, where(item)).toBe(rules(entry));
    }
  });

  it('blue is on the token only when the app declines', () => {
    for (const item of ALL) {
      if (hueOf(item.model.door.stance) !== 'ask') continue;
      const id = entryIdOf(item.model, item.state);
      expect(id !== null && entryOf(item.ruleset, id).kind, where(item)).toBe('ask');
    }
  });

  it('the green stage belongs to a fired proceed with light through the door, and to nothing else', () => {
    let greens = 0;
    for (const item of ALL) {
      const { backdrop, door } = item.model;
      const green = backdrop.kind === 'ink' && backdrop.glow === 'proceed';
      const open = door.stance.pose === 'proceed' && door.stance.fired && door.stance.light && door.form === 'live';
      if (green) must(open, () => `${where(item)} is green with no fired, lit, open door`);
      if (item.model.layout === 'verdict') must(green === open, () => `${where(item)}: green ${green}, open ${open}`);
      if (green) greens += 1;
    }
    expect(greens).toBeGreaterThan(0);
  });

  it('the qibla ruling opens the door with no light through it, so it does not pass for a direction', () => {
    for (const item of ALL) {
      if (item.model.layout !== 'verdict' || item.model.entryId !== 'qibla.best-estimate') continue;
      expect(item.model.door.stance, where(item)).toEqual({ pose: 'proceed', fired: true, light: false });
    }
  });

  it('a screen that gives no verdict shows no color at all', () => {
    const colored: readonly ScreenModel['layout'][] = ['verdict', 'sealed', 'source', 'handover'];
    for (const item of ALL) {
      if (colored.includes(item.model.layout)) continue;
      const { backdrop } = item.model;
      must(hueOf(item.model.door.stance) === null, () => `${where(item)} shows a color`);
      must(backdrop.kind !== 'ink' || backdrop.glow === 'falloff', () => `${where(item)} changes the stage`);
    }
  });
});
