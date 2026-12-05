// The orbit camera (src/gfx/camera.js): with a panel over the bottom of the screen (a phone's drive buttons) it still
// circles the robot, so it can't sink to the floor among the toys (B-034), and the robot stands in the middle of the
// part of the screen that is left; backing away near a wall rises instead of getting stuck (B-035); the magnifier
// button's glide nearer and further away keeps the angle, and a show that places the camera ends it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { createOrbit } from '../../src/gfx/camera.js';

/** A stand-in for the page's canvas: OrbitControls only listens to it (no fingers in a test). */
function fakeCanvas() {
  const quiet = { addEventListener() {}, removeEventListener() {} };
  return { ...quiet, style: {}, clientWidth: 412, clientHeight: 830, ownerDocument: quiet, getRootNode() { return quiet; } };
}

/** An upright phone's camera in a hall-like room, the robot's middle at `robot`, the camera dragged as low as it goes. */
function phoneHall(robot) {
  const camera = new PerspectiveCamera(50, 412 / 830, 0.1, 200);
  const view = {
    target: robot.clone(), eye: robot.clone().add(new Vector3(0, 0.2, 18)), arc: Infinity, lowest: 1.3,
    bounds: { min: new Vector3(-30, 0, -30), max: new Vector3(30, 14, 30) },
  };
  const orbit = createOrbit(camera, fakeCanvas(), view);
  orbit.makeRoom(0, 0.45);                       // the drive buttons cover the bottom 45 %
  for (let i = 0; i < 240; i++) orbit.update(1 / 60);
  camera.updateMatrixWorld();
  return camera;
}

test('a phone in the hall: the camera stays above the robot, looking down over the toys', () => {
  const robot = new Vector3(2, 3.4, -4);
  const camera = phoneHall(robot);
  const lowest = robot.y + camera.position.distanceTo(robot) * Math.cos(1.3) - 0.05;
  assert.ok(camera.position.y >= lowest, `camera at ${camera.position.y.toFixed(2)}, not below ${lowest.toFixed(2)}`);
  assert.ok(camera.position.y > 5, `high enough to look over a 3-unit pin (${camera.position.y.toFixed(2)})`);
});

test('a phone in the hall: the robot stands in the middle of the free part of the screen, above the buttons', () => {
  const robot = new Vector3(2, 3.4, -4);
  const onScreen = robot.clone().project(phoneHall(robot));
  // the free part is the top 55 % of the screen: its middle is at 0.45 in screen units (-1 bottom … 1 top)
  assert.ok(Math.abs(onScreen.y - 0.45) < 0.03, `robot at screen height ${onScreen.y.toFixed(3)}`);
  assert.ok(Math.abs(onScreen.x) < 0.01, `and in the middle across (${onScreen.x.toFixed(3)})`);
});

test('backing away near a wall: the camera rises and keeps the distance he chose (it doesn\'t just stay put)', () => {
  const camera = new PerspectiveCamera(50, 412 / 830, 0.1, 200);
  const robot = new Vector3(0, 3, 10);                     // the hall's start pad: 17 units from the wall behind the camera
  const view = {
    target: robot.clone(), eye: robot.clone().add(new Vector3(6, 8, 15)), arc: Infinity, lowest: 1.3, far: 30,
    bounds: { min: new Vector3(-28, 0, -28), max: new Vector3(28, 30, 28) },
  };
  const orbit = createOrbit(camera, fakeCanvas(), view);
  const settle = () => { for (let i = 0; i < 60; i++) orbit.update(1 / 60); return camera.position.distanceTo(robot); };
  const start = settle(), high = camera.position.y;
  orbit.place(camera.position.clone().sub(robot).setLength(28).add(robot));    // he backs away to 28 units
  const backed = settle();
  assert.ok(Math.abs(start - Math.hypot(6, 8, 15)) < 0.01, `starts where the place puts it (${start.toFixed(2)})`);
  assert.ok(Math.abs(backed - 28) < 0.01, `backed away to 28 (${backed.toFixed(2)})`);
  assert.ok(camera.position.y > high + 3 && camera.position.z <= 28 - 1.2 + 1e-6, `by rising over the wall (y ${high.toFixed(1)} → ${camera.position.y.toFixed(1)}, z ${camera.position.z.toFixed(1)})`);
});

/** A camera in a shop-like room (he may back away to 28 units), 20 units from the robot, and a way to run frames. */
function shopCamera() {
  const camera = new PerspectiveCamera(38, 1180 / 820, 0.1, 200);
  const robot = new Vector3(0, 4, 0);
  const view = {
    target: robot.clone(), eye: robot.clone().add(new Vector3(6, 5, 18.4)), arc: 1.65, far: 28,
    bounds: { min: new Vector3(-40, 0, -40), max: new Vector3(40, 40, 40) },
  };
  const orbit = createOrbit(camera, fakeCanvas(), view);
  /** Run `seconds` of frames; returns how far the camera is from the robot then. */
  const run = seconds => { for (let i = 0; i < seconds * 60; i++) orbit.update(1 / 60); return camera.position.distanceTo(robot); };
  /** The direction from the robot to the camera. */
  const side = () => camera.position.clone().sub(robot).normalize();
  return { camera, robot, orbit, run, side };
}

test('the magnifier: a tap glides in to a close look, the next one back out to the far view, on the same line of sight', () => {
  const { orbit, run, side } = shopCamera();
  const start = run(0.5), from = side();
  assert.ok(Math.abs(start - Math.hypot(6, 5, 18.4)) < 0.01 && !orbit.near, `starts far (${start.toFixed(2)} units)`);
  orbit.zoomFlip();
  assert.ok(orbit.near, 'the button turns to "further away" at once (the camera is on its way in)');
  const halfway = run(0.25), close = run(0.5);
  assert.ok(halfway < start - 1 && halfway > close + 1, `it glides (${start.toFixed(1)} → ${halfway.toFixed(1)} → ${close.toFixed(1)})`);
  assert.ok(Math.abs(close - 13) < 0.01 && orbit.near, `a close look (${close.toFixed(2)} units)`);
  assert.ok(side().distanceTo(from) < 1e-4, 'from the same side');
  orbit.zoomFlip();
  assert.ok(!orbit.near, 'the button turns back');
  const far = run(1);
  assert.ok(Math.abs(far - 28) < 0.01 && side().distanceTo(from) < 1e-4, `back out to the far view (${far.toFixed(2)} units), same side`);
});

test('zoomTo glides to a distance the place allows; the near/far state follows where he put the camera', () => {
  const { robot, orbit, run, side } = shopCamera();
  run(0.5);
  orbit.zoomTo(100);
  assert.ok(Math.abs(run(1) - 28) < 0.01, 'no further than the place allows');
  orbit.zoomTo(1);
  assert.ok(Math.abs(run(1) - 8) < 0.01, 'no nearer than 8 units');
  orbit.place(side().multiplyScalar(17).add(robot));       // as after a pinch: just nearer than the middle (18)
  run(0.1);
  assert.ok(orbit.near, 'near at 17 units');
  orbit.place(side().multiplyScalar(19).add(robot));
  run(0.1);
  assert.ok(!orbit.near, 'far at 19 units');
});

test('a show that places the camera ends a glide', () => {
  const { robot, orbit, run, side } = shopCamera();
  run(0.5);
  orbit.zoomFlip();
  run(0.1);
  orbit.place(side().multiplyScalar(22).add(robot));
  assert.ok(Math.abs(run(1) - 22) < 0.01, 'the camera stays where the show put it');
});

test('on a phone the hall lets him back away further, out over the walkway; on an iPad the limits stay (B-049)', () => {
  const camera = new PerspectiveCamera(50, 412 / 830, 0.1, 200);
  const robot = new Vector3(0, 3, 10);                     // the hall's start pad, as in src/scenes/hall.js
  const view = {
    target: robot.clone(), eye: robot.clone().add(new Vector3(6, 8, 15)), arc: Infinity, lowest: 1.3, far: 37,
    bounds: { min: new Vector3(-28, 0, -28), max: new Vector3(28, 30, 28) },
    phone: { far: 44, bounds: { min: new Vector3(-37, 0, -37), max: new Vector3(37, 30, 37) } },
  };
  const orbit = createOrbit(camera, fakeCanvas(), view);
  /** He backs away as far as he can (the magnifier's far view); returns how far the camera is from the robot then. */
  const farthest = () => { orbit.zoomTo(100); for (let i = 0; i < 90; i++) orbit.update(1 / 60); return camera.position.distanceTo(robot); };
  const iPad = farthest();
  orbit.onPhone(true);
  const phone = farthest();
  assert.ok(iPad < 33, `on an iPad the low walls' box stops it (${iPad.toFixed(1)} units)`);
  assert.ok(phone > iPad + 3 && phone <= 44 + 1e-6, `on a phone it goes further (${iPad.toFixed(1)} → ${phone.toFixed(1)} units)`);
  assert.ok(camera.position.z > 28 - 1.2, `out over the walkway (z ${camera.position.z.toFixed(1)})`);
  orbit.onPhone(false);
  assert.ok(orbit.controls.maxDistance === 37, 'back on an iPad\'s limit');
});

test('after a frame the camera\'s matrices are where it is drawn from, also when the room pushed it or a panel tilts it (B-061)', () => {
  // the port rings (src/ui/wires.js) are placed during the frame, before it is drawn: they project with the camera's
  // matrices as the frame left them, and must land where the drawn picture puts the port
  const { camera, robot, orbit, run, side } = shopCamera();
  const port = robot.clone().add(new Vector3(1.5, -2.5, 1));
  /** Where the port is on the screen with the camera's matrices as they stand, and as the drawing makes them (px, 412 × 830). */
  const both = () => {
    const now = port.clone().project(camera);
    camera.updateMatrixWorld();
    const drawn = port.clone().project(camera);
    return [now, drawn].map(p => [(p.x + 1) / 2 * 412, (1 - p.y) / 2 * 830]);
  };
  /** How far apart the two are (px). */
  const off = () => { const [[x, y], [dx, dy]] = both(); return Math.hypot(x - dx, y - dy); };
  run(0.5);
  orbit.place(side().multiplyScalar(60).add(robot));       // backed away beyond the room's ceiling: the room pushes it
  orbit.controls.maxDistance = 60;
  run(1);
  const pushed = off();
  assert.ok(pushed < 0.5, `the room pushed it: ${pushed.toFixed(1)} px apart`);
  orbit.makeRoom(0, 0.4);                                  // a panel at the bottom: the camera tilts down
  run(1);
  const tilted = off();
  assert.ok(tilted < 0.5, `a panel tilts it: ${tilted.toFixed(1)} px apart`);
});
