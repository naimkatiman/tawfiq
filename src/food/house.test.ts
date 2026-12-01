/**
 * House rules for every file this leaf owns, checked on the text of the files: the rules a
 * type checker cannot see (spec laws L8 and L17, and the build rules of the leaf).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const MAX_LINES = 400;
const EM_DASH = String.fromCodePoint(0x2014);

const inFolder = (folder: string): string[] => readdirSync(join(ROOT, folder)).map((file) => `${folder}/${file}`);

const SOURCES = inFolder('src/food').filter((file) => file.endsWith('.ts'));
const OWNED = [...SOURCES, ...inFolder('data/off-snapshot'), 'scripts/snapshot.mjs'];
const SHIPPED = SOURCES.filter((file) => !file.endsWith('.test.ts'));

const text = (file: string): string => readFileSync(join(ROOT, file), 'utf8');

describe('the files of the food leaf', () => {
  it('are the six modules of the spec, each with a test beside it', () => {
    expect(SHIPPED.map((file) => file.replace('src/food/', '')).sort()).toEqual([
      'barcode.ts',
      'classify.ts',
      'detector.ts',
      'lookup.ts',
      'normalize.ts',
      'terms.ts',
    ]);
    for (const file of SHIPPED) {
      expect(SOURCES, file).toContain(file.replace(/\.ts$/, '.test.ts'));
    }
  });

  it('hold no em dash, in any string or comment', () => {
    for (const file of OWNED) {
      expect(text(file).includes(EM_DASH), file).toBe(false);
    }
  });

  it('stay under 400 lines each', () => {
    for (const file of OWNED) {
      expect(text(file).split('\n').length, file).toBeLessThan(MAX_LINES);
    }
  });

  it('write nothing to the console from shipped code', () => {
    for (const file of SHIPPED) {
      expect(text(file), file).not.toMatch(/\bconsole\./);
    }
  });

  it('import nothing from the ruleset: a sensing module never sees a verdict string (L8)', () => {
    for (const file of SOURCES) {
      expect(text(file), file).not.toMatch(/from ['"][^'"]*ruleset/);
      expect(text(file), file).not.toMatch(/import\(['"][^'"]*ruleset/);
    }
  });

  it('import only the contract from the rest of the app, and no package but the ponyfill (so never drei)', () => {
    const allowedPackages = new Set(['barcode-detector/ponyfill']);
    for (const file of SHIPPED) {
      const specifiers = [...text(file).matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)].map((match) => match[1] ?? '');
      for (const specifier of specifiers) {
        const local = specifier.startsWith('./') || specifier === '../contract' || specifier === '../../data/off-snapshot/products.json';
        expect(local || allowedPackages.has(specifier), `${file} imports ${specifier}`).toBe(true);
      }
    }
  });
});
