/* Big air, the slow-motion "Vá! Vélmennið flýgur!" (src/sim/bigair.js, B-081): only a real flight counts.
   - The starter robot rolling off the jump ramp's lip at a crawl drops 1.5 units by gravity alone: no cheer, on Earth,
     the Moon and Mars. At full speed on the Moon or Mars it flies across the hall: one cheer. (On Earth the starter's
     motors can't throw it off the ramp – it only drops a little further than a crawl – so there it earns none.)
   - A robot flung across the hall on Earth is a flight: cheer; dropped straight down it is not. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { starterRig } from './rig.mjs';
import { LAYOUT } from '../../src/scenes/hall.js';
import { STEP, PLANETS } from '../../src/sim/world.js';
import { AIR, createAir } from '../../src/sim/bigair.js';

/** Drive the starter up the jump ramp at a fraction of full throttle on a planet; returns how many times big air was counted. */
async function jump(planet, throttle) {
  const s = await starterRig({ statics: LAYOUT.statics, pos: [LAYOUT.kicker.start.pos[0], 0.05, LAYOUT.kicker.start.pos[2]], yaw: LAYOUT.kicker.start.yaw });
  s.w.setGravity(PLANETS[planet]);
  s.still(0.5);
  const air = createAir();
  let cheers = 0;
  for (let i = 0; i < 10 / STEP; i++) {
    s.bot.drive(throttle, 0, true);
    s.w.step();
    const at = s.bot.main.translation();
    if (air.see(s.bot.clearance(), at.x, at.z)) cheers++;
  }
  s.w.dispose();
  return cheers;
}

test('rolling off the jump ramp at a crawl never earns the cheer, on any world', async () => {
  for (const planet of Object.keys(PLANETS)) assert.equal(await jump(planet, 0.25), 0, `${planet}: a drop off the lip`);
});

test('at full speed the starter flies off the jump ramp on the Moon and on Mars, and the cheer comes once', async () => {
  for (const planet of ['moon', 'mars']) assert.equal(await jump(planet, 1), 1, `${planet}: one cheer for the flight`);
});

test('on Earth a robot flung across the hall is a flight; one dropped straight down is not', async () => {
  for (const [name, sideways, flies] of [['flung across', 12, true], ['dropped', 0, false]]) {
    const s = await starterRig({ pos: [0, 0.05, 0] });
    s.bot.reset([0, 6, 0], 0);
    for (const { key } of s.built.bodies) s.bot.body(key).setLinvel({ x: 0, y: 10, z: -sideways }, true);   // every piece the same velocity: it flies in one piece
    const air = createAir();
    let counted = 0;
    for (let i = 0; i < 3 / STEP; i++) {
      s.w.step();
      const at = s.bot.main.translation();
      if (air.see(s.bot.clearance(), at.x, at.z)) counted++;
    }
    assert.equal(counted > 0, flies, name);   // (a hard bounce may fly twice)
    s.w.dispose();
  }
});

test('the rule itself: a flight counts once, after enough steps and enough distance; landing starts it over', () => {
  const air = createAir(), steps = [];
  for (let i = 0; i < 40; i++) steps.push(air.see(1, i * 0.2, 0));   // up and moving 0.2 a step
  assert.equal(steps.filter(Boolean).length, 1, 'once');
  const first = steps.indexOf(true);
  assert.ok(first >= AIR.ticks - 1 && first * 0.2 >= AIR.reach - 0.2, `not before ${AIR.ticks} steps and ${AIR.reach} units (step ${first})`);
  assert.equal(air.see(0, 8, 0), false);
  assert.equal(air.high, 0, 'on the ground it starts over');
  for (let i = 0; i < 40; i++) steps[i] = air.see(1, 0, 0);          // up but going nowhere
  assert.equal(steps.some(Boolean), false, 'standing in the air is not a flight');
  air.reset();
});
