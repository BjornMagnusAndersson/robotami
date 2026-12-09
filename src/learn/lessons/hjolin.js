// @ts-check
/* ---------------------------------------------------------------
   Chapter 8 – Hjól og gírar (wheels and gears): what a wheel's size
   does, and what makes a robot slow, fast, straight or grippy
   (LEARNING.md §3, lessons 53–56, 58–60; Gírabekkurinn, 57, and the
   gearing that goes with it wait for a gear bench). Data only, like
   chapter S (src/learn/lessons/smidjan.js has the record's fields).
   The props are the hall's own: the tape, the stopwatch (its line may
   lie a fixed number of squares ahead: `stage.line`), the braking
   straight – with a strip of ice laid over its far end in the grip
   lesson (`tools.grip`) –, the ramp hill and, in the race, Hannes's
   second car in the next lane (`stage.rival`, src/sim/rival.js).
   Hannes's cars are build plates on wheels (src/learn/stage.js
   EXAMPLES: racer, racerBig, lopsided, littleCar, gearCar). Every number was
   played in Node physics (tools/test/hjolin.test.mjs, gear.test.mjs):
     53 Einn hringur    one turn of a wheel, rolled by Hannes's program
                        (▶ drives exactly the wheel's rim round): the
                        small wheels two squares on the tape, then he
                        swaps on the big ones – four squares. Band 2
                        guesses the squares
     54 Stórt hjól,     two cars side by side – his on small wheels,
        lítið hjól      Hannes's on big ones – race 14 squares: the big
                        wheels start slower and win (the small car 2.5 s,
                        the big car 2.2 s, a car length and a half)
     58 Spegilvélmennið Hannes's lopsided car (a big wheel on its left, a
                        small one on its right) curves to the right; he
                        takes the small wheel off and mirrors the big one:
                        it drives straight
     55 Sniglakeppnin   the slowest crossing of the stopwatch's line,
                        never standing still: the snail switch does it
                        (4 s on small wheels, 3 s on big), small or big
                        wheels or more batteries on the hare don't (2 s)
     56 Hraðamælirinn   speed is squares a second: band 1 times the hare
                        and then the snail over 12 squares (2 s, 4 s); band 2
                        and 3 the snail over 3 squares in 1 s, over 12 in
                        4 s – 3 squares a second
     59 Grip            the braking straight: one tap on the arrow and
                        Hannes's car drives itself to the let-go line and
                        lets go (no timing, no steering): on the floor it
                        slides 1 square with a rubbery squeak, on the ice
                        strip 3 with a whoosh (a flag drops where each one
                        stopped), then a quarter of a minute of driving
                        about on the ice. Rubber slides as the floor does,
                        so there is no rubber run
     57 Gírarnir       he gives the wheels a gear (Gírval, src/parts/gear.js) –
                        from band 2 first a race over 13 squares against the
                        same plain car (Hratt wins by a fifth of a second,
                        Sterkt crawls: a try that isn't Hratt sends him back
                        to pick again, Hannes saying what happened), then the
                        steep hill with FIVE crates: no gear and Hratt stall,
                        only Sterkt pushes all five over. The one guess is the
                        hill's (a lesson has one guess); he finishes the
                        chapter's prize on the Lokaverk, the lesson only lends
                        the gear button (allow `gear`)
     60 Brekkan         (Lokaverk) crates over the ramp hill: Hannes's
                        little car (two wheels and a Kúluhjól) gets
                        nowhere, four wheels with a weight over the front
                        wheels get 1, 2 or 3 crates over (band 1, 2, 3).
                        Where the Lóð sits matters (behind the wheels it
                        lifts the nose: 0 crates, even for one): the rings
                        over the front wheels glow green while he holds it,
                        and a miss with it elsewhere makes Hannes say so
   A try that misses says so and the step opens again (the Lokaverk
   gives a hint in two stages) – never a fail. Lesson ids are saved:
   never rename.
   --------------------------------------------------------------- */

import { LAYOUT } from '../../scenes/hall.js';

/** A forward block of `squares` squares (a fraction is fine: the runner measures the real way). */
const F = squares => ({ b: 'forward', squares });

// Hannes's program for one wheel turn: the rim's length, 2π × the wheel's radius, in squares (2 units each), the way the
// robot really rolls it (a Hjól, radius 0.9: exactly 2.83; a Stórhjól, radius 1.3, runs on a little: 3.68 for one turn)
const ONE_TURN = { small: [F(2.827)], big: [F(3.676)] };

/** Only the program button: he taps ▶ and Hannes's program drives. */
const PROGRAM = { buttons: ['programs'] };
/** The hall's drive arrows and "start again". */
const DRIVE = { buttons: ['drive', 'reset'] };

/** @type {LessonStep} */
const TEST = { say: 'test', place: 'build', allow: { buttons: ['test'] }, point: '#test', icon: 'build', done: { check: 'visited' } };
/** Between two slides: he presses "start again" (the robot back on the straight, the strip as it was). @type {LessonStep} */
const AGAIN = { say: 'again', place: 'hall', allow: { buttons: ['reset'] }, point: '#reset', icon: 'reset', done: { check: 'restarted' } };

/**
 * A wheel run with Hannes's program: ▶ drives, the tape counts the squares.
 * @param {string} say
 * @param {Block[]} row
 * @returns {LessonStep}
 */
const roll = (say, row) => ({ say, place: 'hall', allow: PROGRAM, point: '#programGo', icon: 'wheel', row, done: { check: 'travelled', min: 1 }, tally: true });

/** What a drive's turn is called in the mirror lesson: straight on, to the left, to the right (the guess's choices). */
const WAYS = ['lineAhead', 'curveLeft', 'curveRight'];
/** Hannes says "drive further" (he stopped before it could be told), pointing at the drive arrow. @type {LessonLine} */
const FAR = { say: 'far', point: '[data-hold=up]', icon: 'up' };

/**
 * A slide on the braking straight: he taps the arrow once and Hannes's car drives itself to the line at x at full speed and
 * lets go there – the same every time, no timing and no steering for him (done.auto: the hall does it); done once the robot
 * has stopped – how far it slid is kept (tally), and a flag drops where it stopped.
 * @param {string} say
 * @param {number} x
 * @returns {LessonStep}
 */
const slide = (say, x) => ({ say, place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'braked', x, auto: true }, tally: true });

/** The race's toys: the six crates of the hall (the tower by the course's left lane) and the beach ball (before the goal) stand out of the way in the back right corner. */
const AWAY = [...[[19.5, -17], [22.5, -17], [19.5, -20], [22.5, -20], [19.5, -23], [22.5, -23]].map(at => ({ kind: 'crate', at })), { kind: 'ball', at: [21, -12] }];

/** Where a Lóð does the car most good: over the front pair of wheels (the weight presses them down; behind them it lifts the nose – 0 crates over, tools/test/hjolin.test.mjs). */
const BEST = ['1:top-front-left', '1:top-front-right'];

/**
 * The hill's workshop: wheels and weights on any free socket (the places over the front wheels glow green for the Lóð),
 * any part off, turned or mirrored, new wheels wired by themselves – the weight view to look with, undo, and Prófa.
 * @type {LessonStep['allow']}
 */
const FIX = { glow: { ballast: BEST }, parts: ['mover-wheel', 'mover-wheel-big', 'ballast', 'mover-caster'], sockets: null, remove: null, turn: null, mirror: null, wires: null, buttons: ['test', 'undo', 'weight'] };
/** The snail's workshop: the swap of the wheels (a Hjól for a Stórhjól, both of its pair) and more battery boxes. */
const SLOW = { parts: ['mover-wheel', 'power-aa'], swap: [2, 3, 4, 5], sockets: null, buttons: ['test', 'undo'] };

/** Where the hill's crates stand (by how many): at the foot of the slope, in front of the robot. */
const CRATES = [
  [[13, 8.6]],
  [[13, 8.6], [13, 6.2]],
  [[11.9, 8.6], [14.1, 8.6], [13, 6.2]],
].map(spots => spots.map(at => ({ kind: 'crate', at })));
/** What the child does to Hannes's little car: two more wheels on the front sockets and a weight over them. */
const LITTLE_FIXED = [['add', 'mover-wheel', 1, 'left-front'], ['add', 'mover-wheel', 1, 'right-front'], ['add', 'ballast', 1, 'top-front-left']];

/**
 * The hill's steps for `n` crates over its top: Hannes's little car tries first (and can't: it is no miss), then he fixes it;
 * a try that ends without them sends him back to the workshop (after one miss the first hint, after two the second).
 * @param {number} n
 * @returns {{ words?: string, stage: LessonRecord['stage'], steps: LessonStep[] }}
 */
function hill(n) {
  const words = n > 1 ? `b${n}` : undefined;
  /** A drive up the hill with the crates (the same step each time; `more` adds its way back to the workshop). */
  const climb = (say, more = {}) => ({ say, place: /** @type {const} */ ('hall'), allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'hilled', n }, ...more });
  return {
    words, stage: { robot: 'example:littleCar', start: 'climb', toys: CRATES[n - 1] },
    steps: [
      climb('try', { after: { 0: 'stuck' } }),
      {
        say: 'fix', place: 'build', allow: FIX, point: 'tile:mover-wheel', icon: 'build', done: { check: 'visited' },
        hint: [{ say: 'wheels', point: 'tile:mover-wheel', icon: 'wheel' }, { say: 'weight', point: 'tile:ballast', icon: 'weight' }],
        // after a miss with the Lóð somewhere else: over the wheels, where the ring glows
        poor: { part: 'ballast', best: BEST, line: { say: 'overWheels', point: `socket:${BEST[0]}`, icon: 'weight' } },
      },
      climb('again', { back: 'fix', missed: 'stuck2' }),
    ],
  };
}

/** Gírarnir's two workshops: the round menu's gear button on the wheels of Hannes's race car (parts 2 to 5) and on his hill car (2, 3 and the two he fixed it with: 7, 8), and Prófa. */
const GEAR_RACE = { gear: [2, 3, 4, 5], buttons: ['test', 'undo'] };
const GEAR_HILL = { gear: [2, 3, 7, 8], buttons: ['test', 'undo'] };
/** The hill's five crates (the three of the Lokaverk's top band and two further up the slope: tools/test/gear.test.mjs). */
const FIVE = [[11.9, 8.6], [14.1, 8.6], [13, 6.2], [11.9, 3.8], [14.1, 3.8]].map(at => ({ kind: 'crate', at }));
/** The race of Gírarnir's band 2: his car against Hannes's plain one in the next lane, 13 squares, the stopwatch's ring out for it. @type {LessonStep[]} */
const GEAR_RACE_STEPS = [
  { say: 'pickRace', place: 'build', robot: 'example:racer', stays: true, allow: GEAR_RACE, point: 'part:2', icon: 'cogBig', done: { check: 'visited' } },
  {
    say: 'race', place: 'hall', stage: { tools: { clock: 'ring' }, line: 13, rival: 'example:racer' }, toys: AWAY, allow: DRIVE, point: '[data-hold=up]', icon: 'fast',
    done: { check: 'raced', want: 'mine' }, spoilt: { say: 'hold', point: '#reset', icon: 'reset' }, back: 'pickRace', missed: { same: 'raceTie', rival: 'raceSlow' }, after: 'raceWon',
  },
];
/**
 * A drive up the hill with the five crates and the gear car: the first look (no gear yet: it stalls) and each try after a pick.
 * @param {string} say
 * @param {Partial<LessonStep>} more
 * @returns {LessonStep}
 */
const upFive = (say, more) => ({ say, place: 'hall', stage: { start: 'climb' }, toys: FIVE, allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'hilled', n: 5 }, ...more });
/** The hill of Gírarnir (all bands): the five crates and the gear car; a try that gets nowhere sends him back to pick again, after two the strong gear is pointed out. @type {LessonStep[]} */
const GEAR_HILL_STEPS = [
  { say: 'pickHill', guess: true, place: 'build', robot: 'example:gearCar', stays: true, allow: GEAR_HILL, point: 'part:2', icon: 'cogBig', done: { check: 'visited' }, hint: { say: 'hintStrong', point: 'part:2', icon: 'cogBig' } },
  upFive('push', { back: 'pickHill', missed: 'tooHeavy' }),
];

/** The tests' child in bands 2 and 3 of the speed lesson: the snail, then a drive across the line (and a rest for the stopwatch). */
const SNAIL_RUN = [['pace', 'slow'], ['drive', 1, 0, 9], ['drive', 0, 0, 2]];

/** @type {LessonRecord[]} */
export const HJOLIN = [
  {
    id: 'c8-turn', chapter: 'hjolin', tracks: ['M', 'E'], kind: 'measure', band: 1, areas: ['count'], minutes: 6, idea: 'circle', icon: 'wheel',
    stage: { robot: 'example:racer', tools: { tape: true } },
    // the guess: which wheel rolls further in one turn (the tries in this order: small, then big)
    predict: { choose: ['wSmall', 'wBig', 'wSame'], result: 'most' },
    steps: [
      { ...roll('roll', ONE_TURN.small), guess: true, after: { 2: 'sq2' } },
      { say: 'swap', place: 'build', allow: { parts: ['mover-wheel-big'], swap: [2, 3, 4, 5] }, point: 'tile:mover-wheel-big', icon: 'wheel', done: { check: 'added', part: 'mover-wheel-big', total: 4 } },
      TEST,
      roll('roll2', ONE_TURN.big),
    ],
    why: { anim: 'tape' },
    levels: { 2: { words: 'b2', predict: { choose: ['n1', 'n2', 'n3'], ranges: { n1: [0, 1], n2: [2, 2], n3: [3, 99] }, pictures: 'square', result: 'check' } } },
    solve: [['program'], ['swap', 2, 'mover-wheel-big'], ['swap', 4, 'mover-wheel-big'], ['hall'], ['program']],
  },
  {
    id: 'c8-race', chapter: 'hjolin', tracks: ['E', 'P'], kind: 'experiment', band: 1, areas: [], minutes: 7, idea: 'wheelSize', icon: 'fast',
    // his car on small wheels, Hannes's on big ones in the next lane, over 13 squares to the stopwatch's line (the goal's mouth
    // is just behind where Hannes's car brakes, so the crates and the ball stand out of the way)
    stage: { robot: 'example:racer', rival: 'example:racerBig', tools: { clock: 'ring' }, line: 13, toys: AWAY },
    predict: { choose: ['rSmall', 'rBig', 'rSame'], result: 'check' },
    steps: [{
      say: 'go', guess: true, place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'fast', done: { check: 'raced', names: ['rSmall', 'rBig', 'rSame'] },
      spoilt: { say: 'hold', point: '#reset', icon: 'reset' },
    }],
    why: { anim: 'wheels' },
    solve: [['drive', 1, 0, 6], ['drive', 0, 0, 2]],
  },
  {
    id: 'c8-mirror', chapter: 'hjolin', tracks: ['M', 'E'], kind: 'build', band: 1, areas: [], minutes: 6, idea: 'symmetry', icon: 'mirror',
    stage: { robot: 'example:lopsided', start: 'brake' },
    predict: { choose: ['lineAhead', 'curveLeft', 'curveRight'], result: 'check' },
    // the choices' answers as the check reports them: 'straight', 'left', 'right'
    steps: [
      { say: 'drive', guess: true, place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'steered', min: 10, names: WAYS }, spoilt: FAR, after: { curveLeft: 'veerLeft', curveRight: 'veerRight', lineAhead: 'veerNone' } },
      { say: 'off', place: 'build', allow: { remove: [3] }, point: 'part:3', icon: 'remove', done: { check: 'removed', part: 'mover-wheel' } },
      { say: 'mirror', place: 'build', allow: { mirror: [2], wires: ['6:8'] }, point: 'part:2', icon: 'mirror', done: { check: 'pair' } },
      TEST,
      { say: 'drive2', place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'steered', min: 8, names: WAYS, want: 'lineAhead' }, back: 'drive2', missed: 'still', spoilt: FAR },
    ],
    why: { anim: 'mirror' },
    solve: [['drive', 1, 0, 2.2], ['drive', 0, 0, 2], ['remove', 3], ['mirror', 2], ['hall'], ['drive', 1, 0, 2.2], ['drive', 0, 0, 2]],
  },
  {
    id: 'c8-snail', chapter: 'hjolin', tracks: ['E', 'P'], kind: 'build', band: 1, areas: [], minutes: 7, idea: 'speed', icon: 'slow',
    stage: { robot: 'example:racerBig', tools: { clock: 'seconds' }, line: 14 },
    predict: { choose: ['smallWheels', 'snailSwitch', 'manyBatteries'], answer: 'snailSwitch', result: 'answer' },
    steps: [
      { say: 'try', guess: true, place: 'build', allow: SLOW, point: '#test', icon: 'slow', done: { check: 'visited' } },
      {
        say: 'cross', place: 'hall', allow: { buttons: ['drive', 'pace', 'reset'] }, point: '[data-hold=up]', icon: 'slow', done: { check: 'crept', seconds: 3 },
        back: 'try', missed: 'quick', spoilt: { say: 'stopped', point: '#reset', icon: 'reset' }, hint: { say: 'snail', point: '[data-pace=slow]', icon: 'slow' },
      },
    ],
    why: { anim: 'speed' },
    solve: [['hall'], ['pace', 'slow'], ['drive', 1, 0, 8]],
  },
  {
    id: 'c8-speed', chapter: 'hjolin', tracks: ['M', 'P'], kind: 'measure', band: 1, areas: ['time'], minutes: 6, idea: 'speed', icon: 'clock',
    stage: { robot: 'example:racer', tools: { clock: 'seconds' }, line: 12 },
    // band 1: the hare takes 2 seconds over 12 squares – how long does the snail take? (4: half the speed, twice the time)
    predict: { choose: ['n2', 'n4', 'n8'], ranges: { n2: [0, 2], n4: [3, 5], n8: [6, 99] }, pictures: 'clock', result: 'check' },
    steps: [
      { say: 'hareRun', place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'fast', done: { check: 'timed' }, after: { 2: 'hare2' } },
      AGAIN,
      { say: 'snail', place: 'hall', allow: { buttons: ['pace'] }, point: '[data-pace=slow]', icon: 'slow', done: { check: 'paced', slow: true } },
      { say: 'run', guess: true, place: 'hall', allow: { buttons: ['drive', 'reset'] }, point: '[data-hold=up]', icon: 'slow', done: { check: 'timed', slow: true }, back: 'snail', missed: 'notSnail' },
    ],
    why: { anim: 'clock' },
    levels: {
      // band 2: the snail over 3 squares takes 1 second – how many squares in each second?
      2: {
        words: 'b2', stage: { robot: 'example:racer', tools: { clock: 'seconds' }, line: 3 },
        predict: { choose: ['n2', 'n3', 'n4'], ranges: { n2: [2, 2], n3: [3, 3], n4: [4, 4] }, pictures: 'square', result: 'check' },
        steps: [
          { say: 'snail', place: 'hall', allow: { buttons: ['pace'] }, point: '[data-pace=slow]', icon: 'slow', done: { check: 'paced', slow: true } },
          { say: 'run', guess: true, place: 'hall', allow: { buttons: ['drive', 'reset'] }, point: '[data-hold=up]', icon: 'slow', done: { check: 'timed', slow: true, rate: 3 }, back: 'snail', missed: 'notSnail' },
        ],
        solve: SNAIL_RUN,
      },
      // band 3: 12 squares in 4 seconds – shared out evenly, 3 squares each second
      3: { words: 'b3', solve: SNAIL_RUN, stage: { robot: 'example:racer', tools: { clock: 'seconds' }, line: 12 }, steps: [
        { say: 'snail', place: 'hall', allow: { buttons: ['pace'] }, point: '[data-pace=slow]', icon: 'slow', done: { check: 'paced', slow: true } },
        { say: 'run', guess: true, place: 'hall', allow: { buttons: ['drive', 'reset'] }, point: '[data-hold=up]', icon: 'slow', done: { check: 'timed', slow: true, rate: 12 }, back: 'snail', missed: 'notSnail' },
      ] },
    },
    solve: [['drive', 1, 0, 3], ['drive', 0, 0, 3], ['reset'], ['pace', 'slow'], ['drive', 1, 0, 8]],
  },
  {
    id: 'c8-grip', chapter: 'hjolin', tracks: ['P', 'E'], kind: 'experiment', band: 1, areas: ['count'], minutes: 7, idea: 'friction', icon: 'ice',
    stage: { robot: 'example:racer', start: 'brake', tools: { brake: true, grip: true } },
    predict: { choose: ['onFloor', 'onIce'], result: 'most' },            // where does it slide further? (the tries in this order)
    steps: [
      { ...slide('floor', LAYOUT.brake.line.x), guess: true },
      AGAIN,
      { ...slide('ice', LAYOUT.gripLane.letGo), after: 'iceFar' },
      // the fun part is his: a quarter of a minute of driving about on the ice, sliding turns
      { say: 'skate', place: 'hall', allow: DRIVE, point: '[data-hold=left]', icon: 'ice', done: { check: 'skated', seconds: 15 } },
    ],
    why: { anim: 'brake' },
    solve: [['drive', 1, 0, 0.3], ['drive', 0, 0, 5], ['reset'], ['drive', 1, 0, 0.3], ['drive', 0, 0, 6], ['drive', 0, 1, 8], ['drive', 0, -1, 8]],
  },
  {
    id: 'c8-gears', chapter: 'hjolin', tracks: ['E', 'P'], kind: 'experiment', band: 1, areas: ['count'], minutes: 9, idea: 'gears', icon: 'cogBig',
    // band 1: the hill only, five crates and the gear car. He drives it up with no gear first and sees it stall ("too heavy!
    // let's pick a gear") – the guess is asked about what he just saw, then he picks and tries
    stage: { robot: 'example:gearCar' },
    predict: { choose: ['gFast', 'gNone', 'gStrong'], answer: 'gStrong', result: 'answer' },
    steps: [upFive('tryHill', { after: 'stall' }), ...GEAR_HILL_STEPS],
    why: { anim: 'cogs' },
    // band 2 and up (bands 3 to 5 run this too: a number question – "how many seconds slower?", "three times as hard" – would be
    // a second guess, and a lesson has one): the race first (Hratt wins it), then the hill – the guess is asked when the hill
    // opens, after he has seen the fast gear win (the surprise is that it can't push)
    levels: { 2: {
      stage: { robot: 'example:racer' }, steps: [...GEAR_RACE_STEPS, ...GEAR_HILL_STEPS],
      solve: [['gear', 2], ['hall'], ['drive', 1, 0, 6], ['gear', 2], ['gear', 2], ['hall'], ['drive', 0, 0, 1], ['drive', 1, 0, 14]],
    } },
    solve: [['drive', 0, 0, 1], ['drive', 1, 0, 14], ['gear', 2], ['gear', 2], ['hall'], ['drive', 0, 0, 1], ['drive', 1, 0, 14]],
  },
  {
    id: 'c8-hill', chapter: 'hjolin', tracks: ['E'], kind: 'build', band: 1, areas: ['count'], minutes: 9, idea: 'design', icon: 'hill',
    ...hill(1),
    why: { anim: 'job' },
    levels: { 2: hill(2), 3: hill(3) },
    solve: [['drive', 1, 0, 14], ...LITTLE_FIXED, ['hall'], ['drive', 1, 0, 16]],
  },
];
