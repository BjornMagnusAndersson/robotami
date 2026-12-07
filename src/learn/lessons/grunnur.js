// @ts-check
/* ---------------------------------------------------------------
   Chapter 3 – Sterkur grunnur (a strong base): why robots tip, and
   what makes one steady – low, wide, three feet or more (LEARNING.md
   §3, lessons 18–24). Data only, like chapter S (src/learn/lessons/
   smidjan.js has the record's fields). The tilt table (Hallaborð) and
   its tilt meter (Hallamælir) are the hall's own (src/sim/tilt.js):
   a lesson sets them out with its tools (`table`), the robot starts
   on the table, and he holds the tilt button until the robot tips
   over the lip – the meter counts the notches (5° each, 0 … 14); a
   robot that stands at the top for a while held ("14 ★": HELD).
   Every number was played in Node physics with a child's uneven
   presses (tools/test/lessons.test.mjs, D-064). Hannes's ready robots
   are src/learn/stage.js EXAMPLES: the tower car (two Lóð on its head,
   on four Hjól) tips at notch 11, with its wheels out wide or its Lóð
   down low it hangs on to the top (14).
     18 Turninn valt        the tower car on the tilt table: does it tip
                            after a few notches or many? (it goes at 11)
     19 Tveir, þrír, fjórir a car on two wheels falls on its nose and
                            scrapes along; a Kúluhjól under its nose
                            makes three feet: it drives level
     20 Uppi eða niðri?     the tower car tips; he takes the Lóð off its
                            head and puts them low on its front: on the
                            table again it hangs on much longer (two
                            tries; which stands longer?)
     21 Breitt eða mjótt?   a taller tower (three Lóð on its head, another
                            colour: not the car the chapter opened with)
                            tips at 9–10; Hannes sets its wheels out wide
                            (the same car, one change): it hangs on longer
     23 Skrítið virkar líka Hannes's weird robot – a wheel spinning on its
                            head, two arms, a horn – drives across the
                            stopwatch's finish line all the same
     24 Turninn stendur     the Lokaverk (L24 Óveltanlegur): the tower car, his to
                            fix his own way (any of the chapter's parts,
                            any socket, the weight view) until it holds
                            right to the top of the table (notch 14 –
                            the tower tipped at 11). A try that tips
                            sooner sends him back to the workshop: after
                            one, Hannes says to try both ideas (wide and
                            heavy low), after two he points at the Lóð:
                            side by side. Up there weight down low
                            holds on (the two Lóð anywhere on the plate,
                            on its high side, or off its head – with the
                            wheels wide too), and Þungt neðst's fix (the
                            Lóð stacked at its nose) gets to the top
                            before it creeps over; wide wheels alone tip
                            at 13 (physics decides)
   Left out for now: 22 Farmurinn (a crate on the robot's top over the
   hill needs the stage to put a toy on the robot); the jump ramp half
   of 24 (its tilt half is the Lokaverk). The chapter's reward card
   follows the Lokaverk (src/learn/course.js CHAPTERS).
   Lesson ids are saved: never rename.
   --------------------------------------------------------------- */
import { HELD, TOP } from '../../sim/tilt.js';

const DRIVE = { buttons: ['drive', 'reset'] };
const TILT = { buttons: ['tilt', 'reset'] };

/**
 * A try on the tilt table: he holds the tilt button until the robot tips over (or holds on to the top); what notch it
 * got to is kept (tally) for the notebook to compare.
 * @param {string} say
 * @returns {LessonStep}
 */
const tilt = say => ({ say, tally: true, place: 'hall', allow: TILT, point: '[data-hold=tilt]', icon: 'tilt', done: { check: 'tilted' } });

/** The guess's step on the tilt table: the first try. @type {LessonStep} */
const FIRST = { ...tilt('tilt'), guess: true };

/**
 * The Lokaverk's workshop: the chapter's parts (Lóð, wheels, the Kúluhjól, the short arm) on any free socket, any part
 * off, turned or mirrored, new wheels wired by themselves – the weight view to look with, undo, and Prófa.
 * @type {LessonStep['allow']}
 */
const FIX = { parts: ['ballast', 'mover-wheel', 'mover-caster', 'arm-short'], sockets: null, remove: null, turn: null, mirror: null, wires: null, buttons: ['test', 'undo', 'weight'] };

/** The tests' child holding the tilt button: on, off for a moment (looking), on again until the robot has tipped and lies still. */
const TILTING = [['hold', 'tilt', 1, 4], ['drive', 0, 0, 1.5], ['hold', 'tilt', 1, 12]];

/** @type {LessonRecord[]} */
export const GRUNNUR = [
  {
    id: 'c3-tip', chapter: 'grunnur', tracks: ['E', 'P'], kind: 'experiment', band: 1, areas: ['count'], minutes: 5, idea: 'balance', icon: 'tilt',
    stage: { robot: 'example:tower', tools: { table: true } },
    predict: { choose: ['n5', 'n10'], ranges: { n5: [0, 7], n10: [8, HELD] }, pictures: 'notch', result: 'check' },
    steps: [{ ...FIRST, tally: false }],
    why: { anim: 'tilt' },
    // band 2: three counts
    levels: { 2: { words: 'b2', predict: { choose: ['n5', 'n10', 'n14'], ranges: { n5: [0, 7], n10: [8, 12], n14: [13, HELD] }, pictures: 'notch', result: 'check' } } },
    solve: TILTING,
  },
  {
    id: 'c3-legs', chapter: 'grunnur', tracks: ['E', 'P'], kind: 'build', band: 1, areas: [], minutes: 6, idea: 'balance', icon: 'wheel',
    stage: { robot: 'example:twoWheels', start: 'finish' },   // (the long free floor: driving level, not over knocked pins)
    predict: { choose: ['stands', 'nose'], answer: 'nose', result: 'answer' },
    steps: [
      { say: 'test', guess: true, place: 'build', allow: { buttons: ['test'] }, point: '#test', icon: 'wheel', done: { check: 'visited' } },
      { say: 'drive', place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'travelled', min: 2 }, after: 'nose' },
      { say: 'caster', place: 'build', allow: { parts: ['mover-caster'], sockets: ['1:bottom-front'] }, point: 'tile:mover-caster', icon: 'wheel', done: { check: 'added', part: 'mover-caster' } },
      { say: 'level', place: 'hall', allow: DRIVE, point: '[data-hold=up]', icon: 'up', done: { check: 'travelled', min: 3, level: 6 } },
    ],
    why: { anim: 'legs' },
    solve: [['hall'], ['drive', 1, 0, 1.2], ['drive', 0, 0, 2], ['add', 'mover-caster', 1, 'bottom-front'], ['drive', 1, 0, 1.5], ['drive', 0, 0, 3]],
  },
  {
    id: 'c3-low', chapter: 'grunnur', tracks: ['E', 'P', 'M'], kind: 'experiment', band: 1, areas: ['data'], minutes: 7, idea: 'balance', icon: 'weight',
    stage: { robot: 'example:tower', tools: { table: true } },
    predict: { choose: ['high', 'low'], pictures: 'notch', result: 'most' },
    steps: [
      FIRST,
      { say: 'off', place: 'build', allow: { remove: [8] }, point: 'part:8', icon: 'remove', done: { check: 'removed', part: 'ballast' } },
      { say: 'low', place: 'build', allow: { parts: ['ballast'], sockets: ['1:front'] }, point: 'tile:ballast', icon: 'weight', done: { check: 'added', part: 'ballast' } },
      { say: 'more', place: 'build', allow: { parts: ['ballast'], sockets: ['10:top'] }, point: 'tile:ballast', icon: 'weight', done: { check: 'added', part: 'ballast' } },
      tilt('again'),
    ],
    why: { anim: 'low' },
    solve: [...TILTING, ['remove', 8], ['add', 'ballast', 1, 'front'], ['add', 'ballast', 10, 'top'], ...TILTING],
  },
  {
    id: 'c3-wide', chapter: 'grunnur', tracks: ['E', 'M'], kind: 'experiment', band: 1, areas: ['data'], minutes: 6, idea: 'balance', icon: 'car',
    stage: { robot: 'example:towerTall', tools: { table: true } },
    predict: { choose: ['narrow', 'wide'], pictures: 'notch', result: 'most' },
    steps: [
      FIRST,
      { say: 'wide', robot: 'example:towerTallWide', place: 'build', allow: { buttons: ['test'] }, point: '#test', icon: 'wheel', done: { check: 'visited' } },
      tilt('again'),
    ],
    why: { anim: 'wide' },
    solve: [...TILTING, ['hall'], ...TILTING],
  },
  {
    id: 'c3-weird', chapter: 'grunnur', tracks: ['E'], kind: 'play', band: 1, areas: ['time'], minutes: 5, idea: 'design', icon: 'robot',
    stage: { robot: 'example:weird', tools: { clock: 'ring' } },
    steps: [{ say: 'drive', place: 'hall', allow: DRIVE, point: 'hall:finish', icon: 'up', done: { check: 'timed' } }],
    why: { anim: 'weird' },
    levels: { 2: { stage: { robot: 'example:weird', tools: { clock: 'seconds' } } } },   // band 2: the stopwatch in whole seconds (as c0-clock's)
    solve: [['drive', 1, 0, 3.5]],
  },
  {
    id: 'c3-final', chapter: 'grunnur', tracks: ['E', 'P'], kind: 'build', band: 1, areas: [], minutes: 7, idea: 'balance', icon: 'tilt',
    stage: { robot: 'example:tower', tools: { table: true } },
    // will his fix get to the top? (his first try: the notch it tipped at, or HELD)
    predict: { choose: ['holds', 'falls'], ranges: { holds: [TOP, HELD], falls: [0, TOP - 1] }, pictures: 'notch', result: 'check' },
    steps: [
      {
        say: 'fix', place: 'build', allow: FIX, icon: 'build', done: { check: 'visited' },
        hint: [{ say: 'both', icon: 'weight' }, { say: 'side', point: 'part:8', icon: 'weight' }],
      },
      { ...tilt('top'), guess: true, pass: TOP, back: 'fix', missed: 'tipped' },
    ],
    why: { anim: 'final' },
    solve: [['remove', 8], ['add', 'ballast', 1, 'top-left'], ['add', 'ballast', 1, 'top-right'], ['hall'], ...TILTING],
  },
];
