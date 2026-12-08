/* Capes and masks (src/parts/look.js: Skikkja, Herðaslá, Augngríma, Glímugríma, Skyggni): look parts in the tray from
   the start. A cape's cloth is only a picture (src/gfx/drape.js): it has no physics shape, the robot drives the same with
   it, it drapes over what is behind it instead of going through, and in the hall it trails behind and settles again
   (src/gfx/gadgets.js). A mask's eyes are an eye screen's eyes. Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Euler, Quaternion, Vector3 } from 'three/webgpu';
import { PARTS } from '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { CAPE, BONES } from '../../src/gfx/drape.js';
import { createGadgets } from '../../src/gfx/gadgets.js';
import { insideRobot } from '../../src/parts/wires.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot, robotBox } from '../../src/sim/robot.js';
import { starterRobot } from '../../src/parts/starter.js';
import { BUILDS } from '../builds.mjs';

const CAPES = ['cape', 'cape-short'], MASKS = ['mask-band', 'mask-hood', 'mask-visor'];

/** The starter robot wearing `part` on Heili's `socket`. */
const wearing = (part, socket) => {
  const robot = starterRobot();
  return { ...robot, parts: [...robot.parts, { n: 7, part, on: [2, socket], turn: 0 }] };
};

/** A built robot's capes (their CAPE groups). */
const capesOf = built => {
  const out = [];
  built.group.traverse(o => { if (o.name === CAPE) out.push(o); });
  return out;
};

/**
 * Where the joints of a cape's bones are (robot space, the robot as built), from the pushes it hangs by: each bone hangs
 * straight down plus its push, as the GPU bends it (src/gfx/drape.js).
 */
function jointsOf(cape) {
  cape.updateWorldMatrix(true, false);
  const place = cape.matrixWorld, down = new Vector3(0, -1, 0).transformDirection(place.clone().invert());
  const bone = cape.userData.size.length / BONES, at = new Vector3(), joints = [];
  for (const push of cape.userData.pushes) joints.push(at.addScaledVector(down.clone().add(push).normalize(), bone).clone().applyMatrix4(place));
  return joints;
}

/** Drive robot data full ahead (or round, turn 1) for `seconds` on a big floor: where its main body went and how far it turned. */
async function drive(data, forward, turn, seconds) {
  const w = await createWorld();
  w.addFloor(400, 400);
  const bot = addRobot(w, buildRobot(data, () => {}), { pos: [0, 0.05, 0] });
  for (let i = 0; i < 0.5 / STEP; i++) w.step();
  bot.drive(forward, turn);
  for (let i = 0; i < seconds / STEP; i++) w.step();
  const p = bot.main.translation(), r = bot.main.rotation(), wild = bot.isWild();
  w.dispose();
  return { x: p.x, z: p.z, yaw: new Euler().setFromQuaternion(new Quaternion(r.x, r.y, r.z, r.w), 'YXZ').y, wild };
}

test('capes and masks are light look parts with no port and no wire; a mask\'s eyes are an eye screen\'s', () => {
  for (const id of [...CAPES, ...MASKS]) {
    const def = PARTS.get(id);
    assert.ok(def.family === 'look' && def.power === 'none' && !def.port && def.mass <= 0.15, id);
  }
  for (const id of MASKS) {
    const built = buildRobot(wearing(id, 'front'), () => assert.fail('nothing reported'));
    assert.ok(built.lights.some(m => m.name === 'eyeScreen' && m.userData.gaze && m.userData.face), `${id}: eyes that look about and make faces`);
    assert.equal(built.parts.find(p => p.n === 7).spacer, null, `${id} sits on Heili's face without a spacer`);
  }
});

test('a cape\'s cloth has no physics shape: only its collar is solid, and the robot drives the same with it', async () => {
  for (const id of CAPES) {
    const def = PARTS.get(id), built = buildRobot(wearing(id, 'back'), () => {});
    const cape = capesOf(built)[0];
    cape.updateWorldMatrix(true, false);
    const collar = new Vector3().setFromMatrixPosition(cape.matrixWorld);
    // every collider of the cape part lies at its collar, none where the cloth hangs (more than half a unit below it)
    assert.ok(def.collider.every(s => (s.pos?.[2] ?? 0) - (s.size?.[2] ?? 0) / 2 > -0.5), `${id}: colliders at the collar only`);
    assert.ok(jointsOf(cape).at(-1).distanceTo(collar) > 1, `${id}: its hem hangs well away from the collar`);
  }
  const plain = starterRobot(), caped = wearing('cape', 'back');
  for (const [forward, turn, seconds] of [[1, 0, 2], [0, 1, 1]]) {
    const a = await drive(plain, forward, turn, seconds), b = await drive(caped, forward, turn, seconds);
    assert.ok(!a.wild && !b.wild);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.4 && Math.abs(a.yaw - b.yaw) < 0.08,
      `with the cape it goes where it went without (${a.z.toFixed(2)} vs ${b.z.toFixed(2)} forward, ${a.yaw.toFixed(2)} vs ${b.yaw.toFixed(2)} rad)`);
  }
});

test('a cape drapes over the battery box behind it instead of going through, and hangs clear of the floor', () => {
  for (const make of [BUILDS.wrestler, BUILDS.maskedCar, BUILDS.racer]) {
    const built = buildRobot(make(), () => assert.fail('nothing reported'));
    for (const cape of capesOf(built)) {
      for (const joint of jointsOf(cape)) {
        assert.ok(!insideRobot(built, joint, 0.02), `${built.robot.id}: a joint of its cape is inside the robot at ${joint.toArray().map(n => n.toFixed(2))}`);
        assert.ok(joint.y > robotBox(built).lo[1], `${built.robot.id}: above the floor`);
      }
    }
  }
  const wrestler = capesOf(buildRobot(BUILDS.wrestler(), () => {}))[0];
  assert.ok(wrestler.userData.pushes.some(p => p.y > 1), 'on the starter it lies out over the battery box');
});

test('in the hall a cape trails behind as the robot speeds off and swings back to hang as before when it stops', () => {
  const built = buildRobot(wearing('cape', 'back'), () => {}), gadgets = createGadgets(built, []), main = built.bodies[0].node;
  const cape = capesOf(built)[0], cloth = cape.children[0], rest = cloth.userData.drape.clone();
  /** How far the hem's bone is pushed out from where it hangs at rest (along the cloth's +Y: behind the robot). */
  const out = () => cloth.userData.drape.elements[(BONES - 1) * 4 + 1] - rest.elements[(BONES - 1) * 4 + 1];
  for (let i = 0; i < 30; i++) gadgets.update(1 / 60, null);
  assert.ok(cloth.userData.drape.equals(rest), 'standing still, it hangs as built');
  let most = 0;
  for (let i = 1; i <= 90; i++) {                            // full ahead: 12 units a second after a short start
    main.position.z += (12 / 60) * Math.min(1, i / 20);
    gadgets.update(1 / 60, null);
    most = Math.max(most, out());
  }
  assert.ok(most > 0.4 && most < 2, `it trails out behind (${most.toFixed(2)})`);
  assert.ok(cloth.userData.drape.elements[3] > 0.5, 'and flutters');
  assert.ok(cape.children.every(m => m.userData.drape.equals(cloth.userData.drape)), 'the cloth and its stripes move as one');
  for (let i = 0; i < 300; i++) gadgets.update(1 / 60, null);
  assert.ok(Math.abs(out()) < 0.02 && cloth.userData.drape.elements[3] < 0.02, 'stopped, it hangs as before after a few seconds');
  gadgets.dispose();
});
