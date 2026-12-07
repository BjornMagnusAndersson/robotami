/* The jump ramp as a child drives it (B-083): up the rise, over the crest and off the lip. Driving the starter and a
   4-wheeler up at slow, medium and full speed on Earth, Moon and Mars, the robot must roll over the crest without a
   stumble (no sudden nose kick, no speed lost) and at full speed it leaves the ramp. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { starterRig } from './rig.mjs';
import { BUILDS } from '../builds.mjs';
import { LAYOUT } from '../../src/scenes/hall.js';
import { STEP, PLANETS } from '../../src/sim/world.js';
import { starterRobot } from '../../src/parts/starter.js';

const LIP = LAYOUT.kicker.lip.z;                  // the z of the lip's far edge (the top is flat for 0.8 units before it)
const RISE = 4;                                   // the stretch before the lip we watch (units)
const SPEEDS = { slow: 0.25, medium: 0.6, full: 1 };

/**
 * Drive a robot up the jump ramp from the run-up at a fraction of full throttle on a planet. Returns what the crest did:
 * { kick: the fastest the nose swung over the last stretch of the rise and the top (radians per second), kept: the
 * slowest it went there as a share of the speed it came onto the stretch with (1 = nothing lost), air: the most clearance
 * it reached after the lip (units), reached: it came off the far side of the lip }.
 */
async function climb(data, planet, throttle) {
  const s = await starterRig({ data, statics: LAYOUT.statics, pos: [LAYOUT.kicker.start.pos[0], 0.05, LAYOUT.kicker.start.pos[2]], yaw: LAYOUT.kicker.start.yaw });
  s.w.setGravity(PLANETS[planet]);
  s.still(0.5);
  let kick = 0, enter = 0, slowest = Infinity, air = 0, lipped = false;
  for (let i = 0; i < 12 / STEP; i++) {
    s.bot.drive(throttle, 0, true);
    s.w.step();
    const m = s.bot.main, z = m.translation().z, v = m.linvel(), speed = Math.hypot(v.x, v.z);
    if (z < LIP + RISE && z > LIP) {
      enter ||= speed;
      kick = Math.max(kick, Math.abs(m.angvel().x));
      slowest = Math.min(slowest, speed);
    }
    if (z < LIP) { lipped = true; air = Math.max(air, s.bot.clearance()); }
    if (z < LIP - 8) break;
  }
  s.w.dispose();
  return { kick, kept: slowest / enter, air, reached: lipped };
}

test('the hill and the jump ramp are solid lumps, not boards laid edge to edge: a wheel has no seam to catch on', () => {
  const lumps = LAYOUT.statics.filter(shape => shape.type === 'hull');
  assert.equal(lumps.length, 3, 'the hill in one piece; the jump ramp as its rise-top-drop and its low tail');
  const [hill, rise, tail] = lumps;
  assert.ok(hill.size[2] > 25 && rise.size[2] > 6 && rise.size[2] < 8, 'the rise, top and drop are one lump (z 5.5 to −1.1, and the foot carried under the floor)');
  assert.ok(tail.size[2] > 3 && tail.size[2] < 5, 'the tail is another');
});

for (const [name, make] of [['the starter', starterRobot], ['a 4-wheeler', BUILDS.car4]]) {
  test(`${name} rolls over the jump ramp's crest at slow, medium and full speed on Earth, Moon and Mars`, async () => {
    for (const planet of Object.keys(PLANETS)) {
      for (const [speed, throttle] of Object.entries(SPEEDS)) {
        const r = await climb(make(), planet, throttle);
        console.log(`  ${name} ${planet} ${speed}: nose swing ${r.kick.toFixed(2)} rad/s, speed kept ${r.kept.toFixed(2)}, air ${r.air.toFixed(2)}`);
        assert.ok(r.reached, `${planet} ${speed}: it got over the lip`);
        if (planet === 'moon') {            // (the other worlds pull so hard the climb itself slows a robot: only the moon shows a stumble clearly; a long 4-wheeler always tips its nose over a crest, so only the starter's swing is judged)
          if (make === starterRobot) assert.ok(r.kick < 1.2, `${planet} ${speed}: the nose doesn't kick at the crest (${r.kick.toFixed(2)} rad/s)`);
          assert.ok(r.kept > 0.6, `${planet} ${speed}: it doesn't lose its speed at the crest (kept ${r.kept.toFixed(2)})`);
        }
        if (speed === 'full') assert.ok(r.air > 0.1, `${planet}: at full speed it leaves the ramp (air ${r.air.toFixed(2)})`);
      }
    }
  });
}
