/**
 * L19, the part this folder can keep: a bundle that imports `RULESET_FOR_USERS` and never
 * names `RULESET` holds no string of a blocked entry.
 *
 * That is a property of how `ruleset.ts` is written, not of the data: one helper call the
 * bundler cannot prove free of side effects is enough to keep a blocked verdict in the file a
 * user downloads. So this test bundles the module the way the app build does, in memory, and
 * reads what comes out.
 */
import { describe, expect, it } from 'vitest';
import { build, type Plugin } from 'vite';
import type { Entry } from '../contract';
import { isBlocked } from './decide';
import { RULESET, RULESET_FOR_USERS } from './ruleset';
import { stringsOf } from './strings';

const ENTRY_ID = 'virtual:ruleset-for-users';
const RESOLVED_ID = `\0${ENTRY_ID}`;
const BUNDLE_TIMEOUT_MS = 30_000;

/**
 * An entry module that uses the ruleset a build with no reviewer mode imports, and nothing
 * else. It hands the ruleset to the page, the way an app uses it: an export alone would be
 * shaken out of an app build and the test would read an empty bundle.
 */
const ENTRY_CODE = ["import { RULESET_FOR_USERS } from '/src/ruleset/ruleset.ts';", 'globalThis.rulesetForUsers = RULESET_FOR_USERS;', ''].join('\n');

const entryModule: Plugin = {
  name: 'ruleset-for-users-entry',
  enforce: 'pre',
  resolveId: (id) => (id === ENTRY_ID ? RESOLVED_ID : null),
  load: (id) => (id === RESOLVED_ID ? ENTRY_CODE : null),
};

async function bundleForUsers(): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [entryModule],
    build: { write: false, minify: false, rolldownOptions: { input: ENTRY_ID } },
  });
  const outputs = Array.isArray(result) ? result : [result];
  return outputs
    .flatMap((output) => ('output' in output ? output.output : []))
    .map((chunk) => ('code' in chunk ? chunk.code : ''))
    .join('\n');
}

/** As a bundler prints a string: escaped, between quotation marks. */
const printed = (text: string): string => JSON.stringify(text).slice(1, -1);

/** Every piece of text an entry holds: its authored lines, its sources and its note. */
const textsOfEntry = (entry: Entry): readonly string[] =>
  [
    ...stringsOf(RULESET)
      .filter((item) => item.owner === entry.id)
      .map((item) => item.authored.text),
    ...entry.evidence.flatMap((item) => [item.label, item.url, item.quote ?? '', item.scope ?? '']),
    entry.maxim?.ar ?? '',
    entry.basisNote,
  ].filter((text) => text !== '');

describe('the bundle of a build with no reviewer mode', () => {
  it(
    'holds the entries a user can reach and no string that only a blocked entry holds',
    async () => {
      const code = await bundleForUsers();
      const carried = new Set(RULESET_FOR_USERS.entries.flatMap(textsOfEntry));
      const withheld = RULESET.entries
        .filter(isBlocked)
        .flatMap((entry) => textsOfEntry(entry).filter((text) => !carried.has(text)).map((text) => [entry.id, text] as const));

      // Each blocked entry holds text of its own to look for, so none passes by having nothing.
      expect(new Set(withheld.map(([id]) => id))).toEqual(new Set(['food.real-doubt', 'food.logo-seen', 'food.only-a-thought']));
      // The bundle is the ruleset and not an empty file: the key of every entry it carries is in it.
      for (const entry of RULESET_FOR_USERS.entries) expect(code.includes(printed(entry.key.en?.text ?? entry.id)), `${entry.id} is in the bundle`).toBe(true);
      for (const [id, text] of withheld) expect(code.includes(printed(text)), `${id} is withheld, and the bundle holds: ${text}`).toBe(false);
    },
    BUNDLE_TIMEOUT_MS,
  );
});
