import { starterRig } from '../test/rig.mjs';
import { EXAMPLES } from '../../src/learn/stage.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { STEP } from '../../src/sim/world.js';
const lane = LAYOUT.gripLane.statics[0];
const [grip, letGoX] = process.argv.slice(2).map(Number);
const st = LAYOUT.brake.start;
const rig = await starterRig({ data: EXAMPLES.racer(), statics: [...LAYOUT.statics, { ...lane, grip }], pos: [st.pos[0], 0.05, st.pos[2]], yaw: st.yaw });
rig.still(0.3);
let going = true; const rows = [];
for (let i = 0; i < 6 / STEP; i++) {
  const p = rig.bot.main.translation(), v = rig.bot.main.linvel();
  if (going && p.x <= letGoX) going = false;
  if (i % 20 === 0) rows.push(`${(i * STEP).toFixed(2)}s x=${p.x.toFixed(1)} z=${p.z.toFixed(1)} v=${(-v.x).toFixed(1)} vz=${v.z.toFixed(1)} ${going ? 'drive' : 'free'}`);
  rig.bot.drive(going ? 1 : 0, 0, false); rig.w.step();
}
console.log(rows.join('\n'));
