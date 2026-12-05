// @ts-check
/* ---------------------------------------------------------------
   Chapter 1 – Keiluhöllin (the bowling alley): a push passes on – from
   the robot to the pins, from domino to domino, from a ball to the
   pins – and one try can be luck (LEARNING.md §3, lessons 4, 8, 9, 10).
   Data only, like chapter S (src/learn/lessons/smidjan.js has the
   record's fields). Everything is the hall's own: the ten pins, the
   dominoes, the big ball. Where the robot starts (`stage.start`): the
   head of the bowling lane ('lane', straight at the head pin) or the
   stopwatch's course ('finish': a long free floor; the stopwatch stays
   away). Every number was played in Node physics with a child's
   uneven presses (tools/test/lessons.test.mjs, D-064).
     4 Fyrsti skellurinn  he drives at the head pin: does one pin fall,
                          or many? The pins knock each other over.
     8 Mörg köst          three rolls at the pins from the start pad (he
                          aims himself); between them he starts again
                          and the pins stand up. Do as many fall every
                          time? (band 2: five rolls)
     9 Dómínóbilið        a row of dominoes Hannes set up, each gap
                          longer than the one before. He lowers the arm a
                          little (the drive creeps once the claw nears a
                          toy, so the chain runs ahead of the robot) and
                          tips the first: do they all fall? The chain
                          stops at the gap too long to reach.
    10 Keilarinn          the ball, not the robot: he pushes the big ball
                          and stops before the pins – the ball passes the
                          push on. A try where the robot reaches the pins
                          doesn't count: Hannes says so, he starts again.
   Left out for now: 5 Hratt eða hægt and 7 Sanngjörn prófun need a
   slow/fast switch (driven through, any speed knocks 5–10 pins); 6
   Þungt eða létt needs a ball that knocks more pins the heavier it is
   (today a rolled ball knocks one or two, whatever it weighs).
   Lesson ids are saved: never rename.
   --------------------------------------------------------------- */

const DRIVE = { buttons: ['drive', 'reset'] };

/**
 * A roll at the pins (Mörg köst): he aims and drives until pins fall and lie still; what it knocked is kept (tally).
 * @param {string} say
 * @returns {LessonStep}
 */
const roll = say => ({ say, tally: true, place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'pinsDown', min: 1 } });

/** Between two rolls: he presses "start again" (the robot back on the pad, the pins up again). @type {LessonStep} */
const AGAIN = { say: 'again', place: 'hall', allow: { buttons: ['reset'] }, point: '#reset', icon: 'reset', done: { check: 'restarted' } };

/**
 * The steps of Mörg köst: `n` rolls with "start again" between them, the guess before the first.
 * @param {number} n
 * @returns {LessonStep[]}
 */
const rolls = n => Array.from({ length: n }, (_, i) => (i ? [AGAIN, roll(`roll${i + 1}`)] : [{ ...roll('roll1'), guess: true }])).flat();

const AIMS = [0.12, 0.2, 0.05, 0.16, 0.24];   // how long the test's hand turns before each roll (s): aimed a little differently each time

/**
 * Mörg köst played in the tests: `n` rolls, each aimed a little differently (as a hand does), "start again" between.
 * @param {number} n
 */
const rollSolve = n => AIMS.slice(0, n).flatMap((aim, i) => [...(i ? [['reset']] : []), ['drive', 0, -1, aim], ['drive', 1, 0, 2], ['drive', 0, 0, 3]]);

// the domino row (Dómínóbilið): where the claw comes down to 2 units over the floor, the first 1.2 units on, then each
// gap longer (2.0, 2.4, 2.8, 3.2, 3.6) – a falling domino reaches a little past its own height (2.8), so the chain
// stops at the last gap: five fall, the sixth stands
const ROW = [0, 2.0, 4.4, 7.2, 10.4, 14.0].map(d => ({ kind: 'domino', at: /** @type {'tool'} */ ('tool'), height: 2, ahead: 1.2 + d }));

/** @type {LessonRecord[]} */
export const KEILUHOLLIN = [
  {
    id: 'c1-crash', chapter: 'keiluhollin', tracks: ['P'], kind: 'play', band: 1, areas: ['count'], minutes: 5, idea: 'momentum', icon: 'pin',
    stage: { robot: 'his', start: 'lane' },
    predict: { choose: ['n1', 'n9'], ranges: { n1: [0, 1], n9: [2, 10] }, pictures: 'pin', result: 'check' },
    steps: [{ say: 'drive', guess: true, place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'pinsDown', min: 1 } }],
    why: { anim: 'hop' },
    // band 2: how many fall (a count to 10)
    levels: { 2: { words: 'b2', predict: { choose: ['n3', 'n6', 'n10'], ranges: { n3: [0, 4], n6: [5, 8], n10: [9, 10] }, pictures: 'pin', result: 'check' } } },
    solve: [['drive', 1, 0, 2.5], ['drive', 0, 0, 3]],
  },
  {
    id: 'c1-rolls', chapter: 'keiluhollin', tracks: ['M', 'P'], kind: 'measure', band: 1, areas: ['data'], minutes: 7, idea: 'tries', icon: 'bars',
    stage: { robot: 'his' },
    predict: { choose: ['same', 'differ'], result: 'spread' },
    steps: rolls(3),
    why: { anim: 'tries' },
    levels: { 2: { words: 'b2', steps: rolls(5), solve: rollSolve(5) } },   // band 2: five rolls
    solve: rollSolve(3),
  },
  {
    id: 'c1-domino', chapter: 'keiluhollin', tracks: ['P', 'M'], kind: 'experiment', band: 1, areas: ['count'], minutes: 6, idea: 'chain', icon: 'domino',
    stage: { robot: 'his', needs: 'lift', start: 'finish', toys: ROW },
    predict: { choose: ['n6', 'n3'], ranges: { n6: [6, 6], n3: [0, 5] }, pictures: 'domino', result: 'check' },
    steps: [
      { say: 'down', place: 'hall', allow: { buttons: ['arm', 'reset'] }, point: '[data-hold=armDown]', icon: 'armDown', done: { check: 'armMoved', rise: 4.5 } },
      { say: 'push', guess: true, place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'knocked', kind: 'domino', min: 1, touch: 1, near: 0.6 }, spoilt: 'near' },
    ],
    why: { anim: 'domino' },
    // band 2: how many fall (three counts)
    levels: { 2: { words: 'b2', predict: { choose: ['n2', 'n4', 'n6'], ranges: { n2: [0, 2], n4: [3, 5], n6: [6, 6] }, pictures: 'domino', result: 'check' } } },
    solve: [['hold', 'arm', -1, 1.5], ['drive', 1, 0, 1], ['drive', 0, 0, 4]],
  },
  {
    id: 'c1-bowler', chapter: 'keiluhollin', tracks: ['E', 'P'], kind: 'play', band: 1, areas: [], minutes: 6, idea: 'momentum', icon: 'ball',
    stage: { robot: 'his', start: 'lane', toys: [{ kind: 'ball', at: 'front', ahead: 1.5 }] },
    steps: [{ say: 'push', place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'knocked', kind: 'pin', min: 1, touch: 0, strict: true }, spoilt: 'near' }],
    why: { anim: 'hop' },
    solve: [['drive', 1, 0, 0.8], ['drive', 0, 0, 5]],
  },
];
