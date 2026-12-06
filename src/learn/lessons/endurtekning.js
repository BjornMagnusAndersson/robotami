// @ts-check
/* ---------------------------------------------------------------
   Chapter 4 – Endurtekning (loops = multiplication): Aftur does the
   same blocks many times – a shorter program, the same trip – and
   doing a hop again and again is multiplying (LEARNING.md §3, lessons
   25, 26 and 29, and the pen's own "why"). Data only, like chapter S
   (src/learn/lessons/smidjan.js has the record's fields). Every lesson
   happens in the lab (Tæknistofan), like chapter 2's: a step's `row`
   is Hannes's program laid for him, and every ▶ starts from the start
   square on a clean floor (src/scenes/labrun.js).
   The robot is Teiknarinn, Hannes's drawing robot (src/learn/stage.js
   EXAMPLES.drawer): the drawing cart with a Pennaarmur in the well
   between its wheels, so its pen draws the very path the program
   takes – a square program draws a square. On a car's front the pen
   swings round every turn and draws round "ears" (D-145): that is
   lesson 2's surprise, with a second pen on the cart's front.
   The grid (src/scenes/lab.js): the start square is column 0, row 3,
   looking up the screen; a right turn faces the right-hand columns.
   Every shape here goes right first, so it lies on the grid.
     25 Ferningurinn   Hannes's square of 8 blocks (guess: a square
                       or stairs?); then the same square with Aftur –
                       his Aftur does it twice (half a square: an L),
                       he picks 4 (band 2: he makes the Aftur himself)
     –  Hvar er        two pens on one cart, one in its middle, one on
        penninn?       its front (guess: which draws the square?):
                       the front one draws ears; then a whole turn on
                       the spot – the middle pen stays on its dot, the
                       front one draws a big circle
     26 Teljum og      the number strip: Aftur 3 of ⬆2 – where does it
        endurtökum     land? (6: 2 + 2 + 2 = 3 × 2); then land on 4
                       with his Aftur (2 × 2, or 4 × 1) (band 2: on 6
                       with Aftur 2 – 2 × 3)
     29 Rétthyrningurinn  Hannes's rectangle, Aftur 2 of [⬆2 ↻ ⬆1 ↻]
                       – how many squares round? (6); then he makes it
                       3 long (band 2: 3 long and 2 wide)
     –  Stóri ferning- (Lokaverk) a square 2 squares a side (the guess
        urinn          says so: how many squares round?) from Hannes's
                       Aftur 4 of ⬆1 – he adds the turn and makes the
                       side 2: 4 × 2 = 8 squares round (band 2: from an
                       empty row, 3 a side, 12). Then the chapter card
   A try that misses says "Næstum!" and the same step opens again
   (after two, its hint) – never a fail; a right shape without an Aftur
   says "Flott! Nú með Aftur!" instead.
   Left out: 27 Hoppdansinn (the lab has no beep block, and the strip's
   numbers don't light up yet), 28 Talnareiturinn (needs the 1–100
   numbers on the lab's floor), 30 Keilnaröðin (the arm block's "down"
   stops over a pin: the pins only fall when the wheels run into them),
   31 Klukkudansinn (Danssmiðjan, L72, does it with the same blocks),
   32 Hraðinn (no "drive for seconds" block). Lesson ids are saved:
   never rename.
   --------------------------------------------------------------- */

/** A forward block (`squares` squares) and the right quarter turn, as his row holds them (src/logic/program.js). */
const F = squares => ({ b: 'forward', squares });
const R = { b: 'turn', dir: 'right', amount: 'quarter' };
/** An Aftur doing `body` `times` times. */
const loop = (times, body) => ({ b: 'repeat', times, body });

/** Only ▶: he watches Hannes's row run. */
const WATCH = { buttons: ['run'] };
/** Hannes points at ▶. */
const RUN = '#labRun';
/** Where Hannes points: the box's block `kind`. */
const box = kind => `#labBox [data-kind="${kind}"]`;
/** Where Hannes points: the block at place `at` of his row ('0', or '0.1': the second block inside the Aftur at 0). */
const block = at => `#labRow [data-at="${at}"]`;
/** His row, changed with blocks `blocks` (palette keys), ▶, the robot home and Hreinsa. */
const make = blocks => ({ blocks, buttons: ['run', 'home', 'clear'] });

// Hannes's square of 1-square sides, written out: 8 blocks
const EIGHT = Array.from({ length: 4 }, () => [F(1), R]).flat();
// the guess of a numbered choice: that many floor squares (src/ui/guesses.js)
const SQUARES = { n3: [3, 3], n4: [4, 4], n5: [5, 5], n6: [6, 6], n8: [8, 8], n10: [10, 10], n12: [12, 12] };
/** The ranges of numbered choices `choose`. @param {string[]} choose */
const ranges = choose => Object.fromEntries(choose.map(c => [c, SQUARES[c]]));

/**
 * A step where he draws a rectangle of `sides` ([long, short]) with an Aftur, his row changed with blocks `blocks`:
 * tried as often as it takes (a try that draws something else says "Næstum!" – the right shape without an Aftur "Flott!
 * Nú með Aftur!" – and the step opens again; after two, its hint).
 * @param {string} say
 * @param {number[]} sides
 * @param {string[]} blocks
 * @param {Partial<LessonStep>} more
 * @returns {LessonStep}
 */
const shape = (say, sides, blocks, more) => ({ say, place: 'lab', icon: 'repeat', allow: make(blocks), done: { check: 'drew', sides, loop: true }, back: say, missed: 'nearly', loopless: 'loop', ...more });

/** The tests' child: ▶ and watch. */
const PLAY = [['run']];

/** @type {LessonRecord[]} */
export const ENDURTEKNING = [
  {
    id: 'c4-square', chapter: 'endurtekning', tracks: ['C', 'M'], kind: 'program', band: 1, areas: ['count'], minutes: 7, idea: 'loop', icon: 'repeat',
    stage: { robot: 'example:drawer', lab: {} },
    // Hannes's 8 blocks: what will the pen draw?
    predict: { choose: ['square', 'stairs'], answer: 'square', result: 'answer' },
    steps: [
      { say: 'watch', guess: true, place: 'lab', row: EIGHT, allow: WATCH, point: RUN, icon: 'play', done: { check: 'drew', sides: [1, 1] }, after: 'eight' },
      shape('fold', [1, 1], ['repeat'], { row: [loop(2, [F(1), R])], point: block(0), hint: { say: 'four', point: block(0), icon: 'repeat' } }),
    ],
    why: { anim: 'loop' },
    // band 2: he makes the Aftur himself from an empty row
    levels: { 2: { words: 'b2', steps: [
      { say: 'watch', guess: true, place: 'lab', row: EIGHT, allow: WATCH, point: RUN, icon: 'play', done: { check: 'drew', sides: [1, 1] }, after: 'eight' },
      shape('fold', [1, 1], ['forward', 'right', 'repeat'], { row: [], point: box('repeat'), hint: { say: 'four', point: box('repeat'), icon: 'repeat' } }),
    ], solve: [...PLAY, ['tap', 'repeat'], ['put', 'forward', [0, 0]], ['put', 'right', [0, 1]], ['times', 0, 4], ['run']] } },
    solve: [...PLAY, ['times', 0, 4], ['run']],
  },
  {
    id: 'c4-ears', chapter: 'endurtekning', tracks: ['E', 'M'], kind: 'experiment', band: 1, areas: [], minutes: 5, idea: 'pivot', icon: 'eye',
    stage: { robot: 'example:twoPens', lab: {} },
    // two pens, one program: which one draws the square?
    predict: { choose: ['frontPen', 'middlePen'], answer: 'middlePen', result: 'answer' },
    steps: [
      { say: 'watch', guess: true, place: 'lab', row: [loop(4, [F(2), R])], allow: WATCH, point: RUN, icon: 'play', done: { check: 'drew', sides: [2, 2] }, after: 'ears' },
      { say: 'spin', place: 'lab', row: [loop(4, [R])], allow: WATCH, point: RUN, icon: 'spin', done: { check: 'spun', quarters: 4 } },
    ],
    why: { anim: 'ears' },
    solve: [...PLAY, ...PLAY],
  },
  {
    id: 'c4-count', chapter: 'endurtekning', tracks: ['M', 'C'], kind: 'program', band: 1, areas: ['count'], minutes: 6, idea: 'times', icon: 'tape',
    stage: { robot: 'example:drawer', lab: { strip: true } },
    // Aftur 3 of ⬆2: on which number does it land?
    predict: { choose: ['n3', 'n5', 'n6'], ranges: ranges(['n3', 'n5', 'n6']), pictures: 'square', result: 'check' },
    steps: [
      { say: 'hop', guess: true, place: 'lab', row: [loop(3, [F(2)])], allow: WATCH, point: RUN, icon: 'play', done: { check: 'landed' }, after: 'six' },
      { say: 'four', place: 'lab', row: [loop(2, [F(1)])], allow: make(['forward', 'repeat']), point: block(0), icon: 'repeat',
        done: { check: 'landed', on: 4, loop: true }, back: 'four', missed: 'nearly', loopless: 'loop', hint: { say: 'twice', point: block('0.0'), icon: 'up' } },
    ],
    why: { anim: 'times' },
    // band 2: on 6 with Aftur 2 – how far each hop? (2 × 3)
    levels: { 2: { words: 'b2', steps: [
      { say: 'hop', guess: true, place: 'lab', row: [loop(3, [F(2)])], allow: WATCH, point: RUN, icon: 'play', done: { check: 'landed' }, after: 'six' },
      { say: 'four', place: 'lab', row: [loop(2, [F(1)])], allow: make(['forward', 'repeat']), point: block('0.0'), icon: 'up',
        done: { check: 'landed', on: 6, loop: true }, back: 'four', missed: 'nearly', loopless: 'loop', hint: { say: 'twice', point: block('0.0'), icon: 'up' } },
    ], solve: [...PLAY, ['number', [0, 0], 3], ['run']] } },
    solve: [...PLAY, ['number', [0, 0], 2], ['run']],
  },
  {
    id: 'c4-rect', chapter: 'endurtekning', tracks: ['M', 'C'], kind: 'program', band: 1, areas: ['count'], minutes: 7, idea: 'perimeter', icon: 'repeat',
    stage: { robot: 'example:drawer', lab: {} },
    // Hannes's rectangle: how many squares round?
    predict: { choose: ['n4', 'n6', 'n8'], ranges: ranges(['n4', 'n6', 'n8']), pictures: 'square', result: 'check' },
    steps: [
      { say: 'watch', guess: true, place: 'lab', row: [loop(2, [F(2), R, F(1), R])], allow: WATCH, point: RUN, icon: 'play', done: { check: 'drew', sides: [2, 1] }, after: 'round' },
      shape('longer', [3, 1], ['forward', 'right', 'repeat'], { point: block('0.0'), icon: 'up', hint: { say: 'which', point: block('0.0'), icon: 'up' } }),
    ],
    why: { anim: 'perimeter' },
    // band 2: 3 long and 2 wide (10 squares round)
    levels: { 2: { words: 'b2', steps: [
      { say: 'watch', guess: true, place: 'lab', row: [loop(2, [F(2), R, F(1), R])], allow: WATCH, point: RUN, icon: 'play', done: { check: 'drew', sides: [2, 1] }, after: 'round' },
      shape('longer', [3, 2], ['forward', 'right', 'repeat'], { point: block('0.0'), icon: 'up', hint: { say: 'which', point: block('0.2'), icon: 'up' } }),
    ], solve: [...PLAY, ['number', [0, 0], 3], ['number', [0, 2], 2], ['run']] } },
    solve: [...PLAY, ['number', [0, 0], 3], ['run']],
  },
  {
    id: 'c4-final', chapter: 'endurtekning', tracks: ['C', 'M'], kind: 'program', band: 1, areas: ['count'], minutes: 8, idea: 'loop', icon: 'repeat',
    stage: { robot: 'example:drawer', lab: {} },
    // a square 2 squares a side: how many squares round? (the question says the side)
    predict: { choose: ['n4', 'n6', 'n8'], answer: 'n8', pictures: 'square', result: 'answer' },
    // Hannes lays the Aftur 4 of ⬆1 (a line 4 long): he adds the turn and makes each side 2
    steps: [shape('make', [2, 2], ['forward', 'left', 'right', 'repeat'], { guess: true, row: [loop(4, [F(1)])], point: block(0), hint: { say: 'recipe', point: block('0.0'), icon: 'up' } })],
    why: { anim: 'loop' },
    // band 2: 3 squares a side (12 round)
    levels: { 2: { words: 'b2', predict: { choose: ['n8', 'n10', 'n12'], answer: 'n12', pictures: 'square', result: 'answer' },
      steps: [shape('make', [3, 3], ['forward', 'left', 'right', 'repeat'], { guess: true, row: [], point: box('repeat'), hint: { say: 'recipe', point: box('repeat'), icon: 'repeat' } })],
      solve: [['tap', 'repeat'], ['put', 'forward', [0, 0]], ['put', 'right', [0, 1]], ['number', [0, 0], 3], ['times', 0, 4], ['run']] } },
    solve: [['put', 'right', [0, 1]], ['number', [0, 0], 2], ['run']],
  },
];
