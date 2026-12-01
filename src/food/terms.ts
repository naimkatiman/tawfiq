/**
 * The word lists of the food check (spec section 6.1). Hand-written, MIT. Nothing here is
 * taken from the Open Food Facts taxonomy file, whose license nobody has verified (D12).
 *
 * Every word is lower case and is matched as a whole word. No scholar has reviewed the
 * lists: they go to the scholar as question SQ8. A word is added here only when the spec
 * adds it.
 */

/**
 * Each has one meaning. Ham and bacon are left out on purpose: "chicken ham", "turkey ham"
 * and "beef bacon" hold those words and no pork. "pork ham" and "bacon (pork)" still match
 * through the word pork. No alcohol term is listed: no source for one was opened by anyone.
 */
export const PORK_TERMS = ['pork', 'porcine', 'swine', 'lard', 'babi', 'lemak babi', 'khinzir'] as const;

/** The spellings of gelatine a record may use. Its source is what the record may leave out. */
export const GELATINE_TERMS = ['gelatine', 'gelatin', 'gelatina'] as const;

/**
 * A gelatine ingredient that also holds one of these has stated its source. The pork terms
 * count: "pork gelatine" names a source, and the pork rule has already claimed it.
 */
export const SOURCE_WORDS = ['bovine', 'beef', 'fish', 'halal', 'lembu', 'ikan', ...PORK_TERMS] as const;

/** The `labels_tags` value that records a halal mark. */
export const HALAL_LABEL = 'en:halal';

/** The `states_tags` value without which an ingredient list proves nothing (T B.3). */
export const INGREDIENTS_COMPLETED = 'en:ingredients-completed';
