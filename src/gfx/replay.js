// @ts-check
/* ---------------------------------------------------------------
   The best moment, again (D-149): while a bout runs, every physics
   step's body poses of both robots go into a short ring of memory
   (the last ~2 s), and the show marks the moments worth seeing again
   – his robot's: a robot it pushed out through the ropes, one it
   tipped over, a big shove. When the best one so far is over (a
   moment after it), the steps round it are copied out into the clip.
   The ring keeps a whole round, so the moment that decided it (the
   push over the edge, the fall, the judges' best moment: src/arena/
   bout.js result.at) can be taken out afterwards (take).
   After the bout the ring plays the clip once in slow motion
   (src/scenes/fight.js): placeAt(k) puts the robots' drawings where
   they were k steps into it.
   Only the drawing: it reads the poses the physics noted anyway
   (src/sim/poses.js) and writes only the drawn nodes – the bout is
   bit for bit the same with it and without it (a test checks). Two
   fixed blocks of numbers made once: nothing is made per step or per
   frame (the old iPad doesn't notice it).
   --------------------------------------------------------------- */
import { Quaternion } from 'three/webgpu';

// steps kept before and after a moment in its clip; the ring of memory holds this many steps (a whole round: its countdown,
// 30 s of fighting and the steps after it is decided)
export const REPLAY = { before: 80, after: 40, keep: 2100 };

const qa = new Quaternion(), qb = new Quaternion();

/**
 * Make a replay memory for robots of at most `most` bodies together (both robots' body counts added up).
 * Returns { start(counts), round(), note(tick, poses), mark(tick, score), cut(), take(tick), clip, placeAt(k, nodes), focus(k, robot, into) }:
 * clip = { frames (0: nothing to replay), at (the moment's step in it), score }.
 * @param {number} most
 */
export function createReplay(most) {
  const width = most * 7, ring = new Float32Array(REPLAY.keep * width), frames = REPLAY.before + REPLAY.after + 1;
  const store = new Float32Array(frames * width);
  let counts = [0, 0], stride = 0, last = -1, first = -1;    // the bout's robots' body counts, numbers per step, the last and first step noted
  /** @type {{ tick: number, score: number } | null} */
  let pending = null;                                         // the best moment so far, while its steps after it still come
  // the clip: how many steps it holds (0: none), which of them is the moment, how good it was
  const clip = { frames: 0, at: 0, score: 0 };

  /** Copy ring step `tick` into clip frame k. */
  const copy = (tick, k) => store.set(ring.subarray((tick % REPLAY.keep) * width, (tick % REPLAY.keep) * width + stride), k * stride);

  /** The pending moment's steps into the clip: from `before` steps ahead of it (or the first noted) to the last noted. */
  function cut() {
    if (!pending) return;
    const from = Math.max(pending.tick - REPLAY.before, first, last - REPLAY.keep + 1), to = Math.min(last, pending.tick + REPLAY.after);
    for (let t = from; t <= to; t++) copy(t, t - from);
    Object.assign(clip, { frames: to - from + 1, at: pending.tick - from, score: pending.score });
    pending = null;
  }

  return {
    clip,
    /**
     * A new bout: forget everything; its robots have next[0] and next[1] bodies.
     * @param {number[]} next
     */
    start(next) {
      counts = [...next];
      stride = 7 * (counts[0] + counts[1]);
      last = first = -1;
      pending = null;
      Object.assign(clip, { frames: 0, at: 0, score: 0 });
    },
    /** The next round of the same fight (a new world, the steps of its start again): the steps so far are forgotten, the best moment so far stays. */
    round() {
      last = first = -1;
      pending = null;
    },
    /**
     * Step `tick` was taken: note both robots' poses (poses = [his robot's, the other's]: the numbers the physics
     * noted, src/sim/robot.js pose), and cut the best moment's clip once its steps after it are in.
     * @param {number} tick
     * @param {Float32Array[]} poses
     */
    note(tick, poses) {
      const o = (tick % REPLAY.keep) * width;
      ring.set(poses[0].subarray(0, counts[0] * 7), o);
      ring.set(poses[1].subarray(0, counts[1] * 7), o + counts[0] * 7);
      if (first < 0) first = tick;
      last = tick;
      if (pending && tick >= pending.tick + REPLAY.after) cut();
    },
    /**
     * A moment worth seeing again happened at step `tick` (it must be noted already), this good (a ring-out more than a
     * flip, a flip more than a shove): it becomes the best if it beats the best so far.
     * @param {number} tick
     * @param {number} score
     */
    mark(tick, score) {
      if (score <= Math.max(clip.score, pending?.score ?? 0)) return;
      pending = { tick, score };
    },
    /** The bout is over: a best moment still waiting for its steps after it is cut now, with what there is. */
    cut,
    /**
     * The clip becomes the moment at step `tick` of this round, whatever was marked (the moment that decided the round):
     * its steps round it are cut out of the ring now.
     * @param {number} tick
     */
    take(tick) {
      pending = { tick, score: Infinity };
      cut();
    },
    /**
     * Draw the clip's step k (fractions are drawn in between): every body's node of both robots (nodes = [his robot's
     * nodes, the other's], in the order of built.bodies) where it was then.
     * @param {number} k
     * @param {import('three/webgpu').Object3D[][]} nodes
     */
    placeAt(k, nodes) {
      const k0 = Math.max(0, Math.min(clip.frames - 1, Math.floor(k))), k1 = Math.min(clip.frames - 1, k0 + 1), a = Math.min(1, Math.max(0, k - k0));
      let o = 0;
      for (let r = 0; r < 2; r++) {
        for (let i = 0; i < counts[r]; i++, o += 7) {
          const p0 = k0 * stride + o, p1 = k1 * stride + o, obj = nodes[r][i];
          obj.position.set(store[p0] + (store[p1] - store[p0]) * a, store[p0 + 1] + (store[p1 + 1] - store[p0 + 1]) * a, store[p0 + 2] + (store[p1 + 2] - store[p0 + 2]) * a);
          qa.fromArray(store, p0 + 3); qb.fromArray(store, p1 + 3);
          obj.quaternion.slerpQuaternions(qa, qb, a);
        }
      }
    },
    /**
     * Where robot r's main body was at the clip's step k (into `into`, a Vector3).
     * @param {number} k
     * @param {number} r
     * @param {import('three/webgpu').Vector3} into
     */
    focus(k, r, into) {
      const o = Math.max(0, Math.min(clip.frames - 1, Math.round(k))) * stride + (r ? counts[0] * 7 : 0);
      return into.set(store[o], store[o + 1], store[o + 2]);
    },
  };
}
