/**
 * `classifyFood`: one lookup in, one fact out (spec section 6.1). The fact is all that
 * `decide` ever sees of a product, and it never rules: it only picks which question the
 * person is asked about the pack in their hand (law L2).
 *
 * Pure. First match wins, in the order of the spec:
 *   1. the lookup failed                                   lookup_failed
 *   2. not found, or no product name                       no_record (norecord)
 *   3. an ingredient holds a pork term                     prohibited_listed(item)
 *   4. the ingredient list is not marked completed         no_record (incomplete)
 *   5. a halal label is recorded                           mark_recorded
 *   6. gelatine with no source word beside it              unstated_source(item)
 *   7. otherwise                                           nothing_flagged
 */
import type { FoodFact, FoodObservation } from '../contract';
import type { FoodRecord } from './normalize';
import { GELATINE_TERMS, HALAL_LABEL, INGREDIENTS_COMPLETED, PORK_TERMS, SOURCE_WORDS } from './terms';

/**
 * What `lookup` hands over. `cached` is a product this phone has classified before: the
 * facts cache keeps the fact and the name, not the record, so the fact comes back as it is.
 */
export type LookupResult =
  | { readonly status: 'found'; readonly record: FoodRecord }
  | { readonly status: 'cached'; readonly fact: FoodFact; readonly name: string | null }
  | { readonly status: 'missing' }
  | { readonly status: 'failed' };

/**
 * The longest item that is given whole. The item is read inside a question on a phone, and
 * an entry longer than this is a list with no separators, not one ingredient.
 */
export const ITEM_MAX_CHARS = 60;

const FAILED: FoodObservation = { check: 'food', kind: 'lookup_failed' };
const NO_RECORD: FoodObservation = { check: 'food', kind: 'no_record', reason: 'norecord' };
const INCOMPLETE: FoodObservation = { check: 'food', kind: 'no_record', reason: 'incomplete' };
const MARKED: FoodObservation = { check: 'food', kind: 'mark_recorded' };
const NOTHING_FLAGGED: FoodObservation = { check: 'food', kind: 'nothing_flagged' };

/** What ends one ingredient. A comma between two digits is a decimal comma and does not. */
const SEPARATORS: ReadonlySet<string> = new Set([',', ';', '\n', '•']);
const DECIMAL_COMMA = ',';
const DIGIT = /[0-9]/;
const CLOSER_OF: ReadonlyMap<string, string> = new Map([
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
]);
const CLOSERS: ReadonlySet<string> = new Set(CLOSER_OF.values());
/** Open Food Facts wraps allergens in underscores. No pack prints them. */
const ALLERGEN_MARKS = /_/g;
const WHITE_SPACE = /\s+/g;
const LIST_END = /[\s.]+$/;
/** A word is a run of letters, so "pork-gelatine", "_pork_" and "gelatin(babi)" all hold the word. */
const WORD = /\p{L}+/gu;
/** A label under the halal label is read by its name, since the taxonomy file is not used (D12). */
const TAG_NAME = /^[a-z]{2,3}:(.+)$/;
const HALAL_CHILD_PREFIX = 'halal-';

type Term = readonly string[];
const termsOf = (list: readonly string[]): readonly Term[] => list.map((term) => term.split(' '));
const PORK = termsOf(PORK_TERMS);
const GELATINE = termsOf(GELATINE_TERMS);
const SOURCES = termsOf(SOURCE_WORDS);

interface Ingredient {
  /** The entry on one line: allergen marks out, white space collapsed, the closing full stop gone. */
  readonly line: string;
  /** Its words, folded for matching. */
  readonly words: readonly string[];
}

/** Where a term sits in an ingredient's words. */
interface Match {
  readonly at: number;
  readonly span: number;
}

/** Cuts a text at every separator, as the spec defines an ingredient: one entry of the list. */
function entriesOf(text: string): readonly string[] {
  const entries: string[] = [];
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text.charAt(index);
    if (!SEPARATORS.has(char)) continue;
    if (char === DECIMAL_COMMA && DIGIT.test(text.charAt(index - 1)) && DIGIT.test(text.charAt(index + 1))) continue;
    entries.push(text.slice(start, index));
    start = index + 1;
  }
  entries.push(text.slice(start));
  return entries;
}

/** Compatibility folding first, so full-width letters match, then lower case. */
function wordsOf(text: string): readonly string[] {
  return text.normalize('NFKC').toLowerCase().match(WORD) ?? [];
}

function ingredientsOf(text: string): readonly Ingredient[] {
  return entriesOf(text)
    .map((entry) => entry.replace(ALLERGEN_MARKS, ' ').replace(WHITE_SPACE, ' ').replace(LIST_END, '').trim())
    .filter((line) => line !== '')
    .map((line): Ingredient => ({ line, words: wordsOf(line) }));
}

/** Whole words only: "lard" is not in "mallard", "babi" is not in "babirusa". */
function find(words: readonly string[], terms: readonly Term[]): Match | null {
  for (let at = 0; at < words.length; at += 1) {
    const term = terms.find((candidate) => candidate.every((word, offset) => words[at + offset] === word));
    if (term !== undefined) return { at, span: term.length };
  }
  return null;
}

/**
 * A comma inside brackets cuts "Flavourings (pork gelatine, citric acid)" into an entry
 * with an open bracket and one with a stray closing bracket. The first is closed and the
 * second loses the stray, so the item reads as an ingredient and not as a fragment.
 */
function balance(text: string): string {
  const open: string[] = [];
  let kept = '';
  for (const char of text) {
    const closer = CLOSER_OF.get(char);
    if (closer !== undefined) {
      open.push(closer);
    } else if (CLOSERS.has(char)) {
      if (open.length === 0) continue;
      open.pop();
    }
    kept += char;
  }
  return kept + open.reverse().join('');
}

/**
 * The part of an overlong line around the matched term: the chunk that holds the term, then
 * one neighbouring chunk at a time, after it and before it in turn, while there is room.
 * A chunk is what stands between two spaces, so the words of the chunks are the words of
 * the line, in order.
 */
function around(line: string, match: Match): string {
  const chunks = line.split(' ');
  const chunkOfWord = chunks.flatMap((chunk, index) => wordsOf(chunk).map(() => index));
  let first = chunkOfWord[match.at] ?? 0;
  let last = chunkOfWord[match.at + match.span - 1] ?? first;
  let length = chunks.slice(first, last + 1).join(' ').length;

  const fits = (chunk: string | undefined): chunk is string => chunk !== undefined && length + 1 + chunk.length <= ITEM_MAX_CHARS;
  for (let grew = true; grew; ) {
    grew = false;
    const after = chunks[last + 1];
    if (fits(after)) {
      last += 1;
      length += 1 + after.length;
      grew = true;
    }
    const before = chunks[first - 1];
    if (fits(before)) {
      first -= 1;
      length += 1 + before.length;
      grew = true;
    }
  }
  // Last resort for one unbroken run longer than the limit. Cut by code point.
  return Array.from(chunks.slice(first, last + 1).join(' ')).slice(0, ITEM_MAX_CHARS).join('');
}

/** The ingredient as the record prints it. Only an overlong one is narrowed to the term. */
function itemOf(ingredient: Ingredient, match: Match): string {
  const text = ingredient.line.length <= ITEM_MAX_CHARS ? ingredient.line : around(ingredient.line, match);
  return balance(text).trim();
}

function isHalalLabel(tag: string): boolean {
  if (tag === HALAL_LABEL) return true;
  const name = TAG_NAME.exec(tag)?.[1];
  return name !== undefined && name.startsWith(HALAL_CHILD_PREFIX);
}

/** Every text is searched: a pork term in either language is a listing the person can check. */
function listedPork(texts: readonly (readonly Ingredient[])[]): string | null {
  for (const ingredient of texts.flat()) {
    const match = find(ingredient.words, PORK);
    if (match !== null) return itemOf(ingredient, match);
  }
  return null;
}

/**
 * The first gelatine ingredient with no source word beside it. The texts are the same list
 * in two languages, so the first text that names gelatine at all decides: when the pack
 * language states the source, a translation that dropped it does not raise a doubt.
 */
function unsourcedGelatine(texts: readonly (readonly Ingredient[])[]): string | null {
  for (const ingredients of texts) {
    let named = false;
    for (const ingredient of ingredients) {
      const match = find(ingredient.words, GELATINE);
      if (match === null) continue;
      named = true;
      if (find(ingredient.words, SOURCES) === null) return itemOf(ingredient, match);
    }
    if (named) return null;
  }
  return null;
}

function classifyRecord(record: FoodRecord): FoodObservation {
  if (record.name === null) return NO_RECORD;

  const texts = record.ingredients.map(ingredientsOf);
  const pork = listedPork(texts);
  if (pork !== null) return { check: 'food', kind: 'prohibited_listed', item: pork };

  // A record that says completed and carries no ingredient is the same empty list.
  const listed = texts.some((ingredients) => ingredients.length > 0);
  if (!record.states.includes(INGREDIENTS_COMPLETED) || !listed) return INCOMPLETE;

  if (record.labels.some(isHalalLabel)) return MARKED;

  const gelatine = unsourcedGelatine(texts);
  if (gelatine !== null) return { check: 'food', kind: 'unstated_source', item: gelatine };

  return NOTHING_FLAGGED;
}

export function classifyFood(lookup: LookupResult): FoodObservation {
  switch (lookup.status) {
    case 'failed':
      return FAILED;
    case 'missing':
      return NO_RECORD;
    case 'cached':
      return lookup.fact;
    case 'found':
      return classifyRecord(lookup.record);
  }
}

/** The product name for the subject line of a question, null when the lookup gave none. */
export function productName(lookup: LookupResult): string | null {
  switch (lookup.status) {
    case 'found':
      return lookup.record.name;
    case 'cached':
      return lookup.name;
    case 'missing':
    case 'failed':
      return null;
  }
}
