// @ts-check
/* ---------------------------------------------------------------
   Chapter 5 – Kraninn (the crane): arms are levers, a weight on the
   other side holds a load up, each tool has its job, and a crane
   stacks and moves crates (LEARNING.md §3, lessons 33, 34, 36, 37,
   40). Data only, like chapter S (src/learn/lessons/smidjan.js has
   the record's fields). Every lesson happens in the test hall with
   one of Hannes's ready robots (src/learn/stage.js EXAMPLES): the
   crane – his robot with a Gripur turned to close across a crate –
   the same crane on a long arm, and Kraninn, his forklift with the
   Lyftigaffall and a Lóð on its back. The game sets the crates out
   where the tool comes down (the grab help does the fiddly part,
   D-077/D-083). Every number was played in Node physics with a
   child's uneven presses (tools/test/lessons.test.mjs, D-064):
     36 Rétta verkfærið      (first: before he has lifted with the Gripur,
                             so the guess is a guess) the claw comes down
                             on a crate and comes up empty (the crate is
                             wider than it opens); Hannes puts the Gripur
                             on – it lifts it
     33 Stuttur eða langur?  the crane lifts a crate high on its short
                             arm and leans a little; he drags the long arm
                             onto the short one himself (it takes its
                             place, the Gripur stays on) – the same crate
                             tips the robot over onto its nose
     34 Mótvægið             the long-armed crane tips with the crate;
                             he puts a Lóð on – at the front, under the
                             arm, it tips again (back to the workshop),
                             on Heili's back it holds the crate up (its
                             own card: a crane with its back weight, not
                             S5's seesaw)
     37 Staflarinn           Kraninn scoops a crate with the
                             Lyftigaffall and stacks it on another three
                             squares on, one move at a time: the fork
                             down; under the crate and up; over the other
                             crate and down. A crate set down on the floor
                             is a miss – under it with the fork and up
                             again (after two misses Hannes points at the
                             snail: slow is precise).
                             On a long arm (free play: Kraninn keeps its short
                             one here) the crate swings out past the other
     40 Kranaverkið          (Lokaverk) Kraninn – his to change in the
                             workshop – moves two crates into the floor
                             ring in the taped loop: lifted, or pushed
   Left out: 35 Vegasaltið (the hall's seesaw rests on a hidden weight,
   its seats are a unit wide where a crate is two, and placing crates
   on it needs the hand tool – a level seesaw is a job of its own),
   38 Kassaveggurinn (the hand tool), 39 Píramídinn (a push slides a
   whole stack along – a column and a pyramid alike, at any speed: the
   crates grip each other and the robot's push builds up smoothly, so
   nothing topples; honest on the tilt table, which needs crates on it).
   The Lyftigaffall comes into his tray with the chapter's first lesson
   (src/rewards/gifts.js WAITS); its card follows the Lokaverk
   (src/learn/course.js CHAPTERS). Lesson ids are saved: never rename.
   --------------------------------------------------------------- */

const LIFT = { buttons: ['arm', 'claw', 'reset'] };
const CARRY = { buttons: ['drive', 'pace', 'arm', 'reset'] };
const CRATE_DOWN = { kind: 'crate', at: /** @type {'tool'} */ ('tool'), height: 1.2 };   // a crate where the tool comes down
// Kraninn's two crates: in line with its fork (on its left), one a little ahead, the other three squares on
const FORK_CRATES = [{ kind: 'crate', at: /** @type {'front'} */ ('front'), ahead: 4, side: 2.7 }, { kind: 'crate', at: /** @type {'front'} */ ('front'), ahead: 10, side: 2.7 }];
// the Lokaverk's crates, from the throwing start: one in line with the fork, one off to the right – the ring is behind them
const JOB_CRATES = [{ kind: 'crate', at: /** @type {'front'} */ ('front'), ahead: 4, side: 2.7 }, { kind: 'crate', at: /** @type {'front'} */ ('front'), ahead: 4, side: -2.7 }];
const RING = 2;                          // the floor ring in the taped loop (LAYOUT.throwing.rings): ahead of the throwing start

/** A lift in the hall: open the claw (it points at the open button), arm down, close, arm up. @param {string} say @param {LessonStep['done']} done */
const lift = (say, done) => /** @type {LessonStep} */ ({ say, place: 'hall', allow: LIFT, point: '[data-hold=open]', icon: 'crate', done });

/**
 * The Lokaverk's workshop: the chapter's parts on any free socket, any part off, turned or mirrored, new parts wired by
 * themselves – the weight view, undo and Prófa.
 * @type {LessonStep['allow']}
 */
const BUILD = {
  parts: ['arm-short', 'arm-long', 'servo-disk', 'gripper', 'claw', 'lifter-fork', 'ballast', 'mover-wheel'],
  sockets: null, remove: null, turn: null, mirror: null, wires: null, buttons: ['test', 'undo', 'weight'],
};

/** He presses Prófa in the build screen and goes into the test hall. */
const test = /** @type {LessonStep} */ ({ say: 'test', place: 'build', allow: { buttons: ['test'] }, point: '#test', icon: 'wheel', done: { check: 'visited' } });

/** @type {LessonRecord[]} */
export const KRANINN = [
  {
    id: 'c5-tools', chapter: 'kraninn', tracks: ['E'], kind: 'experiment', band: 1, areas: [], minutes: 6, idea: 'lifter', icon: 'clawClose',
    stage: { robot: 'example:hannes', toys: [CRATE_DOWN] },
    predict: { choose: ['claw', 'gripper'], answer: 'gripper', result: 'answer' },
    steps: [
      { ...lift('claw', { check: 'tried', kind: 'crate' }), guess: true, after: 'small' },
      { say: 'gripper', robot: 'example:crane', place: 'build', allow: { buttons: ['test'] }, point: '#test', icon: 'crate', done: { check: 'visited' } },
      { ...lift('lift', { check: 'tried', kind: 'crate' }), back: 'lift', missed: 'empty' },
    ],
    why: { anim: 'tools' },
    solve: [['lift'], ['hall'], ['lift']],
  },
  {
    id: 'c5-arm', chapter: 'kraninn', tracks: ['E', 'P'], kind: 'experiment', band: 1, areas: [], minutes: 6, idea: 'armLoad', icon: 'arm',
    stage: { robot: 'example:crane', toys: [CRATE_DOWN] },
    predict: { choose: ['shortArm', 'longArm'], answer: 'longArm', result: 'answer' },
    steps: [
      { ...lift('lift', { check: 'holdUp', kind: 'crate', rise: 2, seconds: 2 }), guess: true, after: 'held' },
      // he drags the long arm onto the short one (part 5): it takes its place, the Gripur stays on its end
      { say: 'long', place: 'build', allow: { parts: ['arm-long'], swap: [5] }, point: 'tile:arm-long', icon: 'arm', done: { check: 'added', part: 'arm-long' } },
      test,
      { ...lift('again', { check: 'tipped' }), after: 'tipped' },
    ],
    why: { anim: 'lever' },
    solve: [['lift'], ['swap', 5, 'arm-long'], ['hall'], ['lift']],
  },
  {
    id: 'c5-weight', chapter: 'kraninn', tracks: ['E', 'P'], kind: 'teach', band: 1, areas: [], minutes: 7, idea: 'balance', icon: 'weight',
    stage: { robot: 'example:craneLong', toys: [CRATE_DOWN] },
    predict: { choose: ['atFront', 'atBack'], answer: 'atBack', result: 'answer' },
    steps: [
      { ...lift('lift', { check: 'tipped' }), after: 'tipped' },
      {
        say: 'weight', guess: true, place: 'build', allow: { parts: ['ballast'], sockets: ['1:top-front-left', '2:back'], remove: [7], buttons: ['test', 'undo', 'weight'] },
        point: 'tile:ballast', icon: 'weight', done: { check: 'visited' }, hint: { say: 'back', point: 'tile:ballast', icon: 'weight' },
      },
      { ...lift('again', { check: 'holdUp', kind: 'crate', rise: 2, seconds: 3, tips: true }), back: 'weight', missed: 'again2' },
    ],
    why: { anim: 'counter' },
    solve: [['lift'], ['add', 'ballast', 2, 'back'], ['hall'], ['lift']],
  },
  {
    id: 'c5-stack', chapter: 'kraninn', tracks: ['E', 'P', 'M'], kind: 'play', band: 1, areas: [], minutes: 8, idea: 'lifter', icon: 'crate',
    stage: { robot: 'example:kraninn', toys: FORK_CRATES },
    // one move at a time: the fork down; under the crate and up (it scoops it); over the other crate and down – a crate set
    // down on the floor (the fork is down there too): under it and up again (after two misses, the snail)
    steps: [
      { say: 'down', place: 'hall', allow: CARRY, point: '[data-hold=armDown]', icon: 'armDown', done: { check: 'armMoved', rise: 2 } },
      { say: 'scoop', place: 'hall', allow: CARRY, point: '[data-hold=up]', icon: 'crate', done: { check: 'lifted', kind: 'crate', rise: 0.5 }, hint: { say: 'slow', point: '[data-pace=slow]', icon: 'slow' } },
      { say: 'stack', place: 'hall', allow: CARRY, point: '[data-hold=up]', icon: 'crate', done: { check: 'piled', kind: 'crate', high: 2 }, back: 'scoop', missed: 'fell' },
    ],
    why: { anim: 'stack' },
    solve: [['fork', 0], ['onto', 1]],
  },
  {
    id: 'c5-final', chapter: 'kraninn', tracks: ['E', 'M'], kind: 'build', band: 1, areas: ['count'], minutes: 8, idea: 'design', icon: 'crate',
    stage: { robot: 'example:kraninn', start: 'throwing', toys: JOB_CRATES },
    steps: [
      { say: 'build', place: 'build', allow: BUILD, point: '#test', icon: 'build', done: { check: 'visited' } },
      { say: 'move', place: 'hall', allow: CARRY, point: '[data-hold=up]', icon: 'crate', done: { check: 'delivered', kind: 'crate', ring: RING, count: 2 } },
    ],
    why: { anim: 'crane' },
    // the ring's middle is at (-11, -10): one crate set down left of it, one right
    solve: [['hall'], ['fork', 0], ['to', -12.2, -10], ['fork', 1], ['to', -9.8, -10]],
  },
];
