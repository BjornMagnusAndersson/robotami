import '../../src/parts/index.js';
import { LESSONS } from '../../src/learn/course.js';
import { setUp, play } from '../test/lessonrig.mjs';
const l = LESSONS.get('c8-grip'), s = setUp(l, { band: 1 });
for (const action of s.lesson.record.solve) { await play(s, [action]); console.log(JSON.stringify(action), s.lesson.step?.say, s.hall?.look.look.x.toFixed(1), !!s.done); }
await play(s, []);
s.hall?.leave();
