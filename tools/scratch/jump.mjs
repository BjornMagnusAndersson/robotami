import { starterRig } from '../test/rig.mjs';
import { BUILDS } from '../builds.mjs';
import { starterRobot } from '../../src/parts/starter.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { STEP, PLANETS } from '../../src/sim/world.js';
const lip = LAYOUT.kicker.lip;
async function jump(name, data, planet, startZ, throttle, jitter = 0) {
  const s = await starterRig({ data, statics: LAYOUT.statics, pos: [LAYOUT.kicker.start.pos[0] + jitter, 0.05, startZ], yaw: LAYOUT.kicker.start.yaw });
  s.w.setGravity(PLANETS[planet]);
  s.still(0.5);
  let air = 0, peak = 0, maxAir = 0, landZ = null, offZ = null, speedAtLip = 0, flying = false, run = 0, flips = false;
  for (let i = 0; i < 12 / STEP; i++) {
    s.bot.drive(throttle, 0, true); s.w.step();
    const c = s.bot.clearance(), at = s.bot.main.translation();
    if (Math.abs(at.z - lip.z) < 0.3 && !speedAtLip) speedAtLip = -(s.bot.main.linvel().z);
    if (c > 0.1) { run++; if (run >= 10) { if (!flying) { flying = true; offZ = at.z; } air = run; peak = Math.max(peak, c); } }
    else if (flying) { landZ = at.z; maxAir = air; break; } else run = 0;
  }
  s.w.dispose();
  return { name, planet, startZ, throttle, speedAtLip: +speedAtLip.toFixed(1), airS: +(maxAir * STEP).toFixed(2), peak: +peak.toFixed(2), offZ: offZ && +offZ.toFixed(1), landZ: landZ && +landZ.toFixed(1), dist: landZ == null ? null : +(lip.z - landZ).toFixed(1) };
}
const robots = { starter: starterRobot(), car4: BUILDS.car4() };
for (const [name, data] of Object.entries(robots)) for (const planet of ['earth', 'moon', 'mars']) for (const startZ of [20, 12, 8]) for (const th of [1, 0.5]) console.log(JSON.stringify(await jump(name, data, planet, startZ, th)));
