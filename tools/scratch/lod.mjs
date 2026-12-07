import { starterRig } from '../test/rig.mjs';
import { EXAMPLES } from '../../src/learn/stage.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { STEP } from '../../src/sim/world.js';
const SPOTS = [[11.9, 8.6], [14.1, 8.6], [13, 6.2], [11.9, 3.8], [14.1, 3.8]];
const SOCKETS = ['none', 'top-front-left', 'top-front-right', 'top-left', 'top', 'top-right', 'top-back-left', 'top-back-right', 'front', 'back'];
function car(sock, wheels = true, extra = 1) {
  const d = EXAMPLES.littleCar();
  if (wheels) { d.parts.push({ n: 7, part: 'mover-wheel', on: [1, 'left-front'], turn: 0 }, { n: 8, part: 'mover-wheel', on: [1, 'right-front'], turn: 0 }); d.wires.push({ from: 6, to: 7 }, { from: 6, to: 8 }); }
  for (let k = 0; k < extra; k++) if (sock !== 'none') d.parts.push({ n: 9 + k, part: 'ballast', on: [1, sock], turn: 0 });
  return d;
}
async function run(data, nCrates) {
  const spots = SPOTS.slice(0, nCrates === 1 ? 1 : nCrates);
  const sp = nCrates === 1 ? [[13, 8.6]] : nCrates === 2 ? [[13, 8.6], [13, 6.2]] : SPOTS.slice(0, nCrates);
  const rig = await starterRig({ data, statics: LAYOUT.statics, pos: [LAYOUT.climb.start.pos[0], 0.05, LAYOUT.climb.start.pos[2]], yaw: Math.PI, toys: sp.map(pos => ({ kind: 'crate', pos: [pos[0], 1, pos[1]] })) });
  for (let i = 0; i < 16 / STEP; i++) { rig.bot.drive(1, 0, false); rig.w.step(); rig.grab?.step(); }
  const over = rig.toys.filter(t => t.body.translation().z < -8).length;
  const up = rig.pose?.().upright;
  rig.w.dispose();
  return over;
}
for (const [label, wheels] of [['4 wheels', true], ['2 wheels + caster', false]]) {
  console.log(label);
  for (const sock of SOCKETS) { const row = []; for (const n of [1, 2, 3, 5]) row.push(await run(car(sock, wheels), n)); console.log('  ', sock.padEnd(16), row.join(' ')); }
}
