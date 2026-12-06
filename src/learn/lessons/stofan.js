// @ts-check
/* ---------------------------------------------------------------
   Chapter 0 – Rannsóknastofan (the lab corner): measuring, and
   guessing first (LEARNING.md §3). Data only, like chapter S
   (src/learn/lessons/smidjan.js has the record's fields).
   The lab's tools are real toys in the test hall (src/scenes/
   measure.js; their sums src/sim/measure.js), set out by the stage's
   `tools`:
     1 Málbandið    on the stopwatch's course (a clear run): Hannes's
                    flag drops onto the floor 3–9 squares ahead (a new
                    spot each play: src/learn/stage.js flagOut); the
                    guess card asks how far it is (three numbers, the
                    truth among them: 'f6'); he drives to it and stops –
                    the tape unrolls from where the robot's front stood
                    to where it stopped, counting the squares. A stop
                    more than a square from the flag: "stop by the
                    flag!" – he drives on, and the tape measures again
     2 Skeiðklukkan on its own course (the robot starts left of the pad,
                    glowing arrows show the way, Hannes points at the
                    line): 1, 2 or 3 seconds? The line lies where his
                    robot needs one of those (picked anew each try:
                    `finish`); the stopwatch starts as the robot moves
                    off and stops by itself as its front crosses the
                    finish line (band 1: a circle that fills; band 2:
                    whole seconds)
     3 Rannsóknabók the notebook page itself (src/ui/notebook.js)
   Once a lesson is done its tool stays in the hall for free play
   (src/ui/course.js kit). Every guess goes onto a notebook page beside
   what happened. Lesson ids are saved: never rename.
   --------------------------------------------------------------- */

/**
 * The one step of a measuring lesson: his guess first, then he drives (and may start again) until `done` – a check
 * that measures (src/learn/checks.js). Hannes points at `point`: where to drive to (the finish
 * line), or the arrow forward. `slow`: the line he says instead, with the snail, on a try driven on the snail (the
 * stopwatch's 3 seconds: src/sim/measure.js paceLine).
 * @param {any} done
 * @param {string} [point]
 * @param {string} [slow]
 * @returns {LessonStep[]}
 */
const drive = (done, point = '[data-hold=up]', slow = '') =>
  [{ say: 'drive', guess: true, place: 'hall', allow: { buttons: ['drive', 'reset'] }, point, icon: 'up', done, ...(slow ? { slow: { say: slow, point, icon: 'slow' } } : {}) }];

/** @type {LessonRecord[]} */
export const STOFAN = [
  {
    id: 'c0-tape', chapter: 'stofan', tracks: ['M'], kind: 'measure', band: 1, areas: ['measure'], minutes: 5, idea: 'measure', icon: 'tape',
    stage: { robot: 'his', start: 'finish', tools: { tape: true } },
    predict: { flag: [3, 9], pictures: 'square', result: 'check' },
    steps: [{
      say: 'drive', guess: true, place: 'hall', allow: { buttons: ['drive', 'reset'] }, point: 'hall:flag', icon: 'up',
      done: { check: 'travelled', min: 2, to: 'flag' }, spoilt: { say: 'flag', point: 'hall:flag', icon: 'flag' },
    }],
    why: { anim: 'tape' },
    solve: [['drive', 1, 0, 1.2], ['drive', 0, 0, 3]],
  },
  {
    id: 'c0-clock', chapter: 'stofan', tracks: ['M', 'P'], kind: 'measure', band: 1, areas: ['time'], minutes: 5, idea: 'measure', icon: 'clock',
    stage: { robot: 'his', tools: { clock: 'ring' }, finish: [1, 2, 3] },
    predict: { choose: ['n1', 'n2', 'n3'], ranges: { n1: [0, 1], n2: [2, 2], n3: [3, 99] }, pictures: 'clock', result: 'check' },
    steps: drive({ check: 'timed' }, 'hall:finish', 'driveSlow'),
    why: { anim: 'clock' },
    levels: { 2: { stage: { robot: 'his', tools: { clock: 'seconds' }, finish: [1, 2, 3] } } },   // band 2: the stopwatch shows whole seconds
    solve: [['drive', 1, 0, 4]],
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
