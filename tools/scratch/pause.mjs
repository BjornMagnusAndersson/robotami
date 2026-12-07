import '../../src/parts/index.js';
import { LESSONS } from '../../src/learn/course.js';
import { STEP } from '../../src/sim/world.js';
import { setUp, play } from '../test/lessonrig.mjs';
// times (s) in a failing hall try: when the robot stopped for good, when Hannes said the line
async function timeline(name, id, band, before, hold = { up: 1 }) {
  const s = setUp(LESSONS.get(id), { band });
  await play(s, [['drive', 0, 0, 0.3], ...before]);
  const h = s.hall, said0 = s.said.length;
  const trace = [];
  let t = 0, line = null, lastMove = 0, prev = null;
  for (let i = 0; i < 40 / STEP; i++) {
    h.step(hold);
    const l = h.look.look; t = i * STEP;
    if (prev && Math.hypot(l.fx - prev.x, l.fz - prev.z) > 0.8 * STEP * 2) lastMove = t;   // moving faster than 1.6 units/s
    if (!prev || Math.hypot(l.fx - prev.x, l.fz - prev.z) > 0.01) prev = { x: l.fx, z: l.fz };
    if (s.said.length > said0 && line == null) { line = t; break; }
  }
  console.log(name.padEnd(34), 'last moved at', lastMove.toFixed(1), 's; line said at', line?.toFixed(1), 's; → wait after standing still:', (line - lastMove).toFixed(1), 's; said:', s.said.slice(said0).join(','));
  s.hall.leave();
}
await timeline('hill: Hannes\'s little car', 'c8-hill', 1, []);
await timeline('hill: 3 crates, 4 wheels, no Lóð', 'c8-hill', 3, [['drive', 0, 0, 0.1]].slice(0, 0));
