// @ts-check
/* ---------------------------------------------------------------
   Chapter 0 – Rannsóknastofan (the lab corner): measuring, and
   guessing first (LEARNING.md §3). Data only, like chapter S
   (src/learn/lessons/smidjan.js has the record's fields).
   The lab's tools are real toys in the test hall (src/scenes/
   measure.js; their sums src/sim/measure.js), set out by the stage's
   `tools`:
     1 Málbandið    he puts a flag on the floor where he thinks the
                    robot will stop (the guess: 'f7' = 7 squares), drives
                    and stops – the tape unrolls from where the robot's
                    front stood to where it stopped, counting the squares
     2 Skeiðklukkan on its own course (the robot starts left of the pad,
                    glowing arrows show the way, Hannes points at the
                    line): the stopwatch starts as the robot moves off
                    and stops by itself as its front crosses the finish
                    line (band 1: a circle that fills; band 2: whole
                    seconds)
     3 Rannsóknabók the notebook page itself (src/ui/notebook.js)
   Once a lesson is done its tool stays in the hall for free play
   (src/ui/course.js kit). Every guess goes onto a notebook page beside
   what happened. Lesson ids are saved: never rename.
   --------------------------------------------------------------- */

/**
 * The one step of a measuring lesson: his guess first, then he drives (and may start again) until `done` – a check
 * that measures (src/learn/checks.js). Hannes points at `point`: where to drive to (the flag he put down, the finish
 * line), or the arrow forward.
 * @param {any} done
 * @param {string} [point]
 * @returns {LessonStep[]}
 */
const drive = (done, point = '[data-hold=up]') => [{ say: 'drive', guess: true, place: 'hall', allow: { buttons: ['drive', 'reset'] }, point, icon: 'up', done }];

/** @type {LessonRecord[]} */
export const STOFAN = [
  {
    id: 'c0-tape', chapter: 'stofan', tracks: ['M'], kind: 'measure', band: 1, areas: ['measure'], minutes: 5, idea: 'measure', icon: 'tape',
    stage: { robot: 'his', tools: { tape: true } },
    predict: { flag: true, pictures: 'square', result: 'check' },
    steps: drive({ check: 'travelled', min: 2 }, 'hall:flag'),
    why: { anim: 'tape' },
    solve: [['drive', 1, 0, 1.2], ['drive', 0, 0, 3]],
  },
  {
    id: 'c0-clock', chapter: 'stofan', tracks: ['M', 'P'], kind: 'measure', band: 1, areas: ['time'], minutes: 5, idea: 'measure', icon: 'clock',
    stage: { robot: 'his', tools: { clock: 'ring' } },
    predict: { choose: ['n1', 'n3', 'n10'], ranges: { n1: [0, 1], n3: [2, 5], n10: [6, 99] }, pictures: 'clock', result: 'check' },
    steps: drive({ check: 'timed' }, 'hall:finish'),
    why: { anim: 'clock' },
    levels: { 2: { stage: { robot: 'his', tools: { clock: 'seconds' } } } },   // band 2: the stopwatch shows whole seconds
    solve: [['drive', 1, 0, 3]],
  },
  {
    id: 'c0-book', chapter: 'stofan', tracks: ['P', 'M'], kind: 'experiment', band: 1, areas: ['data'], minutes: 5, idea: 'predict', icon: 'book',
    stage: { robot: 'his' },
    predict: { choose: ['n2', 'n7'], ranges: { n2: [0, 4], n7: [5, 10] }, pictures: 'pin', result: 'check' },
    steps: drive({ check: 'pinsDown', min: 1 }),
    why: { anim: 'page' },
    solve: [['drive', 0, -1, 0.3], ['drive', 1, 0, 2], ['drive', 0, 0, 4]],
  },
];
