// @ts-check
/* ---------------------------------------------------------------
   The renderer's background work, one job at a time, in the order
   asked: making materials ready (renderer.compileAsync) and building
   a place (its environment capture draws the scene into a picture of
   its own and frees it again).

   Why they must not overlap (B-026): a compile works in small steps
   between frames and keeps a note of the depth picture it draws
   against. three.js shares that note with every picture of the same
   kind (same format, a depth buffer, the same camera type – the size
   does not count), and the environment capture's picture is one of
   them. Freed in the middle of a compile, it left the note pointing at
   a freed depth picture, and the compile's next step failed ("Failed
   to read the 'depthStencil' property … 'format' … is undefined").
   The smoke test checks that three.js still needs this, and that it
   is enough.
   --------------------------------------------------------------- */

/** @type {Promise<any>} */
let line = Promise.resolve();

/**
 * Run job() after every job asked for before it has finished (a failed one doesn't stop the line). Returns a promise of its result.
 * @template T
 * @param {() => T | Promise<T>} job
 * @returns {Promise<T>}
 */
export const inTurn = job => (line = line.catch(() => {}).then(job));
