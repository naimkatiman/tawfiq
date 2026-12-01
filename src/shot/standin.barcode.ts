/**
 * The bars and the printed digits on the stand-in's pack: a UPC-A of the fixtures' product, so a
 * real decoder pointed at the stand-in reads the same digits the shot states carry.
 */

/** The 12 digits of the fixtures' GTIN-14 `00012345678905`, the last one its check digit. */
export const STANDIN_DIGITS = '012345678905';

/** UPC-A module sets of the GS1 General Specifications: A (left) and C (right). */
const SET_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const SET_R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const GUARD = '101';
const CENTRE = '01010';

/** Modules in a UPC-A, guards included. */
export const UPC_MODULES = 95;
/** Light modules a reader wants clear on each side. */
export const UPC_QUIET = 9;

/** Marks every bar of a run of modules as one that runs down past the digits. */
const long = (bits: string): string => bits.replace(/1/g, '2');

/**
 * One entry per module: 0 light, 1 a bar that stops above the digits, 2 a bar that runs down
 * past them (the guards and the bars of the first and last digit, as printed on a pack).
 */
function upcModules(code: string): Uint8Array {
  const digit = (index: number): number => Number(code.charAt(index));
  const left = [...code.slice(0, 6)].map((_, index) => SET_L[digit(index)] ?? '');
  const right = [...code.slice(6)].map((_, index) => SET_R[digit(index + 6)] ?? '');
  const first = long(left[0] ?? '');
  const last = long(right[5] ?? '');
  const row = long(GUARD) + first + left.slice(1).join('') + long(CENTRE) + right.slice(0, 5).join('') + last + long(GUARD);
  return Uint8Array.from(row, (bit) => Number(bit));
}

export const STANDIN_MODULES: Uint8Array = upcModules(STANDIN_DIGITS);

/** 5 x 7 digit glyphs, a row of five cells per string, as on the digits under a barcode. */
const GLYPHS: readonly (readonly string[])[] = [
  ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
];

/** Whether the glyph of `digit` is inked at (gx, gy), each in [0, 1) across and down the glyph box. */
export function glyphInk(digit: number, gx: number, gy: number): boolean {
  if (gx < 0 || gx >= 1 || gy < 0 || gy >= 1) return false;
  const row = GLYPHS[digit]?.[Math.floor(gy * 7)] ?? '';
  return row.charAt(Math.floor(gx * 5)) === '1';
}
