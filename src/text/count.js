// @ts-check
/* ---------------------------------------------------------------
   Counting in Icelandic. A number takes the singular when it ends in
   1, except 11: "1 reitur", "21 reitur", "101 reitur" – but "11
   reitir", "2 reitir", "5 reitir". A line in src/text/is.js that
   counts something is a [one, many] pair: the line for a number that
   takes the singular, and the line for one that takes the plural.
   --------------------------------------------------------------- */

/** True when the number n takes the singular in Icelandic (1, 21, 31, 101 …), false when it takes the plural. */
export const isOne = n => n % 10 === 1 && n % 100 !== 11;

/**
 * The half of a [one, many] pair of lines that fits the number n (its {n} not filled in yet).
 * @param {readonly string[]} pair
 * @param {number} n
 */
export const byCount = (pair, n) => pair[isOne(n) ? 0 : 1];
