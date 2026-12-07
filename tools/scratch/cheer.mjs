import { starterRig } from '../test/rig.mjs';
import { BUILDS } from '../builds.mjs';
import { starterRobot } from '../../src/parts/starter.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { STEP, PLANETS } from '../../src/sim/world.js';
import { createAir } from '../../src/sim/bigair.js';
const lip = LAYOUT.kicker.lip;
const CHEERS = process.argv[2] === 'quiet';
async function go(data, planet, sz, th) {
  const s = await starterRig({ data, statics: LAYOUT.statics, pos: [21, 0.05, sz], yaw: Math.PI });
  s.w.setGravity(PLANETS[planet]); s.still(0.5);
  const air = createAir(); let cheer = 0, v = 0, hang = 0, run = 0, best = 0, land = null, fl = false;
  for (let i = 0; i < 12 / STEP; i++) {
    s.bot.drive(th, 0, true); s.w.step(); const at = s.bot.main.translation(), c = s.bot.clearance();
    if (air.see(c, at.x, at.z)) cheer++;
    if (!v && at.z < lip.z) v = -s.bot.main.linvel().z;
    if (c > 0.1) { run++; if (run >= 10) { fl = true; hang = run; } } else if (fl && land == null) { land = at.z; } else if (!fl) run = 0;
  }
  s.w.dispose();
  return { cheer, v: +v.toFixed(1), hang: +(hang * STEP).toFixed(2), dist: land == null ? 0 : +(lip.z - land).toFixed(1) };
}
for (const [name, data] of [['starter', starterRobot()], ['car4', BUILDS.car4()]]) for (const planet of ['earth', 'mars', 'moon']) {
  const row = [];
  for (const sz of [7, 9, 11, 14, 17, 20]) { const r = await go(data, planet, sz, 1); row.push(`${sz}:${r.cheer ? 'VA' : '--'} v${r.v} ${r.hang}s ${r.dist}u`); }
  console.log(name.padEnd(8), planet.padEnd(6), row.join(' | '));
}
