/* Unit tests for the five gift parts in headless physics (the example robots are in tools/builds.mjs):
   - Kraftservó (src/parts/mover.js): on a crane (tools/test/robots.mjs) a crate about 7 units out is too heavy for a Servó – it falls
     behind while the car stands upright, so Hannes points at a stronger servo (tooWeak) – and the Kraftservó lifts it
     high with the car on its wheels; on a battery box (⚡1) it is weak and slow, on the Hleðslupakki (⚡2) it is not;
   - Tröllahjól (src/parts/mover.js): the monster car drives straight and turns, and climbs over a step that stops
     the starter robot;
   - Loftþota (src/sim/boost.js): a boost is a short burst of speed – the tank empties and fills up again only when
     the button is let go; no power, no push; the push fades at the air's speed; the same presses, the same drive;
   - Ljósaborði (src/gfx/eyeglow.js): its lamps are the robot's own lights, dark without power;
   - Sápukúlublásari and the booster's air (src/gfx/gadgets.js): puffs are let go while they blow, and only then;
   - Kolkrabbaarmur (src/parts/tool.js, the bend joint in src/sim/robot.js): a real spring – it bends more under a
     load – and swung hard it stays in one piece and settles (lifting a pin: tools/test/grab.test.mjs);
   - Kassafætur (src/parts/mover.js): beside two Hjól the robot stands level, drives and turns; the weight view counts
     them as feet; on feet alone a robot stands still;
   - Axlagaddar and Hnoðplata (src/parts/look.js): for show; a part goes on the plate's socket;
   - the special robot of the 24th (src/parts/ready.js): it drives, its cables are tidy, it stands, and both its
     tentacles swing down to the floor and back up. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { PARTS } from '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { createBoosters, BOOST } from '../../src/sim/boost.js';
import { createPower, poweredParts } from '../../src/sim/power.js';
import { createLimbs, strain, tooWeak, STRAIN } from '../../src/sim/limbs.js';
import { createGrab } from '../../src/sim/grab.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { createRobotLights } from '../../src/gfx/eyeglow.js';
import { createGadgets } from '../../src/gfx/gadgets.js';
import { GEMS, GLOWS } from '../../src/gfx/paint.js';
import { driveFindings, wireFindings, cableFindings, tidyFindings } from '../validate.mjs';
import { balanceOf } from '../../src/workshop/balance.js';
import { BUILDS } from '../builds.mjs';
import { ROBOTS } from './robots.mjs';

/** How upright a robot stands: 1 = upright, 0 = on its side. */
const upright = bot => { const r = bot.main.rotation(); return 1 - 2 * (r.x * r.x + r.z * r.z); };

/**
 * Put a robot down in front of a step `height` high (a long box across its way, 3 units deep, 6.5 units ahead), drive
 * it forward for 4 s and say how far it got (z) and how upright it stayed.
 */
async function climb(data, height) {
  const w = await createWorld();
  w.addStatics([{ size: [400, 1, 400], pos: [0, -0.5, 0] }, { size: [12, height, 3], pos: [0, height / 2, 8] }]);
  const bot = addRobot(w, buildRobot(data, () => {}), { pos: [0, 0.05, 0] });
  for (let i = 0; i < 0.5 / STEP; i++) w.step();
  bot.drive(1, 0);
  let least = 1;
  for (let i = 0; i < 4 / STEP; i++) { w.step(); least = Math.min(least, upright(bot)); }
  const out = { z: bot.main.translation().z, least, wild: bot.isWild() };
  w.dispose();
  return out;
}

/**
 * The crane (tools/test/robots.mjs) with `servo` on `source` lifts a hall crate as he does it, with the power model on
 * and the grab help holding what the gripper closes on (as in the hall): the gripper open, the arm down a little at a
 * time until the grip is at a crate's middle, the arm back up, the crate put there, the arm down round it, the gripper
 * closed, then the arm-up button held for 3 s. Returns the most steps the servo strained in a row, whether it was
 * itself too weak when it began to strain, how far the crate rose, how upright the car stayed, the step the arm was
 * all the way up (Infinity: never) and the servo's power state.
 */
async function craneLift(servo, source) {
  const data = ROBOTS.crane(servo, source), w = await createWorld();
  w.addFloor(400, 400);
  const built = buildRobot(data, () => assert.fail('nothing reported'));
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] }), limbs = createLimbs(bot, built, STEP), power = createPower(built.robot);
  const [shoulder] = limbs.joints.arm;
  /** The middle of the gripper's jaws. */
  const grip = () => {
    const at = new Vector3();
    let n = 0;
    for (const { key } of limbs.joints.claw) {
      const body = bot.body(key);
      for (let i = 0; i < body.numColliders(); i++, n++) at.add(new Vector3().copy(body.collider(i).translation()));
    }
    return at.multiplyScalar(1 / n);
  };
  let grab = null;
  bot.power(power.gains);
  /** Run `seconds` of play, calling each(i) before step i: the power model, the physics, the grab help. */
  const run = (seconds, each) => {
    for (let i = 0; i < seconds / STEP; i++) {
      each?.(i);
      if (power.step(bot.work)) bot.power(power.gains);
      w.step();
      grab?.step();
      bot.remember();
    }
  };
  run(1, () => limbs.reach('claw', Infinity));
  let place = 0;
  while (grip().y > 1 && place < shoulder.span) {
    place += 0.02;
    run(0.35, () => { limbs.reach('arm', place, shoulder.key); limbs.reach('claw', Infinity); });
  }
  const { x, z } = grip(), toy = { ...LAYOUT.toys.find(t => t.kind === 'crate'), pos: [x, 1, z + 0.1] }, crate = w.addLoose(toy);
  grab = createGrab(w, bot, built, limbs, [{ toy, body: crate }]);
  run(3, () => { limbs.reach('arm', place, shoulder.key); limbs.reach('claw', Infinity); });
  run(1.2, () => limbs.reach('claw', 0));
  /** How upright the car stands (1 = upright, 0 = on its side). */
  const upright = () => { const r = bot.main.rotation(); return 1 - 2 * (r.x * r.x + r.z * r.z); };
  let count = 0, most = 0, weak = false, least = 1, upAt = Infinity, state = '';
  run(3, i => {
    limbs.reach('claw', 0);
    if (limbs.reach('arm', 0, shoulder.key)) upAt = Math.min(upAt, i);
    const now = { lifting: true, behind: limbs.behind(shoulder.key), up: upright() };
    count = strain(count, now);
    if (count === STRAIN.ticks) weak = tooWeak(now);
    most = Math.max(most, count);
    least = Math.min(least, now.up);
    if (bot.work(shoulder.n)) state = power.users.find(u => u.n === shoulder.n).state;
  });
  const out = { most, weak, rose: crate.translation().y - 1, least, upAt, state, wild: bot.isWild() };
  w.dispose();
  return out;
}

test('Kraftservó: a crate too heavy for a Servó that far out (it falls behind, the car upright) – the Kraftservó lifts it', async () => {
  const plain = await craneLift('servo-disk', 'power-pack'), strong = await craneLift('servo-strong', 'power-pack');
  const weak = await craneLift('servo-strong', 'power-aa');
  console.log(`  a Servó strained ${plain.most} steps (too weak: ${plain.weak}), the crate rose ${plain.rose.toFixed(1)}; the Kraftservó `
    + `on the pack strained ${strong.most}, the crate rose ${strong.rose.toFixed(1)}, the car stood ${strong.least.toFixed(2)}, up after `
    + `${strong.upAt} steps; on the battery box it was ${weak.state}, up after ${weak.upAt} steps`);
  assert.ok(plain.most >= STRAIN.ticks && plain.weak, 'the Servó strains because it is too weak: Hannes may point at a stronger servo');
  assert.ok(plain.rose < 1 && plain.least > STRAIN.up, `the crate stays down and the car stands (${plain.rose.toFixed(2)})`);
  assert.ok(strong.most < STRAIN.ticks && strong.state === 'ok', 'on the Hleðslupakki the Kraftservó never strains');
  assert.ok(strong.rose > 6 && strong.least > 0.9 && !strong.wild, `it lifts the crate high (${strong.rose.toFixed(1)}), the car on its wheels`);
  assert.equal(weak.state, 'weak', 'on the battery box (⚡1) it is weak – Hannes says it needs a stronger battery');
  assert.ok(weak.upAt > 1.6 * strong.upAt, `and slow: it takes about twice as long to get up (${weak.upAt} against ${strong.upAt} steps)`);
});

test('the monster car: drives straight and turns both ways on its four driven wheels, wired sensibly', async () => {
  // (it leans a little: the monster wheels reach lower than the car's own, so it doesn't rest level on its origin)
  assert.deepEqual((await driveFindings(BUILDS.monsterCar())).filter(f => !f.startsWith('rests at')), []);
  assert.deepEqual(wireFindings(BUILDS.monsterCar(), PARTS.get), []);
  assert.equal(buildRobot(BUILDS.monsterCar(), () => assert.fail('nothing reported')).robot.parts.length, 5);
});

test('monster wheels climb over a step half a unit high that stops the starter robot and the home-made car', async () => {
  const [starter, plate, monster] = [await climb(starterRobot(), 0.5), await climb(BUILDS.plateCar(), 0.5), await climb(BUILDS.monsterCar(), 0.5)];
  console.log(`  after 4 s: the starter is at ${starter.z.toFixed(1)}, the plate car at ${plate.z.toFixed(1)}, the monster car at ${monster.z.toFixed(1)} (the step is from 6.5 to 9.5)`);
  assert.ok(starter.z < 6.5 && plate.z < 6.5, 'plain wheels stop at the step');
  assert.ok(monster.z > 20, `the monster car is over it and away (${monster.z.toFixed(1)})`);
  assert.ok(monster.least > 0.8 && !monster.wild, `and stays on its wheels (${monster.least.toFixed(2)})`);
});

/**
 * The booster car on a big floor with its boosters: settled, driven at `forward` for a second, then `steps` physics
 * steps with the boost button held as held(i) says (gains = how well each part works on its power: a Map of part
 * number → gain as the power model gives it, null for all fully). Returns how far it
 * went in those steps, its fastest forward speed, how upright it stayed, the tank's level after each step, and where
 * every body ended up (as text, to compare two drives).
 */
async function boosted(data, { forward = 1, steps = 120, held = i => i < 60, gains = null } = {}) {
  const w = await createWorld();
  w.addFloor(400, 400);
  const built = buildRobot(data, () => {});
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] }), boosters = createBoosters(bot, built, STEP);
  bot.power(gains);
  for (let i = 0; i < 0.5 / STEP; i++) w.step();
  bot.drive(forward, 0);
  for (let i = 0; i < 1 / STEP; i++) w.step();
  const from = bot.main.translation().z, levels = [];
  let fastest = 0, least = 1, blew = 0;
  for (let i = 0; i < steps; i++) {
    if (boosters.step(held(i))) blew++;
    w.step();
    levels.push(boosters.level);
    fastest = Math.max(fastest, bot.main.linvel().z);
    least = Math.min(least, upright(bot));
  }
  const end = built.bodies.map(b => Object.values(bot.body(b.key).translation()).join()).join(';');
  const out = { went: bot.main.translation().z - from, fastest, least, levels, blew, end, speed: bot.main.linvel().z, wild: bot.isWild() };
  w.dispose();
  return out;
}

test('the booster car drives like the home-made car it is, wired sensibly', async () => {
  assert.deepEqual(await driveFindings(BUILDS.boosterCar()), []);
  assert.deepEqual(wireFindings(BUILDS.boosterCar(), PARTS.get), []);
});

test('a boost is a short burst of speed: well past top speed and much further, on its wheels, and back to driving speed after', async () => {
  const plain = await boosted(BUILDS.boosterCar(), { held: () => false }), boost = await boosted(BUILDS.boosterCar());
  console.log(`  2 s of driving: ${plain.went.toFixed(1)} units (fastest ${plain.fastest.toFixed(1)}); with a boost ${boost.went.toFixed(1)} (fastest ${boost.fastest.toFixed(1)}), then back to ${boost.speed.toFixed(1)}`);
  assert.ok(boost.fastest > plain.fastest * 1.6 && boost.fastest < BOOST.top, `the boost makes it much faster (${boost.fastest.toFixed(1)} against ${plain.fastest.toFixed(1)}), never faster than the air`);
  assert.ok(boost.went > plain.went + 8, `and it gets further (${boost.went.toFixed(1)} against ${plain.went.toFixed(1)})`);
  assert.ok(boost.least > 0.95 && !boost.wild, `it stays on its wheels (${boost.least.toFixed(2)})`);
  assert.ok(Math.abs(boost.speed - plain.speed) < 1, `afterwards the wheels take hold again: back to driving speed (${boost.speed.toFixed(1)})`);
});

test('a parked robot is pushed off by a boost and brakes to a stop again', async () => {
  const push = await boosted(BUILDS.boosterCar(), { forward: 0, steps: 240 });
  assert.ok(push.went > 5 && push.fastest > 10, `it shoots forward (${push.went.toFixed(1)} units, ${push.fastest.toFixed(1)} units/s)`);
  assert.ok(Math.abs(push.speed) < 0.5 && push.least > 0.95, `and stands still again (${push.speed.toFixed(2)} units/s)`);
});

test('the tank: a held button blows for BOOST.ticks steps, then nothing; it fills up only when the button is let go', async () => {
  const hold = await boosted(BUILDS.boosterCar(), { steps: 200, held: () => true });
  assert.equal(hold.blew, BOOST.ticks, 'a full tank lasts BOOST.ticks steps');
  assert.equal(hold.levels.at(-1), 0, 'held on, the tank stays empty');
  const taps = await boosted(BUILDS.boosterCar(), { steps: 200, held: i => i < BOOST.ticks || i >= 199 });
  assert.equal(taps.levels[BOOST.ticks - 1], 0);
  assert.equal(taps.levels[BOOST.ticks + BOOST.ticks * BOOST.refill - 1], 1, 'let go, it is full again after BOOST.ticks × BOOST.refill steps');
  assert.equal(taps.blew, BOOST.ticks + 1, 'and blows again at the next press');
});

test('a booster without power does not push, on sagging power it pushes less, and the same presses give the same drive', async () => {
  const data = BUILDS.boosterCar(), all = [...poweredParts(data)], jet = all.find(n => PARTS.get(data.parts.find(p => p.n === n).part).id === 'booster');
  /** Every wired part working fully, the booster on this much of its power. */
  const jetOn = gain => new Map(all.map(n => [n, n === jet ? gain : 1]));
  const plain = await boosted(data, { held: () => false, gains: jetOn(1) }), dead = await boosted(data, { gains: jetOn(0) });
  const half = await boosted(data, { gains: jetOn(0.5) }), whole = await boosted(data, { gains: jetOn(1) });
  assert.ok(half.blew === whole.blew && half.fastest > plain.fastest * 1.2 && half.fastest < whole.fastest * 0.85,
    `on half its power it pushes less (fastest ${half.fastest.toFixed(1)} against ${whole.fastest.toFixed(1)}; without a boost ${plain.fastest.toFixed(1)})`);
  assert.equal(dead.blew, 0);
  assert.equal(dead.end, plain.end, 'without power it drives exactly as if the button was never held');
  assert.equal(dead.levels.at(-1), 1, 'and no air is used');
  const [a, b] = [await boosted(data), await boosted(data)];
  assert.equal(a.end, b.end, 'two boosts with the same presses end in the same place');
});

test('a booster anywhere is safe: pointing up it presses the robot down, two under a bare plate make it hop – nothing goes wild', async () => {
  const down = starterRobot();
  down.parts.push({ n: 7, part: 'booster', on: [1, 'top-back-left'], turn: 0 });
  const pressed = await boosted(down);
  assert.ok(pressed.least > 0.95 && !pressed.wild && pressed.fastest < 16, 'a booster pointing up changes nothing much');
  const hop = await boosted({ id: 'hop', parts: [{ n: 1, part: 'chassis-plate' }, { n: 2, part: 'booster', on: [1, 'bottom-front'], turn: 0 },
    { n: 3, part: 'booster', on: [1, 'bottom-back'], turn: 0 }], wires: [] }, { forward: 0, steps: 300 });
  assert.ok(!hop.wild, 'a plate on two boosters hops about, but stays in the world');
});

test("the light bar's lamps are the robot's own lights: a program recolours them, and without power they are dark", () => {
  const built = buildRobot(BUILDS.partyCar(), () => {}), lights = createRobotLights(built);
  const bar = built.group.getObjectByName('lightBar'), eyes = built.group.getObjectByName('eyes');
  /** The (first) glow material of a named light. */
  const lamp = light => { let m = null; light.traverse(o => { m ??= o.material; }); return m; };
  assert.ok(bar && built.lights.some(mesh => mesh.parent === bar), 'the lamps stay meshes of their own');
  assert.equal(lamp(bar).emissive.getHex(), GLOWS.cyan);
  const lit = lamp(bar).emissiveIntensity, eyesLit = lamp(eyes).emissiveIntensity;
  assert.ok(lit > 1 && lamp(bar).emissiveNode, 'they glow, with the chase wave');
  assert.equal(lights.set('ruby'), true);
  assert.equal(lamp(bar).emissive.getHex(), GEMS.ruby, 'the lights block recolours the lamps');
  assert.equal(lamp(eyes).emissive.getHex(), GEMS.ruby);
  lights.set(null);
  assert.equal(lamp(bar).emissive.getHex(), GLOWS.cyan);
  lights.power(new Map([2, 3, 4, 5].map(n => [n, 1])));      // only the wheels have power
  assert.ok(lamp(bar).emissiveIntensity < lit * 0.1, 'without power the lamps are dark');
  assert.equal(lamp(eyes).emissiveIntensity, eyesLit, "the brain's eyes need no wire");
  lights.power(new Map([[6, 0.5]]));
  assert.equal(lamp(bar).emissiveIntensity, lit / 2, 'on sagging power they are dimmer');
  lights.power(new Map([[6, 1.25]]));
  assert.equal(lamp(bar).emissiveIntensity, lit, 'with power they glow again (never brighter than their own glow)');
  lights.dim(0.5);
  assert.ok(lamp(eyes).emissiveIntensity === eyesLit / 2 && lamp(bar).emissiveIntensity === lit, "the brain's eyes dim with the robot's power as a whole; the bar follows its own wire");
  lights.dispose();
});

test('bubbles are blown while the blower has power, air puffs while a booster pushes – and only then', () => {
  /** True when a robot's puffs came into the air while fn ran: their sprite, hidden before, shows. */
  const blew = (gadgets, fn) => {
    const [sprite] = gadgets.group.children, before = sprite.visible;
    fn();
    return sprite.visible && !before;
  };
  const bubbles = createGadgets(buildRobot(BUILDS.partyCar(), () => {}), []);
  assert.equal(bubbles.group.children.length, 1, 'a robot with a blower gets the bubbles');
  assert.equal(blew(bubbles, () => bubbles.update(1, new Map([2, 3, 4, 5].map(n => [n, 1])))), false, 'no power, no bubbles');
  assert.equal(blew(bubbles, () => bubbles.update(1, null)), true, 'with power it blows');
  bubbles.dispose();
  const car = buildRobot(BUILDS.boosterCar(), () => {}), jets = createBoosters(null, car, STEP).jets;
  const air = createGadgets(car, jets);
  assert.equal(blew(air, () => air.update(0.1, null)), false, 'a booster at rest blows no air');
  jets[0].firing = true;
  assert.equal(blew(air, () => air.update(0.1, null)), true, 'a booster that pushes does');
  air.dispose();
  assert.equal(createGadgets(buildRobot(starterRobot(), () => {}), []).group.children.length, 0, 'a robot without gadgets gets no puffs');
});

/** The angles of a tentacle's four knuckles (part n) in a robot in physics, radians. */
const knuckles = (bot, n) => [1, 2, 3, 4].map(i => bot.angle(`${n}:seg${i}`));

test('Kolkrabbaarmur is a real spring: held out sideways it sags a little, with a claw on its tip far more', async () => {
  /** A box held still in the air with a tentacle on its front (and `tool` on the tentacle's tip): its knuckles after 3 s. */
  const held = async tool => {
    const parts = [{ n: 1, part: 'chassis-box' }, { n: 2, part: 'arm-tentacle', on: [1, 'front'], turn: 0 }];
    if (tool) parts.push({ n: 3, part: tool, on: [2, 'end'], turn: 0 });
    const w = await createWorld(), bot = addRobot(w, buildRobot({ id: 't', parts }, () => assert.fail('nothing reported')), { pos: [0, 20, 0] });
    bot.main.setBodyType(w.RAPIER.RigidBodyType.Fixed, true);
    for (let i = 0; i < 3 / STEP; i++) w.step();
    const out = { bends: knuckles(bot, 2), wild: bot.isWild() };
    w.dispose();
    return out;
  };
  const bare = await held(null), loaded = await held('claw');
  /** How far it bends all along (radians). */
  const total = k => Math.abs(k.bends.reduce((sum, b) => sum + b, 0));
  console.log(`  held out sideways it bends ${total(bare).toFixed(2)} rad bare, ${total(loaded).toFixed(2)} rad with a claw on its tip`);
  assert.ok(total(bare) > 0.02 && total(bare) < 0.3, 'bare, it sags a little under its own weight');
  assert.ok(total(loaded) > 2 * total(bare), 'a claw on its tip bends it far more');
  assert.ok(!bare.wild && !loaded.wild);
});

test('Kolkrabbaarmur swung hard up and down with a claw on its tip stays in one piece, inside its knuckles\' limits, and settles', async () => {
  const w = await createWorld();
  w.addFloor(400, 400);
  const built = buildRobot(BUILDS.tentacleClaw(), () => assert.fail('nothing reported'));
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] }), limbs = createLimbs(bot, built, STEP), [shoulder] = limbs.joints.arm;
  const pivots = [1, 2, 3, 4].map(i => built.bodies.find(b => b.key === `5:seg${i}`).frame.elements.slice(12, 15));
  let over = 0, stretch = 0;
  /** Run `seconds`, calling each(i) before step i, watching the knuckles' angles and how far apart they are. */
  const run = (seconds, each) => {
    for (let i = 0; i < seconds / STEP; i++) {
      each?.(i);
      w.step();
      over = Math.max(over, ...knuckles(bot, 5).map(a => Math.abs(a) - 0.7));
      for (let k = 1; k < 4; k++) {
        const a = bot.body(`5:seg${k}`).translation(), b = bot.body(`5:seg${k + 1}`).translation();
        stretch = Math.max(stretch, Math.abs(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) - Math.hypot(...pivots[k].map((v, j) => v - pivots[k - 1][j]))));
      }
    }
  };
  for (let swing = 0; swing < 3; swing++) {
    run(1.2, () => limbs.reach('arm', shoulder.span, shoulder.key));
    run(1.2, () => limbs.reach('arm', 0, shoulder.key));
  }
  run(4, i => bot.drive(i < 120 ? 1 : -1, 0));
  bot.drive(0, 0);
  // a claw on a tentacle standing up bobs for a while after hard driving (the servo holds its separate segments more
  // softly than a stiff arm, which is part of its own disk), then comes to rest
  run(12);
  const v = bot.body('5:seg4').angvel();
  console.log(`  swung and driven: at most ${over.toFixed(2)} rad past a knuckle's limit, joints stretched at most ${stretch.toFixed(3)}`);
  assert.ok(!bot.isWild(), 'the physics stays calm');
  assert.ok(over < 0.15, 'the knuckles stay about inside their limits');
  assert.ok(stretch < 0.1, 'the segments stay together');
  assert.ok(Math.hypot(v.x, v.y, v.z) < 0.5, 'left alone, it settles');
  w.dispose();
});

test('Kassafætur: beside two Hjól a robot stands level, drives and turns; the weight view counts the feet as feet; on feet alone it stands still', async () => {
  const car = BUILDS.plateCar(), feet = { ...car, parts: car.parts.map(p => (p.part === 'mover-caster' ? { ...p, part: 'mover-feet' } : p)) };
  assert.deepEqual(await driveFindings(feet), []);
  const balance = balanceOf(buildRobot(feet, () => assert.fail('nothing reported')));
  assert.equal(balance.verdict, 'green');
  assert.ok([1, -1].every(s => balance.support.some(([x, z]) => Math.sign(x) === s && Math.abs(x) > 1 && z > 1)), 'both feet are corners of what it stands on');
  // a plate on nothing but feet: put down, it stays where it is and upright
  const w = await createWorld();
  w.addFloor(400, 400);
  const bot = addRobot(w, buildRobot({ id: 'f', parts: [{ n: 1, part: 'chassis-plate' }, { n: 2, part: 'mover-feet', on: [1, 'bottom-front'], turn: 0 }, { n: 3, part: 'mover-feet', on: [1, 'bottom-back'], turn: 0 }] }, () => {}), { pos: [0, 0.05, 0] });
  for (let i = 0; i < 2 / STEP; i++) w.step();
  const p = bot.main.translation();
  assert.ok(Math.hypot(p.x, p.z) < 0.05 && upright(bot) > 0.999, 'it stands still on its feet');
  w.dispose();
});

test('Axlagaddar and Hnoðplata are for show: no power, no moving pieces; a part goes on the plate\'s socket', () => {
  for (const id of ['shoulder-spikes', 'plate-riveted']) {
    const def = PARTS.get(id);
    assert.ok(def.family === 'look' && def.power === 'none' && !Object.keys(def.links).length, id);
  }
  const data = { id: 'p', parts: [{ n: 1, part: 'chassis-box' }, { n: 2, part: 'plate-riveted', on: [1, 'top'], turn: 0 }, { n: 3, part: 'shoulder-spikes', on: [2, 'face'], turn: 0 }] };
  assert.equal(buildRobot(data, () => assert.fail('nothing reported')).robot.parts.length, 3);
});

test('the special robot of the 24th drives, its cables are tidy, it stands, and both tentacles swing to the floor and back', async () => {
  const data = BUILDS.octopus();
  assert.deepEqual(await driveFindings(data), []);
  assert.deepEqual(wireFindings(data, PARTS.get), []);
  const built = buildRobot(data, () => assert.fail('nothing reported'));
  assert.deepEqual(cableFindings(built), []);
  assert.deepEqual(tidyFindings(built), []);
  const balance = balanceOf(built);
  assert.ok(balance.verdict === 'green' && balance.worst.verdict !== 'red', `it stands, its tentacles anywhere (${balance.verdict}, worst ${balance.worst.verdict})`);
  const w = await createWorld();
  w.addFloor(400, 400);
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] }), limbs = createLimbs(bot, built, STEP);
  assert.equal(limbs.joints.arm.length, 2, 'two shoulders: the arm buttons pick one');
  for (const j of limbs.joints.arm) {
    const tip = () => bot.body(`${j.n === 7 ? 9 : 10}:seg4`).translation().y;
    for (let i = 0; i < 2.5 / STEP; i++) { limbs.reach('arm', 'floor', j.key); w.step(); }
    const low = tip();
    for (let i = 0; i < 2.5 / STEP; i++) { limbs.reach('arm', 0, j.key); w.step(); }
    assert.ok(low < 1.5 && tip() > 5, `${j.key}: down near the floor (${low.toFixed(2)}) and up high (${tip().toFixed(2)})`);
  }
  assert.ok(!bot.isWild() && upright(bot) > 0.95, 'it stays on its wheels and feet');
  w.dispose();
});
