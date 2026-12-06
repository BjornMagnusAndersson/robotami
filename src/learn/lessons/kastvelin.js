// @ts-check
/* ---------------------------------------------------------------
   Chapter 6 – Kastvélin (the thrower): what makes a throw fly where
   you want it (LEARNING.md §3, lessons 41, 43, 44, 45, 46). Data
   only, like chapter S (src/learn/lessons/smidjan.js has the record's
   fields). Every lesson happens in the test hall with a robot that
   has a Kastari (src/sim/throw.js): one tap of the throw button flings
   the ball in its cup about seven squares ahead – a row of glowing
   dots shows where it flew, the last throw's stays faintly beside
   the new one (src/scenes/range.js) – and a ball that comes down in a
   floor ring lights it with a chime (no numbers, D-131). Every number
   was played in Node physics with a child's uneven presses
   (tools/test/lessons.test.mjs, D-064):
     41 Fyrsta kastið    Hannes's throwing robot on the start pad: does
                         the ball fly straight or in an arc? It flies
                         in an arc into the ring ahead – and again with
                         a second ball, which hops into the empty cup
                         from beside the robot
     43 Eldingarpakkinn  the same robot on the lightning pack (⚡3): a
                         turbo throw (6–7 squares from its front); the
                         battery box dropped on it in its place: the
                         same throw, 5 squares – which threw further?
                         (only the power changed: a fair test)
                         (A short throw takes the strong power: a turbo
                         moment, never hot – Orka's long drive runs hot)
     44 Hittu hringinn   from the throwing start, a little more than a
                         throw from the ring in the taped loop: the
                         first throw comes down short – he starts again
                         for a new ball, drives nearer by what the dots
                         showed and throws again until it lights (a
                         miss: start again). Band 2: from the stopwatch's
                         start, the ring off to one side – turn too
     45 Keilukast        at the head of the bowling lane: how many pins
                         does one throw knock? (about four – it comes
                         down among them; the pins knock each other).
                         Then a new ball and a second throw he aims
                         himself (he may turn and drive: knocking pins
                         with the robot is his doing too); a throw that
                         knocks none says so (start again)
     46 Veggurinn        (Lokaverk) he puts a Kastari on the starter
                         himself; from the throwing start, a wall of
                         crates before the ring: does the ball get over
                         it? His first throw shows (its arc clears the
                         wall – and comes down short); then he drives
                         nearer and throws over it into the ring
   Left out: 42 Hornið (the angle) – the Kastari lets its ball go at
   the point of its swing that sets the angle, and a later point also
   means a longer push: a flat throw flies fast and far (about 11
   squares), a steep one slow and short (about 3) – so it would teach
   "flat goes furthest", not "half-way up goes furthest". Honest only
   with a launcher whose whole frame tilts (the same push at every
   angle). And 41's measuring tape: the dots show near and far.
   The chapter's card follows its Lokaverk (src/learn/course.js
   CHAPTERS); the Kastari comes into his tray with the chapter's first
   lesson (src/rewards/gifts.js WAITS), and a lesson lends it before
   that (src/learn/allow.js lends). Lesson ids are saved: never rename.
   --------------------------------------------------------------- */

const THROW = { buttons: ['throw', 'reset'] };
const AIM = { buttons: ['drive', 'pace', 'throw', 'reset'] };
const POINT_THROW = { point: '[data-hold=throw]', icon: 'throw' };

// three crates side by side across the way from the throwing start to the ring in the taped loop: a wall two units high
const WALL = [{ kind: 'crate', at: [-13, -3] }, { kind: 'crate', at: [-11, -3] }, { kind: 'crate', at: [-9, -3] }];
// band 2's aim from the stopwatch's start (the ring off to the left): a turn, a drive nearer, a moment's pause, a throw
const AIM_LEFT = [['drive', 0, 1, 0.3], ['drive', 0, 0, 0.5], ['drive', 1, 0, 0.7], ['drive', 0, 0, 1], ['throw']];

/** He presses Prófa in the build screen and goes into the test hall. */
const test = /** @type {LessonStep} */ ({ say: 'test', place: 'build', allow: { buttons: ['test'] }, point: '#test', icon: 'wheel', done: { check: 'visited' } });

// a throw at the pins: a ball he threw (the robot needn't drive) knocks some over
const KNOCK = { check: 'knocked', kind: 'pin', min: 1, strict: true, drive: false };

/** A new ball: he presses "start again" (the robot back at its start, a ball in its cup). */
const reload = /** @type {LessonStep} */ ({ say: 'reload', place: 'hall', allow: { buttons: ['reset'] }, point: '#reset', icon: 'reset', done: { check: 'restarted' } });

/** @type {LessonRecord[]} */
export const KASTVELIN = [
  {
    id: 'c6-first', chapter: 'kastvelin', tracks: ['P', 'M'], kind: 'experiment', band: 1, areas: [], minutes: 4, idea: 'gravity', icon: 'throw',
    // a second ball lies by the robot's right side on the pad: after the throw it hops into the empty cup
    stage: { robot: 'example:thrower', toys: [{ kind: 'throwBall', at: [3, 11] }] },
    predict: { choose: ['straight', 'arc'], answer: 'arc', result: 'answer' },
    steps: [
      { say: 'throw', guess: true, place: 'hall', allow: THROW, ...POINT_THROW, done: { check: 'thrown' }, after: 'arc' },
      { say: 'again', place: 'hall', allow: THROW, ...POINT_THROW, done: { check: 'thrown' } },
    ],
    why: { anim: 'fling' },
    solve: [['throw'], ['throw']],
  },
  {
    id: 'c6-power', chapter: 'kastvelin', tracks: ['P', 'E'], kind: 'experiment', band: 1, areas: [], minutes: 6, idea: 'powerLevel', icon: 'bolt',
    stage: { robot: 'example:throwerLightning' },
    predict: { choose: ['strong', 'plain'], pictures: 'square', result: 'most' },
    steps: [
      { say: 'throw', guess: true, tally: true, place: 'hall', allow: THROW, ...POINT_THROW, done: { check: 'thrown' }, after: 'far' },
      { say: 'swap', place: 'build', allow: { parts: ['power-aa'], swap: [3] }, point: 'tile:power-aa', icon: 'battery', done: { check: 'added', part: 'power-aa' } },
      test,
      { say: 'again', tally: true, place: 'hall', allow: THROW, ...POINT_THROW, done: { check: 'thrown' } },
    ],
    why: { anim: 'farther' },
    solve: [['throw'], ['swap', 3, 'power-aa'], ['hall'], ['throw']],
  },
  {
    id: 'c6-aim', chapter: 'kastvelin', tracks: ['M', 'P', 'E'], kind: 'measure', band: 1, areas: [], minutes: 7, idea: 'measure', icon: 'flag',
    stage: { robot: 'example:thrower', start: 'throwing' },
    predict: { choose: ['short', 'in', 'long'], result: 'check' },
    steps: [
      { say: 'throw', guess: true, place: 'hall', allow: THROW, ...POINT_THROW, done: { check: 'thrown', ring: 2 }, after: 'short' },
      reload,
      { say: 'nearer', place: 'hall', allow: AIM, point: '[data-hold=up]', icon: 'up', done: { check: 'hit', kind: 'ring', i: 2 }, spoilt: 'missed' },
    ],
    why: { anim: 'aim' },
    levels: { 2: { words: 'b2', stage: { robot: 'example:thrower', start: 'finish' }, solve: [['throw'], ['reset'], ...AIM_LEFT] } },
    solve: [['throw'], ['reset'], ['drive', 1, 0, 0.45], ['drive', 0, 0, 1], ['throw']],
  },
  {
    id: 'c6-pins', chapter: 'kastvelin', tracks: ['P'], kind: 'play', band: 1, areas: [], minutes: 6, idea: 'momentum', icon: 'pin',
    stage: { robot: 'example:thrower', start: 'lane' },
    predict: { choose: ['n1', 'n3', 'n6'], ranges: { n1: [0, 1], n3: [2, 4], n6: [5, 10] }, pictures: 'pin', result: 'check' },
    steps: [
      { say: 'throw', guess: true, place: 'hall', allow: THROW, ...POINT_THROW, done: KNOCK, after: 'fell', spoilt: 'none' },
      reload,
      // a second throw, aimed by himself: he may turn and drive – knocking the pins with the robot is his own doing too
      { say: 'aim', place: 'hall', allow: { buttons: ['drive', 'throw', 'reset'] }, ...POINT_THROW, done: { ...KNOCK, touch: 10 }, spoilt: 'none' },
    ],
    why: { anim: 'hop' },
    solve: [['throw', 6], ['reset'], ['drive', 0, 1, 0.1], ['throw', 6]],
  },
  {
    id: 'c6-wall', chapter: 'kastvelin', tracks: ['E', 'P'], kind: 'build', band: 1, areas: [], minutes: 7, idea: 'design', icon: 'throw',
    stage: { robot: 'starter', start: 'throwing', toys: WALL },
    // his first throw, from where he starts, answers the guess (physics: over the wall, short of the ring); no harder
    // band – from the stopwatch's start (band 2's way to aim with a turn) the ball flies beside the wall, not at it
    predict: { choose: ['over', 'bump'], result: 'check' },
    steps: [
      { say: 'add', place: 'build', allow: { parts: ['thrower'], sockets: ['2:top'], wires: ['3:7'] }, point: 'tile:thrower', icon: 'throw', done: { check: 'added', part: 'thrower' } },
      test,
      { say: 'throw', guess: true, place: 'hall', allow: THROW, ...POINT_THROW, done: { check: 'thrown', wall: 'crate' }, after: 'flew' },
      reload,
      { say: 'over', place: 'hall', allow: AIM, point: '[data-hold=up]', icon: 'up', done: { check: 'hit', kind: 'ring', i: 2 }, spoilt: 'missed' },
    ],
    why: { anim: 'over' },
    solve: [['add', 'thrower', 2, 'top'], ['hall'], ['throw'], ['reset'], ['drive', 1, 0, 0.45], ['drive', 0, 0, 1], ['throw']],
  },
];
