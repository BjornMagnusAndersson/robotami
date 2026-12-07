// @ts-check
/* ---------------------------------------------------------------
   Chapter 7 – Tunglið og Mars (the Moon and Mars): every world pulls,
   but not equally hard (LEARNING.md §3, lessons 47–50, 52 and the Lóð
   lesson the owner asked for, D-117). Data only, like chapter S
   (src/learn/lessons/smidjan.js has the record's fields). The props
   are the hall's own: the drop tower (Fallturn, src/sim/drop.js – a
   heavy and a light ball, lifted and let go by the drop button) and
   the scale (Vogin, src/sim/scale.js – the robot starts on it); the
   jumps use the jump ramp with the jump tape (src/sim/jump.js), the
   braking the braking straight with its let-go line (src/sim/brake.js:
   the tape lies from where he let go to where the robot stopped). The
   gravity switch is the hall's: each visit begins on Earth, and a
   step that needs another world asks him to tap it.
   Every number was played in Node physics with a child's uneven
   presses (tools/test/lessons.test.mjs, D-064):
     47 Hvort lendir fyrst? the steel ball and the foam ball fall 20
                            units (2 m) and land on the same step
                            (38 steps on Earth: 0.6 s)
     48 Fall á Tunglinu     the same drop on Earth, the Moon and Mars:
                            0.6 s, 1.6 s, 1.0 s – the Moon's is longest
     49 Vogin               his robot on the scale: the starter reads
                            67 on Earth, 11 on the Moon, 25 on Mars
     50 Tunglstökk          the starter over the jump ramp: about 1
                            square through the air on Earth (¼ s), 4–5
                            on the Moon (¾ s)
     52 Hemlunin            the starter at full speed, let go at the
                            line: it slides 2 squares on Earth (4 units),
                            4–5 on Mars (8–10) – only Earth and Mars: on
                            the Moon it slides about 19 units, too long
                            for the hall (Hannes's picture says so)
     Lóð (D-117)            Hannes's weird robot (a wheel on its head)
                            somersaults when it lands a Moon jump (Hannes
                            says how it landed); the workshop opens for
                            Lóð on any free ring – put where he likes,
                            tried on the Moon; a landing that goes over
                            sends him back (the hint after two: heavy at
                            the back). Two Lóð low at its back land on
                            its wheels – and climb the ramp slower
   Left out for now: 51 Lendingarfarið (needs the drop tower to lift a
   robot and a new Stuðpúði part). The chapter's reward card follows
   its Lokaverk (src/learn/course.js CHAPTERS). Lesson ids are saved:
   never rename.
   --------------------------------------------------------------- */

const DRIVE = { buttons: ['drive', 'reset'] };

/**
 * A tap on the gravity switch's planet `world`: the hall pulls like it from then on (its line is the world's own name,
 * T.lessons.steps[world]).
 * @param {'moon' | 'mars'} world
 * @returns {LessonStep}
 */
const goTo = world => ({ say: world, place: 'hall', allow: { buttons: ['planets'] }, point: `.planet[data-planet=${world}]`, icon: world, done: { check: 'planet', world } });

/**
 * A drop from the tower: he presses the drop button; the carriage lifts the balls and lets go; done when both have
 * landed. measure 'time': the fall's time is kept (tally) for the notebook to compare.
 * @param {string} say
 * @param {'order' | 'time'} measure
 * @returns {LessonStep}
 */
const drop = (say, measure) => ({ say, place: 'hall', allow: { buttons: ['drop'] }, point: '[data-hold=drop]', icon: 'drop', done: { check: 'dropped', measure }, tally: measure === 'time' });

/**
 * A jump over the jump ramp: he drives up it as fast as he can and flies; done once it has landed and settled.
 * @param {string} say
 * @param {Record<string, any>} [more]  the check's own numbers (measure, upright)
 * @returns {LessonStep}
 */
const jump = (say, more = {}) => ({ say, place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'jumped', ...more } });

/** Between two jumps: he presses "start again" (the robot back on the run-up). @type {LessonStep} */
const AGAIN = { say: 'again', place: 'hall', allow: { buttons: ['reset'] }, point: '#reset', icon: 'reset', done: { check: 'restarted' } };

/**
 * A run on the braking straight: he drives as fast as he can and lets go at the line; done once the robot has slid to a
 * stop – how far (the squares from where he let go) is kept for the notebook to compare. A let-go away from the line,
 * or a press while it slides, spoils the try: Hannes says to let go at the line and start again.
 * @param {string} say
 * @returns {LessonStep}
 */
const slide = say => ({ say, place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'braked' }, tally: true, spoilt: 'line' });

/** The tests' child at the drop button: a quick press, then watching until the balls have landed and bounced. */
const DROPPING = [['hold', 'drop', 1, 0.3], ['drive', 0, 0, 4.5]];

/** The tests' child at the jump ramp: full ahead up the ramp, over and on, until it has landed and settled. */
const JUMPING = [['drive', 1, 0, 7]];

/** The tests' child on the braking straight: full ahead until the front is at the line (1.3 s), let go and watch it stop. */
const BRAKING = [['drive', 1, 0, 1.3], ['drive', 0, 0, 4]];

/**
 * The steady landing's workshop: Lóð on any free socket (a part off, undo, the weight view) – then Prófa; a landing that
 * goes over sends him back here (the Lokaverk way, as chapter 3's).
 * @type {LessonStep['allow']}
 */
const FIX = { parts: ['ballast'], sockets: null, remove: null, buttons: ['test', 'undo', 'weight'] };

/** @type {LessonRecord[]} */
export const TUNGLID = [
  {
    id: 'c7-drop', chapter: 'tunglid', tracks: ['P'], kind: 'experiment', band: 1, areas: [], minutes: 5, idea: 'gravity', icon: 'drop',
    stage: { robot: 'his', tools: { drop: true } },
    predict: { choose: ['heavy', 'light', 'together'], result: 'check' },
    steps: [{ ...drop('drop', 'order'), guess: true }],
    why: { anim: 'galileo' },
    solve: DROPPING,
  },
  {
    id: 'c7-worlds', chapter: 'tunglid', tracks: ['P', 'M'], kind: 'experiment', band: 1, areas: ['data'], minutes: 6, idea: 'gravity', icon: 'moon',
    stage: { robot: 'his', tools: { drop: true } },
    predict: { choose: ['earth', 'moon', 'mars'], result: 'most' },   // where does it fall longest? (the tries in this order)
    steps: [{ ...drop('drop', 'time'), guess: true }, goTo('moon'), drop('again', 'time'), goTo('mars'), drop('again', 'time')],
    why: { anim: 'worlds' },
    solve: [...DROPPING, ['planet', 'moon'], ...DROPPING, ['planet', 'mars'], ...DROPPING],
  },
  {
    id: 'c7-scale', chapter: 'tunglid', tracks: ['P', 'M'], kind: 'measure', band: 1, areas: ['data'], minutes: 5, idea: 'gravity', icon: 'scale',
    stage: { robot: 'his', tools: { scale: true } },
    predict: { choose: ['heavier', 'same', 'lighter'], answer: 'lighter', result: 'answer' },
    steps: [
      { say: 'look', place: 'hall', allow: {}, point: 'hall:scale', icon: 'scale', done: { check: 'weighed', world: 'earth' } },
      { say: 'moon', guess: true, place: 'hall', allow: { buttons: ['planets'] }, point: '.planet[data-planet=moon]', icon: 'moon', done: { check: 'weighed', world: 'moon' } },
      { say: 'mars', place: 'hall', allow: { buttons: ['planets'] }, point: '.planet[data-planet=mars]', icon: 'mars', done: { check: 'weighed', world: 'mars' } },
    ],
    why: { anim: 'scale' },
    solve: [['drive', 0, 0, 2], ['planet', 'moon'], ['drive', 0, 0, 2.5], ['planet', 'mars'], ['drive', 0, 0, 2.5]],
  },
  {
    id: 'c7-jump', chapter: 'tunglid', tracks: ['P', 'M'], kind: 'measure', band: 1, areas: ['count'], minutes: 6, idea: 'gravity', icon: 'jump',
    stage: { robot: 'starter', start: 'kicker', tools: { jump: true } },
    predict: { choose: ['earth', 'moon'], result: 'most' },            // where does it jump further? (the tries in this order)
    steps: [{ ...jump('jump'), guess: true, tally: true }, AGAIN, goTo('moon'), { ...jump('jump2'), tally: true }],
    why: { anim: 'arcs' },
    solve: [...JUMPING, ['reset'], ['planet', 'moon'], ...JUMPING],
  },
  {
    id: 'c7-brake', chapter: 'tunglid', tracks: ['P', 'M'], kind: 'experiment', band: 1, areas: ['count'], minutes: 6, idea: 'gravity', icon: 'stop',
    stage: { robot: 'starter', start: 'brake', tools: { brake: true } },
    predict: { choose: ['earth', 'mars'], result: 'most' },            // where does it slide further? (the tries in this order)
    steps: [{ ...slide('slide'), guess: true }, AGAIN, goTo('mars'), slide('slide2')],
    why: { anim: 'brake' },
    solve: [...BRAKING, ['reset'], ['planet', 'mars'], ...BRAKING],
  },
  {
    id: 'c7-steady', chapter: 'tunglid', tracks: ['E', 'P'], kind: 'build', band: 1, areas: [], minutes: 7, idea: 'balance', icon: 'weight',
    stage: { robot: 'example:weird', start: 'kicker', tools: { jump: true } },
    predict: { choose: ['wheels', 'flip'], result: 'check' },
    steps: [
      goTo('moon'),
      { ...jump('jump', { measure: 'landing' }), guess: true, after: { flip: 'flipped', wheels: 'wheeled' } },
      { say: 'weights', place: 'build', allow: FIX, point: 'tile:ballast', icon: 'weight', done: { check: 'visited' }, hint: { say: 'back', point: 'tile:ballast', icon: 'weight' } },
      goTo('moon'),
      { ...jump('jump2', { upright: true }), back: 'weights', missed: 'over' },
    ],
    why: { anim: 'steady' },
    solve: [['planet', 'moon'], ...JUMPING, ['add', 'ballast', 1, 'top-back-left'], ['add', 'ballast', 1, 'top-back-right'], ['hall'], ['planet', 'moon'], ...JUMPING],
  },
];
