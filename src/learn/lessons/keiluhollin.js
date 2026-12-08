// @ts-check
/* ---------------------------------------------------------------
   Chapter 1 – Keiluhöllin (the bowling alley): a push passes on – from
   the robot to the pins, from domino to domino, from a ball to the
   pins – the faster or the heavier, the more – and one try can be luck
   (LEARNING.md §3, lessons 4, 5, 6, 8, 9, 10).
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
     6 Þungt eða létt?    the beach ball, then the heavy ball, pushed by
                          Hannes's robot and its one-block program (Áfram
                          4: the very same push for both – a fair test; he
                          taps ▶). Which knocked more? (1 or 2, then 4 to
                          6) The heavy ball
                          is his prize: from then on it waits at the
                          lane's mouth in free play.
     5 Hratt eða hægt?    the chapter's last: Hannes's heavy bowling ball,
                          a short push by hand twice: on the snail (the
                          speed switch, Hægt), then on the hare (Hratt).
                          Which knocked more? (about 2 pins slow, 5 fast;
                          none counts too – a slow ball may stop short. A
                          program can't push it: it drives the same speed
                          on either. A hare push much shorter than the
                          snail's may knock fewer – or as many: Hannes then
                          says what happened, never "faster knocks more".
                          The light beach ball knocks one or two either
                          way: too light to show it)
   A lesson's visit to the hall starts on the hare (the speed switch:
   a ball pushed on the snail may not reach the pins).
     7 Sanngjörn prófun   Show first, ask after (he only watches at the
                          start): Hannes's light robot drives itself at the
                          pins on the snail – few fall – then two battery
                          boxes pop on right there in the hall and it drives
                          again on the hare – many fall: "the weight won!".
                          Now the card (the two set-ups, what changed
                          glowing): what decided it? Hannes: "two things
                          changed!" – so only one, the weight: he taps the
                          snail and the heavy robot drives itself to his line
                          (one tap on the arrow, no steering: the same every
                          time) – few fall, the weight changed little. The
                          boxes pop off, he taps the hare: many – it was the
                          speed, and Hannes was wrong. The first run stays as
                          a faint ghost, tagged "Fyrsta", beside every later
                          one.
   Lesson ids are saved: never rename.
   --------------------------------------------------------------- */

const DRIVE = { buttons: ['drive', 'reset'] };

/**
 * A roll at the pins (Mörg köst): he aims and drives until pins fall and lie still; what it knocked is kept (tally).
 * @param {string} say
 * @returns {LessonStep}
 */
const roll = say => ({ say, tally: true, place: 'hall', allow: DRIVE, point: 'hall:pins', icon: 'up', done: { check: 'pinsDown', min: 1 }, spoilt: 'none' });

/**
 * A push of the ball at the pins: he pushes it and stops before them (the ball knocks them, not the robot); once the
 * ball and the pins lie still, what it knocked is kept (tally) for the notebook to compare – none counts too (a slow
 * ball that stopped short), unless `min` says more. A try where the robot comes near the pins can't count.
 * @param {string} say
 * @param {number} [min]
 * @returns {LessonStep}
 */
const push = (say, min = 0) => ({ say, tally: true, place: 'hall', allow: DRIVE, point: 'hall:pins', icon: 'up', done: { check: 'knocked', kind: 'pin', min, touch: 0, strict: true }, spoilt: 'near' });

/**
 * A push of the ball by Hannes's program row (Þungt eða létt?): the row opens by itself and he taps ▶ – the very same push
 * every time. As `push` otherwise.
 * @param {string} say
 * @returns {LessonStep}
 */
const programmed = say => ({ ...push(say), allow: { buttons: ['programs', 'reset'] }, point: '#programGo', icon: 'play' });
// the push Hannes's program gives the ball, from his own robot: Áfram 4 – the robot stops short of the pins (Áfram 5
// reaches them; Áfram 1 or 2 is too gentle: the heavy ball stops short)
const NUDGE = [{ b: 'forward', squares: 4 }];

/** The speed switch to the snail (slow) or the hare: Hannes points at it. @param {boolean} slow @returns {LessonStep} */
const pace = slow => ({ say: slow ? 'slow' : 'fast', place: 'hall', allow: { buttons: ['pace'] }, point: `[data-pace=${slow ? 'slow' : 'fast'}]`, icon: slow ? 'slow' : 'fast', done: { check: 'paced', slow } });

// the ball the bowling lessons push: the beach ball just in front of the robot's nose (or Hannes's heavy ball)
const BALL = /** @type {LessonToy} */ ({ kind: 'ball', at: 'front', ahead: 1.5 });
const HEAVY = /** @type {LessonToy} */ ({ kind: 'heavyBall', at: 'front', ahead: 1.5 });

/**
 * A child's push and stop, after turning `turn` seconds to aim (− right): hold forward `hold` seconds, then let go and
 * watch the ball roll into the pins until everything lies still.
 */
const pushed = (turn, hold) => [...(turn ? [['drive', 0, Math.sign(turn), Math.abs(turn)]] : []), ['drive', 1, 0, hold], ['drive', 0, 0, 10]];

// Sanngjörn prófun: the line Hannes's robot lets go at (z of its front: the head pin stands at −3, so on the hare it rolls on
// into the pins and on the snail it stops with only the first ones touched: tools/test/lessons.test.mjs plays all four pairs)
const FAIR_LINE = -2;
const LET_GO = { check: 'pinsDown', min: 1, auto: true, z: FAIR_LINE };   // a run to Hannes's line: the robot drives itself there, then the pins settle

/**
 * One of Hannes's runs (Sanngjörn prófun): Hannes lets the robot drive to his line himself (on the snail or the hare) while
 * the player watches – nothing is awake. With a tally, the pins it knocks are kept.
 * @param {string} say
 * @param {boolean} slow
 * @param {Partial<LessonStep>} [more]
 * @returns {LessonStep}
 */
const watched = (say, slow, more = {}) => ({ say, runs: { slow }, place: 'hall', allow: {}, point: 'hall:pins', icon: slow ? 'slow' : 'fast', done: LET_GO, ...more });

/**
 * One of the player's runs (Sanngjörn prófun): the hall sets itself up fresh, he taps the arrow once and the robot drives itself
 * to the line and lets go – the pins it knocks are kept (tally). A run that knocked none (it never reached them) isn't one.
 * @param {string} say
 * @param {Partial<LessonStep>} [more]
 * @returns {LessonStep}
 */
const fairRun = (say, more = {}) => ({ say, fresh: true, tally: true, place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: LET_GO, spoilt: 'none', ...more });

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
    steps: [{ say: 'drive', guess: true, place: 'hall', allow: DRIVE, point: 'hall:pins', icon: 'up', done: { check: 'pinsDown', min: 1 }, spoilt: 'none' }],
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
    stage: { robot: 'his', start: 'lane', toys: [BALL] },
    steps: [{ ...push('push', 1), tally: false }],
    why: { anim: 'hop' },
    solve: pushed(0, 0.8),
  },
  {
    id: 'c1-heavy', chapter: 'keiluhollin', tracks: ['P', 'E'], kind: 'experiment', band: 1, areas: ['data'], minutes: 6, idea: 'momentum', icon: 'heavyBall',
    // Hannes's robot runs his push: the same robot, the same program – the numbers above hold whatever robot he built
    stage: { robot: 'example:hannes', start: 'lane', toys: [BALL] },
    predict: { choose: ['beach', 'bowling'], result: 'most' },
    steps: [{ ...programmed('light'), row: NUDGE, guess: true }, { ...AGAIN, say: 'swap' }, { ...programmed('heavy'), toys: [HEAVY] }],
    prize: 'heavyBall',
    why: { anim: 'heavy' },
    solve: [['program'], ['drive', 0, 0, 6], ['reset'], ['program'], ['drive', 0, 0, 6]],   // (▶, then watching the ball roll on into the pins)
  },
  {
    id: 'c1-fast', chapter: 'keiluhollin', tracks: ['P', 'M'], kind: 'experiment', band: 1, areas: ['data'], minutes: 6, idea: 'momentum', icon: 'fast',
    stage: { robot: 'his', start: 'lane', toys: [HEAVY] },
    predict: { choose: ['slow', 'fast'], result: 'most' },
    steps: [{ ...pace(true), guess: true }, push('push1'), AGAIN, pace(false), push('push2')],
    why: { anim: 'speed' },
    solve: [['pace', 'slow'], ...pushed(0.05, 0.75), ['reset'], ['pace', 'fast'], ...pushed(0.05, 0.75)],
  },
  {
    id: 'c1-fair', chapter: 'keiluhollin', tracks: ['P', 'M'], kind: 'teach', band: 1, areas: [], minutes: 4, idea: 'fairTest', icon: 'scale',
    // Hannes shows first: his robot drives itself to his line on the snail, then with two battery boxes popped on (in the hall
    // itself) on the hare; the question comes after. Then the player's own two runs change one thing each (no steering: a fair
    // test is the same every time). The first run stays as a faint ghost beside all the others, so they are compared by eye.
    stage: { robot: 'example:hannes', start: 'lane', ghost: 'first' },
    predict: { choose: ['weight', 'speed', 'unsure'], answer: 'speed', result: 'answer' },
    steps: [
      watched('lightSlow', true, { tally: true, mark: { slow: true }, after: 'few' }),   // (a marked run goes on the cards with its pins, speed and robot: the guess card shows the first two)
      watched('heavyFast', false, { robot: 'example:hannesHeavy', mark: { slow: false }, after: 'won' }),
      { ...pace(true), say: 'weight', guess: true, fresh: true },
      fairRun('heavySlow', { mark: { slow: true }, after: 'little' }),
      { ...pace(false), say: 'off', robot: 'example:hannes' },
      fairRun('lightFast', { mark: { slow: false } }),
    ],
    why: { anim: 'fair' },
    // (Hannes's two runs go by themselves: the drives are waiting)
    solve: [['drive', 0, 0, 12], ['drive', 0, 0, 12], ['pace', 'slow'], ['drive', 1, 0, 0.2], ['drive', 0, 0, 8], ['pace', 'fast'], ['drive', 1, 0, 0.2], ['drive', 0, 0, 8]],
  },
];
