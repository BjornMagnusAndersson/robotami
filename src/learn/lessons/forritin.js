// @ts-check
/* ---------------------------------------------------------------
   Chapter 2 – Fyrstu forritin (first programs): a program is a list of
   steps the robot does exactly as written – not what we meant
   (LEARNING.md §3, lessons 11–17). Data only, like chapter S
   (src/learn/lessons/smidjan.js has the record's fields). Every lesson
   happens in the lab (Tæknistofan, D-106) with Hannes's own little
   robot (src/learn/stage.js EXAMPLES.hannes, the starter in his
   colours) – Keiluforritið in the test hall, all the others in the lab.
   The stage's `lab` sets out the lesson's things on the grid:
   the gold star it drives to (`goal`: [column, row]), crates
   (`crates`: [column, row] each – a robot that drives into one pushes
   it away, funny and seen), and the number strip (`strip`: the squares
   straight ahead numbered 0, 1, 2 … from the start square). A step's
   `row` is the row of blocks laid for him as it opens – Hannes's
   program, often with a block missing or wrong; `blocks` in its gate
   is the box's blocks he may use (src/learn/allow.js). In a lesson
   every ▶ starts from the start square with the crates back on their
   squares, and nothing of the lab is saved (src/scenes/labrun.js).
   The grid (src/scenes/lab.js): the start square is column 0, row 3,
   looking up the screen (towards row −4); a left turn faces column −4.
   A robot's nose reaches almost a square in front of the square it
   stands on (the starter's: 1.95 units), so a crate stands two squares
   or more from where a right program stops facing it, and the last row
   (−4) is out of reach straight ahead (the rim): 6 squares at most.
   Worked examples fade over the chapter (LEARNING §1 P6): watch
   Hannes's program → fill one gap → make his own.
     11 Forritaðu Hannes  Hannes's program lacks a turn: his robot
                          drives straight into a crate (guess first:
                          the star or the crate?); he puts the turn in
                          and it reaches the star
     12 Fyrstu skrefin    how far does Áfram 1 go? (guess, then watch:
                          one square); then the star 4 squares ahead –
                          he counts and picks the number (band 2: 6,
                          two blocks: 5 and 1)
     13 Talnalínan        the number strip: Áfram 3 and Áfram 2 – where
                          does it land? (5); then make it land on 6
     14 Beygjan           the robot starts turned round, facing him
                          (down the screen), and the star waits round a
                          corner on the screen's right: which way must it
                          turn? (left – the robot's left is the screen's
                          right); Hannes's row drives to the corner, he
                          adds the turn and the drive; then a whole
                          turn: four quarter turns round (band 2: two
                          corners, both left)
     15 Danspartý         Hannes's dance ↺ ↻ ↺ – he carries it on: the
                          dance repeats (AB-AB-AB; band 2 ABB-ABB-AB),
                          a say block may join in. No guess: the next
                          move is plain to see. His dance goes onto
                          his shelf
     16 Keiluforritið     in the test hall, at the head of the bowling
                          lane: Hannes's program at the pins, run three
                          times with "start again" between – do the
                          same pins fall every time? (They do: the
                          program does exactly the same each time; his
                          hand rolls in Mörg köst never did.) The
                          program row opens by itself, he taps ▶
     17 Villuveiðar       the Lokaverk: Hannes's program drives into
                          the crates instead of to the star – one number
                          is wrong (band 2: one turn); he finds it by
                          the trail and fixes it. Then the chapter card
   Lesson ids are saved: never rename.
   --------------------------------------------------------------- */

/** A forward block (`squares` squares) and the quarter turns, as his row holds them (src/logic/program.js). */
const F = squares => ({ b: 'forward', squares });
const L = { b: 'turn', dir: 'left', amount: 'quarter' }, R = { b: 'turn', dir: 'right', amount: 'quarter' };

/** Only ▶: he watches Hannes's row run. */
const WATCH = { buttons: ['run'] };
/** His own row: the moving blocks (and their numbers), ▶, the robot home and Hreinsa. */
const MAKE = { blocks: ['forward', 'left', 'right'], buttons: ['run', 'home', 'clear'] };
/** Hannes points at ▶. */
const RUN = '#labRun';
/** Where Hannes points: the box's block `kind`. */
const box = kind => `#labBox [data-kind="${kind}"]`;
/** Where Hannes points: block i of his row. */
const block = i => `#labRow [data-at="${i}"]`;

/**
 * A step where he makes the robot reach the gold star his own way: tried as often as it takes (a try that stops off the
 * star says `missed` and the step opens again; after two, its hint).
 * @param {string} say
 * @param {Partial<LessonStep>} more
 * @returns {LessonStep}
 */
const toStar = (say, more) => ({ say, place: 'lab', allow: MAKE, icon: 'star', done: { check: 'ran', to: 'goal' }, back: say, missed: 'missed', ...more });

/** The tests' child: ▶ and watch. */
const PLAY = [['run']];

// Keiluforritið: Hannes's program from the head of the lane – 5, 2 and 1 squares straight through the pins, and a cheer.
// Its last short block pushes on through the back row: all ten fall on every run (tried in Node with a child's
// different waits before ▶; a run that ends at the back row instead – 5 and 3, 4 and 4 – leaves a pin standing now and then)
const BOWL = [F(5), F(2), F(1), { b: 'say', line: 'yay' }];
/** A run of Hannes's program at the pins: its row opens by itself, he taps ▶; once the pins lie still, what fell is kept (tally). */
const shot = say => /** @type {LessonStep} */ ({ say, tally: true, place: 'hall', allow: { buttons: ['programs'] }, point: '#programGo', icon: 'play', done: { check: 'pinsDown', min: 1 } });
/** Between two runs: "start again" (the robot back at the lane's head, the pins up again). @type {LessonStep} */
const AGAIN = { say: 'again', place: 'hall', allow: { buttons: ['reset'] }, point: '#reset', icon: 'reset', done: { check: 'restarted' } };

// Beygjan: Hannes's row drives to the corner; he adds the turn and the drive to the star (Hannes points at the end of his
// row, never at a turn: which way is the guess), then a whole turn round from quarters
const CORNER = toStar('turn', { guess: true, row: [F(1)], point: '#labRow', icon: 'star', hint: { say: 'then', point: '#labRow', icon: 'up' } });
const SPIN = /** @type {LessonStep} */ ({ say: 'spin', place: 'lab', row: [], allow: { blocks: ['left', 'right'], buttons: ['run', 'home', 'clear'] }, point: box('right'), icon: 'spin',
  done: { check: 'spun', quarters: 4 }, back: 'spin', missed: 'round', hint: { say: 'four', point: box('right'), icon: 'spin' } });

/** @type {LessonRecord[]} */
export const FORRITIN = [
  {
    id: 'c2-hannes', chapter: 'forritin', tracks: ['C'], kind: 'teach', band: 1, areas: [], minutes: 6, idea: 'program', icon: 'robot',
    stage: { robot: 'example:hannes', lab: { goal: [-2, 1], crates: [[0, -1]] } },
    // where does Hannes's robot go – to the star, or into the crate? (his program lacks its turn)
    predict: { choose: ['goal', 'crate'], result: 'check' },
    steps: [
      { say: 'watch', guess: true, place: 'lab', row: [F(2), F(2)], allow: WATCH, point: RUN, icon: 'play', done: { check: 'ran' }, after: 'oops' },
      toStar('fix', { point: box('left'), icon: 'turnLeft', hint: { say: 'here', point: block(1), icon: 'turnLeft' } }),
    ],
    why: { anim: 'literal' },
    solve: [...PLAY, ['put', 'left', 1], ['run']],
  },
  {
    id: 'c2-steps', chapter: 'forritin', tracks: ['C', 'M'], kind: 'program', band: 1, areas: ['count'], minutes: 6, idea: 'program', icon: 'up',
    stage: { robot: 'example:hannes', lab: { goal: [0, -1] } },
    // how far does Áfram 1 go?
    predict: { choose: ['n1', 'n2', 'n3'], ranges: { n1: [1, 1], n2: [2, 2], n3: [3, 3] }, pictures: 'square', result: 'check' },
    steps: [
      { say: 'one', guess: true, place: 'lab', row: [F(1)], allow: WATCH, point: RUN, icon: 'up', done: { check: 'landed' }, after: 'oneSquare' },
      toStar('count', { point: block(0), icon: 'up', hint: { say: 'four', point: block(0), icon: 'up' } }),
    ],
    why: { anim: 'steps' },
    // band 2: the star 6 squares ahead – more than one block goes (5 and 1)
    levels: { 2: { words: 'b2', stage: { robot: 'example:hannes', lab: { goal: [0, -3] } }, solve: [...PLAY, ['number', 0, 5], ['tap', 'forward'], ['run']] } },
    solve: [...PLAY, ['number', 0, 4], ['run']],
  },
  {
    id: 'c2-line', chapter: 'forritin', tracks: ['M', 'C'], kind: 'program', band: 1, areas: ['count'], minutes: 6, idea: 'numberLine', icon: 'tape',
    stage: { robot: 'example:hannes', lab: { strip: true } },
    // Áfram 3 and Áfram 2: on which number does it land?
    predict: { choose: ['n4', 'n5', 'n6'], ranges: { n4: [4, 4], n5: [5, 5], n6: [6, 6] }, pictures: 'square', result: 'check' },
    steps: [
      { say: 'hop', guess: true, place: 'lab', row: [F(3), F(2)], allow: WATCH, point: RUN, icon: 'play', done: { check: 'landed' }, after: 'five' },
      { say: 'six', place: 'lab', allow: MAKE, point: block(1), icon: 'up', done: { check: 'landed', on: 6 }, back: 'six', missed: 'missed', hint: { say: 'plus', point: block(1), icon: 'up' } },
    ],
    why: { anim: 'line' },
    solve: [...PLAY, ['number', 1, 3], ['run']],
  },
  {
    id: 'c2-turn', chapter: 'forritin', tracks: ['C', 'M'], kind: 'program', band: 1, areas: [], minutes: 6, idea: 'turns', icon: 'turnRight',
    // the robot faces him: the star on the screen's right is round the corner on the robot's left
    stage: { robot: 'example:hannes', lab: { goal: [2, 4], turned: true } },
    // which way must it turn to the star?
    predict: { choose: ['left', 'right'], answer: 'left', result: 'answer' },
    steps: [CORNER, SPIN],
    why: { anim: 'quarters' },
    // band 2: the star round two corners – both turns to the robot's left (the screen's right, then up)
    levels: { 2: { words: 'b2', stage: { robot: 'example:hannes', lab: { goal: [2, 1], turned: true } },
      solve: [['tap', 'left'], ['tap', 'forward'], ['number', 2, 2], ['tap', 'left'], ['tap', 'forward'], ['number', 4, 3], ['run'], ...Array(4).fill(['tap', 'left']), ['run']] } },
    solve: [['tap', 'left'], ['tap', 'forward'], ['number', 2, 2], ['run'], ...Array(4).fill(['tap', 'right']), ['run']],
  },
  {
    id: 'c2-dance', chapter: 'forritin', tracks: ['C', 'M'], kind: 'program', band: 1, areas: [], minutes: 6, idea: 'pattern', icon: 'dance', keep: true,
    stage: { robot: 'example:hannes', lab: {} },
    // ↺ ↻ ↺ … he carries the pattern on to a longer dance (no guess: the next move is plain to see; a say block may join in)
    steps: [
      { say: 'watch', place: 'lab', row: [L, R, L], allow: WATCH, point: RUN, icon: 'dance', done: { check: 'ran' } },
      { say: 'next', place: 'lab', allow: { blocks: ['left', 'right', 'say'], buttons: ['run', 'home', 'clear'] }, point: '#labBox', icon: 'dance',
        done: { check: 'danced', moves: ['left', 'right', 'left', 'right', 'left', 'right'] }, back: 'next', missed: 'missed', hint: { say: 'pattern', point: box('right'), icon: 'dance' } },
    ],
    why: { anim: 'pattern' },
    // band 2: an ABB dance – ↺ ↻ ↻ ↺ ↻ … ↻ ↺ ↻
    levels: { 2: { words: 'b2', steps: [
      { say: 'watch', place: 'lab', row: [L, R, R, L, R], allow: WATCH, point: RUN, icon: 'dance', done: { check: 'ran' } },
      { say: 'next', place: 'lab', allow: { blocks: ['left', 'right', 'say'], buttons: ['run', 'home', 'clear'] }, point: '#labBox', icon: 'dance',
        done: { check: 'danced', moves: ['left', 'right', 'right', 'left', 'right', 'right', 'left', 'right'] }, back: 'next', missed: 'missed', hint: { say: 'pattern', point: box('right'), icon: 'dance' } },
    ], solve: [...PLAY, ['tap', 'right'], ['tap', 'left'], ['tap', 'right'], ['run']] } },
    solve: [...PLAY, ['tap', 'right'], ['tap', 'left'], ['tap', 'right'], ['run']],
  },
  {
    id: 'c2-pins', chapter: 'forritin', tracks: ['C', 'P', 'M'], kind: 'program', band: 1, areas: ['data'], minutes: 7, idea: 'program', icon: 'pin',
    stage: { robot: 'example:hannes', start: 'lane' },
    // do the same pins fall every time the program runs?
    predict: { choose: ['same', 'differ'], result: 'spread' },
    steps: [{ ...shot('run1'), row: BOWL, guess: true }, AGAIN, shot('run2'), AGAIN, shot('run3')],
    why: { anim: 'same' },
    solve: [['program'], ['reset'], ['program'], ['reset'], ['program']],
  },
  {
    id: 'c2-bugs', chapter: 'forritin', tracks: ['C'], kind: 'teach', band: 1, areas: ['count'], minutes: 8, idea: 'program', icon: 'eye',
    stage: { robot: 'example:hannes', lab: { goal: [1, 1], crates: [[3, 0], [3, 1], [3, 2]] } },
    // where does Hannes's program take it – to the star, or into the crates? (one number is wrong)
    predict: { choose: ['goal', 'crate'], result: 'check' },
    steps: [
      { say: 'watch', guess: true, place: 'lab', row: [F(2), R, F(3)], allow: WATCH, point: RUN, icon: 'play', done: { check: 'ran' }, after: 'bug' },
      toStar('fix', { point: '#labRow', icon: 'eye', hint: { say: 'number', point: block(2), icon: 'up' } }),
    ],
    why: { anim: 'bug' },
    // band 2: one wrong block – it turns left into the crates instead of right to the star
    levels: { 2: { stage: { robot: 'example:hannes', lab: { goal: [2, 1], crates: [[-2, 0], [-2, 1], [-2, 2]] } }, steps: [
      { say: 'watch', guess: true, place: 'lab', row: [F(2), L, F(2)], allow: WATCH, point: RUN, icon: 'play', done: { check: 'ran' }, after: 'bug' },
      toStar('fix', { point: '#labRow', icon: 'eye', hint: { say: 'turn', point: block(1), icon: 'turnRight' } }),
    ], solve: [...PLAY, ['bin', 1], ['put', 'right', 1], ['run']] } },
    solve: [...PLAY, ['number', 2, 1], ['run']],
  },
];
