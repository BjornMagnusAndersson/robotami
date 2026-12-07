import '../../src/parts/index.js';
import { LESSONS, atBand } from '../../src/learn/course.js';
import { STEP } from '../../src/sim/world.js';
import { setUp, play } from '../test/lessonrig.mjs';
const T = [0.8, 0.4, 0.25, 0.15];
async function run(name, id, band, script, tail, stopWhen) {
  const s = setUp(LESSONS.get(id), { band });
  await play(s, script);
  const h = s.hall; const st = T.map(() => ({ mark: null, lying: 0, worst: 0, hit: null }));
  for (let i = 0; i < tail / STEP && !stopWhen(s); i++) {
    h.step({ up: 1 });
    const l = h.look.look;
    T.forEach((th, k) => { const m = st[k]; if (!l.going || !m.mark || Math.hypot(l.fx - m.mark.x, l.fz - m.mark.z) > th) { m.mark = { x: l.fx, z: l.fz }; m.lying = 0; } else m.lying++; m.worst = Math.max(m.worst, m.lying); if (m.lying === 60 && m.hit == null) m.hit = i * STEP; });
  }
  console.log(name.padEnd(26), T.map((th, k) => `${th}: worst ${(st[k].worst * STEP).toFixed(2)}s`).join(' | '), '| 1 s-still first reached at', st.map(m => m.hit?.toFixed(1) ?? '-').join('/'));
  h.leave();
}
const hillStop = s => s.done || s.lesson.step.say === 'fix';
await run('FAIL little car', 'c8-hill', 1, [['drive', 0, 0, 0.3]], 6, s => s.lesson.step.say === 'fix');
await run('PASS gears Sterkt', 'c8-gears', 1, [['gear', 2], ['gear', 2], ['hall'], ['drive', 0, 0, 1]], 30, s => s.done);
await run('FAIL gears Hratt', 'c8-gears', 1, [['gear', 2], ['hall'], ['drive', 0, 0, 1]], 8, s => s.lesson.step.say === 'pickHill');
const rec = atBand(LESSONS.get('c8-hill'), 3);
await run('PASS hill b3', 'c8-hill', 3, [['drive', 0, 0, 0.3], ['drive', 1, 0, 16], ...rec.solve.slice(1, 4), ['hall'], ['drive', 0, 0, 0.3]], 20, s => s.done);
