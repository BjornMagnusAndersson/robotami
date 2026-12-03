// @ts-check
/* ---------------------------------------------------------------
   How often the picture is drawn (battery and heat: a cool iPad never
   has to slow down). While he plays, every frame the screen offers is
   drawn – or, at a quality tier with a pace of its own ('floor', for
   the oldest iPads: gfx/quality.js), that many frames a second. A place that has been still for a while (no touch, a still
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

const EARLY = 0.004;              // seconds: a frame may come this much early, so a 60 Hz screen holds 30 (or 20) fps
/** A step of the pace: after `after` seconds still, draw `fps` times a second (`gap` seconds apart; 0 = every frame). */
const step = (after, fps, calm, rest) => ({ after, fps, calm, rest, gap: fps ? 1 / fps - EARLY : 0 });
// the calm steps, from the stillest
export const PACE = [step(20, 20, true, true), step(2, 30, true, false)];
/** @type {Map<number, ReturnType<typeof step>>} */
const lively = new Map();         // not calm: every frame (0), or a tier's own pace – one step per pace, made the first time
export const SHADOW_GAP = 0.1;    // seconds between shadow pictures while calm and something moves slowly

/**
 * The step for a place that has been still for `still` seconds, at a quality tier drawn `fps` times a second while
 * he plays (0 = every frame): { gap (seconds between frames, 0 = every frame), fps (0 = full
 * speed), calm (true when still: these frames don't tell how fast the iPad is), rest (true when resting) }. Called
 * every frame: it makes nothing new.
 * @param {number} still
 * @param {number} [fps]
 */
export function paceFor(still, fps = 0) {
  for (const calm of PACE) if (still >= calm.after) return calm;
  if (!lively.has(fps)) lively.set(fps, step(0, fps, false, false));
  return /** @type {ReturnType<typeof step>} */ (lively.get(fps));
}

/**
 * Should the sun's shadow be drawn again in this frame? lively = not calm (he plays, or something is
 * busy); stirring = something that casts a shadow moves slowly by itself (the turntable, the arms' sway); age =
 * seconds since the shadow was last drawn.
 * @param {boolean} lively
 * @param {boolean} stirring
 * @param {number} age
 * @returns {boolean}
 */
export const shadowDue = (lively, stirring, age) => lively || (stirring && age >= SHADOW_GAP);
