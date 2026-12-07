import '../../src/parts/index.js';
import { LESSONS } from '../../src/learn/course.js';
import { setUp, play } from '../test/lessonrig.mjs';
const s = setUp(LESSONS.get('c8-grip'));
await play(s, [['drive', 1, 0, 0.3], ['drive', 0, 0, 5], ['reset'], ['drive', 1, 1, 2.8], ['drive', 0, 0, 4]]);
for (let i = 0; i < 6; i++) { await play(s, [['drive', 0, 1, 2]]); const l = s.hall.look.look; console.log(s.lesson.step?.say, i, l.x.toFixed(1), l.z.toFixed(1), l.going, !!s.done); }
const h = (await import('../test/lessonrig.mjs'));
const hall = s.hall; let n = 0, inl = 0;
for (let i = 0; i < 120; i++) { hall.step({ right: 1 }); const l = hall.look.look; if (l.going) n++; if (l.x >= -25 && l.x <= -12.5 && l.z >= 0 && l.z <= 6) inl++; }
console.log('going steps', n, 'in lane', inl);
s.hall.leave();
