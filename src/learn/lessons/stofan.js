// @ts-check
/* ---------------------------------------------------------------
   Chapter 0 – Rannsóknastofan (the lab corner): measuring, and
   guessing first (LEARNING.md §3). Data only, like chapter S
   (src/learn/lessons/smidjan.js has the record's fields).
   The lab's own tools – the tape, the flag, the stopwatch – are not
   built yet; until they are, each lesson uses what the hall really
   has (honest stand-ins, the owner's rule D-077):
     1 Málbandið    the squares meter at the bottom of the hall counts;
                    the guess is a number of squares, not a flag
     2 Skeiðklukkan the lesson's check counts the physics steps from
                    moving off to reaching the pins; the seconds show
                    on the notebook page afterwards, not on a clock
     3 Rannsóknabók the notebook page itself (src/ui/notebook.js)
   Every guess goes onto a notebook page beside what happened.
   Lesson ids are saved: never rename.
   --------------------------------------------------------------- */

const PINS_Z = -3;                       // the head pin's line across the hall (src/scenes/hall.js PINS.head)

/** @type {LessonRecord[]} */
export const STOFAN = [
  {
    id: 'c0-tape', chapter: 'stofan', tracks: ['M'], kind: 'measure', band: 1, areas: ['measure'], minutes: 5, idea: 'measure', icon: 'tape',
    stage: { place: 'hall', robot: 'his' },
    predict: { choose: ['n3', 'n6', 'n12'], ranges: { n3: [0, 4], n6: [5, 9], n12: [10, 99] }, pictures: 'square', result: 'check' },
    done: { check: 'travelled', min: 3 },
    hints: ['say', 'say', 'say'],
    why: { anim: 'tape' },
    solve: [['hall'], ['drive', 1, 0, 1.2], ['drive', 0, 0, 3]],
  },
  {
    id: 'c0-clock', chapter: 'stofan', tracks: ['M', 'P'], kind: 'measure', band: 1, areas: ['time'], minutes: 5, idea: 'measure', icon: 'clock',
    stage: { place: 'hall', robot: 'his' },
    predict: { choose: ['n1', 'n3', 'n10'], ranges: { n1: [0, 1], n3: [2, 5], n10: [6, 99] }, pictures: 'clock', result: 'check' },
    done: { check: 'timed', z: PINS_Z },
    hints: ['say', 'say', 'say'],
    why: { anim: 'clock' },
    solve: [['hall'], ['drive', 1, 0, 3]],
  },
  {
    id: 'c0-book', chapter: 'stofan', tracks: ['P', 'M'], kind: 'experiment', band: 1, areas: ['data'], minutes: 5, idea: 'predict', icon: 'book',
    stage: { place: 'hall', robot: 'his' },
    predict: { choose: ['n2', 'n7'], ranges: { n2: [0, 4], n7: [5, 10] }, pictures: 'pin', result: 'check' },
    done: { check: 'pinsDown', min: 1 },
    hints: ['say', 'say', 'say'],
    why: { anim: 'page' },
    solve: [['hall'], ['drive', 0, -1, 0.3], ['drive', 1, 0, 2], ['drive', 0, 0, 4]],
  },
];
