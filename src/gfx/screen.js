// @ts-check
/* ---------------------------------------------------------------
   Where a point in the 3D world is on the screen (for a speech
   bubble that follows a robot, a label that follows a toy).
   --------------------------------------------------------------- */
import { Vector3 } from 'three/webgpu';

const projected = new Vector3();

/**
 * The screen point (CSS pixels) of world point p as camera sees it, written into out ({ x, y }); null when it is behind the camera.
 * @param {import('three/webgpu').Camera} camera
 * @param {Vector3} p
 * @param {{ x: number, y: number }} out
 */
export function screenPoint(camera, p, out) {
  projected.copy(p).project(camera);
  if (projected.z > 1) return null;
  out.x = (projected.x + 1) / 2 * innerWidth;
  out.y = (1 - projected.y) / 2 * innerHeight;
  return out;
}
