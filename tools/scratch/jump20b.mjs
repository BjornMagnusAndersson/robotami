import { starterRig } from '../test/rig.mjs';
import { starterRobot } from '../../src/parts/starter.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { STEP, PLANETS } from '../../src/sim/world.js';
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 20; i++) {
  const sz = 10 + rnd() * 10, jx = (rnd() - .5) * 4, yj = (rnd() - .5) * 0.3;
  const s = await starterRig({ data: starterRobot(), statics: LAYOUT.statics, pos: [21 + jx, 0.05, sz], yaw: Math.PI + yj });
  s.still(0.5); let minZ = 99, xAtRamp = null;
  for (let k = 0; k < 12 / STEP; k++) { s.bot.drive(1, 0, true); s.w.step(); const a = s.bot.main.translation(); minZ = Math.min(minZ, a.z); if (xAtRamp == null && a.z < 5.5) xAtRamp = a.x; }
  const a = s.bot.main.translation();
  console.log(i, 'startZ', sz.toFixed(1), 'jx', jx.toFixed(2), 'yaw', yj.toFixed(2), 'x@ramp', xAtRamp?.toFixed(1), 'minZ', minZ.toFixed(1), 'end', a.x.toFixed(1), a.y.toFixed(1), a.z.toFixed(1));
  s.w.dispose();
}
