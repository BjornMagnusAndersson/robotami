// @ts-check
/* ---------------------------------------------------------------
   The ghost robot in the test hall (src/sim/ghost.js keeps the run): a
   faint, see-through copy of the robot of the run before, drawn where
   that run's robot was, a little to the side of the new run. One extra
   robot draw with one flat material – no lights, no shadow – so it costs
   next to nothing, also on the iPad's lowest picture tier.
   --------------------------------------------------------------- */
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { buildRobot, disposeRobot } from '../parts/build.js';
import { blend } from '../sim/poses.js';

let material = null;      // the one material every ghost is drawn with

/** The ghost's one look: a flat cyan, see-through, never in the way of what is behind it (made the first time it is asked for). */
const ghostLook = () => (material ??= new MeshBasicNodeMaterial({ color: 0x8ff0ff, transparent: true, opacity: 0.26, depthWrite: false }));

/**
 * The ghost's picture in `scene`: set(run) draws the robot of a run (src/sim/ghost.js past: the saved robot) – or nothing for
 * none – and place() puts its pieces between two steps of that run. report: where a drawing error goes (RA.report).
 * @param {import('three/webgpu').Object3D} scene
 * @param {(code: string, detail: string, err: unknown) => void} report
 */
export function createGhostDraw(scene, report) {
  /** @type {Built | null} */
  let built = null;
  /** @type {SavedRobot | null} */
  let of = null;                           // the saved robot it was drawn from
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
      scene.add(built.group);
      built.group.traverse(o => {
        const mesh = /** @type {import('three/webgpu').Mesh} */ (o);
        if (!mesh.isMesh) return;
        mesh.material = ghostLook();
        mesh.castShadow = mesh.receiveShadow = false;
      });
    },

    /** True while a ghost is drawn. */
    get shown() { return built !== null; },

    /**
     * Put the ghost's pieces between two steps of its run (poses as createPoses keeps them), alpha 0–1 of the way, and
     * `dx`, `dz` units over to the side.
     * @param {{ before: Float32Array, after: Float32Array }} at
     * @param {number} alpha
     * @param {number} dx
     * @param {number} dz
     */
    place({ before, after }, alpha, dx, dz) {
      if (!built) return;
      built.bodies.forEach((b, i) => blend(before, after, i, b.node, alpha, dx, dz));
    },

    /** Take the ghost away for good. */
    dispose: clear,
  };
}
