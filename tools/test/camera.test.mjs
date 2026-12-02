// The orbit camera (src/gfx/camera.js): with a panel over the bottom of the screen (a phone's drive buttons) it still
// circles the robot, so it can't sink to the floor among the toys (B-034), and the robot stands in the middle of the
// part of the screen that is left; backing away near a wall rises instead of getting stuck (B-035).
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
