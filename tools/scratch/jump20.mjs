import { starterRig } from '../test/rig.mjs';
import { BUILDS } from '../builds.mjs';
import { starterRobot } from '../../src/parts/starter.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { STEP, PLANETS } from '../../src/sim/world.js';
const lip = LAYOUT.kicker.lip;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
async function jump(data, planet, startZ, jitter, yawJ) {
  const s = await starterRig({ data, statics: LAYOUT.statics, pos: [LAYOUT.kicker.start.pos[0] + jitter, 0.05, startZ], yaw: LAYOUT.kicker.start.yaw + yawJ });
  s.w.setGravity(PLANETS[planet]); s.still(0.5);
  let run = 0, flying = false, peak = 0, landZ = null, t = 0, stuck = true, minZ = 99;
  for (let i = 0; i < 12 / STEP; i++) {
    s.bot.drive(1, 0, true); s.w.step();
    const c = s.bot.clearance(), at = s.bot.main.translation();
    minZ = Math.min(minZ, at.z);
    if (c > 0.1) { run++; if (run >= 10) { flying = true; peak = Math.max(peak, c); t = run; } } else if (flying) { landZ = at.z; break; } else run = 0;
  }
  s.w.dispose();
  return { past: minZ < lip.z - 1, air: +(t * STEP).toFixed(2), dist: landZ == null ? 0 : +(lip.z - landZ).toFixed(1), peak };
}
for (const [name, data] of [['starter', starterRobot()], ['car4', BUILDS.car4()]]) for (const planet of ['earth', 'mars', 'moon']) {
  const r = [];
  for (let i = 0; i < 20; i++) r.push(await jump(data, planet, 10 + rnd() * 10, (rnd() - .5) * 4, (rnd() - .5) * 0.3));
  const ok = r.filter(x => x.past).length, fl = r.filter(x => x.air > 0);
  console.log(name, planet, 'crossed', ok + '/20', 'flights', fl.length, 'air avg', (fl.reduce((a, x) => a + x.air, 0) / (fl.length || 1)).toFixed(2), 'dist avg/min/max', (fl.reduce((a, x) => a + x.dist, 0) / (fl.length || 1)).toFixed(1), Math.min(...fl.map(x => x.dist)), Math.max(...fl.map(x => x.dist)));
}
