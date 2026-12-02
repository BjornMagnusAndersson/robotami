// @ts-check
/* ---------------------------------------------------------------
   The game loop timing. The simulation (physics, programs) steps at a
   fixed rate (60 steps per second) no matter how fast the screen draws
   (30, 60 or 120 frames per second). Every step is numbered from 0, so
   the same fight with the same seed plays out the same on every device,
   and a bug can be replayed step by step. Time only comes in through
   advance(); this file never reads the clock.
   Drawing happens once per frame and uses alpha (0 to 1, how far we are
   between the last two steps) to draw smoothly between them.
   --------------------------------------------------------------- */

/** A tiny tolerance so that 60 frames of 1/60 second really make 60 steps, despite rounding. */
const EPS = 1e-9;

/**
 * Make a fixed-step loop.
 * step(tick) runs one simulation step. hz is steps per second. maxSteps caps the
 * steps one frame may run, so a long hitch never causes a burst of catch-up work.
 */
export function createLoop({ step, hz = 60, maxSteps = 5 }) {
  const dt = 1 / hz;          // length of one step, in seconds
  let tick = 0;               // steps done so far
  let acc = 0;                // time waiting to be turned into steps, in seconds

  return {
    /** How many steps have run so far. */
    get tick() { return tick; },

    /** The length of one step, in seconds. */
    get dt() { return dt; },

    /**
     * Call once per drawn frame with the real seconds since the last frame.
     * Runs the whole steps that fit, and returns alpha: the leftover share of
     * a step (0 up to but not including 1), for drawing between steps.
     */
    advance(seconds) {
      acc += Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
      let n = 0;
      while (acc + EPS >= dt && n < maxSteps) {
        acc -= dt;
        step(tick);
        tick++;
        n++;
      }
      // Still too much time piled up after the cap: drop it, so the game does not catch up later.
      if (acc + EPS >= dt) acc = 0;
      return Math.max(0, acc) / dt;
    },

    /** Start again from step 0 with no time waiting. */
    reset() {
      tick = 0;
      acc = 0;
    },
  };
}
