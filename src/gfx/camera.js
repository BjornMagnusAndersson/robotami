/* ---------------------------------------------------------------
   The orbit camera for a place: one finger orbits, pinch zooms, no
   panning, always looking at the robot. It stays in front of the robot
   (it can't swing round behind it into the back wall), and it can never
   leave the room: if a move would put it through a wall, the floor or
   the ceiling, it slides in closer along its line of sight instead –
   like the camera in most 3D games.
   --------------------------------------------------------------- */
import { Box3, Ray, Vector3 } from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const MARGIN = 1.2;            // keep this far (units) from walls, floor and ceiling

/**
 * view: { target (Vector3), bounds: { min, max } of the room (Vector3), arc: how far it may swing left/right of
 * straight ahead (radians) }.
 */
export function createOrbit(camera, element, view) {
  const controls = new OrbitControls(camera, element);
  Object.assign(controls, {
    enablePan: false, enableDamping: true, minDistance: 8, maxDistance: 24, minPolarAngle: 0.5, maxPolarAngle: 1.5,
    minAzimuthAngle: -view.arc, maxAzimuthAngle: view.arc,
  });
  controls.target.copy(view.target);
  const inside = new Box3(view.bounds.min.clone().addScalar(MARGIN), view.bounds.max.clone().subScalar(MARGIN));
  const ray = new Ray(), exit = new Vector3(), dir = new Vector3();

  return {
    controls,
    /** Call once per frame: apply the finger's movement, then keep the camera inside the room. */
    update() {
      controls.update();
      dir.subVectors(camera.position, controls.target);
      const distance = dir.length();
      ray.set(controls.target, dir.normalize());
      if (ray.intersectBox(inside, exit)) {
        const room = exit.distanceTo(controls.target);
        if (distance > room) camera.position.copy(controls.target).addScaledVector(dir, room);
      }
    },
  };
}
