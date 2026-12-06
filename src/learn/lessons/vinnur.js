// @ts-check
/* ---------------------------------------------------------------
   Chapter 10 – Vélmennið vinnur (the robot works): programs that do
   real jobs with what he learned in chapters 1–9 (LEARNING.md §3,
   lessons 67, 68, 69, 72, 73). Data only, like chapter S
   (src/learn/lessons/smidjan.js has the record's fields). Every lesson
   happens in the lab (Tæknistofan), like chapter 2's: the stage's
   `lab` sets out the crates and the gold star, a step's `row` is
   Hannes's program laid for him, and every ▶ starts from the start
   square with the crates back (src/scenes/labrun.js).
   The crate jobs use Hannes's forklift (src/learn/stage.js EXAMPLES:
   his robot with the Lyftigaffall on its arm). Its fork hangs beside
   the robot, off its left side, so the crates stand in a line there
   (1.35 squares left of the start column), not on the grid's squares.
   The arm block's places (src/logic/program.js ARMS): "niður" lowers
   the fork to the floor (or onto a crate under it: it rests there and
   lets go), "fram" lifts it half way – lifting a lowered fork with a
   crate at its tips scoops the crate up (src/sim/grab.js). A crate
   carried half way stays steady; carried right up over the robot it
   swings the robot round when it comes down (tried in Node: 16° off),
   so Hannes's programs carry "fram".
   Every number was played in Node physics (tools/test/lessons.test.mjs):
     67 Staflarinn      Hannes's stacking program lacks its last block:
                        the crate stays up over the other one (guess
                        first: on top, or up in the air?); he adds the
                        arm-down block and it stacks (band 2: two
                        blocks missing – drive on, set it down)
     68 Sendillinn      the courier: three coloured squares glow on the
                        grid (red, green, blue). Which one does
                        Hannes's program reach? (blue – a parcel pops
                        up over it); then he takes a parcel to the red
                        one (straight ahead) and the green one (round a
                        corner) – a square off is "Næstum!", and again.
                        Band 2: no colours – the squares have names,
                        the column's letter, then the row's number
                        (C4; src/scenes/lab.js nameOf): Hannes names
                        one and its column and row light and cross
     69 Marsstilling    a robot far away can't be driven with buttons:
                        the whole row is sent and reaches it 3 seconds
                        later (guess: does it start at once?); then the
                        star round a corner, with a rock in the way
                        (band 2: round the rock)
     72 Danssmiðjan     Hannes's dance [Aftur 2: ↻ ↻] – which way does
                        it face at the end? (the front: two halves make
                        a whole turn); then his own dance with an Aftur
                        that ends on the start square facing the front.
                        His dance goes onto his shelf (band 2: quarters,
                        Aftur 4: ↻)
     73 Lokaverkið      (Lokaverk) the whole job from an empty row, in
                        small steps: lift the crate, then carry it to
                        the far crate and stack it (band 2: a crate wall
                        in the way – round it). Then the chapter card
   Left out: 70 Deilum
   boltunum (the bins come with the throwing job), 71 Keilumeistarinn
   (his own program at the pins runs in the hall already: Forrit,
   D-138, and Keiluforritið, L16). Lesson ids are saved: never rename.
   --------------------------------------------------------------- */

/** A forward block (`squares` squares), a right quarter turn, the arm blocks (src/logic/program.js) as his row holds them. */
const F = squares => ({ b: 'forward', squares });
const R = { b: 'turn', dir: 'right', amount: 'quarter' };
const L = { b: 'turn', dir: 'left', amount: 'quarter' };
const DOWN = { b: 'arm', to: 'floor' }, HALF = { b: 'arm', to: 'middle' };
/** An Aftur doing `body` `times` times. */
const loop = (times, body) => ({ b: 'repeat', times, body });

/** Only ▶: he watches Hannes's row run. */
const WATCH = { buttons: ['run'] };
/** Hannes points at ▶. */
const RUN = '#labRun';
/** Where Hannes points: the box's block `kind`. */
const box = kind => `#labBox [data-kind="${kind}"]`;
/** Where Hannes points: block i of his row. */
const block = i => `#labRow [data-at="${i}"]`;
/** His row, changed with blocks `blocks` (palette keys), ▶ and the robot home. */
const make = blocks => ({ blocks, buttons: ['run', 'home', 'clear'] });

// the crates of the stacking jobs ([column, row]): A in front of the fork, B where a crate carried two squares on comes down
const A = [-1.35, -1], B = [-1.35, -2.15];
// the Lokaverk: B a square further on; band 2: a crate wall where the straight way would put it down, and B round it
const FAR = [-1.35, -3.15], WALL = [-1.35, -2.15], ROUND = [-3.55, -2.85];

// Sendillinn's squares ([column, row]; the start square is [0, 3], E2): band 1 the coloured ones – red straight ahead
// (E6: Áfram 4), green round a corner (B4: 2, left, 3), blue where Hannes's program goes (G5: 3, right, 2); band 2 named
// ones – C4 where Hannes's goes (2, left, 2), then G3 (1, right, 2) and D7 (5, left, 1)
const RED = [0, -1], GREEN = [-3, 1], BLUE = [2, 0];
const C4 = [-2, 1], G3 = [2, 2], D7 = [-1, -2];
/** The courier's own delivery to square `at`: from an empty row, as often as it takes (a square off: "Næstum!"). */
const toSpot = (say, at, point, hint) => /** @type {LessonStep} */ ({
  say, place: 'lab', row: [], allow: make(['forward', 'left', 'right']), point, icon: 'parcel', done: { check: 'reached', at }, back: say, missed: 'missed', close: 'nearly', hint,
});

/** The tests' child: ▶ and watch. */
const PLAY = [['run']];

/** @type {LessonRecord[]} */
export const VINNUR = [
  {
    id: 'c10-stack', chapter: 'vinnur', tracks: ['C', 'E'], kind: 'program', band: 1, areas: [], minutes: 8, idea: 'program', icon: 'crate',
    stage: { robot: 'example:forklift', lab: { crates: [A, B] } },
    // Hannes's program lacks its last block: does the crate end up on the other one, or up in the air?
    predict: { choose: ['stack', 'up'], result: 'check' },
    steps: [
      { say: 'watch', guess: true, place: 'lab', row: [DOWN, F(1), HALF, F(2)], allow: WATCH, point: RUN, icon: 'play', done: { check: 'stacked' }, after: 'forgot' },
      { say: 'fix', place: 'lab', allow: make(['arm']), point: box('arm'), icon: 'armDown', done: { check: 'stacked', on: 1 }, back: 'fix', missed: 'missed', hint: { say: 'end', point: block(3), icon: 'armDown' } },
    ],
    why: { anim: 'stacker' },
    // band 2: two blocks missing – drive on with it, set it down
    levels: { 2: { words: 'b2', steps: [
      { say: 'watch', guess: true, place: 'lab', row: [DOWN, F(1), HALF], allow: WATCH, point: RUN, icon: 'play', done: { check: 'stacked' }, after: 'forgot' },
      { say: 'fix', place: 'lab', allow: make(['forward', 'arm']), point: box('forward'), icon: 'up', done: { check: 'stacked', on: 1 }, back: 'fix', missed: 'missed', hint: { say: 'end', point: block(2), icon: 'armDown' } },
    ], solve: [...PLAY, ['tap', 'forward'], ['number', 3, 2], ['tap', 'arm'], ['run']] } },
    solve: [...PLAY, ['tap', 'arm'], ['run']],
  },
  {
    id: 'c10-courier', chapter: 'vinnur', tracks: ['M', 'C'], kind: 'program', band: 1, areas: ['count'], minutes: 8, idea: 'program', icon: 'parcel',
    stage: { robot: 'example:hannes', lab: { spots: [RED, GREEN, BLUE], coloured: true } },
    // which coloured square does Hannes's program reach? (it delivers the first parcel there)
    predict: { choose: ['red', 'green', 'blue'], squares: { red: RED, green: GREEN, blue: BLUE }, answer: 'blue', result: 'answer' },
    steps: [
      { say: 'watch', guess: true, place: 'lab', row: [F(3), R, F(2)], allow: WATCH, point: RUN, icon: 'play', done: { check: 'reached' }, after: 'first' },
      { ...toSpot('one', RED, box('forward'), { say: 'count', point: box('forward'), icon: 'up' }), after: 'got' },
      toSpot('two', GREEN, box('left'), { say: 'turn', point: box('left'), icon: 'turnLeft' }),
    ],
    why: { anim: 'cross' },
    // band 2: the squares by name, no colours – Hannes's program to C4, then his own to G3 and D7
    levels: { 2: { words: 'b2', stage: { robot: 'example:hannes', lab: { spots: [C4, G3, D7], coloured: false } },
      predict: { choose: ['G4', 'C4', 'E6'], answer: 'C4', result: 'answer' }, steps: [
        { say: 'watch', guess: true, place: 'lab', row: [F(2), L, F(2)], allow: WATCH, point: RUN, icon: 'play', done: { check: 'reached' }, after: 'first' },
        { ...toSpot('one', G3, box('forward'), { say: 'name', point: box('right'), icon: 'turnRight' }), after: 'got' },
        toSpot('two', D7, box('forward'), { say: 'name', point: box('left'), icon: 'turnLeft' }),
      ], solve: [...PLAY, ['tap', 'forward'], ['tap', 'right'], ['tap', 'forward'], ['number', 2, 2], ['run'], ['tap', 'forward'], ['number', 0, 5], ['tap', 'left'], ['tap', 'forward'], ['run']] } },
    solve: [...PLAY, ['tap', 'forward'], ['number', 0, 4], ['run'], ['tap', 'forward'], ['number', 0, 2], ['tap', 'left'], ['tap', 'forward'], ['number', 2, 3], ['run']],
  },
  {
    id: 'c10-mars', chapter: 'vinnur', tracks: ['C'], kind: 'program', band: 1, areas: ['count'], minutes: 7, idea: 'program', icon: 'mars',
    stage: { robot: 'example:hannes', lab: { goal: [-2, 0], crates: [[0, -2]], delay: 3 } },
    // when does the robot on Mars start, once he presses ▶?
    predict: { choose: ['now', 'later'], answer: 'later', result: 'answer' },
    steps: [
      { say: 'send', guess: true, place: 'lab', row: [F(3)], allow: WATCH, point: RUN, icon: 'mars', done: { check: 'ran' }, after: 'late' },
      { say: 'plan', place: 'lab', allow: make(['forward', 'left', 'right']), point: box('left'), icon: 'star', done: { check: 'ran', to: 'goal' }, back: 'plan', missed: 'missed', hint: { say: 'turn', point: box('left'), icon: 'turnLeft' } },
    ],
    why: { anim: 'signal' },
    // band 2: a rock straight ahead – round it to the star (left, on, right, on)
    levels: { 2: { words: 'b2', stage: { robot: 'example:hannes', lab: { goal: [-2, -1], crates: [[0, 0]], delay: 3 } }, steps: [
      { say: 'send', guess: true, place: 'lab', row: [F(1)], allow: WATCH, point: RUN, icon: 'mars', done: { check: 'ran' }, after: 'late' },
      { say: 'plan', place: 'lab', row: [], allow: make(['forward', 'left', 'right']), point: box('left'), icon: 'star', done: { check: 'ran', to: 'goal' }, back: 'plan', missed: 'missed', hint: { say: 'turn', point: box('left'), icon: 'turnLeft' } },
    ], solve: [...PLAY, ['tap', 'left'], ['tap', 'forward'], ['number', 1, 2], ['tap', 'right'], ['tap', 'forward'], ['number', 3, 4], ['run']] } },
    solve: [...PLAY, ['tap', 'left'], ['tap', 'forward'], ['number', 2, 2], ['run']],
  },
  {
    id: 'c10-dance', chapter: 'vinnur', tracks: ['C', 'M'], kind: 'program', band: 1, areas: ['count'], minutes: 7, idea: 'pattern', icon: 'dance', keep: true,
    stage: { robot: 'example:hannes', lab: {} },
    // Hannes's dance turns half way round twice: which way does it face at the end?
    predict: { choose: ['front', 'back'], answer: 'front', result: 'answer' },
    steps: [
      { say: 'watch', guess: true, place: 'lab', row: [loop(2, [R, R])], allow: WATCH, point: RUN, icon: 'dance', done: { check: 'ran' }, after: 'whole' },
      { say: 'make', place: 'lab', row: [], allow: make(['forward', 'left', 'right', 'repeat', 'say']), point: box('repeat'), icon: 'repeat',
        done: { check: 'home', loop: true }, back: 'make', missed: 'away', hint: { say: 'back', point: box('repeat'), icon: 'repeat' } },
    ],
    why: { anim: 'quarters' },
    // band 2: quarter turns – four of them make the whole turn
    levels: { 2: { words: 'b2', steps: [
      { say: 'watch', guess: true, place: 'lab', row: [loop(4, [R])], allow: WATCH, point: RUN, icon: 'dance', done: { check: 'ran' }, after: 'whole' },
      { say: 'make', place: 'lab', row: [], allow: make(['forward', 'left', 'right', 'repeat', 'say']), point: box('repeat'), icon: 'repeat',
        done: { check: 'home', loop: true }, back: 'make', missed: 'away', hint: { say: 'back', point: box('repeat'), icon: 'repeat' } },
    ] } },
    solve: [...PLAY, ['tap', 'repeat'], ['put', 'left', [0, 0]], ['put', 'left', [0, 1]], ['tap', 'say'], ['run']],
  },
  {
    id: 'c10-final', chapter: 'vinnur', tracks: ['C', 'E', 'M'], kind: 'build', band: 1, areas: [], minutes: 8, idea: 'program', icon: 'crate',
    stage: { robot: 'example:forklift', lab: { crates: [A, FAR] } },
    steps: [
      { say: 'lift', place: 'lab', row: [], allow: make(['forward', 'arm']), point: box('arm'), icon: 'armHalf', done: { check: 'stacked', want: 'up' }, back: 'lift', missed: 'missed', hint: { say: 'scoop', point: box('arm'), icon: 'armDown' } },
      { say: 'carry', place: 'lab', allow: make(['forward', 'arm']), point: box('forward'), icon: 'crate', done: { check: 'stacked', on: 1 }, back: 'carry', missed: 'missed', hint: { say: 'down', point: box('arm'), icon: 'armDown' } },
    ],
    why: { anim: 'job' },
    // band 2: a crate wall where the straight way goes – round it (left, on, right) to the far crate
    levels: { 2: { words: 'b2', stage: { robot: 'example:forklift', lab: { crates: [A, WALL, ROUND] } }, steps: [
      { say: 'lift', place: 'lab', row: [], allow: make(['forward', 'arm']), point: box('arm'), icon: 'armHalf', done: { check: 'stacked', want: 'up' }, back: 'lift', missed: 'missed', hint: { say: 'scoop', point: box('arm'), icon: 'armDown' } },
      { say: 'carry', place: 'lab', allow: make(['forward', 'left', 'right', 'arm']), point: box('left'), icon: 'crate', done: { check: 'stacked', on: 2 }, back: 'carry', missed: 'missed', hint: { say: 'round', point: box('left'), icon: 'turnLeft' } },
    ], solve: [['tap', 'arm'], ['tap', 'forward'], ['tap', 'arm'], ['arm', 2, 'middle'], ['run'],
      ['tap', 'left'], ['tap', 'forward'], ['tap', 'right'], ['tap', 'forward'], ['number', 6, 2], ['tap', 'arm'], ['run']] } },
    solve: [['tap', 'arm'], ['tap', 'forward'], ['tap', 'arm'], ['arm', 2, 'middle'], ['run'], ['tap', 'forward'], ['number', 3, 3], ['tap', 'arm'], ['run']],
  },
];
