import { setUp, play } from './lessonrig.mjs';
import { LESSONS } from '../../src/learn/course.js';
const s = setUp(LESSONS.get('c9-hill'));
const solve = LESSONS.get('c9-hill').solve;
console.log(JSON.stringify(solve));
await play(s);
console.log(s.refused, s.done, s.lesson.step?.say);
