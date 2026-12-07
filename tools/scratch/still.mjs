import '../../src/parts/index.js';
import { LESSONS, atBand } from '../../src/learn/course.js';
import { STEP } from '../../src/sim/world.js';
import { setUp, play } from '../test/lessonrig.mjs';
// longest stretch (s) a driven robot stays within 0.8 units of one spot, in a try that passes
async function longest(name, id, band, script, tail) {
  const s = setUp(LESSONS.get(id), { band });
  await play(s, script);
  const h = s.hall; let mark = null, lying = 0, worst = 0, steps = 0;
  for (let i = 0; i < tail / STEP && !s.done && !(id === 'c8-hill' && s.lesson.step.say !== 'again'); i++) {
    h.step({ up: 1 });
    const l = h.look.look;
    if (!l.going || !mark || Math.hypot(l.fx - mark.x, l.fz - mark.z) > 0.8) { mark = { x: l.fx, z: l.fz }; lying = 0; } else lying++;
    worst = Math.max(worst, lying); steps++;
  }
  console.log(name.padEnd(28), 'longest still while driving:', (worst * STEP).toFixed(2), 's', s.done ? '(passed)' : `(${s.lesson.step?.say})`);
  h.leave();
}
for (const band of [1, 2, 3]) {
  const rec = atBand(LESSONS.get('c8-hill'), band);
  await longest(`hill band ${band} fixed`, 'c8-hill', band, [['drive', 0, 0, 0.3], ['drive', 1, 0, 16], ...rec.solve.slice(1, 4), ['hall'], ['drive', 0, 0, 0.3]], 20);
}
await longest('gears band 1 (Sterkt)', 'c8-gears', 1, [['gear', 2], ['gear', 2], ['hall'], ['drive', 0, 0, 1]], 30);
