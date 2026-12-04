/* ---------------------------------------------------------------
   Choosing a part of a built robot with a finger: which part is under
   a point of the screen, the box round a part, and the glowing marker
   (hologram corner brackets) that shows which part is chosen.
   A built robot is the `group` from buildRobot(): every part's meshes
   sit under an object whose userData.n is the part's number.
   --------------------------------------------------------------- */
import { Box3, BoxGeometry, BufferGeometry, Matrix4, Mesh, Raycaster, Vector2 } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pulse } from '../gfx/paint.js';

const CYAN = 0x3fd8ff;                   // the HUD's cyan
const PAD = 0.14;                        // the marker stands this far off the part
const BAR = 0.07;                        // thickness of the marker's bars
const raycaster = new Raycaster(), spot = new Vector2(), toRobot = new Matrix4(), toPiece = new Matrix4(), pieceBox = new Box3();

/** The number of the part an object belongs to (its own or its nearest parent's), or null (a cable, a port marker). */
export function partOf(object) {
  for (let o = object; o; o = o.parent) if (o.userData.n) return o.userData.n;
  return null;
}

/** The number of the robot part under the point (x, y) of the screen (pixels), or null where there is none. */
export function partAt(group, camera, x, y) {
  spot.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
  raycaster.setFromCamera(spot, camera);
  const hit = raycaster.intersectObject(group, true).find(h => partOf(h.object) !== null);    // cables and port markers don't count
  return hit ? partOf(hit.object) : null;
}

/** Fit `box` (a Box3) round part n with its moving pieces, in the robot group's own space. Returns the box. */
export function partBox(group, n, box) {
  group.updateWorldMatrix(true, true);
  toRobot.copy(group.matrixWorld).invert();
  box.makeEmpty();
  group.traverse(o => {
    if (!o.isMesh || partOf(o) !== n) return;
    const shape = o.isInstancedMesh ? o : o.geometry;           // bolts: the box round all of them
    if (!shape.boundingBox) shape.computeBoundingBox();
    box.union(pieceBox.copy(shape.boundingBox).applyMatrix4(toPiece.multiplyMatrices(toRobot, o.matrixWorld)));
  });
  return box;
}

/** The bars of the corner brackets round a box: three short bars at each of its eight corners. */
function brackets(box) {
  const min = box.min.toArray().map(v => v - PAD), max = box.max.toArray().map(v => v + PAD), bars = [];
  for (let corner = 0; corner < 8; corner++) {
    const at = [0, 1, 2].map(axis => (corner >> axis & 1 ? max : min)[axis]);
    for (let axis = 0; axis < 3; axis++) {
      const length = Math.min(0.5, (max[axis] - min[axis]) / 3), size = [BAR, BAR, BAR], middle = [...at];
      size[axis] = length;
      middle[axis] += (corner >> axis & 1 ? -1 : 1) * (length - BAR) / 2;
      bars.push(new BoxGeometry(...size).translate(...middle));
    }
  }
  return bars;
}

/**
 * The marker of the chosen parts: softly pulsing corner brackets, cyan or in `colour` (they glow through the bloom
 * effect). It is one mesh that rides on the robot, so it turns with the turntable.
 */
export function createMarker(colour = CYAN) {
  const mesh = new Mesh(new BufferGeometry(), pulse(colour));
  /** The marker is never the thing a finger points at. */
  mesh.raycast = () => {};
  return {
    /** A speck in the marker's material, to make it ready on the GPU before it is first needed. */
    sample: new Mesh(new BoxGeometry(0.01, 0.01, 0.01), mesh.material),
    /** Put the marker round these parts (numbers) of a built robot; an empty list takes it away. */
    mark(group, ns) {
      mesh.geometry.dispose();
      mesh.removeFromParent();
      if (!ns.length) return;
      const bars = ns.flatMap(n => brackets(partBox(group, n, new Box3())));
      mesh.geometry = mergeGeometries(bars);
      bars.forEach(b => b.dispose());
      group.add(mesh);
    },
  };
}
