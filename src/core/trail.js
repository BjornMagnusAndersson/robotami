// @ts-check
/* ---------------------------------------------------------------
   The step trail's way in for the game's own code: a screen opened or a
   lesson step reached is "a step he took" (RA.step in src/errors.js, which
   keeps the last 30 in memory and copies them into an error's log entry).
   The taps are caught in errors.js itself. Where there is no RA (the Node
   tests) a step is simply dropped. Only ids from the game's code, never
   anything he typed; never in the simulation.
   --------------------------------------------------------------- */

/**
 * Note a step on the trail (an id such as "hall" or "lesson s2-servo 3").
 * @param {string} text
 */
export function step(text) {
  globalThis.RA?.step?.(text);
}
