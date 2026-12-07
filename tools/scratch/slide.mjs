import { starterRig } from '../test/rig.mjs';
import { EXAMPLES } from '../../src/learn/stage.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { STEP } from '../../src/sim/world.js';
const lane = LAYOUT.gripLane.statics[0];
async function slide(grip, letGoX, tag) {
  const statics = [...LAYOUT.statics, ...(grip == null ? [] : [{ ...lane, grip }])];
  const st = LAYOUT.brake.start;
  const rig = await starterRig({ data: EXAMPLES.racer(), statics, pos: [st.pos[0], 0.05, st.pos[2]], yaw: st.yaw });
  rig.still(0.3);
  const front = () => rig.bot.main.translation();   // proxy
  let t = 0, going = true, letAt = null, speedAt = 0, stopT = null, still = 0, last = front().x;
  for (let i = 0; i < 14 / STEP; i++) {
    const x = front().x;
    if (going && x <= letGoX) { going = false; letAt = x; speedAt = -rig.bot.main.linvel().x; }
    rig.bot.drive(going ? 1 : 0, 0, false); rig.w.step();
    const nx = front().x;
    if (!going) { if (Math.abs(nx - last) < 0.002) still++; else still = 0; if (still > 30 && stopT == null) { stopT = (i - 30) * STEP; break; } }
    last = nx; t = i;
  }
  const end = front().x;
  return `${tag} grip=${grip ?? 'floor'} let go @${letAt?.toFixed(1)} v=${speedAt.toFixed(1)} slid ${(letAt - end).toFixed(1)}u = ${((letAt - end) / 2).toFixed(1)} sq, end x=${end.toFixed(1)}`;
}
console.log(await slide(null, -8, 'floor'));
for (const g of [0.15, 0.08, 0.04, 0.02]) console.log(await slide(g, -17.2, 'ice'));
for (const g of [0.15, 0.04]) console.log(await slide(g, -14, 'ice@-14'));
