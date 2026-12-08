// @ts-check
/* ---------------------------------------------------------------
   Ghost runs (chapter 1, Sanngjörn prófun): the run he has just seen is
   kept as a faint copy of the robot, and replayed beside the next one so
   the two are compared by eye – a second, snail-slow run against the
   first, a heavier robot against a lighter one on the very same path.
   Only the drawing: a run is the list of the robot's piece poses, one
   list per physics step from the moment it was told to go (the numbers
   createPoses keeps, src/sim/poses.js). Nothing here touches the
   simulation, so it is the same on every device. A run that is
   restarted before it came to rest is thrown away – the ghost stays the
   last run that was seen to its end.
   --------------------------------------------------------------- */

export const GHOST = {
  most: 3600,          // steps kept of one run (a minute)
  rest: 60,            // steps in a row the robot lies still (a second) before its run counts as over
  still: 0.1,         // …under this many units a second
};

/**
 * Ghosts of one lesson's runs. A run is { robot (saved data, to draw the ghost from), frames (poses per step), ended }.
 */
export function createGhosts() {
  let lesson = '', first = false;
  /** @type {{ robot: SavedRobot, frames: Float32Array[], steps: number, still: number, ended: boolean } | null} */
  let past = null, now = null;
  return {
    /**
     * The lesson that watches the hall now ('' none): another lesson's ghost is forgotten. first: the lesson's first run stays
     * the ghost beside every later one, instead of the run before each.
     * @param {string} id
     * @param {boolean} [keepFirst]
     */
    for(id, keepFirst = false) {
      first = keepFirst;
      if (id === lesson) return;
      lesson = id;
      past = now = null;
    },

    /** A new run begins with this robot (saved data): the run just seen, if it was seen to its end, is the ghost from now on (but in a lesson that keeps its first run, only the first). @param {SavedRobot} robot */
    next(robot) {
      if (now?.ended && !(first && past)) past = now;
      now = { robot, frames: [], steps: 0, still: 0, ended: false };
    },

    /**
     * After a physics step: note the robot's poses (poses() makes the copy – createPoses' snapshot – only when one is kept) once it has been told to go (`going`),
     * and how fast it moves (units a second): a run that lies still for GHOST.rest steps has come to its end (its steps
     * are still counted, so the ghost's own run plays on to its end).
     * @param {() => Float32Array} poses
     * @param {boolean} going
     * @param {number} speed
     */
    note(poses, going, speed) {
      if (!now || (!going && !now.steps)) return;
      now.steps++;
      if (now.ended) return;
      if (now.frames.length < GHOST.most) now.frames.push(poses());
      now.still = speed < GHOST.still ? now.still + 1 : 0;
      now.ended = now.still >= GHOST.rest && now.frames.length > GHOST.rest;
    },

    /** The ghost – the run before this one – or null: { robot, frames }. */
    get past() { return past; },

    /**
     * The two poses of the ghost to draw between now (the new run is as many steps in as it has been told to go for): the ghost's
     * steps at that time and the next – the last ones once its own run is over – or null without a ghost.
     * @returns {{ before: Float32Array, after: Float32Array } | null}
     */
    at() {
      if (!past || !now) return null;
      const last = past.frames.length - 1, t = now.steps;
      return { before: past.frames[Math.min(t, last)], after: past.frames[Math.min(t + 1, last)] };
    },
  };
}
