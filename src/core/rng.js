// @ts-check
/* A seeded random number generator (sfc32). The same seed always gives the same numbers, so a fight or a
   simulation can be replayed exactly. The game never uses Math.random: it asks createRng instead. */

/** Turns a text seed into four 32-bit numbers (the cyrb128 hash). */
function hashString(text) {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}

/** Turns a number seed into four 32-bit numbers: its exact bits (so 0.5 and 0.25 differ too) and two fixed constants. */
function numberWords(n) {
  const bits = new Uint32Array(new Float64Array([n]).buffer);
  return [bits[0], bits[1], 0x9e3779b9, 0x243f6a88];
}

const TWO_32 = 4294967296;

/**
 * Makes a random number generator. `seed` can be a number, a text, or the array from state() (which continues
 * exactly from where that state was saved).
 */
export function createRng(seed) {
  const saved = Array.isArray(seed);
  if (!saved && typeof seed !== 'string' && !Number.isFinite(seed)) throw new Error(`createRng: bad seed ${seed}`);
  let [a, b, c, d] = saved ? seed.map(w => w >>> 0) : typeof seed === 'string' ? hashString(seed) : numberWords(seed);

  // The next raw 32-bit step of sfc32, returned as a float in [0, 1).
  function next() {
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / TWO_32;
  }

  // A fresh start mixes the state: the first 12 numbers are thrown away. A saved state is continued as it is.
  if (!saved) for (let i = 0; i < 12; i++) next();

  // A whole number from min to max, both included.
  function int(min, max) {
    return min + Math.floor(next() * (max - min + 1));
  }

  // A decimal number from min up to (not including) max.
  function range(min, max) {
    return min + next() * (max - min);
  }

  // One element of the array, picked at random.
  function pick(array) {
    return array[int(0, array.length - 1)];
  }

  // True with the chance p (0 = never, 1 = always).
  function chance(p) {
    return next() < p;
  }

  // The four internal numbers, so a run can be saved and continued later.
  function state() {
    return [a >>> 0, b >>> 0, c >>> 0, d >>> 0];
  }

  return { next, int, range, pick, chance, state };
}
