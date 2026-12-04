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
     stage: { place ('build' | 'wires' | 'hall' | 'shop'), robot ('his'
       | 'starter' | 'example:<key>' – src/learn/stage.js EXAMPLES),
       needs ('lift': his robot must pick things up, else Hannes lends
       the starter), toys: [{ kind, at: 'tool' | [x, z], height, ahead }] },
     predict: { choose: [ids], answer?, ranges?, pictures?, result } – a
       one-tap guess (never wrong); result: how what happened is told for
       the notebook (src/learn/engine.js RESULTS); ranges: which measured
       results each choice stands for; pictures: what a numbered choice
       ('n3') shows three of,
     words: the band's own lines (T.lessons[id][words]), each falling back
       on the lesson's,
     steps: how many progress lines the check has (T.lessons[id].steps),
     tipped: true – Hannes says T.lessons[id].tipped when it falls over,
     done: the check (src/learn/checks.js),
     hints: up to 3 – each a line, or { borrow: kit } (src/learn/stage.js
       BORROW: Hannes puts the ready parts on for him; the line is
       T.lessons[id].hints[i] either way),
     why: { anim } (the Hvers vegna card; its lines and Orð dagsins
       are text),
     levels: { band: { …fields that change at that band } },
     solve: the scripted solution the tests play (tools/test/lessons.test.mjs).
   --------------------------------------------------------------- */

/** @type {LessonRecord[]} */
export const SMIDJAN = [
  {
    id: 's1-part', chapter: 'smidjan', tracks: ['E'], kind: 'build', band: 1, areas: [], minutes: 4, idea: 'parts', icon: 'build',
    stage: { place: 'build', robot: 'his' },
    steps: 2,
    done: { check: 'built' },
    hints: ['say', 'say', 'say'],
    why: { anim: 'snap' },
    // band 3 (LEARNING: bands 1–2 are the same): the part and its mirror twin (Spegla)
    levels: { 3: { words: 'b3', done: { all: [{ check: 'built' }, { check: 'pair' }] }, solve: [['add', 'mover-wheel', 1, 'left'], ['mirror'], ['remove'], ['undo']] } },
    solve: [['add', 'mover-wheel'], ['remove'], ['undo']],
  },
  {
    id: 's2-servo', chapter: 'smidjan', tracks: ['E', 'P'], kind: 'experiment', band: 1, areas: [], minutes: 6, idea: 'axis', icon: 'arm',
    stage: { place: 'build', robot: 'example:diskArm' },
    predict: { choose: ['out', 'side'], answer: 'side', result: 'answer' },
    steps: 1,
    done: { check: 'armMoved', rise: 2 },
    hints: ['say', 'say', 'say'],
    why: { anim: 'hinge' },
    solve: [['add', 'arm-short', 4, 'horn'], ['hall'], ['hold', 'arm', -1, 2], ['hold', 'arm', 1, 2]],
  },
  {
    id: 's3-lift', chapter: 'smidjan', tracks: ['E'], kind: 'build', band: 1, areas: [], minutes: 7, idea: 'lifter', icon: 'clawClose',
    stage: { place: 'hall', robot: 'his', needs: 'lift', toys: [{ kind: 'pin', at: 'tool', height: 2, ahead: -0.3 }] },
    done: { check: 'lifted', kind: 'pin', rise: 2 },
    hints: ['say', 'say', 'say'],
    why: { anim: 'grip' },
    // band 2: the pin stands 3 units further on – he drives to it, creeping once it glows
    levels: {
      2: {
        words: 'b2', stage: { place: 'hall', robot: 'his', needs: 'lift', toys: [{ kind: 'pin', at: 'tool', height: 2, ahead: 3 }] },
        solve: [['hall'], ['hold', 'claw', 1, 0.6], ['hold', 'arm', -1, 1.1], ['creep'], ['hold', 'claw', -1, 1], ['hold', 'arm', 1, 2.5]],
      },
    },
    solve: [['hall'], ['hold', 'claw', 1, 0.6], ['hold', 'arm', -1, 2.5], ['hold', 'claw', -1, 1], ['hold', 'arm', 1, 2.5]],
  },
  {
    id: 's4-wire', chapter: 'smidjan', tracks: ['E'], kind: 'teach', band: 1, areas: [], minutes: 5, idea: 'wire', icon: 'plug',
    stage: { place: 'wires', robot: 'example:noWire' },
    steps: 1,
    done: { check: 'armMoved', rise: 1 },
    hints: ['say', 'say', 'say'],
    why: { anim: 'pulse' },
    // band 3 (LEARNING: bands 1–2 are the same): the servo and the claw both without a wire
    levels: {
      3: {
        words: 'b3', stage: { place: 'wires', robot: 'example:noWires' },
        done: { all: [{ check: 'wired' }, { check: 'armMoved', rise: 1 }] },
        solve: [['wire', 3, 4], ['wire', 3, 6], ['hall'], ['hold', 'arm', -1, 1.5]],
      },
    },
    solve: [['wire', 3, 4], ['hall'], ['hold', 'arm', -1, 1.5]],
  },
  {
    id: 's5-tip', chapter: 'smidjan', tracks: ['E', 'P'], kind: 'experiment', band: 1, areas: [], minutes: 6, idea: 'balance', icon: 'lean',
    stage: { place: 'hall', robot: 'example:longReach', toys: [{ kind: 'crate', at: 'tool', height: 1.2 }] },
    predict: { choose: ['stays', 'tips'], result: 'tipped' },
    tipped: true,
    done: { check: 'holdUp', kind: 'crate', rise: 2, seconds: 5 },
    hints: ['say', 'say', { borrow: 'counterweight' }],
    why: { anim: 'seesaw' },
    // band 2: he guesses how many batteries it needs in all (it has one; it takes three – one more is not enough)
    levels: {
      2: {
        words: 'b2',
        predict: { choose: ['n1', 'n2', 'n3'], ranges: { n1: [1, 1], n2: [2, 2], n3: [3, 9] }, pictures: 'battery', result: 'sources' },
      },
    },
    solve: [['hall'], ['lift'], ['add', 'power-aa', 1, 'right'], ['add', 'power-aa', 2, 'right'], ['hall'], ['lift']],
  },
  {
    id: 's6-mine', chapter: 'smidjan', tracks: ['E'], kind: 'build', band: 1, areas: [], minutes: 10, idea: 'design', icon: 'star',
    stage: { place: 'shop', robot: 'his', toys: [{ kind: 'crate', at: [-2, 4] }] },
    done: { any: [{ check: 'wave', swings: 2, size: 1 }, { check: 'delivered', kind: 'crate', near: 1.5 }] },
    hints: ['say', 'say', 'say'],
    why: { anim: 'combine' },
    levels: { 2: { words: 'b2', done: { all: [{ check: 'wave', swings: 2, size: 1 }, { check: 'delivered', kind: 'crate', near: 1.5 }] } } },
    solve: [['hall'], ['hold', 'arm', -1, 1.2], ['hold', 'arm', 1, 1.2], ['hold', 'arm', -1, 1.2], ['hold', 'arm', 1, 1.2], ['push']],
  },
];
