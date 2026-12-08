/* The look parts (src/parts/look.js: Ljós, Flauta, Loftnet, Fáni, Augnaskjár): they are in the tray from the start,
   their lights are the robot's own, and what they do in the test hall – wobble, honk, look about – is only a picture
   (src/gfx/gadgets.js). Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARTS } from '../../src/parts/index.js';
import { buildRobot, pieceOf } from '../../src/parts/build.js';
import { isLocked } from '../../src/rewards/gifts.js';
import { trayOf } from '../../src/workshop/place.js';
import { poweredParts, hasBattery } from '../../src/sim/power.js';
import { createRobotLights, DIM } from '../../src/gfx/eyeglow.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createGadgets } from '../../src/gfx/gadgets.js';
import { SOUNDS } from '../../src/core/sound.js';
import { FEEL } from '../../src/core/feel.js';
import { BUILDS } from '../builds.mjs';

const LOOKS = ['light', 'horn', 'antenna', 'flag', 'eye-screen'];
const COSTUMES = ['cape', 'cape-short', 'mask-band', 'mask-hood', 'mask-visor'];   // capes and masks (tools/test/capes.test.mjs)

/** The ready 4-wheeler with a brain and a battery, and every look part on a corner or the front – all wired. */
function showCar() {
  const car = BUILDS.car4(), spots = ['top-front-left', 'top-front-right', 'top-back-left', 'top-back-right', 'front'];
  LOOKS.forEach((part, i) => car.parts.push({ n: 10 + i, part, on: [1, spots[i]], turn: 0 }));
  for (const p of car.parts) if (PARTS.get(p.part).port && PARTS.get(p.part).power !== 'source' && p.n >= 10) car.wires.push({ from: 3, to: p.n });
  return car;
}

test('the five look parts, the capes and the masks are in the Skraut tab from the start (no gift needed), light and for show', () => {
  const tray = trayOf(PARTS.all().filter(d => !isLocked([], 'part', d.id))).find(g => g.tab === 'look');
  assert.deepEqual(tray.parts.map(d => d.id), [...LOOKS, ...COSTUMES]);
  for (const id of LOOKS) {
    const def = PARTS.get(id);
    assert.ok(def.family === 'look' && def.mass <= 0.2 && !def.sockets.length && !Object.keys(def.links).length, id);
  }
  assert.deepEqual(LOOKS.filter(id => PARTS.get(id).power !== 'none'), ['light', 'eye-screen'], 'the lamp and the eye screen use power');
});

test('the lamp, the antenna\'s tip and the eye screen are the robot\'s own lights; the flag\'s cloth stays a mesh of its own', () => {
  const data = showCar(), built = buildRobot(data, () => assert.fail('nothing reported'));
  assert.equal(built.robot.parts.length, data.parts.length);
  const names = built.lights.map(m => m.name);
  for (const name of ['lamp', 'antennaTip', 'eyeScreen']) assert.ok(names.includes(name), name);
  const cloth = built.group.getObjectByName('cloth');
  assert.ok(cloth.children.length === 2 && cloth.children.every(m => m.visible && !built.lights.includes(m)), 'the cloth and its band: drawn by themselves');
  const plain = buildRobot({ parts: [{ n: 1, part: 'chassis-plate' }, { n: 2, part: 'flag', on: [1, 'top'], turn: 0, paint: { main: 'onyx', metal: 'gold', stripe: null } }] }, () => {});
  assert.equal(plain.group.getObjectByName('cloth').children.length, 1, 'without stripes: no band');
  // the lamp and the eyes shine by their own part's power: dark with none, dimmer when it sags; the antenna's tip needs
  // no wire (it dims only with the robot's power as a whole)
  const lights = createRobotLights(built), lamp = built.lights.find(m => m.name === 'lamp'), eyes = built.lights.find(m => m.name === 'eyeScreen'), tip = built.lights.find(m => m.name === 'antennaTip' && m.parent.userData.n === 12);
  const lit = [lamp, eyes, tip].map(m => m.material.emissiveIntensity), wired = [...poweredParts(data)];
  lights.power(new Map());
  assert.ok(lamp.material.emissiveIntensity < lit[0] / 10 && eyes.material.emissiveIntensity < lit[1] / 10 && tip.material.emissiveIntensity === lit[2]);
  lights.power(new Map(wired.map(n => [n, 0.5])));
  assert.ok(Math.abs(lamp.material.emissiveIntensity - lit[0] / 2) < 1e-9 && Math.abs(eyes.material.emissiveIntensity - lit[1] / 2) < 1e-9, 'sagging: half as bright');
  lights.dim(0.5);
  assert.ok(Math.abs(tip.material.emissiveIntensity - lit[2] / 2) < 1e-9);
  lights.power(new Map(wired.map(n => [n, 1])));
  lights.dim(1);
  assert.deepEqual([lamp, eyes, tip].map(m => m.material.emissiveIntensity), lit);
  assert.ok(lights.set('ruby') && lamp.material.emissive.getHex() === eyes.material.emissive.getHex(), 'a program\'s lights block recolours them');
  lights.out();
  assert.ok(lamp.material.emissiveIntensity < lit[0] / 10 && eyes.material.emissiveIntensity < lit[1] / 10 && Math.abs(tip.material.emissiveIntensity - lit[2] * DIM.out) < 1e-9,
    'no battery at all (the pad in the workshop): every light almost dark, the antenna tip too');
  lights.dispose();
});

test("no battery: the starter's eyes, core ring and antenna tip go almost dark on the pad (D-104: a hint he sees without reading)", () => {
  const starter = starterRobot(), bare = { ...starter, parts: starter.parts.filter(p => p.part !== 'power-aa'), wires: [] };
  assert.ok(hasBattery(starter) && !hasBattery(bare));
  const built = buildRobot(bare, () => {}), lights = createRobotLights(built);
  const lit = built.lights.map(m => m.material.emissiveIntensity);
  assert.deepEqual(built.lights.map(m => m.name || m.parent.name), ['coreRing', 'eyes', 'eyes', 'antennaTip'], "the brain's lights");
  lights.out();
  assert.ok(built.lights.every((m, i) => Math.abs(m.material.emissiveIntensity - lit[i] * DIM.out) < 1e-9), 'all dim');
  lights.dispose();
});

test('in the hall the antenna wobbles when the robot is pushed and swings back to rest; the horn jumps on a honk; the eyes look into a turn', () => {
  const built = buildRobot(showCar(), () => {}), gadgets = createGadgets(built, []), main = built.bodies[0].node;
  const part = id => built.parts.find(p => p.def.id === id);
  const whip = pieceOf(built, part('antenna')), horn = pieceOf(built, part('horn')), rest = whip.quaternion.clone();
  const eyes = built.lights.find(m => m.name === 'eyeScreen');
  assert.equal(gadgets.horns, 1);
  for (let i = 0; i < 30; i++) gadgets.update(1 / 60, null);
  assert.ok(whip.quaternion.angleTo(rest) < 1e-6 && eyes.userData.gaze.length() < 1e-6, 'standing still, nothing moves');
  // the robot speeds off forwards and turns left for half a second
  let most = 0;
  for (let i = 1; i <= 30; i++) {
    main.position.z += 0.2 * Math.min(1, i / 10);
    main.rotation.y += 0.03;
    gadgets.update(1 / 60, null);
    most = Math.max(most, whip.quaternion.angleTo(rest));
  }
  assert.ok(most > 0.05 && most <= 0.75, `the antenna leaned ${most.toFixed(2)} rad`);
  assert.ok(eyes.userData.gaze.x > 0.5, 'the eyes look into the left turn');
  for (let i = 0; i < 240; i++) gadgets.update(1 / 60, null);
  assert.ok(whip.quaternion.angleTo(rest) < 0.01 && Math.abs(eyes.userData.gaze.x) < 0.01, 'at rest again after a few seconds');
  gadgets.honk();
  gadgets.update(0.1, null);
  assert.ok(horn.scale.z > 1.05 && horn.scale.y < 1, 'the horn lunges and squashes');
  for (let i = 0; i < 30; i++) gadgets.update(1 / 60, null);
  assert.deepEqual(horn.scale.toArray(), [1, 1, 1], 'and is itself again');
  gadgets.dispose();
});

test('the honk is a sound of its own, and it is felt', () => {
  assert.ok(SOUNDS.honk.len > 0.2 && SOUNDS.honk.len < 0.6);
  assert.equal(FEEL.honk.sound, 'honk');
});
