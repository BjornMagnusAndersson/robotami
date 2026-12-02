// @ts-check
/* ---------------------------------------------------------------
   How often the picture is drawn (battery and heat: a cool iPad never
   has to slow down). While he plays, every frame the screen offers is
   drawn. A place that has been still for a while (no touch, a still
   camera, nothing busy) is drawn calmly: 30 times a second after 2 s,
   20 times a second after 20 s ("resting"). The dust, the screens and
   the turning robot still move then, only in fewer, slightly bigger
   steps; a touch wakes it at once.
   The sun's shadow is a big picture of its own (2048 × 2048) that is
   drawn again before the scene. While he plays it is drawn every frame.
   When calm it is drawn again only when something in it moves, and
   then at most 10 times a second: the turntable and the helper arms
   move less than one shadow pixel in that time, so nobody can tell.
   Pure numbers only (main.js does the rest), so it is unit-tested.
   --------------------------------------------------------------- */

const EARLY = 0.004;              // seconds: a calm frame may come this much early, so a 60 Hz screen holds 30 (or 20) fps
// the calm steps, from the stillest: after `after` seconds still, draw `fps` times a second (`gap` seconds apart)
export const PACE = [{ after: 20, fps: 20, rest: true }, { after: 2, fps: 30, rest: false }].map(p => ({ ...p, gap: 1 / p.fps - EARLY }));
const FULL = { after: 0, fps: 0, rest: false, gap: 0 };   // not calm: every frame
export const SHADOW_GAP = 0.1;    // seconds between shadow pictures while calm and something moves slowly

/**
 * The calm step for a place that has been still for `still` seconds: { gap (seconds between frames, 0 = every
 * frame), fps (0 = full speed), rest (true when resting) }. Called every frame: it makes nothing new.
 * @param {number} still
 */
export function paceFor(still) {
  for (const step of PACE) if (still >= step.after) return step;
  return FULL;
}

/**
 * Should the sun's shadow be drawn again in this frame? lively = drawn at full speed (he plays, or something is
 * busy); stirring = something that casts a shadow moves slowly by itself (the turntable, the arms' sway); age =
 * seconds since the shadow was last drawn.
 * @param {boolean} lively
 * @param {boolean} stirring
 * @param {number} age
 * @returns {boolean}
 */
export const shadowDue = (lively, stirring, age) => lively || (stirring && age >= SHADOW_GAP);
