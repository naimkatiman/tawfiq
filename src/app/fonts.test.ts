/**
 * `fonts.css` declares the faces by hand, so it is held to the installed packages here: the
 * same files, the same ranges, the same weights. A package update that moves any of them
 * fails this test before a phone shows the fallback face.
 */
import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

/** Vite writes an asset smaller than this into the stylesheet as a data: address, which `font-src 'self'` refuses. */
const VITE_INLINE_LIMIT_BYTES = 4096;

interface Face {
  readonly family: string;
  readonly weight: string;
  readonly display: string;
  readonly specifier: string;
  readonly range: string;
}

const field = (rule: string, name: string): string => new RegExp(`${name}:\\s*([^;]+);`).exec(rule)?.[1]?.trim() ?? '';

function facesOf(css: string): readonly Face[] {
  return [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, rule = '']) => ({
    family: field(rule, 'font-family').replaceAll("'", ''),
    weight: field(rule, 'font-weight'),
    display: field(rule, 'font-display'),
    specifier: /url\('([^']+)'\)/.exec(rule)?.[1] ?? '',
    range: field(rule, 'unicode-range'),
  }));
}

const faces = facesOf(readFileSync(join(here, 'fonts.css'), 'utf8'));

/** `@scope/name/files/<id>-<subset>-wght-normal.woff2`, taken apart. */
function parts(specifier: string): { readonly pkg: string; readonly id: string; readonly subset: string } {
  const match = /^(@fontsource-variable\/([a-z-]+))\/files\/\2-([a-z-]+)-wght-normal\.woff2$/.exec(specifier);
  if (match === null) throw new Error(`Not a font file of an installed package: ${specifier}`);
  return { pkg: match[1] ?? '', id: match[2] ?? '', subset: match[3] ?? '' };
}

const jsonOf = (pkg: string, file: string): Record<string, unknown> => JSON.parse(readFileSync(require.resolve(`${pkg}/${file}`), 'utf8')) as Record<string, unknown>;

describe('fonts.css', () => {
  it('declares the Latin and Latin Extended files of the interface face and the Arabic file of the Naskh, and no other', () => {
    expect(faces.map((face) => [face.family, parts(face.specifier).subset])).toEqual([
      ['Plus Jakarta Sans Variable', 'latin'],
      ['Plus Jakarta Sans Variable', 'latin-ext'],
      ['Noto Naskh Arabic Variable', 'arabic'],
    ]);
  });

  it.each(faces)('matches the package for $specifier', (face) => {
    const { pkg, subset } = parts(face.specifier);
    const metadata = jsonOf(pkg, 'metadata.json') as { family: string; variable: { wght: { min: string; max: string } } };
    expect(face.family).toBe(`${metadata.family} Variable`);
    expect(face.weight).toBe(`${metadata.variable.wght.min} ${metadata.variable.wght.max}`);
    expect(face.range).toBe(jsonOf(pkg, 'unicode.json')[subset]);
    // Text shows in the fallback face while the file loads, never as nothing.
    expect(face.display).toBe('swap');
  });

  it.each(faces)('points at a file that is installed and too large to be inlined: $specifier', (face) => {
    const size = statSync(require.resolve(face.specifier)).size;
    expect(size).toBeGreaterThan(VITE_INLINE_LIMIT_BYTES);
  });

  it('is what the app loads, and the packages’ own stylesheets are not', () => {
    const main = readFileSync(join(here, '..', 'main.tsx'), 'utf8');
    expect(main).toContain("import './app/fonts.css';");
    expect(main).not.toMatch(/@fontsource-variable\/[a-z-]+\/(wght|index)\.css/);
  });
});
