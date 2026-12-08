// @ts-check
/* ---------------------------------------------------------------
   Smooth drawing between physics steps. Physics moves bodies in fixed
   steps (60 a second); the screen may draw at 30, 60 or 120 frames a
   second. So after every step we note each body's pose, and when
   drawing we place each mesh between its last two poses (alpha from
   src/core/loop.js says how far between). Robots and crates use it.
   Numbers only: nothing is made while the game runs.
   --------------------------------------------------------------- */
import { Quaternion } from 'three/webgpu';

const qa = new Quaternion(), qb = new Quaternion();

/**
 * Put a three.js object at body i's pose between two noted poses (numbers: 7 for each body, as createPoses keeps them),
 * alpha 0–1 of the way from `before` to `after` – and `dx`, `dz` units over (a ghost drawn beside the run it copies).
 * @param {ArrayLike<number> & { [i: number]: number }} before
 * @param {ArrayLike<number> & { [i: number]: number }} after
 * @param {number} i
 * @param {import('three/webgpu').Object3D} obj
 * @param {number} alpha
 * @param {number} [dx]
 * @param {number} [dz]
 */
export function blend(before, after, i, obj, alpha, dx = 0, dz = 0) {
  const o = i * 7;
  obj.position.set(before[o] + (after[o] - before[o]) * alpha + dx, before[o + 1] + (after[o + 1] - before[o + 1]) * alpha,
    before[o + 2] + (after[o + 2] - before[o + 2]) * alpha + dz);
  qa.fromArray(/** @type {any} */ (before), o + 3); qb.fromArray(/** @type {any} */ (after), o + 3);
  obj.quaternion.slerpQuaternions(qa, qb, alpha);
}

/** Pose memory for `count` bodies (7 numbers each: position x, y, z and rotation x, y, z, w). */
export function createPoses(count) {
  const before = new Float32Array(count * 7), after = new Float32Array(count * 7);
  return {
    /** Start noting a new step: the poses noted last time become the "before" ones. */
    next() { before.set(after); },

    /** Note body i's pose (a Rapier body) as it is now. */
    note(i, body) {
      const p = body.translation(), r = body.rotation(), o = i * 7;
      after[o] = p.x; after[o + 1] = p.y; after[o + 2] = p.z;
      after[o + 3] = r.x; after[o + 4] = r.y; after[o + 5] = r.z; after[o + 6] = r.w;
    },

    /** The poses noted last (7 numbers a body, in order): read only – a replay copies them (src/gfx/replay.js). */
    get now() { return after; },

    /** Forget the movement between the two poses (after a jump, like a reset: nothing to draw in between). */
    settle() { before.set(after); },

    /** Put a three.js object at body i's pose between the last two steps (alpha 0–1). */
    place(i, obj, alpha) { blend(before, after, i, obj, alpha); },

    /** A copy of every body's pose after the last step (what a ghost run keeps, src/sim/ghost.js). */
    snapshot() { return after.slice(); },
  };
}
