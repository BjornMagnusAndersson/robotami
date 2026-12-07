// @ts-check
/* ---------------------------------------------------------------
   Chapter S – Smiðjan (the workshop): the build screen taught by
   building (LEARNING.md §3, D-060). Data only: the lesson engine
   (src/learn/engine.js) runs it, the checks (src/learn/checks.js) see
   it done, the words are in src/text/is.js under T.lessons[id].
   Every number here was proven with a real build in physics
   (tools/test/lessons.test.mjs plays each lesson to done, D-064).
   Lesson ids and chapter ids are saved in his progress: never rename.

   A record (LEARNING §2, the fields built so far):
     id, chapter, tracks, kind, band (the lowest school year it is
     written for), areas (his math areas that pick the band), minutes,
     idea (the Námsferill idea it adds: src/core/learn.js IDEAS), icon,
     stage: { robot ('his' – a copy of his robot | 'starter' |
       'example:<key>' – src/learn/stage.js EXAMPLES; always lent: his
       saved robot is never changed by a lesson), needs ('lift': his
       robot must pick things up, else Hannes lends the starter),
       toys: [{ kind, at: 'tool' | 'front' | [x, z], height, ahead }]
       (src/learn/stage.js stageToys), tools (the measuring tools set
       out: tape, clock, table – the tilt table, the robot starts on
       it), start (where the robot starts instead of the pad: a place
       of the hall with its own start – 'lane', 'finish'), finish (the
       stopwatch's line laid where his robot needs one of these many
       seconds, picked each try: [1, 2, 3]), lab (in Tæknistofan: the gold
       star's square, crates, the number strip, a far robot's signal
       delay, the courier's coloured squares – src/learn/session.js lab) },
     predict: { choose: [ids], flag?, answer?, ranges?, squares?, pictures?, result } – a
       one-tap guess (never wrong), asked at the start of the step
       marked `guess`; result: how what happened is told for the
       notebook (src/learn/engine.js RESULTS); ranges: which measured
       results each choice stands for; pictures: what a numbered choice
       ('n3') shows three of; flag: [fewest, most] – Hannes plants a flag
       that many squares ahead (picked each play) and the choices are
       its distance ('f6': 6 squares, three picked with it); squares:
       where on the lab's grid each choice is (its picture: the grid
       with that square in the choice's colour – Sendillinn),
     steps: the guided path (D-101), in order – each { say (its line:
       T.lessons[id].steps[say], else the shared T.lessons.steps[say]),
       place ('build' | 'wires' | 'hall': the game goes there by
       itself), allow (what he may touch – src/learn/allow.js; the rest
       is asleep), point (what Hannes points at: 'tile:<part>' in the
       tray, 'part:<n>' on the robot, 'port:<n>:<in|out>' in Víra,
       'hall:finish' / 'hall:flag' / 'hall:table' in the test hall, or a
       button's CSS selector), icon, done (the check that ends it:
       src/learn/checks.js), guess (the guess comes first), after (a
       line said as it ends, before the next step – or a table of lines by what
       its check measured: { flip: 'a', wheels: 'b' }), tally (what its
       check measured is kept: one try of several), spoilt (a line said
       once when the try can't count any more – or { say, point, icon }:
       Hannes points there, not at "start again"), robot (one of Hannes's
       ready robots, 'example:<key>', lent as the step opens: the next
       try with one thing changed – lent again each time a miss sends him
       back to it, unless the step `stays`: then his changes to it, a
       gear, are still on it), stage (the step's own start, line, rival,
       tools laid over the lesson's stage for the hall visit it opens),
       pass (the least its check must
       measure: a try short of it goes back to the step named `back`,
       Hannes saying `missed` – the Lokaverk's "fix it until it holds";
       `close` instead when the try came a square near: "Næstum!";
       `loopless` instead when it was right but had no Aftur: "Flott! Nú
       með Aftur!"),
       hint ({ say, point, icon }: said instead of the step's own line
       once he has missed twice – or two: the first after one miss) },
       In the hall "start again" stays awake and takes him back to the
       first step of that visit (the toys set out again),
     words: the band's own lines (T.lessons[id][words]), each falling back
       on the lesson's,
     why: { anim } (the Hvers vegna card; its lines and Orð dagsins
       are text),
     levels: { band: { …fields that change at that band } },
     solve: the scripted solution the tests play (tools/test/lessons.test.mjs).
   Part numbers in a step (sockets 'n:socket', remove, mirror) are the
   lesson robot's: a part put on gets the next free number (7 on the
   starter).
   --------------------------------------------------------------- */

const PRESS_TEST = { say: 'test', allow: { buttons: ['test'] }, point: '#test', icon: 'wheel', done: { check: 'visited' } };

/** S1's last step: in the hall he drives a short way on the wheel he put on (and took off, and brought back). @type {LessonStep} */
const TRY_WHEEL = { say: 'drive', place: 'hall', allow: { buttons: ['drive', 'reset'] }, point: '[data-hold=up]', icon: 'up', done: { check: 'travelled', min: 1 } };

/** S4's first step: in the hall he tries the arm – it doesn't move (no wire) – before Hannes says why. @type {LessonStep} */
const TRY_ARM = { say: 'try', place: 'hall', allow: { buttons: ['arm', 'reset'] }, point: '[data-hold=armDown]', icon: 'armDown', done: { check: 'armHeld', seconds: 1 }, after: 'still' };

/**
 * Vélmennið mitt's workshop: the chapter's parts on any free socket, turned or mirrored, wired by themselves, undo and
 * Prófa – nothing taken off (the arm he waves with stays on; his own robot already works, so Prófa at once is fine too).
 * @type {LessonStep['allow']}
 */
const MINE = { parts: ['mover-wheel', 'servo-disk', 'arm-short', 'claw', 'power-aa'], sockets: null, turn: null, mirror: null, wires: null, buttons: ['test', 'undo'] };

/** @type {LessonRecord[]} */
export const SMIDJAN = [
  {
    id: 's1-part', chapter: 'smidjan', tracks: ['E'], kind: 'build', band: 1, areas: [], minutes: 4, idea: 'parts', icon: 'build',
    stage: { robot: 'starter' },
    steps: [
      { say: 'on', place: 'build', allow: { parts: ['mover-wheel'], sockets: ['1:front'] }, point: 'tile:mover-wheel', icon: 'wheel', done: { check: 'added', part: 'mover-wheel' } },
      { say: 'off', place: 'build', allow: { remove: [7] }, point: 'part:7', icon: 'remove', done: { check: 'removed', part: 'mover-wheel' } },
      { say: 'back', place: 'build', allow: { buttons: ['undo'] }, point: '#undo', icon: 'undo', done: { check: 'undone' } },
      { ...PRESS_TEST, place: 'build' },
      TRY_WHEEL,
    ],
    why: { anim: 'snap' },
    // band 3 (LEARNING: bands 1–2 are the same): the part and its mirror twin (Spegla)
    levels: {
      3: {
        words: 'b3',
        steps: [
          { say: 'on', place: 'build', allow: { parts: ['mover-wheel'], sockets: ['1:left'] }, point: 'tile:mover-wheel', icon: 'wheel', done: { check: 'added', part: 'mover-wheel' } },
          { say: 'mirror', place: 'build', allow: { mirror: [7] }, point: 'part:7', icon: 'mirror', done: { check: 'pair' } },
          { say: 'off', place: 'build', allow: { remove: [7] }, point: 'part:7', icon: 'remove', done: { check: 'removed', part: 'mover-wheel' } },
          { say: 'back', place: 'build', allow: { buttons: ['undo'] }, point: '#undo', icon: 'undo', done: { check: 'undone' } },
          { ...PRESS_TEST, place: 'build' },
          TRY_WHEEL,
        ],
        solve: [['add', 'mover-wheel', 1, 'left'], ['mirror', 7], ['remove', 7], ['undo'], ['hall'], ['drive', 1, 0, 1.5], ['drive', 0, 0, 2]],
      },
    },
    solve: [['add', 'mover-wheel', 1, 'front'], ['remove', 7], ['undo'], ['hall'], ['drive', 1, 0, 1.5], ['drive', 0, 0, 2]],
  },
  {
    id: 's2-servo', chapter: 'smidjan', tracks: ['E', 'P'], kind: 'experiment', band: 1, areas: [], minutes: 6, idea: 'axis', icon: 'arm',
    stage: { robot: 'example:diskArm' },
    // the problem first: the arm on the servo's top ring pokes straight out and only turns round itself. He takes it
    // off, guesses, puts it back on the ring he chooses (both glow) and physics decides: on top it turns round again (back to take it off – step 'off'
    // lends Hannes's robot again, the arm on top as he left it), on the side it lifts. Always 'side' in the end, by
    // physics, whichever ring he tried first – so the answer is the result
    predict: { choose: ['out', 'side'], answer: 'side', result: 'answer' },
    steps: [
      { say: 'try', place: 'hall', allow: { buttons: ['arm', 'reset'] }, point: '[data-hold=armDown]', icon: 'armDown', done: { check: 'armHeld', seconds: 1 }, after: 'round' },
      { say: 'off', robot: 'example:diskArm', place: 'build', allow: { remove: [5] }, point: 'part:5', icon: 'remove', done: { check: 'removed', part: 'arm-short' } },
      {
        say: 'on', guess: true, place: 'build', allow: { parts: ['arm-short'], sockets: ['4:disk', '4:horn'] }, point: 'tile:arm-short', icon: 'arm',
        done: { check: 'added', part: 'arm-short' }, hint: { say: 'side', point: 'tile:arm-short', icon: 'arm' },
      },
      { ...PRESS_TEST, place: 'build' },
      { say: 'lift', place: 'hall', allow: { buttons: ['arm', 'reset'] }, point: '[data-hold=armDown]', icon: 'armDown', done: { check: 'armMoved', rise: 2, give: 2 }, back: 'off', missed: 'still' },
    ],
    why: { anim: 'hinge' },
    solve: [['hold', 'arm', -1, 1.2], ['remove', 5], ['add', 'arm-short', 4, 'horn'], ['hall'], ['hold', 'arm', -1, 2], ['hold', 'arm', 1, 2]],
  },
  {
    id: 's3-lift', chapter: 'smidjan', tracks: ['E'], kind: 'build', band: 1, areas: [], minutes: 7, idea: 'lifter', icon: 'clawClose',
    stage: { robot: 'his', needs: 'lift', toys: [{ kind: 'pin', at: 'tool', height: 2, ahead: -0.3 }] },
    steps: [
      { say: 'open', place: 'hall', allow: { buttons: ['claw', 'reset'] }, point: '[data-hold=open]', icon: 'clawOpen', done: { check: 'clawOpen' } },
      { say: 'down', place: 'hall', allow: { buttons: ['arm', 'reset'] }, point: '[data-hold=armDown]', icon: 'armDown', done: { check: 'inReach', kind: 'pin' }, spoilt: 'fell' },
      { say: 'close', place: 'hall', allow: { buttons: ['claw', 'reset'] }, point: '[data-hold=close]', icon: 'clawClose', done: { check: 'holding', kind: 'pin' }, spoilt: 'fell' },
      { say: 'up', place: 'hall', allow: { buttons: ['arm', 'reset'] }, point: '[data-hold=armUp]', icon: 'armUp', done: { check: 'lifted', kind: 'pin', rise: 2 }, spoilt: 'fell' },
    ],
    why: { anim: 'grip' },
    // band 2: the pin stands 3 units further on – he lowers the arm a little and drives to it, creeping once it glows
    levels: {
      2: {
        words: 'b2', stage: { robot: 'his', needs: 'lift', toys: [{ kind: 'pin', at: 'tool', height: 2, ahead: 3 }] },
        steps: [
          { say: 'open', place: 'hall', allow: { buttons: ['claw', 'reset'] }, point: '[data-hold=open]', icon: 'clawOpen', done: { check: 'clawOpen' } },
          { say: 'down', place: 'hall', allow: { buttons: ['arm', 'reset'] }, point: '[data-hold=armDown]', icon: 'armDown', done: { check: 'armMoved', rise: 4.5 } },
          { say: 'drive', place: 'hall', allow: { buttons: ['drive', 'reset'] }, point: '[data-hold=up]', icon: 'up', done: { check: 'inReach', ticks: 1, kind: 'pin' }, spoilt: 'fell' },
          { say: 'close', place: 'hall', allow: { buttons: ['claw', 'reset'] }, point: '[data-hold=close]', icon: 'clawClose', done: { check: 'holding', kind: 'pin' }, spoilt: 'fell' },
          { say: 'up', place: 'hall', allow: { buttons: ['arm', 'reset'] }, point: '[data-hold=armUp]', icon: 'armUp', done: { check: 'lifted', kind: 'pin', rise: 2 }, spoilt: 'fell' },
        ],
        solve: [['hold', 'claw', 1, 2], ['hold', 'arm', -1, 3], ['hold', 'forward', 1, 6], ['hold', 'claw', -1, 2], ['hold', 'arm', 1, 3]],
      },
    },
    solve: [['hold', 'claw', 1, 2], ['hold', 'arm', -1, 3], ['hold', 'claw', -1, 2], ['hold', 'arm', 1, 3]],
  },
  {
    id: 's4-wire', chapter: 'smidjan', tracks: ['E'], kind: 'teach', band: 1, areas: [], minutes: 5, idea: 'wire', icon: 'plug',
    stage: { robot: 'example:noWire' },
    steps: [
      TRY_ARM,
      { say: 'wire', place: 'wires', allow: { wires: ['3:4'] }, point: 'port:3:out', icon: 'plug', done: { check: 'wire', from: 3, to: 4 } },
      { ...PRESS_TEST, place: 'wires' },
      { say: 'lift', place: 'hall', allow: { buttons: ['arm', 'reset'] }, point: '[data-hold=armUp]', icon: 'armUp', done: { check: 'armMoved', rise: 1 } },
    ],
    why: { anim: 'pulse' },
    // band 3 (LEARNING: bands 1–2 are the same): the servo and the claw both without a wire
    levels: {
      3: {
        words: 'b3', stage: { robot: 'example:noWires' },
        steps: [
          TRY_ARM,
          { say: 'wire', place: 'wires', allow: { wires: ['3:4'] }, point: 'port:3:out', icon: 'plug', done: { check: 'wire', from: 3, to: 4 } },
          { say: 'wire2', place: 'wires', allow: { wires: ['3:6'] }, point: 'port:6:in', icon: 'plug', done: { check: 'wire', from: 3, to: 6 } },
          { ...PRESS_TEST, place: 'wires' },
          { say: 'lift', place: 'hall', allow: { buttons: ['arm', 'reset'] }, point: '[data-hold=armUp]', icon: 'armUp', done: { check: 'armMoved', rise: 1 } },
          { say: 'open', place: 'hall', allow: { buttons: ['claw', 'reset'] }, point: '[data-hold=open]', icon: 'clawOpen', done: { check: 'clawOpen' } },
        ],
        solve: [['hold', 'arm', -1, 1.2], ['wire', 3, 4], ['wire', 3, 6], ['hall'], ['hold', 'arm', -1, 1.5], ['hold', 'claw', 1, 2]],
      },
    },
    solve: [['hold', 'arm', -1, 1.2], ['wire', 3, 4], ['hall'], ['hold', 'arm', -1, 1.5]],
  },
  {
    id: 's5-tip', chapter: 'smidjan', tracks: ['E', 'P'], kind: 'experiment', band: 1, areas: [], minutes: 6, idea: 'balance', icon: 'lean',
    stage: { robot: 'example:longReach', toys: [{ kind: 'crate', at: 'tool', height: 1.2 }] },
    predict: { choose: ['stays', 'tips'], answer: 'tips', result: 'answer' },
    steps: [
      { say: 'lift', guess: true, place: 'hall', allow: { buttons: ['arm', 'claw', 'reset'] }, point: '[data-hold=open]', icon: 'crate', done: { check: 'tipped' }, after: 'tipped' },
      { say: 'weight', place: 'build', allow: { parts: ['power-aa'], sockets: ['1:right'] }, point: 'tile:power-aa', icon: 'battery', done: { check: 'added', part: 'power-aa' } },
      { say: 'more', place: 'build', allow: { parts: ['power-aa'], sockets: ['2:right'] }, point: 'tile:power-aa', icon: 'battery', done: { check: 'added', part: 'power-aa' } },
      { ...PRESS_TEST, place: 'build' },
      { say: 'again', place: 'hall', allow: { buttons: ['arm', 'claw', 'reset'] }, point: '[data-hold=open]', icon: 'crate', done: { check: 'holdUp', kind: 'crate', rise: 2, seconds: 5 }, spoilt: 'tippedAgain' },
    ],
    why: { anim: 'seesaw' },
    // band 2: he guesses how many batteries it needs in all (it has one; one more still tips; it takes three)
    levels: {
      2: {
        words: 'b2',
        predict: { choose: ['n1', 'n2', 'n3'], ranges: { n1: [1, 1], n2: [2, 2], n3: [3, 9] }, pictures: 'battery', result: 'sources' },
        steps: [
          { say: 'lift', guess: true, place: 'hall', allow: { buttons: ['arm', 'claw', 'reset'] }, point: '[data-hold=open]', icon: 'crate', done: { check: 'tipped' }, after: 'tipped' },
          { say: 'weight', place: 'build', allow: { parts: ['power-aa'], sockets: ['1:right'] }, point: 'tile:power-aa', icon: 'battery', done: { check: 'added', part: 'power-aa' } },
          { ...PRESS_TEST, place: 'build' },
          { say: 'again', place: 'hall', allow: { buttons: ['arm', 'claw', 'reset'] }, point: '[data-hold=open]', icon: 'crate', done: { check: 'tipped' }, after: 'still' },
          { say: 'more', place: 'build', allow: { parts: ['power-aa'], sockets: ['2:right'] }, point: 'tile:power-aa', icon: 'battery', done: { check: 'added', part: 'power-aa' } },
          { ...PRESS_TEST, place: 'build' },
          { say: 'again', place: 'hall', allow: { buttons: ['arm', 'claw', 'reset'] }, point: '[data-hold=open]', icon: 'crate', done: { check: 'holdUp', kind: 'crate', rise: 2, seconds: 5 }, spoilt: 'tippedAgain' },
        ],
        solve: [['lift'], ['add', 'power-aa', 1, 'right'], ['hall'], ['lift'], ['add', 'power-aa', 2, 'right'], ['hall'], ['lift']],
      },
    },
    solve: [['lift'], ['add', 'power-aa', 1, 'right'], ['add', 'power-aa', 2, 'right'], ['hall'], ['lift']],
  },
  {
    id: 's6-mine', chapter: 'smidjan', tracks: ['E'], kind: 'build', band: 1, areas: [], minutes: 6, idea: 'design', icon: 'star',
    stage: { robot: 'his', needs: 'lift', toys: [{ kind: 'crate', at: [-2, 4] }] },
    steps: [
      { say: 'build', place: 'build', allow: MINE, point: '#test', icon: 'build', done: { check: 'visited' } },
      { say: 'wave', place: 'hall', allow: { buttons: ['arm', 'reset'] }, point: '[data-hold=armUp]', icon: 'arm', done: { check: 'wave', swings: 2, size: 1 } },
      { say: 'push', place: 'hall', allow: { buttons: ['drive', 'reset'] }, point: 'hall:tape', icon: 'crate', done: { check: 'delivered', kind: 'crate', near: 1.5 } },
    ],
    why: { anim: 'combine' },
    solve: [['add', 'mover-wheel', 2, 'top'], ['hall'], ['hold', 'arm', -1, 1.2], ['hold', 'arm', 1, 1.2], ['hold', 'arm', -1, 1.2], ['hold', 'arm', 1, 1.2], ['push']],
  },
];
