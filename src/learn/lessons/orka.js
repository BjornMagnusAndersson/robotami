// @ts-check
/* ---------------------------------------------------------------
   Chapter 9 – Orka (power): the power model (D-070: Styrkur ⚡, Afl,
   Orka – src/sim/power.js) taught on purpose, and where power comes
   from (LEARNING.md §3, lessons 61, 64, 65, 66). Data only, like
   chapter S (src/learn/lessons/smidjan.js has the record's fields).
   Its lessons happen in the test hall with Hannes's ready robots
   (src/learn/stage.js EXAMPLES); the checks read the power model
   through the hall's look (src/learn/checks.js live, power, event,
   smooth, crossed). In a lesson Hannes's own power lines are asleep
   (the lesson's lines lead): each step's `after` line says what
   happened. Every number was played in Node physics with a child's
   uneven presses (tools/test/lessons.test.mjs, D-064):
     61 Rafmagnsleiðin   Hannes's robot: the wheels' plug pulled out –
                         the arm still lifts, the robot can't drive; the
                         plug back in and it drives (the missing-wire
                         half is S4's: not again here)
     63 Hærra upp, lengra Hannes's cart (four Frjáls hjól, no motor) set on
                         the hill's three marks and let go: from the
                         low, middle and top mark it rolls down the back
                         slope onto the sand and stops 3, 5 and 6 units
                         past its foot (1, 2 and 3 squares) – the higher,
                         the farther; the tape and the last three stops
                         stay on the sand (src/sim/roll.js)
     64 Sterkasta        the lightning pack (⚡3) on ⚡1 parts: turbo
        rafhlaðan        (17 units/s against 13.5), then after 1.5 s
                         the wheels run hot and stop 2 s; the battery
                         box dropped on it in its place: 3 s and more
                         without a stop
     65 Fleiri hjól?     Hannes's big car (4 bolts of its battery's 5)
                         with two more Hjól on top: 6 of 5 – it sags to
                         68 % (15.7 → 10.7 units/s); a second battery
                         box wired to the car base: 5 + 1, full speed
     66 Sólarsellan      (Lokaverk) the solar car crawls under the
                         shade's sail (tired: 3.3 units/s against 7.5 in
                         the light; the cell stores almost nothing) and
                         speeds up again in the light; with a battery
                         box wired to its wheels it drives through
   Left out: 62 Hversu langt? (a battery box fills up again whenever
   the robot stands still – one second of rest gives eight more
   seconds of driving – so how far a battery gets depends on his
   pauses, not on the battery: the lesson would teach something false
   until a cell that doesn't refill exists). The chapter's card follows
   its Lokaverk (src/learn/course.js CHAPTERS); the lightning pack,
   the burst block and the solar cell come into his tray with the
   chapter's first lesson (src/rewards/gifts.js WAITS). Lesson ids are
   saved: never rename.
   --------------------------------------------------------------- */

const DRIVE = { buttons: ['drive', 'reset'] };

/** He presses Prófa (in the build screen or in Víra) and goes into the test hall. */
const test = (/** @type {'build' | 'wires'} */ place) => /** @type {LessonStep} */ ({ say: 'test', place, allow: { buttons: ['test'] }, point: '#test', icon: 'wheel', done: { check: 'visited' } });

/**
 * A step: set the cart on the hill's mark `mark` (0 = the lowest; one tap on its tile – only that tile is awake, Hannes points
 * at it); done when the robot is held there.
 * @param {string} say
 * @param {number} mark
 * @returns {LessonStep}
 */
const put = (say, mark) => ({ say, place: 'hall', allow: { buttons: [`mark${mark + 1}`] }, point: `#measure .m-mark[data-mark="${mark}"]`, icon: 'hill', done: { check: 'perched', mark } });

/**
 * A step: let the cart go from mark `mark` (the let-go button is the only thing awake, Hannes points at it); done when it has
 * rolled onto the sand and stopped – the tape lies from the slope's foot to its front. `after`: Hannes's line then.
 * @param {number} mark
 * @param {string} [after]
 * @returns {LessonStep}
 */
const letGo = (mark, after) => ({ say: 'let', place: 'hall', allow: { buttons: ['letgo'] }, point: '#drive [data-hold=letgo]', icon: 'letgo', done: { check: 'rolled', mark }, after });

/** The tests' child driving on: full ahead with a little wobble of the steering, a moment's let-go, on again. */
const DRIVING = [['drive', 1, 0, 1.2], ['drive', 1, 0.2, 0.6], ['drive', 0, 0, 0.3], ['drive', 1, 0, 2]];

/** @type {LessonRecord[]} */
export const ORKA = [
  {
    id: 'c9-path', chapter: 'orka', tracks: ['E'], kind: 'experiment', band: 1, areas: [], minutes: 5, idea: 'wire', icon: 'plug',
    stage: { robot: 'example:hannes' },
    predict: { choose: ['allStop', 'armGoes'], answer: 'armGoes', result: 'answer' },
    steps: [
      { say: 'pull', guess: true, place: 'hall', allow: { buttons: ['plugs'], wires: ['3:1'] }, point: '.plug[data-group="1"]', icon: 'unplug', done: { check: 'live', part: 1, on: false } },
      { say: 'lift', place: 'hall', allow: { buttons: ['arm', 'drive'] }, point: '[data-hold=armUp]', icon: 'armUp', done: { check: 'armMoved', rise: 1 }, after: 'still' },
      { say: 'plug', place: 'hall', allow: { buttons: ['plugs'], wires: ['3:1'] }, point: '.plug[data-group="1"]', icon: 'plug', done: { check: 'live', part: 1, on: true } },
      { say: 'drive', place: 'hall', allow: { buttons: ['drive'] }, point: '[data-hold=up]', icon: 'up', done: { check: 'travelled', min: 2 } },
    ],
    why: { anim: 'path' },
    solve: [['plug', 3, 1], ['hold', 'arm', -1, 1.5], ['plug', 3, 1], ['drive', 1, 0, 1.5], ['drive', 0, 0, 1]],
  },
  {
    id: 'c9-hill', chapter: 'orka', tracks: ['P', 'M'], kind: 'experiment', band: 1, areas: [], minutes: 6, idea: 'height', icon: 'hill',
    stage: { robot: 'example:cart', tools: { hill: true } },
    predict: { choose: ['further', 'equal'], answer: 'further', result: 'answer' },
    steps: [
      { ...put('low', 0), guess: true },
      letGo(0, 'lowDone'),
      put('high', 2),
      letGo(2, 'highDone'),
      put('mid', 1),
      letGo(1),
    ],
    why: { anim: 'hill' },
    solve: [['mark', 0], ['letgo'], ['drive', 0, 0, 8], ['mark', 2], ['letgo'], ['drive', 0, 0, 8], ['mark', 1], ['letgo'], ['drive', 0, 0, 8]],
  },
  {
    id: 'c9-hot', chapter: 'orka', tracks: ['E', 'P'], kind: 'experiment', band: 1, areas: [], minutes: 6, idea: 'powerLevel', icon: 'steam',
    stage: { robot: 'example:lightning', start: 'brake' },
    predict: { choose: ['better', 'hot'], answer: 'hot', result: 'answer' },
    steps: [
      { say: 'drive', guess: true, place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'event', kind: 'overheat' }, after: 'hot' },
      { say: 'swap', place: 'build', allow: { parts: ['power-aa'], swap: [3] }, point: 'tile:power-aa', icon: 'battery', done: { check: 'added', part: 'power-aa' } },
      test('build'),
      { say: 'again', place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'smooth', seconds: 3 } },
    ],
    why: { anim: 'hot' },
    solve: [['drive', 1, 0, 2], ['swap', 3, 'power-aa'], ['hall'], ...DRIVING],
  },
  {
    id: 'c9-many', chapter: 'orka', tracks: ['E', 'M'], kind: 'build', band: 1, areas: [], minutes: 6, idea: 'powerShare', icon: 'battery',
    stage: { robot: 'example:bigCar', start: 'brake' },
    predict: { choose: ['faster', 'slower'], answer: 'slower', result: 'answer' },
    steps: [
      { say: 'add', place: 'build', allow: { parts: ['mover-wheel'], sockets: ['1:top-front-left', '1:top-front-right'] }, point: 'tile:mover-wheel', icon: 'wheel', done: { check: 'added', part: 'mover-wheel', total: 2 }, after: 'spin' },
      test('build'),
      { say: 'drive', guess: true, place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'power', state: 'sag' }, after: 'slow' },
      { say: 'wire', robot: 'example:bigCarBox', place: 'wires', allow: { wires: ['8:1'] }, point: 'port:8:out', icon: 'plug', done: { check: 'wire', from: 8, to: 1 } },
      test('wires'),
      { say: 'again', place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'smooth', seconds: 3 } },
    ],
    why: { anim: 'share' },
    solve: [['add', 'mover-wheel', 1, 'top-front-left'], ['add', 'mover-wheel', 1, 'top-front-right'], ['hall'], ['drive', 1, 0, 1.5], ['wire', 8, 1], ['hall'], ...DRIVING],
  },
  {
    id: 'c9-sun', chapter: 'orka', tracks: ['P', 'E'], kind: 'build', band: 1, areas: [], minutes: 7, idea: 'solar', icon: 'sun',
    stage: { robot: 'example:solar', start: 'shade', tools: { shade: true } },
    predict: { choose: ['goes', 'crawls'], result: 'check' },
    steps: [
      { say: 'drive', guess: true, place: 'hall', allow: DRIVE, point: 'hall:shade', icon: 'up', done: { check: 'crossed' }, after: 'crawled' },
      { say: 'add', place: 'build', allow: { parts: ['power-aa'], sockets: null, buttons: ['undo'] }, point: 'tile:power-aa', icon: 'battery', done: { check: 'added', part: 'power-aa' } },
      { say: 'wire', place: 'wires', allow: { wires: ['4:1'] }, point: 'port:4:out', icon: 'plug', done: { check: 'wire', from: 4, to: 1 } },
      test('wires'),
      { say: 'cross', place: 'hall', allow: DRIVE, point: 'hall:shade', icon: 'up', done: { check: 'crossed', strong: true }, back: 'cross', missed: 'crawl' },
    ],
    why: { anim: 'sun' },
    solve: [['drive', 1, 0, 6], ['add', 'power-aa', 1, 'front'], ['wire', 4, 1], ['hall'], ['drive', 1, 0, 3]],
  },
];
