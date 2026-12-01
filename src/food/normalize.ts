/**
 * Turns an Open Food Facts product answer into the small record the food check reads (spec
 * sections 6.1 and 9.6). Shared with the Worker, which runs every upstream body through it,
 * and with scripts/snapshot.mjs.
 *
 * Pure. The input is `unknown` and stays untrusted: each field is read on its own, anything
 * of the wrong type is left out, and text is bounded, so a hostile or broken record costs
 * the phone a known amount of storage and nothing else.
 */

/** The `fields` parameter of the product request: exactly what `readOff` reads. */
export const OFF_FIELDS = 'code,product_name,brands,ingredients_text,ingredients_text_en,labels_tags,states_tags';

/** What the food check keeps of a product record. */
export interface FoodRecord {
  /** The product's barcode digits as the record gives them. Match it through `toGtin14`. */
  readonly code: string;
  /** Null when the record has no product name, which classifies as no record. */
  readonly name: string | null;
  readonly brands: string | null;
  /**
   * The ingredient texts, the product language first and the English text second, each
   * once. Empty when the record has none. Line breaks are kept: some records use them
   * between ingredients.
   */
  readonly ingredients: readonly string[];
  /** `labels_tags`, lower case. */
  readonly labels: readonly string[];
  /** `states_tags`, lower case. */
  readonly states: readonly string[];
}

/**
 * What an upstream body says. `unreadable` is kept apart from `missing` on purpose: only an
 * answer that says "not found" in so many words may be cached and sealed as no record. An
 * error page that parses as JSON must fail the lookup instead (section 6.1).
 */
export type OffReading =
  | { readonly kind: 'found'; readonly record: FoodRecord }
  | { readonly kind: 'missing' }
  | { readonly kind: 'unreadable' };

/** The body of `GET /api/food/<digits>` (section 9.6). */
export type FoodAnswer = { readonly found: true; readonly record: FoodRecord } | { readonly found: false };

/** Upper bounds on what one record may hold, in characters and entries. */
export const LIMITS = {
  /** No barcode symbology of v1 is longer than 14 digits. The slack is for records keyed otherwise. */
  code: 32,
  /** The name sits on one line with an ellipsis, so more than this is never seen. */
  name: 120,
  /** A long ingredient list is about 2,000 characters. */
  text: 8000,
  /** A record carries about 30 state tags. */
  tags: 200,
  tag: 80,
} as const;

const MISSING: OffReading = { kind: 'missing' };
const UNREADABLE: OffReading = { kind: 'unreadable' };

/** v2 says it with a number and a phrase, v3 with a result id. */
const V2_FOUND = 1;
const V2_MISSING = 0;
const V2_FOUND_PHRASE = 'product found';
const V2_MISSING_PHRASE = 'product not found';
const V3_FOUND_ID = 'product_found';
const V3_MISSING_ID = 'product_not_found';

const LINE_BREAKS = /\r\n?|[\u{2028}\u{2029}]/gu;
const SPACES_IN_LINE = /[^\S\n]+/g;
const SPACES_AROUND_BREAK = / ?\n[ \n]*/g;
const ANY_SPACE = /\s+/g;
/** Control characters, and the invisible marks that can reorder or hide text on a screen. */
// oxlint-disable-next-line no-control-regex -- matching control characters is the point: they are stripped.
const UNPRINTABLE = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u{200B}\u{202A}-\u{202E}\u{2060}\u{2066}-\u{2069}\u{FEFF}]/gu;

type Fields = Readonly<Record<string, unknown>>;

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Cuts by code point, so the cut never leaves half of a surrogate pair. */
function clip(text: string, max: number): string {
  return text.length <= max ? text : Array.from(text).slice(0, max).join('').trimEnd();
}

/** One line of record text, or null when there is nothing to show. */
function lineOf(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const line = value.replace(ANY_SPACE, ' ').replace(UNPRINTABLE, '').replace(ANY_SPACE, ' ').trim();
  return line === '' ? null : clip(line, max);
}

/** Record text with its line breaks kept, or null when there is nothing in it. */
function textOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value
    .replace(LINE_BREAKS, '\n')
    .replace(UNPRINTABLE, '')
    .replace(SPACES_IN_LINE, ' ')
    .replace(SPACES_AROUND_BREAK, '\n')
    .trim();
  return text === '' ? null : clip(text, LIMITS.text);
}

function tagsOf(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return [];
  const tags: string[] = [];
  for (const entry of value) {
    if (tags.length === LIMITS.tags) break;
    if (typeof entry !== 'string') continue;
    const tag = entry.trim().toLowerCase();
    // An over-long tag is dropped whole: half a tag would be a different tag.
    if (tag !== '' && tag.length <= LIMITS.tag) tags.push(tag);
  }
  return tags;
}

function isCode(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= LIMITS.code && /^[0-9]+$/.test(value);
}

function codeOf(value: unknown): string | null {
  if (isCode(value)) return value;
  // A leading zero is lost in a number, which `toGtin14` puts back.
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return String(value);
  return null;
}

function recordOf(product: Fields, envelopeCode: unknown): FoodRecord | null {
  const code = codeOf(product.code) ?? codeOf(envelopeCode);
  if (code === null) return null;
  const texts = [textOf(product.ingredients_text), textOf(product.ingredients_text_en)];
  const ingredients = texts.filter((text, index): text is string => text !== null && texts.indexOf(text) === index);
  return {
    code,
    name: lineOf(product.product_name, LIMITS.name),
    brands: lineOf(product.brands, LIMITS.name),
    ingredients,
    labels: tagsOf(product.labels_tags),
    states: tagsOf(product.states_tags),
  };
}

/**
 * Reads a product answer in the v3 or the v2 shape. Found needs the answer to say so and to
 * carry a product with a code. Missing needs it to say so and to carry no product. An answer
 * that says both, or neither, is unreadable.
 */
export function readOff(json: unknown): OffReading {
  if (!isFields(json)) return UNREADABLE;
  const resultId = isFields(json.result) ? json.result.id : undefined;
  const saysFound = json.status === V2_FOUND || json.status_verbose === V2_FOUND_PHRASE || resultId === V3_FOUND_ID;
  const saysMissing = json.status === V2_MISSING || json.status_verbose === V2_MISSING_PHRASE || resultId === V3_MISSING_ID;
  if (saysFound === saysMissing) return UNREADABLE;

  const { product } = json;
  if (saysMissing) return product === undefined || product === null ? MISSING : UNREADABLE;
  if (!isFields(product)) return UNREADABLE;
  const record = recordOf(product, json.code);
  return record === null ? UNREADABLE : { kind: 'found', record };
}

/**
 * The record of a found product, null otherwise. Null alone does not say that the product
 * is missing: a caller that caches or seals the outcome must ask `readOff`.
 */
export function normalizeOff(json: unknown): FoodRecord | null {
  const reading = readOff(json);
  return reading.kind === 'found' ? reading.record : null;
}

const isText = (value: unknown): value is string => typeof value === 'string';
const isTextOrNull = (value: unknown): boolean => value === null || isText(value);
const isTextList = (value: unknown): boolean => Array.isArray(value) && value.every(isText);

/** For a record that has left the type system: a Worker body, a snapshot entry. */
export function isFoodRecord(value: unknown): value is FoodRecord {
  return (
    isFields(value) &&
    isCode(value.code) &&
    isTextOrNull(value.name) &&
    isTextOrNull(value.brands) &&
    isTextList(value.ingredients) &&
    isTextList(value.labels) &&
    isTextList(value.states)
  );
}

export function isFoodAnswer(value: unknown): value is FoodAnswer {
  if (!isFields(value)) return false;
  return value.found === true ? isFoodRecord(value.record) : value.found === false;
}
