/**
 * `hash16`: a synchronous 64 bit non-cryptographic hash, written as 16 lowercase hex digits.
 * It is not a security measure. It is synchronous so `step` stays pure and so it works on a
 * plain-HTTP dev page, where `crypto.subtle` does not exist (spec section 8, BR).
 *
 * Two 32 bit passes: plain FNV-1a over the UTF-8 bytes, and a second FNV-1a seeded with the
 * byte count and run over the bytes in reverse, so the two halves do not collide together.
 */

const FNV_PRIME = 0x01000193;
/** Published FNV-1a 32 bit offset basis. */
export const FNV_OFFSET_BASIS = 0x811c9dc5;
/** Any odd constant would do; this one only has to differ from the offset basis. */
const SECOND_PASS_SEED = 0x9e3779b9;
const HEX_PER_PASS = 8;
const HEX_RADIX = 16;

const encoder = new TextEncoder();

/** FNV-1a over bytes. `Math.imul` keeps the product in 32 bits. */
export function fnv1a32(bytes: Uint8Array, basis: number = FNV_OFFSET_BASIS): number {
  let hash = basis >>> 0;
  for (const byte of bytes) {
    hash = Math.imul(hash ^ byte, FNV_PRIME) >>> 0;
  }
  return hash;
}

const toHex = (value: number): string => value.toString(HEX_RADIX).padStart(HEX_PER_PASS, '0');

export function hash16(text: string): string {
  const bytes = encoder.encode(text);
  const first = fnv1a32(bytes);
  const second = fnv1a32(bytes.slice().reverse(), (SECOND_PASS_SEED ^ bytes.length) >>> 0);
  return toHex(first) + toHex(second);
}
