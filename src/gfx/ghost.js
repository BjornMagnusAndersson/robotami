// @ts-check
/* ---------------------------------------------------------------
   The ghost robot in the test hall (src/sim/ghost.js keeps the run): a
   see-through hologram of the robot of the run before – glowing edges,
   faint glass faces, lines of light climbing it (holo.js ghostly, the
   bay's hologram made for a bright floor) – drawn where that run's
   robot was, beside the new run: a gap of floor clear of the robot
   whatever the two robots' sizes. The same robot draws with one
   material instead of its paints, each mesh twice (its depth, then its
   light: only the outer shell shows) – no lights, no shadow – so it
   costs next to nothing, also on the iPad's lowest picture tier.
   --------------------------------------------------------------- */
import { Box3, Matrix4, MeshBasicNodeMaterial } from 'three/webgpu';
import { buildRobot, disposeRobot } from '../parts/build.js';
import { blend } from '../sim/poses.js';
import { ghostly } from './holo.js';

const GAP = 1.6;           // units of floor between the robot and its ghost (most of a square)
const TAG = 10;            // units over the ghost's body origin (the floor under it) where its tag hangs: clear over the tallest robot of Hannes's

let shellMaterial = null;  // the ghost's depth-only material (made the first time it is asked for)

/** A material that draws nothing but depth: the ghost's shell, so its light shows only on its nearest surfaces. */
const depthOnly = () => (shellMaterial ??= new MeshBasicNodeMaterial({ colorWrite: false, transparent: true, depthWrite: true }));

/**
 * How far a built robot reaches to its left (+x) and its right (−x), in units from its middle as it was built:
 * { left, right }. Measured on its parts' own shapes with every body put back where it was built, so it is the same
 * wherever the robot has driven to and however it lies.
 * @param {Built} built
 */
export function sideways(built) {
  const box = new Box3(), shape = new Box3(), back = new Matrix4(), m = new Matrix4();
  for (const b of built.bodies) {
    b.node.updateWorldMatrix(true, true);
    back.copy(b.frame).multiply(m.copy(b.node.matrixWorld).invert());     // from where the body is now to where it was built
    b.node.traverse(o => {
      const mesh = /** @type {import('three/webgpu').Mesh} */ (o);
      if (!mesh.isMesh || /** @type {any} */ (mesh).isSkinnedMesh) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      box.union(shape.copy(mesh.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(back, mesh.matrixWorld)));
    });
  }
  return { left: box.max.x, right: box.min.x };
}

/**
 * The ghost's picture in `scene`: set(run) draws the robot of a run (src/sim/ghost.js past: the saved robot) – or nothing for
 * none – and place() puts its pieces between two steps of that run, beside the robot of the new one. report: where a
 * drawing error goes (RA.report). beside: the robot of the new run (built), that the ghost stands clear of.
 * @param {import('three/webgpu').Object3D} scene
 * @param {Parameters<typeof buildRobot>[1]} report
 * @param {Built} beside
 */
export function createGhostDraw(scene, report, beside) {
  /** @type {Built | null} */
  let built = null;
  /** @type {SavedRobot | null} */
  let of = null;                           // the saved robot it was drawn from
  let side = 0;                            // units the ghost stands to the left of its run: clear of the new robot by GAP
  /** Take the drawn ghost away. */
  function clear() {
    if (built) disposeRobot(built.group);
    built = of = null;
  }
  return {
    /** Draw the robot of this run as the ghost (the same one stays drawn), or none (null). @param {{ robot: SavedRobot } | null} run */
    set(run) {
      if (run?.robot === of) return;
      clear();
      if (!run) return;
      of = run.robot;
      built = buildRobot(run.robot, report);
      side = sideways(beside).left - sideways(built).right + GAP;
      scene.add(built.group);
      const drawn = [];
      built.group.traverse(o => { if (/** @type {any} */ (o).isMesh && o.visible) drawn.push(o); });
      for (const mesh of drawn) {
        // each drawn mesh twice: first only its depth, then its light where it is nearest – only the robot's outer
        // shell shows, not every part inside it through the glass (both after everything else see-through in the hall)
        const shell = mesh.clone();
        shell.material = depthOnly();
        shell.renderOrder = 1;
        mesh.parent.add(shell);
        mesh.material = ghostly();
        mesh.renderOrder = 2;
      }
      built.group.traverse(o => { o.castShadow = o.receiveShadow = false; });
    },

    /** True while a ghost is drawn. */
    get shown() { return built !== null; },

    /**
     * Put the ghost's pieces between two steps of its run (poses as createPoses keeps them), alpha 0–1 of the way, beside
     * it: to the left of a robot facing `yaw` (the way the runs start).
     * @param {{ before: Float32Array, after: Float32Array }} at
     * @param {number} alpha
     * @param {number} yaw
     */
    place({ before, after }, alpha, yaw) {
      if (!built) return;
      const dx = side * Math.cos(yaw), dz = -side * Math.sin(yaw);
      built.bodies.forEach((b, i) => blend(before, after, i, b.node, alpha, dx, dz));
    },

    /** The spot over the ghost where its tag hangs, written into out (a Vector3) – or null without a ghost. @param {import('three/webgpu').Vector3} out */
    over(out) {
      if (!built) return null;
      const { position } = built.bodies[0].node;
      return out.set(position.x, position.y + TAG, position.z);
    },

    /** Take the ghost away for good. */
    dispose: clear,
  };
}
