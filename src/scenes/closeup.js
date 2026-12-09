// @ts-check
/* ---------------------------------------------------------------
   The close-up on a robot that plays to the crowd (lucha libre,
   src/arena/brain.js: after it tips the other robot over or knocks
   something off it, it turns to the fans and swaggers). The brain
   plays it for a moment while the robots still touch, so in the
   picture it was a flash nobody saw. Now the picture makes it a
   moment: the camera cuts in close on the show-off robot from the
   crowd's side (inside the ropes), the bubble says "Sjáið mig!", the
   crowd roars – about a second and a half – and the camera goes back
   to the fight. The bout never waits: this is only a picture, so a
   fight plays the same with or without it
   (tools/test/closeup.test.mjs).
   Rules: once per robot per round; never while something else holds
   the camera (the swig, the replay, the corner break, the entrance,
   a clinch); and it ends at once if the round is decided or a robot
   comes near the edge – nothing that matters is hidden.
   This file is the pure part (when it may start, how long it lasts,
   where the camera stands); the scene (src/scenes/fight.js) moves the
   camera.
   --------------------------------------------------------------- */
import { HALF } from '../arena/ring.js';

// the close-up: it holds `hold` seconds and ends at once when a robot is nearer the edge than `edge` units; the camera
// stands `far` units from the robot (or `size` times its height, if more: a tall robot needs room), pushing in by `push`
// of that while it holds, `high` of the robot's height up and looking `look` of the way to the other robot, never nearer
// than `wall` units to the ropes
export const CLOSEUP = { hold: 1.6, edge: 1.5, far: 6.5, size: 2.6, push: 0.15, high: 0.5, look: 0.2, wall: 1.8 };
// the camera's sides to try, as turns from straight out towards the fans (radians): the robot faces the fans, so the
// first is its face on; the ring's ropes may leave no room there. A side within BLOCKED radians of the line to the other
// robot is no good: that robot would stand in front of the show-off.
const TURNS = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, Math.PI];
const BLOCKED = 0.9;

/**
 * Whether a round is in a moment where nothing may be hidden: it is decided, or a robot is near the edge.
 * @param {{ edge: number }[]} sights each robot's distance from the edge (src/arena/bout.js sights)
 * @param {unknown} result the bout's result (null while it goes on)
 */
export function endangered(sights, result) {
  return !!result || sights.some(s => s.edge < CLOSEUP.edge);
}

/**
 * Where the camera stands for a robot at (x, z) of height `tall`, the other robot being at (ox, oz): the angle (radians
 * from +z towards +x) it looks from – out towards the fans, or the nearest side that leaves room inside the ropes and
 * has the other robot out of the way – and how far away it wants to be.
 * @param {number} x
 * @param {number} z
 * @param {number} tall
 * @param {number} ox
 * @param {number} oz
 */
export function closeupSide(x, z, tall, ox, oz) {
  const want = Math.max(CLOSEUP.far, CLOSEUP.size * tall), out = Math.atan2(x, z), k = HALF - CLOSEUP.wall, to = Math.atan2(ox - x, oz - z);
  let best = { angle: out, room: -1 };
  for (const turn of TURNS) {
    const angle = out + turn;
    if (Math.abs(Math.atan2(Math.sin(angle - to), Math.cos(angle - to))) < BLOCKED) continue;
    const cx = Math.max(-k, Math.min(k, x + Math.sin(angle) * want)), cz = Math.max(-k, Math.min(k, z + Math.cos(angle) * want));
    const room = Math.hypot(cx - x, cz - z);
    if (room >= want * 0.7) return { angle, want };
    if (room > best.room) best = { angle, room };
  }
  return { angle: best.angle, want };
}

/**
 * The close-ups of one fight: which robot has had its one this round, which one is playing, how long. Returns { start(i,
 * may), update(dt, may), stop(), reset(), playing, who, t }.
 */
export function createCloseup() {
  const used = [false, false];
  let who = -1, t = 0;
  return {
    /** Robot i plays to the crowd now: the close-up starts if `may` (nothing else holds the camera, nothing near the edge) and it has not had its one this round. */
    start(i, may) {
      if (!may || who >= 0 || used[i]) return false;
      used[i] = true;
      who = i;
      t = 0;
      return true;
    },
    /** Another frame (dt seconds); `may` false (the round is decided, a robot near the edge) ends it at once. Returns whether it is still playing. */
    update(dt, may) {
      if (who < 0) return false;
      t += dt;
      if (!may || t >= CLOSEUP.hold) who = -1;
      return who >= 0;
    },
    /** The close-up ends now (a new round, leaving the ring). */
    stop() { who = -1; },
    /** A new round: both robots may have their close-up again. */
    reset() { used.fill(false); who = -1; },
    /** True while a close-up plays. */
    get playing() { return who >= 0; },
    /** The robot it is on (−1: none). */
    get who() { return who; },
    /** Seconds into it. */
    get t() { return t; },
  };
}
