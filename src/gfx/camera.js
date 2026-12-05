// @ts-check
/* ---------------------------------------------------------------
   The orbit camera for a place: one finger orbits, pinch zooms, no
   panning, always looking at the robot. In the shop it stays in front
   of the robot (it can't swing round behind it into the back wall).
   It can never leave the room: if the spot he chose is behind a wall,
   the camera rises (keeping the side it looks from) until the distance
   he chose fits, and looks down over the robot from there – so backing
   away always shows more; only if even the steepest look doesn't fit
   (or the ceiling is in the way) does it slide in closer along its line
   of sight. It goes back by itself when there is room again.
   When the robot drives (the test hall), follow() gives the camera a
   new point to look at, and it glides after it, keeping its angle
   and distance.
   When a panel covers part of the screen (the paint panel, the build
   screen's tray, a phone's drive buttons), makeRoom() slides the
   picture so the robot stands in the middle of what is left: sideways
   by shifting the lens, up by tilting the camera down a little. The
   camera still circles the robot itself, so it never sinks lower than
   the place allows (B-034).
   A show can move the camera itself for a while with place() (the
   opening show glides it from a close look out to the shop's view).
   zoomTo() glides it nearer to the robot or further away, keeping the
   angle (the magnifier button: one finger is enough; the build screen:
   a grown robot must fit). He can turn the camera meanwhile; a pinch
   or place() ends the glide.
   On a phone the picture is small, so a place may let the camera back
   away further there (view.phone; onPhone() switches, B-049).
   --------------------------------------------------------------- */
import { Box3, Ray, Vector3 } from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { smooth } from '../core/ease.js';

const MARGIN = 1.2;            // keep this far (units) from walls, floor and ceiling
const FOLLOW = 4;              // how quickly the camera catches up with a moving robot (per second; higher = snappier)
const NEAR = 13;               // the magnifier's close look: this far from the robot (units)
const GLIDE = 0.5;             // seconds a glide nearer or further away takes
const UP = new Vector3(0, 1, 0);

/**
 * view: { target (Vector3), bounds: { min, max } of the room (Vector3), arc: how far it may swing left/right of
 * straight ahead (radians; Infinity = all the way round), eye: where the camera starts (optional), lowest: how far
 * down from straight above it may go (radians; 1.5 = almost level with the robot, the default), far: how far out he
 * may back away (units; 24 unless given), phone: { far, bounds } – the same on a phone, where the picture is small and
 * he wants to back away further to see the whole robot and some room (optional; each defaults to the iPad's) }.
 */
export function createOrbit(camera, element, view) {
  const controls = new OrbitControls(camera, element);
  Object.assign(controls, {
    enablePan: false, enableDamping: true, minDistance: 8, minPolarAngle: 0.5, maxPolarAngle: view.lowest ?? 1.5,
    minAzimuthAngle: -view.arc, maxAzimuthAngle: view.arc,
  });
  // The finger handlers only collect the movement; the camera moves once per frame, in update(), from where he put it.
  // (OrbitControls moves it inside its handlers too, but from the spot the room pushed it to – and a pinch applied
  // there was thrown away by the next frame: B-035.)
  const turnAndZoom = controls.update.bind(controls);   // applies the collected finger movement to the camera
  controls.update = () => false;
  controls.target.copy(view.target);
  if (view.eye) camera.position.copy(view.eye);
  const wanted = camera.position.clone();                    // where he put the camera (before the room pushed it)
  const goal = view.target.clone(), move = new Vector3();
  const inside = new Box3();                                 // where the camera may go: the room's bounds less the margin (see onPhone)
  const ray = new Ray(), exit = new Vector3(), dir = new Vector3(), flat = new Vector3();
  const highest = Math.PI / 2 - controls.minPolarAngle;      // the steepest the camera may look down (radians)
  let roomSide = 0, roomBottom = 0;                          // how much more of the screen (0–1) a panel covers on the right than on the left, and at the bottom
  let tilt = 0;                                              // how far the camera looks down below the robot for a panel at the bottom (radians)
  /** @type {{ from: number, to: number, k: number } | null} */
  let glide = null;                                          // gliding nearer or further away: between these distances, k of the way (0–1)

  /** How far the camera can go from the robot in direction d before it leaves the room. */
  function room(d) {
    ray.set(controls.target, d);
    return ray.intersectBox(inside, exit) ? exit.distanceTo(controls.target) : Infinity;
  }

  /** Move the camera from where he wants it to the nearest spot inside the room that still sees the robot. */
  function fitInRoom() {
    dir.subVectors(camera.position, controls.target);
    const distance = dir.length();
    dir.divideScalar(distance);
    if (distance <= room(dir)) return;
    // a wall in the way: rise up (keeping the side it looks from) until the distance he chose fits, at most to the
    // steepest look; then slide in if it still doesn't fit
    flat.set(dir.x, 0, dir.z).normalize();
    const rise = Math.min(highest, Math.max(Math.asin(dir.y), Math.acos(Math.min(1, room(flat) / distance))));
    dir.copy(flat).multiplyScalar(Math.cos(rise)).addScaledVector(UP, Math.sin(rise));
    camera.position.copy(controls.target).addScaledVector(dir, Math.min(distance, room(dir)));
    camera.lookAt(controls.target);
  }

  /** How far he may back away and where the camera may go: the phone's (true) or the iPad's (false) – see view.phone. */
  function onPhone(phone) {
    const { far = view.far ?? 24, bounds = view.bounds } = (phone && view.phone) || view;
    controls.maxDistance = far;
    inside.set(bounds.min.clone().addScalar(MARGIN), bounds.max.clone().subScalar(MARGIN));
  }
  onPhone(false);

  /** Glide to this distance from the robot (units, within what the place allows), keeping the angle. */
  function zoomTo(distance) {
    glide = { from: wanted.distanceTo(controls.target), to: Math.min(Math.max(distance, controls.minDistance), controls.maxDistance), k: 0 };
  }

  /** True when the camera is nearer to the robot than the middle of its range – or is gliding to such a spot. */
  const isNear = () => (glide ? glide.to : wanted.distanceTo(controls.target)) < (controls.minDistance + controls.maxDistance) / 2;

  /** One frame of a glide nearer or further away: the camera keeps its line of sight and takes the next distance. */
  function glideOn(dt) {
    glide.k = Math.min(1, glide.k + dt / GLIDE);
    dir.subVectors(camera.position, controls.target).setLength(glide.from + (glide.to - glide.from) * smooth(glide.k));
    camera.position.copy(controls.target).add(dir);
    if (glide.k === 1) glide = null;
  }

  return /** @satisfies {Sealed} */ ({
    controls,
    zoomTo,
    onPhone,
    /** True when the next tap on the magnifier backs away (the camera is near, or on its way there). */
    get near() { return isNear(); },
    /** The magnifier button: glide in to a close look at the robot, or – when near already – back out to the far view. */
    zoomFlip() { zoomTo(isNear() ? controls.maxDistance : NEAR); },
    /** Look at a new point from now on (the robot as it drives); the camera glides after it. */
    follow(point) { goal.copy(point); },
    /**
     * A panel covers this much of the screen (fractions 0–1 of its width on the right, of its height at the
     * bottom, of its width on the left): the picture glides sideways and up, so the robot is in the middle of the
     * free part. (0, 0) = no panel.
     */
    makeRoom(right, bottom, left = 0) { roomSide = right - left; roomBottom = bottom; },
    /** Put the camera at `eye` (a Vector3), as if he had turned it there himself (it still looks at the robot). */
    place(eye) { wanted.copy(eye); glide = null; },
    /** Call once per frame (dt = seconds since the last one): follow, glide, apply the finger's movement, stay inside the room. */
    update(dt) {
      camera.position.copy(wanted);
      const ease = 1 - Math.exp(-FOLLOW * dt), tan = Math.tan((camera.fov * Math.PI) / 360);
      // a panel on one side: shift the lens sideways (the camera still turns round the robot)
      const skew = (roomSide / 2) * camera.getFilmWidth() * camera.aspect * 2 * tan;
      if (Math.abs(skew - camera.filmOffset) > 1e-4) {
        camera.filmOffset += Math.abs(skew - camera.filmOffset) < 0.01 ? skew - camera.filmOffset : (skew - camera.filmOffset) * ease;
        camera.updateProjectionMatrix();
      }
      move.subVectors(goal, controls.target).multiplyScalar(ease);
      controls.target.add(move);
      camera.position.add(move);
      if (glide) glideOn(dt);
      const chosen = camera.position.distanceTo(controls.target);
      turnAndZoom();
      if (glide && Math.abs(camera.position.distanceTo(controls.target) - chosen) > 1e-3) glide = null;   // he pinched: his zoom counts
      wanted.copy(camera.position);
      fitInRoom();
      // a panel at the bottom: tilt the camera down just enough that the robot stands in the middle of the free part
      // above it (the camera keeps circling the robot itself, so its lowest angle still counts from the robot)
      tilt += (Math.atan(roomBottom * tan) - tilt) * ease;
      if (tilt) camera.rotateX(-tilt);
      // its matrices as it now stands: what projects with it before the frame is drawn (the port rings, B-061) must
      // see the camera it is drawn from – three.js's lookAt() above updates them with the turn from before it, and
      // the tilt not at all, so a camera the room pushed up put the rings far below their ports
      camera.updateMatrixWorld();
    },
  });
}
