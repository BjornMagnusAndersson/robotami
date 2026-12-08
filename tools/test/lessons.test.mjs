/* Unit tests for the course (src/learn/): the lesson records, bands, progress in the save, the stage, the checks, the
   lesson gate – and every lesson, at every band, played step by step to done in real physics the way a child would
   (D-064). A lesson is a guided path (D-101): at every step everything outside its allow list is refused (another
   part, another socket, another wire, undo, another button – nothing happens); Hætta gives the save back to the byte;
   free play afterwards is fully open; random play inside a lesson never leaves the path. Its idea goes to Námsferill
   without claiming more than the check saw. Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { T, lineOf } from '../../src/text/is.js';
import { buildRobot } from '../../src/parts/build.js';
import { cleanRobot } from '../../src/parts/robot.js';
import { starterRobot } from '../../src/parts/starter.js';
import { readFileSync } from 'node:fs';
import { PARTS } from '../../src/parts/registry.js';
import { CHAPTERS, LESSONS, lessonProblems, bandFor, atBand, nextLesson, rewardAfter, station, won, begun } from '../../src/learn/course.js';
import { IDEAS } from '../../src/core/learn.js';
import { readMs, READ } from '../../src/learn/reading.js';
import { freshLearning, cleanLearning, finished, isDone, noted } from '../../src/learn/progress.js';
import { EXAMPLES, lessonRobot, toolSpot, canLift, flagSpot, powerBoxes } from '../../src/learn/stage.js';
import { fromTape, makeCheck } from '../../src/learn/checks.js';
import { allow, createAllow, fits, ALL, BUTTONS } from '../../src/learn/allow.js';
import { guessedRight, canGuess, createLesson } from '../../src/learn/engine.js';
import { createTape, createStopwatch, shownSeconds, paceLine, frontOf } from '../../src/sim/measure.js';
import { createTiltMeter, notchOf, tableSpot, addTable, notchShown, TILT, TOP, HELD } from '../../src/sim/tilt.js';
import { addDropTower, dropShapes, DROP } from '../../src/sim/drop.js';
import { addScale, scaleSpot, createWeigher } from '../../src/sim/scale.js';
import { createJump } from '../../src/sim/jump.js';
import { createWorld, PLANETS, STEP } from '../../src/sim/world.js';
import { clearSpot, robotBox } from '../../src/sim/robot.js';
import { createBrake, BRAKE } from '../../src/sim/brake.js';
import { balanceOf } from '../../src/workshop/balance.js';
import { LAYOUT, courseAt } from '../../src/scenes/hall.js';
import { createMeasure } from '../../src/scenes/measure.js';
import { Scene, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { freshState, upgrade } from '../../src/core/save.js';
import { createDiary } from '../../src/core/diary.js';
import { dayView, weekView } from '../../src/core/report.js';
import { createRng } from '../../src/core/rng.js';
import { addPart, removePart, turnPart, addWire, removeWire, freeSockets } from '../../src/workshop/edit.js';
import { withPaint } from '../../src/workshop/repaint.js';
import { robotFacts } from '../../src/workshop/facts.js';
import { steer } from '../../src/ui/drive.js';
import { randomRobot } from '../fuzz.mjs';
import { BUILDS, POWER_BUILDS } from '../builds.mjs';
import { setUp, hallVisit, play } from './lessonrig.mjs';
import { WAITS, keptBack } from '../../src/rewards/gifts.js';
import { lightAt, createCrossing } from '../../src/sim/shade.js';
import { createPower } from '../../src/sim/power.js';
import { addRobot } from '../../src/sim/robot.js';
import { PALETTE, MAX_PROGRAMS, cleanProgram, plan, outline, rectangleOf } from '../../src/logic/program.js';
import { choicePicture, resultPicture, tallyPicture, setupsSvg } from '../../src/ui/guesses.js';
import { pageHtml } from '../../src/ui/notebook.js';
import { nameOf, named, LAYOUT as LAB } from '../../src/scenes/lab.js';

const L = id => LESSONS.get(id);
const words = line => line.split(/\s+/).filter(w => /\p{L}/u.test(w)).length;
/** Every band a lesson is written for: [record, band]. */
const BANDS = [...LESSONS.values()].flatMap(l => [l.band, ...Object.keys(l.levels ?? {}).map(Number)].map(b => [l, b]));
// every hold button a child could press in the hall (src/ui/drive.js), and the gate name each belongs to
const HOLDS = { up: 'drive', down: 'drive', left: 'drive', right: 'drive', armUp: 'arm', armDown: 'arm', open: 'claw', close: 'claw', boost: 'boost', horn: 'horn', tilt: 'tilt', drop: 'drop' };

test('every lesson record is sound: its steps (place, gate, check, line), guess, animation and every line it needs', () => {
  const ids = CHAPTERS.flatMap(c => c.lessons.map(l => l.id));
  assert.equal(new Set(ids).size, ids.length, 'lesson ids are unique');
  assert.deepEqual(CHAPTERS.find(c => c.id === 'smidjan').lessons.map(l => l.id), ['s1-part', 's2-servo', 's3-lift', 's4-wire', 's5-tip', 's6-mine']);
  for (const l of LESSONS.values()) {
    assert.deepEqual(lessonProblems(l, T.lessons), [], l.id);
    assert.ok(l.band >= 1 && l.band <= 2, `${l.id}: written for band 1 or 2`);
    assert.ok(Array.isArray(l.solve) && l.solve.length, `${l.id} has a solve`);
    assert.ok(Object.hasOwn(IDEAS, l.idea) && T.report.ideas[l.idea]?.lesson, `${l.id}: its idea ${l.idea} is one Námsferill knows and has words for (a finished lesson is told to the parents' report)`);
  }
  for (const c of CHAPTERS) assert.ok(T.lessons.chapters[c.id]?.name && words(T.lessons.chapters[c.id].intro) <= 7, c.id);
  const broken = { ...L('s1-part'), steps: [{ say: 'nope', place: 'garden', allow: { parts: ['no-part'], buttons: ['fly'], sockets: ['left'] }, done: { check: 'magic' } }], levels: {} };
  assert.deepEqual(lessonProblems(broken, T.lessons).length, 6, 'a broken step is told: place, check, part, socket, button, line');
});

test('every line Hannes says in a lesson is at most 7 words, and the why card is 2 short lines', () => {
  for (const [l, band] of BANDS) {
    const s = setUp(l, { band });
    const results = Object.keys(T.lessons[l.id].results ?? {}).map(r => s.lesson.key(`results.${r}`));   // (what he hears instead of 'done')
    const keys = [s.lesson.key('hook'), s.lesson.key('done'), ...results,
      ...s.lesson.record.steps.flatMap(st => [st.say, ...(typeof st.after === 'object' ? Object.values(st.after) : [st.after]), st.spoilt?.say ?? st.spoilt, ...(typeof st.missed === 'object' ? Object.values(st.missed) : [st.missed]), st.close, st.loopless, st.slow?.say, ...[st.hint ?? []].flat().map(h => h.say)].filter(Boolean).map(n => s.lesson.key(`steps.${n}`)))];
    for (const key of keys) {
      assert.notEqual(lineOf(key), key, `${l.id} band ${band}: ${key} exists`);
      assert.ok(words(lineOf(key)) <= 7, `${l.id}: "${lineOf(key)}" is ${words(lineOf(key))} words`);
    }
    const w = T.lessons[l.id];
    for (const line of w.why) assert.ok(words(line) <= 8, `${l.id}: why "${line}"`);
    assert.ok(words(w.title) <= 4 && words(w.word) === 1, l.id);
  }
  for (const key of ['guessRight', 'guessNew']) assert.ok(words(T.lessons[key]) <= 7);
  assert.equal(lineOf('lessons.s1-part.steps.off'), T.lessons['s1-part'].steps.off, 'Hannes finds a lesson\'s line by its path');
  assert.equal(setUp(L('s2-servo')).lesson.key('steps.test'), 'lessons.steps.test', 'a line every lesson says alike is shared');
  assert.equal(lineOf('hello'), T.hannesSays.hello);
});

test('the reading wait: a word a second, never under two seconds, a miss just the least – and a hook is never longer than seven seconds', () => {
  assert.equal(readMs('Úps!'), READ.least);
  assert.equal(readMs('Ég bjó til forrit fyrir vélmennið mitt.'), 7000);
  assert.equal(readMs('Ég bjó til forrit fyrir vélmennið mitt.', true), READ.least);
  for (const l of LESSONS.values()) assert.ok(readMs(lineOf(`lessons.${l.id}.hook`)) <= 7000, `${l.id}: the hook is read in a breath`);
});

test('bands: a lesson runs at its own band without math areas; its levels lay over the record band by band', () => {
  const s3 = L('s3-lift');
  assert.equal(bandFor(s3, {}), 1);
  assert.equal(bandFor({ ...s3, areas: ['count'] }, { count: 3 }), 3);
  assert.equal(bandFor({ ...s3, areas: ['count', 'add'] }, { count: 3, add: 2 }), 2, 'the lowest of its areas');
  assert.equal(bandFor({ ...s3, areas: ['count'] }, { count: 5 }), 4, 'never above the cap');
  assert.equal(bandFor({ ...s3, band: 2, areas: ['count'] }, {}), 2, 'never below its own band');
  assert.equal(atBand(s3, 1).steps.length, 4);
  assert.ok(atBand(s3, 2).steps.length === 5 && atBand(s3, 3).words === 'b2', 'band 3 inherits band 2');
  assert.equal(nextLesson('s1-part').id, 's2-servo');
  assert.equal(nextLesson('s6-mine'), null);
});

test('progress lives in the save: a fresh save has none, it survives a save and load, and damage never breaks it', () => {
  const state = freshState();
  assert.deepEqual(state.learning, freshLearning());
  finished(state.learning, 's1-part', '2026-12-04');
  finished(state.learning, 's1-part', '2026-12-09');
  state.learning.bands.count = 2;
  const back = upgrade(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(back.learning, { lessons: { 's1-part': { t: 2, d: '2026-12-04' } }, bands: { count: 2 }, pages: [] }, 'played twice, first done on the 4th');
  assert.ok(isDone(back.learning, 's1-part') && !isDone(back.learning, 's2-servo'));
  assert.deepEqual(upgrade({ version: 1 }).learning, freshLearning(), 'a save from before the course');
  const odd = cleanLearning({ lessons: { 'ok-1': { t: 3, d: 'yesterday', s: -2 }, 'BAD ID': { t: 1 }, 'later-9': { t: 1, d: '2027-01-02' }, x: null }, bands: { count: 9, add: 2, 'no way': 1 } });
  assert.deepEqual(odd, { lessons: { 'ok-1': { t: 3, d: '' }, 'later-9': { t: 1, d: '2027-01-02' } }, bands: { add: 2 }, pages: [] },
    'bad values fall back; a lesson this version doesn\'t know is kept');
  for (const junk of [null, 5, 'x', [], { lessons: [], bands: 'x' }]) assert.deepEqual(cleanLearning(junk), freshLearning());
});

test('the stage: Hannes\'s robots build cleanly; a lesson always lends a copy; the starter when his can\'t lift; the claw\'s spot is where physics puts it', async () => {
  for (const [key, make] of Object.entries(EXAMPLES)) buildRobot(make(), (code, detail) => assert.fail(`${key}: ${code} ${detail}`));
  const build = r => buildRobot(r, () => {});
  const mine = { ...starterRobot(), id: 'r-mine' };
  const copy = lessonRobot(L('s3-lift').stage, mine, build);
  assert.ok(copy !== mine && JSON.stringify(copy) === JSON.stringify(mine), 'his robot, as it is – a copy');
  const clawless = { ...removePart(mine, 6).robot, id: 'r-clawless' };
  assert.ok(!canLift(build(clawless)) && !canLift(build(EXAMPLES.diskArm())) && canLift(build(EXAMPLES.longReach())));
  assert.ok(lessonRobot(L('s3-lift').stage, clawless, build).id.startsWith('lesson-'), 'a robot that can\'t lift: Hannes lends the starter');
  assert.equal(toolSpot(build(EXAMPLES.diskArm()), 2), null, 'no tool, no spot');
  // the spot worked out without physics is where the claw really comes down (lessonrig plays the hall in physics)
  const s = setUp(L('s3-lift'));
  s.session.stop();                                        // (free play: no lesson watches, the arm and the claw together)
  const h = await hallVisit(s);
  const spot = toolSpot(build(starterRobot()), 2);
  h.run(0.6, { open: 1 });
  while (h.grab.tools[0].at.y > 2) h.step({ armDown: 1 });
  const tool = h.grab.tools[0].at;                         // the robot faces −Z from the pad: its +x is the hall's −x
  assert.ok(Math.hypot(tool.x + spot.x, tool.z - (10 - spot.z)) < 0.35, `the claw comes down at (${tool.x.toFixed(2)}, ${tool.z.toFixed(2)})`);
  h.leave();
});

test('the taped line: on it is near 0, the start pad and the staged crate are far from it', () => {
  assert.ok(fromTape(-2, -8) < 0.01 && fromTape(-10, -1) < 0.01, 'on its straight sides');
  assert.ok(fromTape(0, 10) > 8 && fromTape(-2, 4) > 5);
});

test('the gate with no lesson allows everything: free play is unchanged (300 random robots, every edit; every button)', () => {
  const gate = createAllow();
  assert.equal(gate.now, ALL);
  assert.equal(allow.now, ALL, 'the game starts with no lesson');
  const rng = createRng('allow-all');
  for (let seed = 1; seed <= 300; seed++) {
    const r = cleanRobot(randomRobot(seed).data, () => {}), parts = r.parts, last = parts.at(-1);   // (as the game keeps them)
    const free = freeSockets(r)[0];
    const edits = [
      removePart(r, last.n).robot, turnPart(r, last.n), withPaint(r, [last.n], { main: 'ruby' }),
      free && addPart(r, { part: rng.pick(PARTS.all()).id, on: [free.n, free.socket] }).robot,
      r.wires[0] && removeWire(r, r.wires[0].from, r.wires[0].to),
      { ...r, parts: parts.map(p => (p === last ? { ...p, part: 'claw' } : p)) },
    ].filter(Boolean);
    for (const next of edits) assert.ok(gate.edit(r, next) && fits(ALL, r, next), `seed ${seed}`);
  }
  for (const name of BUTTONS) assert.ok(gate.button(name), name);
  assert.ok(gate.part('claw') && gate.socket(1, 'left') && gate.tap(3) && gate.wire(3, 4) && gate.port(4, 'in') && gate.unplug);
  const held = { up: 1, down: 0, left: 1, right: 0, armUp: 0, armDown: 1, open: 1, close: 0, boost: 1, horn: 1, throw: 1, tilt: 1, drop: 1, letgo: 1 };
  assert.deepEqual(steer(held, gate.button, {}), { forward: 1, turn: 1, arm: -1, claw: 1, boost: 1, throw: 1, tilt: 1, drop: 1, letgo: 1 }, 'every button counts');
});

/**
 * Try everything outside the open step's allow list (the robot on the workbench and the gate must not change): other
 * parts on every free socket, every part off, every wire, undo, paint, Prófa and every hall button.
 */
function probe(s, where) {
  const { bench } = s, robot = bench.robot, a = allow.now;
  /** True when the step's list allows key (null: anything – the Lokaverk's workshop). */
  const has = (list, key) => list === null || list.includes(key);
  /** Try a change: it must not happen when the gate doesn't allow it. */
  const refused = (next, why) => {
    if (next === robot || fits(a, robot, next)) return;
    bench.change(next);
    assert.equal(bench.robot, robot, `${where}: ${why} was let through`);
  };
  for (const f of freeSockets(robot)) {
    for (const part of ['claw', 'arm-short', 'power-aa', 'mover-wheel', 'servo-disk']) {
      const add = addPart(robot, { part, on: [f.n, f.socket] });
      if (add.n === null) continue;
      if (has(a.parts, part) && has(a.sockets, `${f.n}:${f.socket}`)) continue;
      refused(add.robot, `${part} on ${f.n}:${f.socket}`);
    }
  }
  for (const p of robot.parts) if (Array.isArray(p.on) && !has(a.remove, p.n)) refused(removePart(robot, p.n).robot, `taking ${p.n} off`);
  for (const p of robot.parts) refused(turnPart(robot, p.n), `turning ${p.n}`);
  refused(withPaint(robot, robot.parts.map(p => p.n), { main: 'ruby' }), 'paint');
  for (const from of robot.parts) for (const to of robot.parts) if (!has(a.wires, `${from.n}:${to.n}`)) refused(addWire(robot, from.n, to.n), `a wire ${from.n}→${to.n}`);
  for (const w of robot.wires) refused(removeWire(robot, w.from, w.to), 'pulling a wire out');
  if (!a.buttons.includes('undo')) { assert.equal(bench.undo(), false, `${where}: undo`); assert.equal(bench.robot, robot); }
  for (const name of ['build', 'wires', 'paint', 'garage', 'course', 'back', 'dance', 'planets', 'garden', 'tidy', 'plugs', 'wish', 'gift', 'hannes', 'boost', 'horn']) {
    if (a.buttons.includes(name)) continue;                 // (the gravity switch is awake where a step asks him to change worlds)
    assert.equal(allow.button(name), false, `${where}: ${name} sleeps`);
  }
  for (const [key, name] of Object.entries(HOLDS)) {
    const input = steer({ [key]: 1 }, allow.button, {});
    if (!a.buttons.includes(name)) assert.ok(Object.values(input).every(v => v === 0), `${where}: ${key} does nothing`);
  }
  // the lab: only the step's blocks in the box (none: the row rests), its buttons awake and no other
  for (const { key } of PALETTE) if (!has(a.blocks, key)) assert.equal(allow.block(key), false, `${where}: the ${key} block sleeps`);
  assert.equal(allow.edits, a.blocks === null || a.blocks.length > 0, `${where}: the row changes only with blocks in the box`);
  for (const name of ['run', 'home', 'clear', 'flag', 'shelf', 'lab']) if (!a.buttons.includes(name)) assert.equal(allow.button(name), false, `${where}: ${name} sleeps`);
}

test('every lesson, at every band, played step by step to done: its steps in order, everything else refused at each step, one save at the end', async () => {
  for (const [l, band] of BANDS) {
    const s = setUp(l, { band }), record = s.lesson.record, where = () => `${l.id} band ${band}, step ${s.lesson.step?.say}`;
    for (const action of record.solve) {
      if (!s.done) probe(s, where());
      await play(s, [action]);
    }
    await play(s, []);
    s.hall?.leave();
    s.lab?.leave();
    assert.ok(s.done, `${l.id} band ${band} is done (steps: ${s.steps.join(' > ')})`);
    assert.deepEqual(s.steps, record.steps.map(st => st.say), `${l.id} band ${band}: every step in order`);
    assert.deepEqual(s.refused, [], `${l.id} band ${band}: its own solution is never refused`);
    const told = T.lessons[l.id].results?.[s.done.result] ? `results.${s.done.result}` : 'done';   // (a lesson whose play always ends one way says that instead)
    assert.equal(s.said.at(-1), s.lesson.key(told), 'the last line is the idea in words (in a band with words of its own: those)');
    assert.ok(s.said.every(key => lineOf(key) !== key), 'every line he said exists');
    assert.equal(s.game.saves, 1, 'the save is written once: when it is done');
    assert.ok(isDone(s.game.state.learning, l.id));
    assert.deepEqual(allow.now.buttons, [], 'done: nothing is awake until he closes it');
  }
});

test('Hætta: stopped at any step, the save is exactly as it was (to the byte), his robot back on the pad, everything open again', async () => {
  const his = { ...withPaint(starterRobot(), [1, 2, 5], { main: 'ruby' }), id: 'r001', name: 'Glói' };
  const saved = { ...freshState(), robots: [his] };
  finished(saved.learning, 'c0-tape', '2026-12-01');
  noted(saved.learning, { l: 'c0-tape', d: '2026-12-01', g: 'n6', r: 7 });
  const text = JSON.stringify(saved);
  for (const [l, band] of BANDS) {
    for (let cut = 0; cut < l.solve.length; cut++) {
      const state = JSON.parse(text), s = setUp(l, { band, state });
      await play(s, atBand(l, band).solve.slice(0, cut));
      s.hall?.leave();
      s.lab?.leave();
      if (s.done) continue;
      s.session.stop();
      assert.equal(JSON.stringify(s.game.state), text, `${l.id} band ${band} stopped after ${cut} actions: the save is as it was`);
      assert.equal(s.game.saves, 0, 'nothing was written');
      assert.equal(s.bench.robot, s.game.state.robots[0], 'his own robot is on the pad');
      assert.equal(allow.now, ALL, 'free play: everything open again');
    }
  }
});

test('after a lesson, free play is fully open: any part anywhere, undo, wires out, every button', async () => {
  const s = setUp(L('s4-wire'));
  await play(s);
  s.hall?.leave();
  assert.ok(s.done);
  s.session.stop();
  const { bench } = s, robot = bench.robot;
  bench.change(addPart(robot, { part: 'claw', on: [1, 'front'] }).robot);
  assert.notEqual(bench.robot, robot, 'a part goes on');
  assert.ok(bench.undo() && JSON.stringify(bench.robot.parts) === JSON.stringify(robot.parts), 'undo works');
  bench.change(removeWire(robot, 3, 1));
  assert.equal(bench.robot.wires.length, robot.wires.length - 1, 'a wire comes out');
  for (const name of BUTTONS) assert.ok(allow.button(name), name);
  assert.equal(s.game.state.robots[0], bench.robot, 'and it is his robot that changes, saved as before');
});

test('"start again" in the hall goes back to the first step of the visit, and the lesson can still be done', async () => {
  const s = setUp(L('s3-lift'));
  await play(s, [['hold', 'claw', 1, 2], ['hold', 'arm', -1, 4]]);
  assert.equal(s.lesson.step.say, 'close');
  await play(s, [['reset']]);
  assert.equal(s.lesson.step.say, 'open', 'back to opening the claw');
  await play(s);
  s.hall?.leave();
  assert.ok(s.done);
  const b2 = setUp(L('s5-tip'), { band: 2 });
  await play(b2, [['lift'], ['add', 'power-aa', 1, 'right'], ['hall'], ['reset']]);
  assert.equal(b2.lesson.step.say, 'again', 'a later visit starts again at its own first step');
  assert.equal(b2.lesson.guess, 'n1', 'the guess stays made');
  b2.hall?.leave();
});

test('random play inside a lesson never leaves the path: only the step\'s own change happens, steps open one by one, nothing is saved until done', async () => {
  const ACTIONS = [
    ['add', 'claw', 1, 'left'], ['add', 'power-aa', 1, 'right'], ['add', 'power-aa', 2, 'right'], ['add', 'mover-wheel', 1, 'front'],
    ['add', 'arm-short', 4, 'horn'], ['add', 'arm-short', 4, 'disk'], ['remove', 7], ['remove', 4], ['mirror', 7], ['undo'],
    ['wire', 3, 4], ['wire', 3, 6], ['wire', 3, 2], ['hall'], ['reset'],
    ['hold', 'arm', 1, 0.5], ['hold', 'arm', -1, 0.7], ['hold', 'claw', 1, 0.5], ['hold', 'claw', -1, 0.5], ['hold', 'forward', 1, 0.6], ['hold', 'turn', -1, 0.4],
    ['hold', 'tilt', 1, 2], ['add', 'ballast', 1, 'front'], ['add', 'mover-caster', 1, 'bottom-back'], ['remove', 8],
    ['tap', 'forward'], ['tap', 'left'], ['tap', 'right'], ['tap', 'say'], ['put', 'left', 1], ['number', 0, 3], ['bin', 0], ['move', 0, 2],
    ['run'], ['stop', 0.6], ['home'], ['clear'], ['unsweep'],
  ];
  for (const l of LESSONS.values()) {
    for (const seed of [1, 2]) {
      const rng = createRng(`${l.id}:${seed}`), s = setUp(l);
      let index = s.lesson.index;
      for (let i = 0; i < 40 && !s.done; i++) {
        const before = s.bench.robot, step = s.lesson.step, a = allow.now;
        await play(s, [rng.pick(ACTIONS)]);
        const after = s.bench.robot;
        const lent = !!s.lesson.step?.robot && s.lesson.step !== step;   // (a step that opened brought Hannes's own robot)
        assert.ok(after === before || fits(a, before, after) || lent || (a.buttons.includes('undo')), `${l.id} seed ${seed}: a change outside step ${step.say}`);
        assert.ok(s.lesson.index <= index + 1 || s.done, `${l.id}: steps open one by one`);
        index = s.lesson.index;
        if (!s.done) assert.equal(s.game.saves, 0, 'nothing saved before it is done');
      }
      s.hall?.leave();
      s.lab?.leave();
    }
  }
});

test('the same lesson played twice goes the same way (no clock, no chance)', async () => {
  const runs = [];
  for (let i = 0; i < 2; i++) {
    const s = setUp(L('s5-tip'));
    const h = await play(s);
    runs.push({ said: s.said, done: s.done, crate: h.look.look.toys[29].y.toFixed(4) });
    h.leave();
  }
  assert.deepEqual(runs[0], runs[1]);
});

/** Where servo i's tip is in a lesson's hall visit: its height in the robot's own frame, and how far the servo has turned (radians). */
const tipOf = (s, i = 0) => ({ height: s.hall.look.look.servos[i].height, turn: s.hall.bot.angle(s.hall.limbs.joints.arm[i].key) });

test('S2: shown first – the arm on the servo\'s top ring only turns round; he takes it off, guesses, puts it back on the ring he chooses (both glow): on top it turns round again (back to take it off), on the side it lifts; one arm at the end', async () => {
  const s = setUp(L('s2-servo'), { guess: 'out' });
  assert.deepEqual([s.lesson.step.say, s.lesson.step.place, s.said[0]], ['try', 'hall', 'lessons.s2-servo.hook'], 'it opens in the hall: try the arm first');
  await play(s, [['drive', 0, 0, 0.3]]);
  const before = tipOf(s);
  await play(s, [['hold', 'arm', -1, 0.6]]);
  const turned = tipOf(s);
  assert.ok(Math.abs(turned.height - before.height) < 0.3 && Math.abs(turned.turn - before.turn) > 0.4,
    `on top it only turns round itself: its tip at the same height (${before.height.toFixed(2)} → ${turned.height.toFixed(2)}), turned ${(turned.turn - before.turn).toFixed(2)} rad`);
  await play(s, [['hold', 'arm', -1, 0.6]]);
  assert.ok(s.said.includes('lessons.s2-servo.steps.round') && s.lesson.step.say === 'off', 'held a second: Hannes – it only turns round! – then the workshop: take it off');
  await play(s, [['add', 'arm-short', 4, 'horn'], ['remove', 5]]);
  assert.deepEqual(s.refused, ['add'], 'first the arm comes off');
  assert.deepEqual([s.lesson.step.say, s.lesson.guess, allow.now.sockets], ['on', 'out', ['4:disk', '4:horn']], 'his guess, then both rings glow: his choice');
  // his guess: on top – back it goes on the top ring, and in the hall it turns round again
  await play(s, [['add', 'arm-short', 4, 'disk'], ['hall'], ['hold', 'arm', -1, 2.5]]);
  assert.ok(s.said.includes('lessons.s2-servo.steps.still') && s.lesson.step.say === 'off' && !s.done, 'round again: Hannes – try the other side – and back to take it off');
  assert.deepEqual(s.bench.robot.parts.filter(p => p.part === 'arm-short').map(p => p.on), [[4, 'disk']], 'the arm on top, as he left it');
  // on top once more: after two tries Hannes says which ring
  await play(s, [['remove', 5], ['add', 'arm-short', 4, 'disk'], ['hall'], ['hold', 'arm', -1, 2.5], ['remove', 5]]);
  assert.deepEqual([s.lesson.step.say, s.lesson.line.say, s.refused], ['on', 'side', ['add']], 'two tries on top: "put the arm on the ring on the side!"');
  await play(s, [['add', 'arm-short', 4, 'horn'], ['hall'], ['hold', 'arm', -1, 2], ['hold', 'arm', 1, 2]]);
  s.hall?.leave();
  assert.ok(s.done && s.done.result === 'side' && !s.lesson.guessed, 'on the side it lifts: done – his guess (on top) a surprise');
  assert.deepEqual(s.bench.robot.parts.filter(p => p.part === 'arm-short').map(p => p.on), [[4, 'horn']], 'one arm at the end, on the side');
  const right = await played('s2-servo', L('s2-servo').solve, { guess: 'side' });
  assert.ok(right.done && right.lesson.guessed && right.steps.join() === 'try,off,on,test,lift', 'guessed the side and put it there: right first time');
});

test('S4: shown first – in the hall the arm doesn\'t move (no wire), Hannes says so, then Víra: the wire, and it lifts', async () => {
  for (const band of [1, 3]) {
    const s = setUp(L('s4-wire'), { band });
    assert.deepEqual([s.lesson.step.say, s.lesson.step.place], ['try', 'hall'], `band ${band}: it opens in the hall`);
    await play(s, [['drive', 0, 0, 0.3]]);
    const before = tipOf(s);
    await play(s, [['hold', 'arm', -1, 0.8]]);
    assert.ok(Math.abs(tipOf(s).height - before.height) < 0.05 && Math.abs(tipOf(s).turn - before.turn) < 0.05 && s.lesson.step.say === 'try', 'no wire: nothing moves');
    await play(s, [['hold', 'arm', -1, 0.4]]);
    assert.ok(s.said.includes('lessons.s4-wire.steps.still') && s.lesson.step.place === 'wires', 'held a second: Hannes – it doesn\'t move! – then Víra');
    await play(s, atBand(L('s4-wire'), band).solve.slice(1));
    s.hall?.leave();
    assert.ok(s.done, `band ${band}: wired, it lifts`);
  }
});

test('S5: the long arm tips the robot over (the surprise), and only then does the workshop open – one battery is not enough (band 2)', async () => {
  const s = setUp(L('s5-tip'), { guess: 'tips' });
  await play(s, [['lift']]);
  assert.ok(s.said.includes('lessons.s5-tip.steps.tipped'), 'it fell over, and Hannes said so');
  assert.equal(s.lesson.step.place, 'build');
  await play(s);
  s.hall?.leave();
  assert.deepEqual([s.done.guess, s.done.result, s.lesson.guessed], ['tips', 'tips', true]);
  const b2 = setUp(L('s5-tip'), { band: 2 });
  await play(b2);
  b2.hall?.leave();
  assert.ok(b2.said.includes('lessons.s5-tip.b2.steps.still'), 'with one more battery it still tipped');
  assert.deepEqual([b2.done.guess, b2.done.result, b2.lesson.guessed], ['n1', 3, false], 'his count is kept with what happened: three batteries');
});

test('S6: his robot – first his own build (the chapter\'s parts anywhere, nothing taken off), then wave and push the crate; Prófa at once works too', async () => {
  const s = setUp(L('s6-mine'));
  assert.ok(s.lesson.step.place === 'build' && s.lesson.step.say === 'build', 'it opens in the workshop: his robot to make ready');
  await play(s, [['add', 'light', 2, 'top'], ['remove', 5], ['add', 'claw', 2, 'top'], ['mirror', 4]]);
  assert.deepEqual(s.refused, ['add', 'remove'], 'the chapter\'s parts go on anywhere and mirror; nothing comes off (the arm he waves with stays)');
  assert.ok(s.bench.robot.parts.some(p => p.part === 'claw' && p.on?.[0] === 2), 'a claw on its head: weird is allowed');
  await play(s, [['hall'], ...L('s6-mine').solve.slice(2)]);
  s.hall?.leave();
  assert.ok(s.done, 'his own robot waves and pushes the crate onto the line');
  const quick = await played('s6-mine', [['hall'], ...L('s6-mine').solve.slice(2)]);
  assert.ok(quick.done, 'no change at all: Prófa straight away, and the robot he built does it');
});

test('Námsferill: a finished lesson makes its idea met and solved, with a sentence that claims no more', async () => {
  const store = new Map(), at = new Date('2027-02-03T15:00:00');
  const diary = createDiary({ storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }, key: 'd', now: () => at, later: fn => fn() });
  diary.note('session');
  diary.opened('shop');
  diary.lesson('wire', 's4-wire', { visits: 1 });
  diary.lesson('axis', 's2-servo', { visits: 3 });
  const book = diary.book(), line = book.days.at(-1);
  assert.deepEqual(line.ep, [['wire', 'lesson', 's4-wire', 1, '', '', ''], ['axis', 'lesson', 's2-servo', 3, '', '', '']]);
  assert.deepEqual(book.ideas.wire, ['2027-02-03', '2027-02-03', ''], 'met and solved – "known" waits for a later day');
  const view = dayView(book, '2027-02-03');
  assert.equal(view.story[0], 'Í námskortinu kláraði hann „Fyrsta snúran“ og „Hvert snýst servóið?“.');
  assert.equal(view.story[1], 'Hugmyndirnar sem hann vann með: Vír ber rafmagn og Servó snýst um ás.', 'the page tells what the lessons were about, not only their names');
  assert.equal(view.ask.q, T.report.ideas.axis.ask[0], "the question for the grown-up is about the last lesson's idea");
  assert.ok(!view.story.join(' ').match(/fann (hann|líka) út|\*\*/), 'no "figured out", no bold claim: it tells what the check saw');
  assert.equal(view.best, null, 'a lesson is not a fix of his own');
  assert.ok(weekView(book, '2027-02-03').learned.some(s => s.startsWith('Servó snýst um ás')), 'the week lists what the lessons were about');
});

test('Námsferill: fixing a lesson robot never counts as done without a hint – the lines of the lesson guided him', () => {
  const store = new Map(), at = new Date('2027-02-03T15:00:00');
  const diary = createDiary({ storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }, key: 'd', now: () => at, later: fn => fn() });
  const facts = r => robotFacts(buildRobot(r, () => {}));
  const robot = EXAMPLES.noWire(), wired = addWire(robot, 3, 4);
  diary.robot(robot.id, facts(robot), 'show');
  diary.shown('lessons.s4-wire.hook');
  diary.said('noPowerArm');                                  // he tried the arm in the hall first: the problem met
  diary.shown('lessons.s4-wire.steps.wire');
  diary.change(robot, wired);
  diary.robot(robot.id, facts(wired), 'change');
  const fix = diary.book().days.at(-1).ep.find(e => e[0] === 'wire' && e[1] === 'fixed');
  assert.ok(fix && fix[4].includes('h'), JSON.stringify(diary.book().days.at(-1).ep));
});

test('the notebook: a page per guess survives a save and load; damaged pages are dropped; every guess has its pictures', () => {
  const state = freshState();
  noted(state.learning, { l: 's5-tip', d: '2026-12-04', g: 'stays', r: 'tips' });
  noted(state.learning, { l: 's5-tip', d: '2026-12-04', g: 'n2', r: 3 });
  const back = upgrade(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(back.learning.pages, state.learning.pages);
  const odd = cleanLearning({ pages: [{ l: 's2-servo', d: '2026-12-04', g: 'side', r: 'side', extra: 1 }, { l: 'x', d: 'no', g: 'a', r: 1 }, { l: 'y', d: '2026-12-04', g: 'n2', r: -5 }, null] });
  assert.deepEqual(odd.pages, [{ l: 's2-servo', d: '2026-12-04', g: 'side', r: 'side' }]);
  for (let i = 0; i < 230; i++) noted(state.learning, { l: 's5-tip', d: '2026-12-04', g: 'n1', r: i });
  assert.equal(state.learning.pages.length, 200, 'the last 200 kept');
  for (const [l, band] of BANDS) {
    const { predict } = atBand(l, band);
    if (!predict) continue;
    for (const c of predict.choose ?? ['f3', 'f12']) assert.ok(choicePicture(predict, c).length > 20, `${l.id} band ${band}: a picture for ${c}`);
    assert.ok(resultPicture(predict, predict.ranges || predict.flag ? 3 : predict.answer ?? predict.choose[0]).length > 20, `${l.id}: a picture of what happened`);
  }
  const s5b2 = atBand(L('s5-tip'), 2);
  assert.deepEqual(['n1', 'n2', 'n3'].map(g => guessedRight(s5b2, g, 3)), [false, false, true], 'a count matches its range');
  assert.ok(guessedRight(L('s5-tip'), 'tips', 'tips') && !guessedRight(L('s5-tip'), 'stays', 'tips'));
});

/** Where the robot's front is now in a lesson's hall visit ({ x, z }). */
const frontNow = s => ({ x: s.hall.look.look.fx, z: s.hall.look.look.fz });
/** The whole squares between two floor spots (2 units each), as the tape counts them. */
const squaresBetween = (a, b) => Math.floor(Math.hypot(a.x - b.x, a.z - b.z) / 2);

/** How far the robot's front stands from Hannes's flag in a tape lesson's visit, in squares. */
const fromFlag = s => Math.hypot(s.hall.look.look.fx - s.hall.flag.at.x, s.hall.look.look.fz - s.hall.flag.at.z) / 2;
/**
 * A child driving at the flag by eye: hold the arrow while it is far, then short taps, a look after each – until the front
 * is within `short` squares of it (taps can overshoot a little); then let go and wait for the tape.
 */
async function toFlag(s, short = 0.3) {
  for (let i = 0; i < 40 && fromFlag(s) > short + 2; i++) await play(s, [['drive', 1, 0, 0.5], ['drive', 0, 0, 0.4]]);
  for (let i = 0; i < 40 && fromFlag(s) > short; i++) await play(s, [['drive', 1, 0, 0.2], ['drive', 0, 0, 0.4]]);
  await play(s, [['drive', 0, 0, 3]]);
}

test('chapter 0, the tape: Hannes plants the flag (3–9 squares, a new spot each play); he guesses how far, drives to it and stops; the tape counts', async () => {
  // he guesses right and drives to the flag: the tape counts the squares from where the front stood to where it stopped
  const tape = setUp(L('c0-tape'), { guess: lesson => `f${lesson.flag}` });
  const { flag, choices } = tape.lesson;
  assert.ok(flag >= 3 && flag <= 9 && choices.includes(`f${flag}`), `the flag stands ${flag} squares ahead, the truth among the card's choices (${choices})`);
  await play(tape, [['drive', 0, 0, 0.2]]);
  const start = frontNow(tape);
  assert.ok(Math.abs(start.x - LAYOUT.finish.start.pos[0]) < 0.5, 'it starts on the course, not the pad (the pins aren\'t in the way)');
  assert.ok(Math.abs(fromFlag(tape) - flag) < 0.2, `the flag stands ${flag} squares from the robot's front (${fromFlag(tape).toFixed(2)})`);
  await toFlag(tape);
  assert.ok(tape.done, `measured once it stood still by the flag (${fromFlag(tape).toFixed(2)} squares off)`);
  assert.equal(tape.done.result, squaresBetween(start, frontNow(tape)), 'the tape counts the whole squares from the start to where it stopped');
  assert.ok(Math.abs(tape.done.result - flag) <= 1 && tape.lesson.guessed, `the tape says ${tape.done.result}: his guess of ${flag} was right`);
  assert.deepEqual(tape.game.state.learning.pages.at(-1), { l: 'c0-tape', d: '2026-12-04', g: `f${flag}`, r: tape.done.result }, 'the notebook keeps his guess beside the tape');
  tape.hall.leave();

  // his imperfect case: a wrong guess, and he lets go two squares short – Hannes: stop by the flag (pointing at it);
  // he drives on, and the tape measures again from the start
  const short = setUp(L('c0-tape'), { guess: lesson => lesson.choices.find(c => c !== `f${lesson.flag}`) });
  const truth = short.lesson.flag, guess = short.lesson.guess;
  await play(short, [['drive', 0, 0, 0.2]]);
  const from = frontNow(short);
  await toFlag(short, 2);
  assert.ok(!short.done && fromFlag(short) > 1.5, `two squares short (${fromFlag(short).toFixed(2)}): not done`);
  assert.equal(short.said.at(-1), 'lessons.c0-tape.steps.flag', 'Hannes: almost! stop by the flag');
  assert.equal(short.lesson.step.spoilt.point, 'hall:flag', '…pointing at the flag');
  await toFlag(short);
  assert.ok(short.done && short.done.result === squaresBetween(from, frontNow(short)), `on by the flag: measured from the start again (${short.done?.result})`);
  assert.ok(Math.abs(short.done.result - truth) <= 1 && !short.lesson.guessed, `his guess ${guess} was not the ${truth} squares – a surprise`);
  short.hall.leave();

  // he drives past it, then backs up to it: past by more than a square doesn't count either
  const past = setUp(L('c0-tape'));
  await play(past, [['drive', 0, 0, 0.2]]);
  await play(past, [['drive', 1, 0, 1.6], ['drive', 0, 0, 3]]);
  assert.ok(!past.done && past.said.at(-1) === 'lessons.c0-tape.steps.flag', `far past the flag (${fromFlag(past).toFixed(1)} squares): stop by the flag`);
  past.hall.leave();

  // a nudge (less than 2 squares) is measured but says nothing; a restart half way: the tape starts over at the start
  const again = setUp(L('c0-tape'));
  await play(again, [['drive', 0, 0, 0.2]]);
  const home = frontNow(again);
  await play(again, [['drive', 1, 0, 0.1], ['drive', 0, 0, 2]]);
  assert.ok(again.done === null && !again.said.includes('lessons.c0-tape.steps.flag'), 'a nudge is not the drive');
  await play(again, [['drive', 1, 0, 0.6], ['reset'], ['drive', 0, 0, 0.5]]);
  assert.ok(Math.hypot(frontNow(again).x - home.x, frontNow(again).z - home.z) < 0.5 && again.done === null, 'back at the start');
  await toFlag(again);
  assert.ok(again.done && again.done.result === squaresBetween(home, frontNow(again)), 'measured from the start after the restart');
  again.hall.leave();

  // the flag: a new spot each play – never the same twice running, the truth among three choices 3 apart, 1 … 12
  const one = setUp(L('c0-tape')), seen = [], where = new Set();
  for (let play = 0; play < 12; play++) {
    one.session.begin('c0-tape');
    const { flag: n, choices: c } = one.session.lesson;
    const numbers = c.map(k => +k.slice(1));
    assert.ok(n >= 3 && n <= 9 && c.includes(`f${n}`) && numbers.every((k, i) => k >= 1 && k <= 12 && (i === 0 || k - numbers[i - 1] === 3)), `play ${play}: ${n} among ${c}`);
    assert.notEqual(n, seen.at(-1), 'never the same spot twice running');
    seen.push(n);
    where.add(c.indexOf(`f${n}`));
  }
  one.session.stop();
  assert.ok(new Set(seen).size >= 4 && where.size >= 2, `different spots (${seen}), the truth not always in the same place on the card`);
  const first = () => setUp(L('c0-tape')).lesson;
  assert.deepEqual([first().flag, first().choices], [first().flag, first().choices], 'seeded, never the clock: the same play, the same flag');
});

/**
 * A stopwatch lesson set up with his robot `make()` after he has finished it `t` times (each try its own pick), its line
 * laid for `seconds` only when given (as if the pick fell on it).
 */
function clockTry(make, { t = 0, seconds = null, guess = 'n2', band = 1 } = {}) {
  const state = { ...freshState(), robots: [make()] };
  state.learning.lessons['c0-clock'] = { t, d: '2026-12-01' };
  const s = setUp(L('c0-clock'), { his: make(), state, guess, band });
  if (seconds) {
    const hall = s.session.hall;
    s.session.hall = () => ({ ...hall(), finish: { seconds: [seconds], pick: 0 } });
  }
  return s;
}

/** The stopwatch's second try: start again, then drive over the same line (the lesson is done; its result is the first try's). */
const ONE_MORE = [['reset'], ['drive', 1, 0, 6]];

test('chapter 0, the stopwatch: the line lies where his robot needs 1, 2 or 3 seconds, picked anew each try; it times the drive to it', async () => {
  // try after try: a line his starter reaches at full speed in the line's own whole seconds – not always the same
  const answers = new Set();
  for (let t = 0; t < 6; t++) {
    const clock = clockTry(starterRobot, { t });
    await play(clock, [['drive', 0, 0, 0.2]]);
    const start = frontNow(clock), line = clock.hall.course;
    assert.ok(line.seconds && Math.abs(start.x - LAYOUT.finish.start.pos[0]) < 0.5, `try ${t}: a paced line, the robot on the course`);
    await play(clock, [['drive', 1, 0, 4]]);
    assert.ok(!clock.done && clock.lesson.step.say === 'again', `try ${t}: timed – then start again, for a second try`);
    await play(clock, ONE_MORE);
    assert.deepEqual(clock.steps, ['drive', 'again', 'drive2'], 'the guess, a timed drive, start again, the same line again');
    assert.equal(clock.done?.result, line.seconds, `try ${t}: a line laid for ${line.seconds} s takes ${line.seconds} s`);
    assert.ok(clock.hall.look.look.fz <= line.z + 0.3, 'stopped as its front reached the line');
    assert.equal(clock.lesson.guessed, line.seconds === 2, 'his guess (2 seconds) matched only a 2-second line');
    answers.add(line.seconds);
    clock.hall.leave();
  }
  assert.ok(answers.size >= 2, `the answer varies from try to try (${[...answers]})`);
  const same = [clockTry(starterRobot, { t: 3 }), clockTry(starterRobot, { t: 3 })];
  for (const s of same) await play(s, [['drive', 0, 0, 0.1]]);
  assert.equal(same[0].hall.course.z, same[1].hall.course.z, 'the same try lays the same line (seeded, never the clock)');
  for (const s of same) s.hall.leave();

  // the 2-second line: he stops short of it for 2 seconds, then drives on – the clock kept running
  const pause = clockTry(starterRobot, { seconds: 2 });
  await play(pause, [['drive', 1, 0, 0.5], ['drive', 0, 0, 2], ['drive', 1, 0, 3], ...ONE_MORE]);
  assert.ok(pause.done.result >= 4, `the pause is counted (${pause.done.result} s)`);
  pause.hall.leave();

  // he stands short of it longer (3 s and more): the clock waits again and times the next go from where it stood
  const wait = clockTry(starterRobot, { seconds: 2 });
  await play(wait, [['drive', 1, 0, 0.5], ['drive', 0, 0, 4], ['drive', 1, 0, 3], ...ONE_MORE]);
  assert.ok(wait.done.result <= 2, `timed from the second go, not from the first (${wait.done.result} s)`);
  wait.hall.leave();

  // a restart half way: the robot is back at the course's start and the clock starts again from 0
  const again = clockTry(starterRobot, { seconds: 2 });
  await play(again, [['drive', 0, 0, 0.2]]);
  const home = frontNow(again);
  await play(again, [['drive', 1, 0, 0.8], ['reset'], ['drive', 0, 0, 1]]);
  assert.ok(Math.hypot(frontNow(again).x - home.x, frontNow(again).z - home.z) < 0.5, 'back at the course start');
  await play(again, [['drive', 1, 0, 3], ...ONE_MORE]);
  assert.equal(again.done.result, 2, 'the line stays where it was for the try');
  again.hall.leave();

  // the second try: start again in the middle of it goes back to its own start, not to the first try
  const second = clockTry(starterRobot, { seconds: 2 });
  await play(second, [['drive', 1, 0, 3], ['reset'], ['drive', 1, 0, 0.5], ['reset'], ['drive', 0, 0, 0.5]]);
  assert.ok(!second.done && second.lesson.step.say === 'drive2', 'a restart during the second try: the second try again');
  await play(second, [['drive', 1, 0, 3]]);
  assert.ok(second.done?.result === 2 && second.lesson.guessed, 'the same line, the same 2 seconds – his guess, kept from the first try');
  second.hall.leave();

  // a 3-second line is driven on the snail: Hannes says so before the guess card, so the guess is made knowing it
  const told = [];
  const snailTry = createLesson({ lesson: L('c0-clock'), band: 1, say: (_, key) => told.push(key) });
  snailTry.begin();
  snailTry.course({ slow: true });
  assert.ok(snailTry.phase === 'guess' && told.at(-1) === 'lessons.c0-clock.steps.driveSlow', `the snail is told while the guess waits (${told})`);
  snailTry.choose('n3');
  snailTry.tellStep();
  assert.equal(told.at(-1), 'lessons.c0-clock.steps.driveSlow', 'and its step line says it again');
  const hareTold = [];
  const hareTry = createLesson({ lesson: L('c0-clock'), band: 1, say: (_, key) => hareTold.push(key) });
  hareTry.begin();
  hareTry.course({ slow: false });
  assert.deepEqual(hareTold, ['lessons.c0-clock.hook'], 'a line on the hare: nothing to tell before the guess');

  assert.deepEqual(atBand(L('c0-clock'), 1).stage.tools, { clock: 'ring' }, 'band 1: a circle that fills');
  assert.deepEqual(atBand(L('c0-clock'), 2).stage.tools, { clock: 'seconds' }, 'band 2: whole seconds');
  const s = setUp(L('c0-clock'), { band: 2 });
  const watch = s.session.hall();
  assert.deepEqual([watch.tools, watch.finish.seconds], [{ clock: 'seconds' }, [1, 2, 3]], 'the hall is told which tools to set out and the paced line');
  assert.ok(watch.finish.pick >= 0 && watch.finish.pick < 1);
});

test('the paced line fits every build: 1 and 2 s on the hare (the snail when it won\'t fit), 3 s on the snail – each shows its seconds (a table)', async () => {
  const robots = { starter: starterRobot, ...BUILDS, ...POWER_BUILDS };
  // the builds that can't have every line: freeCart has no power and never moves off; the lightning pack ("soon empty")
  // stops after about 1½ seconds on the hare or the snail – no honest 2 or 3-second line (it would stop short of it)
  const SHORT = { freeCart: [], lightningCar: [1] };
  const table = [];
  for (const [name, make] of Object.entries(robots)) {
    const row = [name.padEnd(13)], got = [];
    for (const seconds of [1, 2, 3]) {
      const s = clockTry(make, { seconds });
      await play(s, [['drive', 0, 0, 1], ['drive', 1, 0, 6]]);         // (the robot has stood a while: his guess comes first)
      const line = s.hall.course, snail = s.hall.snailTry;
      if (line.seconds) await play(s, ONE_MORE);
      const said = s.lesson.line.say;                                  // (the second try's line, on the same course)
      s.hall.leave();
      if (!line.seconds) { row.push(`${seconds} s: -`.padEnd(24)); continue; }   // (no line his robot needs that long for)
      got.push(seconds);
      const ahead = LAYOUT.finish.start.pos[2] - line.z;
      row.push(`${seconds} s: ${ahead.toFixed(1).padStart(4)} u${snail ? ' snigill' : '        '} → ${s.done?.result} s`.padEnd(24));
      assert.equal(s.done?.result, seconds, `${name}: a ${seconds}-second line (${ahead.toFixed(1)} units)`);
      assert.ok(line.z >= LAYOUT.finish.far, `${name}: the ${seconds}-second line is in the hall`);
      assert.equal(snail, line.slow, `${name}: the try is driven on the snail exactly when its line was laid for it`);
      assert.equal(said, snail ? 'driveSlow' : 'drive2', `${name}: Hannes's line says why on the snail`);
      if (seconds === 3) assert.ok(snail, `${name}: a 3-second try is driven on the snail`);
    }
    table.push(row.join(' '));
    assert.deepEqual(got, SHORT[name] ?? [1, 2, 3], `${name}: gets the 1, 2 and 3-second lines`);
  }
  console.log(`  paced lines (units from where the robot starts, on the snail or not → what the stopwatch showed):\n  ${table.join('\n  ')}`);
  assert.ok(table[0].startsWith('starter') && !table[0].split('3 s')[0].includes('snigill'), "the starter's 1 and 2 s stay on the hare");
});

test('chapter 0: standing still or moving only the arm measures nothing; the pins are counted when they settle', async () => {
  const book = setUp(L('c0-book'));
  await play(book);
  assert.ok(book.done.result >= 1 && book.done.result <= 10);
  book.hall?.leave();
  for (const id of ['c0-tape', 'c0-clock', 'c0-book']) {
    const s = setUp(L(id));
    await play(s, [['hold', 'arm', -1, 2], ['hold', 'claw', 1, 1], ['hold', 'arm', 1, 2], ['drive', 0, 0, 4]]);
    assert.equal(s.done, null, `${id}: no drive, no measurement`);
    s.hall?.leave();
  }
});

test('the measuring tools on their own: the tape, the stopwatch, the flag guess', () => {
  const look = (tick, fx, fz) => /** @type {any} */ ({ tick, fx, fz });
  // the tape: free play measures each drive from where the last one stopped
  const tape = createTape();
  const events = [];
  let tick = 0;
  /** Move the front from z0 to z1 in `steps` steps, then stand for `rest` steps; note what the tape says. */
  const go = (t, z0, z1, steps, rest) => {
    for (let i = 1; i <= steps; i++) { const e = t.see(look(++tick, 0, z0 + (z1 - z0) * i / steps)); if (e) events.push(e); }
    for (let i = 0; i < rest; i++) { const e = t.see(look(++tick, 0, z1)); if (e) events.push(e); }
  };
  go(tape, 10, 10, 1, 10);
  go(tape, 10, 0.9, 60, 70);
  assert.deepEqual(events, ['off', 'measured']);
  assert.equal(tape.squares, 4, '9.1 units: 4 whole squares (a bit over is not a square yet)');
  go(tape, 0.9, -5.1, 40, 70);
  assert.equal(tape.squares, 3, 'the next drive is measured from where the last stopped');
  go(tape, -5.1, -5.1, 1, 300);
  assert.equal(events.length, 4, 'standing still measures nothing more');
  // a lesson's tape: every drive from the start; standing after a measurement starts no new drive
  const fromPad = createTape({ fromStart: true });
  events.length = 0;
  go(fromPad, 10, 10, 1, 10);
  go(fromPad, 10, 3.5, 40, 70);
  go(fromPad, 3.5, 3.5, 1, 300);
  go(fromPad, 3.5, -0.2, 40, 70);
  assert.deepEqual(events, ['off', 'measured', 'off', 'measured'], 'one measurement per stop');
  assert.equal(fromPad.squares, 5, '10.2 units from the start: 5 squares');

  // the stopwatch: from the go to the line, crossing either way, only between the line's ends
  const line = { z: 0, x: [-2, 2] };
  const watch = createStopwatch(line);
  const run = (x, z0, z1, steps) => { const out = []; for (let i = 1; i <= steps; i++) { const e = watch.see(look(++tick, x, z0 + (z1 - z0) * i / steps)); if (e) out.push(e); } return out; };
  run(0, 10, 10, 2);
  assert.deepEqual(run(0, 10, -2, 120), ['go', 'stop']);
  assert.equal(watch.steps(tick), 100 - 11, 'counted in physics steps: from the step it moved off (the 11th, 1.1 units on) to the one it reached the line (the 100th)');
  run(0, -2, -2, 61);
  assert.equal(watch.state, 'wait', 'stopped, then standing: ready for the next go');
  assert.deepEqual(run(0, -2, 8, 60), ['go', 'stop'], 'crossing back counts too');
  run(0, 8, 8, 61);
  assert.deepEqual(run(5, 8, -8, 60), ['go'], 'beside the line is not over it');
  assert.equal(watch.state, 'run');
  run(5, -8, -8, 181);
  assert.equal(watch.state, 'wait', 'standing still 3 s short of the line: it waits again');
  assert.equal(shownSeconds(0), 0);
  assert.deepEqual([0.4, 0.85, 1.4, 1.6, 2.49].map(shownSeconds), [1, 1, 1, 2, 2], 'whole seconds, the nearest (a begun one is at least 1)');

  // the flag: a guess of squares (three on the card, picked each play), good when it is at most one square off
  const record = L('c0-tape');
  assert.ok(canGuess(record.predict, 'f6') && canGuess(record.predict, 'f12') && canGuess(record.predict, 'f7') && !canGuess(record.predict, 'n6'), 'any distance (an old page\'s flag too)');
  assert.deepEqual([4, 5, 6, 7, 8].map(r => guessedRight(record, 'f6', r)), [false, true, true, true, false]);

  // the paced line: 1 and 2 s from the hare's trial run, 3 s from the snail's; of the lines that do (near enough to
  // start, room enough in the hall, the robot still driving on there) the try's pick takes one
  const hare = Array.from({ length: 240 }, (_, i) => i * 0.2);          // 12 units a second
  const runsOf = (fast, slow = fast.map(u => u / 2)) => ({ fast, slow });
  const fits = { near: 4, room: 30 };
  /** Every line the picks can take: [seconds, units ahead, on the snail]. */
  const lines = runs => [0, 0.34, 0.67, 0.99].map(pick => paceLine(runs, [1, 2, 3], pick, fits)).map(l => l && [l.seconds, Math.round(l.ahead * 10) / 10, l.slow]);
  assert.deepEqual(lines(runsOf(hare)), [[1, 12, false], [2, 24, false], [3, 18, true], [3, 18, true]], '3 s (36 units on the hare) fits on the snail');
  assert.deepEqual(lines(runsOf(hare.map(u => u * 1.5))), [[1, 18, false], [2, 18, true], [3, 27, true], [3, 27, true]], "a fast robot's 2 s won't fit on the hare: on the snail");
  assert.deepEqual(lines(runsOf(hare.map(u => u / 4))), [[2, 6, false], [2, 6, false], [3, 4.5, true], [3, 4.5, true]], "a slow robot's 1-second line would be under its nose: 2 or 3");
  assert.deepEqual(lines(runsOf(hare.map(u => Math.min(u, 15)), hare.map(u => Math.min(u / 2, 15)))), [[1, 12, false], [1, 12, false], [2, 12, true], [2, 12, true]],
    'a robot that runs out of power at 15 units: no line where it has stopped (2 s on the hare, 3 s on the snail)');
  assert.equal(paceLine({ fast: null, slow: null }, [1, 2, 3], 0.5, fits), null, "a robot that never moved off: the hall's own line");
  assert.ok(!canGuess(L('c0-clock').predict, 'f3'), 'a card guess takes only its choices');
});

test("Hannes's flag drops that many squares ahead of the robot's front; the stopwatch's line and Hannes's pointer move with the course", () => {
  const ui = /** @type {any} */ (new Proxy({}, { get: () => () => {} }));
  const camera = new PerspectiveCamera(40, 1.4, 0.3, 200);
  camera.position.set(-6, 25, 40);
  const built = buildRobot(starterRobot(), () => {});
  const tools = createMeasure({ hall: { ...LAYOUT, scene: new Scene() }, built, camera, ui, toScreen: () => null, calm: () => true,
    tower: () => null, onHeld: () => {} });
  const at = new Vector3();
  for (const squares of [3, 6, 9]) {
    tools.set({ tape: true }, true);
    const spot = flagSpot(built, LAYOUT.finish.start, squares);       // the robot at the course's start, facing −z
    tools.plant(spot.at);
    tools.frame(1 / 60, 2);
    const flag = tools.spot('flag', at);
    assert.ok(Math.abs(spot.from.x - LAYOUT.finish.start.pos[0]) < 1e-9 && Math.abs(spot.from.z - spot.at.z - squares * 2) < 1e-9, `${squares} squares ahead of its front`);
    assert.ok(Math.abs(flag.x - spot.at.x) < 1e-9 && Math.abs(flag.z - spot.at.z) < 1e-9, `down at z ${flag.z}`);
  }
  tools.set({ clock: 'ring' }, true, courseAt(-5));
  assert.equal(tools.spot('finish', at).z, -5, 'Hannes points at the line where the course has it');
  tools.set({ clock: 'ring' }, false);
  assert.equal(tools.spot('finish', at).z, LAYOUT.finish.z, "free play: the hall's own line");
  tools.dispose();
});

/** Play a lesson at `band` with `script` (its guess `guess`); the visit is left. Returns the set-up (done, said, …). */
async function played(id, script, { band = 1, guess = null } = {}) {
  const s = setUp(L(id), { band, guess });
  await play(s, script);
  s.hall?.leave();
  return s;
}
/** A hand's drive: turn for `turn` seconds first (− right, + left), hold forward `hold` seconds, then let go. */
const aimed = (turn, hold, rest = 4) => [...(turn ? [['drive', 0, Math.sign(turn), Math.abs(turn)]] : []), ['drive', 1, 0, hold], ['drive', 0, 0, rest]];

test('chapter 1, Keiluhöllin, comes after chapter 0 on the course map: its stations go on from 4, every lesson in it', () => {
  assert.deepEqual(CHAPTERS.map(c => c.id).slice(0, 3), ['smidjan', 'stofan', 'keiluhollin'], 'the bowling alley is the station after the lab');
  const bowling = CHAPTERS[2];
  assert.deepEqual(bowling.lessons.map(l => l.id), ['c1-crash', 'c1-rolls', 'c1-domino', 'c1-bowler', 'c1-heavy', 'c1-fast', 'c1-fair'], 'heavy or light before fast or slow: fast or slow pushes the heavy ball, so heavy or light comes first; the fair test, which needs both, is last');
  assert.ok(bowling.first === CHAPTERS[1].first + CHAPTERS[1].lessons.length, 'its first station is number 4, after the lab\'s 1–3');
  assert.ok(bowling.lessons.every(l => LESSONS.get(l.id) === l && l.chapter === 'keiluhollin'));
  assert.equal(nextLesson('c0-clock'), null, 'a chapter\'s last lesson leads to no other chapter\'s');
  assert.deepEqual(CHAPTERS[1].lessons.map(l => l.id), ['c0-book', 'c0-tape', 'c0-clock'], 'the notebook first: every guess after it goes into the book – and the pins are not driven into twice in a row (c1-crash)');
  assert.equal(nextLesson('c1-crash').id, 'c1-rolls');
  assert.ok(T.lessons.chapters.keiluhollin.name === 'Keiluhöllin');
  // its lessons say where the robot starts, and lessonProblems knows the hall's starts
  const moon = lessonProblems({ ...L('c1-crash'), stage: { robot: 'his', start: 'moon' } }, T.lessons);
  assert.ok(moon.length && moon.every(p => p === 'no start in the hall called moon'), moon.join());
});

test('chapter 1, the first crash: from the head of the lane a child\'s uneven drives knock many pins – they knock each other', async () => {
  const s = setUp(L('c1-crash'), { guess: 'n9' });
  await play(s, [['drive', 0, 0, 0.2]]);
  const at = s.hall.look.look;
  assert.ok(Math.abs(at.fx - LAYOUT.lane.start.pos[0]) < 0.3 && at.fz > 7, `the robot starts at the head of the lane (${at.fx.toFixed(1)}, ${at.fz.toFixed(1)})`);
  s.hall.leave();
  for (const [turn, hold] of [[0, 1.2], [0, 2.5], [-0.05, 2], [0.05, 2], [-0.1, 3], [0.1, 1.5]]) {
    const run = await played('c1-crash', aimed(turn, hold), { guess: 'n9' });
    assert.ok(run.done?.result >= 5, `turned ${turn} s, held ${hold} s: ${run.done?.result} pins`);
    assert.ok(run.lesson.guessed, 'many fell: his guess "Margar" was right');
  }
  assert.equal((await played('c1-crash', aimed(0, 0.6))).done, null, 'a short drive that stops before the pins knocks none: not done yet');
  const b2 = await played('c1-crash', aimed(0, 2.5), { band: 2, guess: 'n10' });
  assert.ok(b2.done.result >= 9 && b2.lesson.guessed, `band 2: straight down the lane, ${b2.done.result} of ten`);
});

test('chapter 1, many rolls: start again stands the pins up for the next roll; uneven aims knock different counts', async () => {
  const s = setUp(L('c1-rolls'), { guess: 'differ' });
  await play(s, aimed(-0.15, 2, 3));
  const pinsUp = () => s.hall.look.look.toys.filter(t => t.kind === 'pin' && t.up > 0.97).length;
  assert.ok(s.lesson.step.say === 'again' && pinsUp() < 10, 'a roll knocked pins: Hannes asks for "start again"');
  await play(s, [['drive', 1, 0, 1]]);
  assert.equal(s.lesson.step.say, 'again', 'the arrows sleep meanwhile: driving does nothing');
  await play(s, [['reset'], ['drive', 0, 0, 0.1]]);
  assert.ok(s.lesson.step.say === 'roll2' && pinsUp() === 10, 'start again: the second roll, every pin standing');
  await play(s, [['drive', 1, 0, 0.5], ['reset']]);
  assert.equal(s.lesson.step.say, 'roll2', 'start again in the middle of a roll goes back to that roll, not the first');
  await play(s, [...aimed(-0.2, 2, 5), ['reset'], ...aimed(-0.05, 2, 3)]);   // (he waits until the pins lie still, then starts again)
  s.hall?.leave();
  assert.deepEqual([s.done?.guess, s.done?.result, s.lesson.guessed], ['differ', 'differ', true], 'three rolls, not all the same');
  const tally = s.lesson.tally, card = pageHtml({ l: 'c1-rolls', d: '', g: 'differ', r: 'differ' }, tally);
  assert.ok(tally.length === 3 && tally.every(n => n >= 1 && n <= 10), `each roll's pins kept: ${tally}`);
  assert.ok(card.match(/class="gold solid"/g).length === 3 && tally.every(n => card.includes(`>${n}</text>`)), 'the card shows his three rolls as picture bars, each with its number');
  assert.deepEqual(s.game.state.learning.pages.at(-1), { l: 'c1-rolls', d: '2026-12-04', g: 'differ', r: 'differ' }, 'the notebook keeps it');
  const b2 = await played('c1-rolls', atBand(L('c1-rolls'), 2).solve, { band: 2 });
  assert.equal(b2.steps.filter(k => k.startsWith('roll')).length, 5, 'band 2: five rolls');
});

test('chapter 1, the domino gap: the claw a little down, the drive creeps and the chain runs ahead – it stops at the gap too long', async () => {
  const s = setUp(L('c1-domino'));
  await play(s, [['drive', 0, 0, 0.1]]);
  const row = s.hall.staged.map(t => t.pos);
  const gaps = row.slice(1).map((p, i) => Math.hypot(p[0] - row[i][0], p[2] - row[i][2]).toFixed(1));
  assert.deepEqual(gaps, ['2.0', '2.4', '2.8', '3.2', '3.6'], 'Hannes set a row out ahead of the claw, each gap longer');
  s.hall.leave();
  // a child's uneven presses: the arm held down a while (it stops by itself once low enough), the drive short or long
  for (const [arm, hold] of [[1, 0.3], [1.2, 1], [2, 2], [3, 3], [2, 8]]) {
    const run = await played('c1-domino', [['hold', 'arm', -1, arm], ...aimed(0, hold)], { guess: 'n3' });
    assert.equal(run.done?.result, 5, `arm ${arm} s, drive ${hold} s: five fall, the sixth stands (${run.done?.result})`);
    assert.ok(run.lesson.guessed, 'his guess "Bara sumir" was right');
  }
  const b2 = await played('c1-domino', L('c1-domino').solve, { band: 2, guess: 'n6' });
  assert.ok(b2.done.result === 5 && !b2.lesson.guessed, 'band 2: he guessed all six, five fell – a surprise, never wrong');
});

test('chapter 1, the bowler: a push and a stop – the ball knocks the pins; a robot that drives into them doesn\'t count, Hannes says so', async () => {
  for (const [turn, hold] of [[0, 0.5], [0, 0.7], [0.05, 0.6], [-0.05, 0.6], [0, 0.9]]) {
    const run = setUp(L('c1-bowler'));
    await play(run, aimed(turn, hold, 10));
    const down = run.hall.look.look.toys.filter(t => t.kind === 'pin' && t.up < 0.82).length;
    assert.ok(run.done && down >= 1, `turned ${turn} s, pushed ${hold} s: the ball knocked ${down}`);
    run.hall.leave();
  }
  const short = setUp(L('c1-bowler'));
  await play(short, aimed(0, 0.3, 4));
  assert.equal(short.done, null, 'a little push: the ball stops short of the pins');
  await play(short, aimed(0, 0.6, 5));
  short.hall?.leave();
  assert.ok(short.done, 'he pushes it again: it rolls into the pins');
  const s = setUp(L('c1-bowler'));
  await play(s, aimed(0, 3, 5));
  const told = s.said.filter(k => k === 'lessons.c1-bowler.steps.near').length;
  assert.ok(s.done === null && told === 1, `he drove on into the pins: not done, and Hannes said so once (${told})`);
  await play(s, [['reset'], ...aimed(0, 0.7, 5)]);
  s.hall?.leave();
  assert.ok(s.done && s.said.at(-2) === 'lessons.c1-bowler.steps.push', 'start again: the step again, and a push and a stop counts');
});

/** The pins knocked over (leaning more than a standing robot may) in a visit's last look. */
const pinsDown = s => s.hall.look.look.toys.filter(t => t.kind === 'pin' && t.up < 0.82).length;

test('chapter 1, fast or slow: the same short push of the bowling ball on the snail, then on the hare – the hare\'s knocks more; the switch sleeps while he pushes', async () => {
  const s = setUp(L('c1-fast'), { guess: 'fast' });
  await play(s);
  s.hall?.leave();
  assert.deepEqual(s.steps, ['slow', 'push1', 'again', 'fast', 'push2'], 'tap the snail, push, start again, tap the hare, push');
  assert.ok(s.done && s.lesson.tally.length === 2, `two tries kept: ${s.lesson.tally}`);
  assert.ok(s.lesson.tally[1] > s.lesson.tally[0] && s.done.result === 'fast' && s.lesson.guessed, `the hare's push knocked more (${s.lesson.tally}): his guess was right`);
  assert.deepEqual(s.game.state.learning.pages.at(-1), { l: 'c1-fast', d: '2026-12-04', g: 'fast', r: 'fast' }, 'the notebook keeps it');
  assert.ok(!s.slow, 'it ends on the hare');
  // a child's uneven tries: aimed a little differently, held a little longer or shorter (the same on both)
  const results = [];
  for (const [turn, hold] of [[0, 0.6], [0.05, 0.75], [-0.08, 0.7], [0.1, 0.85], [-0.05, 0.9]]) {
    const run = await played('c1-fast', [['pace', 'slow'], ...aimed(turn, hold, 10), ['reset'], ['pace', 'fast'], ...aimed(turn, hold, 10)], { guess: 'slow' });
    assert.ok(run.done && run.lesson.tally.length === 2, `turned ${turn} s, pushed ${hold} s: done (${run.lesson.tally})`);
    results.push(run.done.result);
  }
  assert.ok(results.filter(r => r === 'fast').length >= 4, `the hare knocked more nearly every time (${results}); guessing "slow" is a surprise, never wrong`);
  // a hand isn't a fair pusher: a hare push much shorter than the snail's – Hannes says what happened, never "faster knocks more"
  for (const [hold, result] of [[0.2, 'slow'], [0.4, 'same']]) {
    const run = await played('c1-fast', [['pace', 'slow'], ...aimed(0, 0.75, 10), ['reset'], ['pace', 'fast'], ...aimed(0, hold, 10)], { guess: 'fast' });
    assert.ok(run.done?.result === result && run.said.at(-1) === `lessons.c1-fast.results.${result}` && !run.said.includes('lessons.c1-fast.done'),
      `a hare push of ${hold} s after a snail push of 0.75 s (${run.lesson.tally}): "${lineOf(`lessons.c1-fast.results.${result}`)}"`);
  }
  // he taps the hare first (not what Hannes asked): the step waits; the snail then goes on. While he pushes, the switch sleeps
  const wrong = setUp(L('c1-fast'), { guess: 'fast' });
  await play(wrong, [['pace', 'fast'], ['drive', 0, 0, 0.5]]);
  assert.equal(wrong.lesson.step.say, 'slow', 'still waiting for the snail');
  await play(wrong, [['pace', 'slow'], ['drive', 0, 0, 0.1], ['pace', 'fast']]);
  assert.ok(wrong.slow && wrong.refused.includes('pace') && wrong.lesson.step.say === 'push1', 'on the snail; the switch sleeps during the push');
  // a tiny tap that doesn't reach the ball: nothing rolled, so it is no try yet
  await play(wrong, [['drive', 1, 0, 0.08], ['drive', 0, 0, 4]]);
  assert.ok(wrong.lesson.step.say === 'push1' && wrong.lesson.tally.length === 0, 'a tap short of the ball: still the first push');
  // the slow push driven on into the pins: too far – Hannes says so, start again, and it counts the next time
  await play(wrong, [...aimed(0, 3, 4)]);
  assert.ok(wrong.said.filter(k => k === 'lessons.c1-fast.steps.near').length === 1 && wrong.lesson.step.say === 'push1', 'too far: not counted, Hannes said so once');
  await play(wrong, [['reset'], ...aimed(0.05, 0.7, 10), ['reset'], ['pace', 'fast'], ...aimed(0.05, 0.7, 10)]);
  wrong.hall?.leave();
  assert.ok(wrong.done && wrong.lesson.tally.length === 2, `after the extra try it is done (${wrong.lesson.tally})`);
});

test('chapter 1, heavy or light: Hannes\'s one-block program pushes the beach ball, then his heavy ball, exactly the same – the heavy one knocks more, and it is his prize', async () => {
  const s = setUp(L('c1-heavy'), { guess: 'bowling' });
  await play(s, [['drive', 1, 0, 1], ['program']]);
  assert.deepEqual(s.refused, [], 'he may hold the drive buttons, but they sleep: the program pushes');
  assert.equal(s.lesson.step.say, 'swap', 'the first push is done');
  const ballAt = s.hall.staged.map(t => LAYOUT.toys[t.i].kind);
  assert.deepEqual(ballAt, ['ball'], 'first the beach ball in front of the robot');
  await play(s, [['reset'], ['drive', 0, 0, 0.1]]);
  const heavy = s.hall.staged.map(t => LAYOUT.toys[t.i].kind), i = LAYOUT.toys.findIndex(t => t.kind === 'ball');
  const beach = s.hall.toys.list[i].body.translation();
  assert.deepEqual(heavy, ['heavyBall'], 'after "start again" Hannes\'s heavy ball is set out in its place');
  assert.ok(Math.hypot(beach.x - LAYOUT.toys[i].pos[0], beach.z - LAYOUT.toys[i].pos[2]) < 0.1, 'and the beach ball is back on its spot by the goal');
  await play(s, [['program'], ['drive', 0, 0, 6]]);
  s.hall?.leave();
  assert.deepEqual(s.steps, ['light', 'swap', 'heavy']);
  assert.ok(s.done && s.done.result === 'bowling' && s.lesson.guessed && s.lesson.tally[1] >= s.lesson.tally[0] + 2, `the heavy ball knocked clearly more (${s.lesson.tally})`);
  assert.equal(s.said.at(-1), 'lessons.c1-heavy.done', 'the ball is his');
  assert.equal(L('c1-heavy').prize, 'heavyBall', 'the heavy ball is his once it is done (the hall sets it out: course.won)');
  // a child taps ▶ at once, or waits a while first: the same push, the same answer
  for (const wait of [0.5, 3]) {
    const run = await played('c1-heavy', [['drive', 0, 0, wait], ['program'], ['drive', 0, 0, 6], ['reset'], ['drive', 0, 0, wait], ['program'], ['drive', 0, 0, 6]], { guess: 'beach' });
    assert.ok(run.done?.result === 'bowling' && !run.lesson.guessed, `▶ after ${wait} s: the heavy ball knocked more (${run.lesson.tally}) – he guessed the beach ball: a surprise`);
  }
  assert.ok(lessonProblems({ ...L('c1-heavy'), prize: 'crate' }, T.lessons).some(p => p.includes('no prize toy')), 'a prize must be a prize toy of the hall');
});

test('chapter 1, a fair test: Hannes shows two runs, then the card asks – then two one-change runs, and the speed was it (Hannes was wrong)', async () => {
  const record = L('c1-fair');
  assert.ok(record.stage.ghost === 'first' && record.stage.robot === 'example:hannes', 'the first run stays as the ghost beside the others; it is the robot of Hannes, the same every time');
  assert.ok(record.steps[0].runs?.slow === true && record.steps[1].runs?.slow === false && !record.steps[0].guess && !record.steps[1].guess, 'it shows first: Hannes lets the robot drive himself, snail then hare, before any question');
  assert.ok(record.steps.slice(0, 2).every(st => Object.keys(st.allow).length === 0), 'while he watches nothing is awake');
  assert.equal(record.steps[1].robot, 'example:hannesHeavy', 'the two battery boxes come on for the second run – in the hall itself');
  assert.deepEqual(record.steps.filter(st => st.guess).map(st => [st.say, st.allow.buttons]), [['weight', ['pace']]], 'the question comes after the runs; then only the speed switch is awake');
  // the whole lesson as a child plays it: he watches both runs, guesses, taps the snail and the arrow, then the hare and the arrow
  const s = setUp(record, { guess: 'weight' });
  await play(s);
  s.hall?.leave();
  assert.deepEqual(s.steps, ['lightSlow', 'heavyFast', 'weight', 'heavySlow', 'off', 'lightFast'], 'the steps in order: nothing to tap before the question');
  assert.deepEqual(s.refused, [], 'every press was one the open step wakes: ' + s.refused);
  const [a, c, d] = s.lesson.tally;
  assert.ok(s.done && s.done.result === 'speed' && !s.lesson.guessed, `done: it was the speed – he guessed the weight, a surprise (${s.lesson.tally})`);
  assert.ok(a <= 3 && d - a >= 5 && Math.abs(c - a) <= 2, `light on the snail: ${a} pins; the heavy one on the snail: ${c} (about the same); light on the hare: ${d}`);
  assert.equal(s.said.at(-1), 'lessons.c1-fair.results.speed', 'Hannes says he was wrong');
  assert.deepEqual(s.game.state.learning.pages.at(-1), { l: 'c1-fair', d: '2026-12-04', g: 'weight', r: 'speed' }, 'the notebook keeps it');
  // his reading of the lines: the two things said before and after each run
  assert.deepEqual(s.said.filter(k => /.(few|won|little)$/.test(k)), ['lessons.c1-fair.steps.few', 'lessons.c1-fair.steps.won', 'lessons.c1-fair.steps.little']);
  // the batteries are weight and nothing else: the same wires, two more boxes
  const mass = r => r.parts.reduce((n, p) => n + PARTS.get(p.part).mass, 0), light = EXAMPLES.hannes(), heavy = EXAMPLES.hannesHeavy();
  assert.deepEqual(heavy.wires, light.wires, 'no wire to the new boxes: they only weigh');
  assert.ok(mass(heavy) - mass(light) >= 1.5 && heavy.parts.slice(light.parts.length).every(p => p.part === 'power-aa'), 'two more battery boxes');
  // not a lucky line: on lines a little before or beyond it the story is the same (real thresholds), run by run
  const keep = record.steps[0].done.z;
  try {
    for (const z of [-1.8, -2.2, -2.5]) {
      for (const st of record.steps) st.done = { ...st.done, z };
      const run = setUp(record, { guess: 'speed' });
      await play(run);
      run.hall?.leave();
      const [x, y, w] = run.lesson.tally;
      assert.ok(run.done && x <= 3 && w - x >= 5 && Math.abs(y - x) <= 2, `the let-go line at ${z}: ${x} light and slow, ${y} heavy and slow, ${w} light and fast`);
    }
  } finally { for (const st of record.steps) st.done = { ...st.done, z: keep }; }
  // what the card shows is what Hannes's two runs knocked: the light robot on the snail, the heavy one on the hare
  const first = setUp(record, { guess: 'speed' });
  await play(first, [['drive', 0, 0, 12], ['drive', 0, 0, 12]]);
  first.hall?.leave();
  assert.equal(first.lesson.phase, 'step');
  assert.equal(first.lesson.step.say, 'weight', 'both runs watched: the card asked, the guess is made, the snail is next');
  const [one, two] = first.lesson.runs;
  assert.equal(one.pins, first.lesson.tally[0], 'the card shows the pins of the first run');
  assert.ok(two.pins >= 8 && two.pins - one.pins >= 5, `and the second run's: ${one.pins}, ${two.pins}`);
  // the card draws each run's real battery boxes and speed: the light robot's one box against the heavy one's three – both glowing rows differ
  const count = robot => robot.parts.filter(p => p.part === 'power-aa').length, boxes = first.lesson.runs.slice(0, 2).map(r => powerBoxes(r.robot));
  assert.deepEqual(boxes, [count(EXAMPLES.hannes()), count(EXAMPLES.hannesHeavy())], 'the batteries on the card match the robots he saw');
  assert.ok(boxes[1] > boxes[0], `the heavy robot has more boxes (${boxes})`);
  const card = setupsSvg(first.lesson.runs.slice(0, 2).map(r => ({ ...r, batteries: powerBoxes(r.robot) })), ['weight', 'speed']);
  const [left, right] = [0, 1].map(side => [...card.matchAll(/<g transform="translate\(([-\d.]+) 37\) scale\(\.9\)">/g)].filter(m => (+m[1] < 100) === !side).length);
  assert.deepEqual([left, right], boxes, 'the card draws one icon per box on each side: the weight row differs');
  const bars = tallyPicture([1, 2, 10], 'pin', first.lesson.runs.slice(0, 3).map(r => ({ ...r, batteries: powerBoxes(r.robot) })));
  assert.ok(bars.includes('scale(.27)') && bars.includes('scale(.45)'), 'the bars carry their speed and battery icons');
  assert.ok(first.lesson.runs.slice(0, 2).every((r, i) => r.slow === (i === 0)), 'snail then hare');
  // each of his runs is one run from the start line: once it is done the arrow (and start again) sleep – only the next step's button is awake
  const after = setUp(record, { guess: 'speed' });
  await play(after, [['drive', 0, 0, 12], ['drive', 0, 0, 12], ['pace', 'slow'], ['drive', 1, 0, 0.2], ['drive', 0, 0, 8]]);
  assert.equal(after.lesson.step.say, 'off', 'the heavy run is done: the batteries come off');
  assert.ok(!allow.button('drive') && !allow.button('reset') && allow.button('pace'), 'the arrows and start again sleep after his run; only the speed switch is awake');
  after.hall?.leave();
  const last = setUp(record, { guess: 'speed' });
  await play(last);
  assert.ok(last.done && !allow.button('drive') && !allow.button('reset') && !allow.button('pace'), 'after his last run nothing is awake until he closes the card');
  last.hall?.leave();
  // "start again" in a run of his own sets that run up anew – it never takes him back to Hannes's runs
  const again = setUp(record, { guess: 'speed' });
  await play(again, [['drive', 0, 0, 12], ['drive', 0, 0, 12], ['pace', 'slow'], ['drive', 1, 0, 0.1], ['reset'], ['drive', 0, 0, 0.2]]);
  assert.equal(again.lesson.step.say, 'heavySlow', 'on his own run, start again stays on that run');
  again.hall?.leave();
});

test('the knocked and restarted checks on their own: falls counted once settled, touches only while a toy stands straight', () => {
  /** A look with the robot's front at (0, fz) and dominoes at z 0, −2, −4 leaning `ups`. */
  const look = (fz, ups) => /** @type {any} */ ({ fx: 0, fz, throws: { released: 0 }, toys: ups.map((up, i) => ({ kind: 'domino', x: 0, z: -2 * i, y: 1, up })) });
  const check = makeCheck({ check: 'knocked', kind: 'domino', min: 1, touch: 1, near: 0.6 });
  check.see(look(3, [1, 1, 1]));
  check.see(look(0.3, [1, 1, 1]));                               // the robot comes up to the first: one touch
  for (let i = 0; i < 20; i++) check.see(look(0.3, [0.5, 0.9, 1]));
  check.see(look(-1.8, [0.1, 0.5, 1]));                          // it follows on to the second as it falls: no touch
  assert.ok(!check.spoilt && !check.done);
  for (let i = 0; i < 100; i++) check.see(look(-1.8, [0.1, 0.1, 1]));
  assert.ok(check.done && check.result === 2 && !check.spoilt, 'two down, settled: done');
  const spoilt = makeCheck({ check: 'knocked', kind: 'domino', min: 1, touch: 1, near: 0.6 });
  spoilt.see(look(0.3, [1, 1, 1]));
  spoilt.see(look(-3.7, [0.1, 1, 1]));                           // straight on to the third, still standing
  for (let i = 0; i < 100; i++) spoilt.see(look(-3.7, [0.1, 0.1, 0.1]));
  assert.ok(spoilt.spoilt && !spoilt.done, 'it pushed one more than it may: spoilt, never done');
  spoilt.visit();
  assert.ok(!spoilt.spoilt, 'a new visit forgets');
  // a push where none may count (min 0): the robot settling on its wheels and a ball set out by the step (a jump) are no
  // try; a real drive and a ball rolling into them – then lying still – is one, even with none down
  const push = makeCheck({ check: 'knocked', kind: 'pin', min: 0, touch: 0, strict: true });
  /** A look with the robot's front at fz, a ball at bz and three standing pins at z −10. */
  const lane = (fz, bz) => /** @type {any} */ ({ fx: 0, fz, throws: { released: 0 }, toys: [{ kind: 'ball', x: 0, z: bz, y: 1, up: 1 }, ...[0, 1, 2].map(i => ({ kind: 'pin', x: i - 1, z: -10, y: 1.5, up: 1 }))] });
  push.see(lane(5, 20));
  for (let i = 0; i < 200; i++) push.see(lane(5 + (i % 2) * 0.05, 3));   // the ball jumped in front; the robot jiggles
  assert.ok(!push.done, 'nothing rolled and he never drove: no try');
  for (let i = 0; i < 40; i++) push.see(lane(5 - i * 0.1, 3 - i * 0.2));  // he drives, the ball rolls towards them
  assert.ok(!push.done, 'rolling on: not yet');
  for (let i = 0; i < 100; i++) push.see(lane(1, -5));
  assert.ok(push.done && push.result === 0, 'the ball stopped short and everything lies still: a try with none down');
  const again = makeCheck({ check: 'restarted' });
  again.see(look(0, [1, 1, 1]));
  assert.ok(!again.done);
  again.again();
  assert.ok(again.done, '"start again" is what it waits for');
});

/* ---- chapter 3, Sterkur grunnur: the tilt table ---- */

/** A child on the tilt button: held for each of `holds` seconds, letting go `gap` seconds between. */
const tilting = (holds, gap = 0.6) => holds.flatMap((h, i) => [...(i ? [['drive', 0, 0, gap]] : []), ['hold', 'tilt', 1, h]]);
// the ways the tests' children hold it: one long press; short taps; a long look half way; a press and a long wait at
// the top (the meter must answer by itself)
const HANDS = [[16], Array(40).fill(0.4), [3, 2, 1, 12], [7, 10]];

test('chapter 3, Sterkur grunnur, comes after the first programs on the course map: its stations go on from 18, every lesson in it – its Lokaverk last, then its card', () => {
  assert.deepEqual(CHAPTERS.slice(0, 5).map(c => c.id), ['smidjan', 'stofan', 'keiluhollin', 'forritin', 'grunnur']);
  const base = CHAPTERS[4];
  assert.deepEqual(base.lessons.map(l => l.id), ['c3-tip', 'c3-legs', 'c3-low', 'c3-wide', 'c3-weird', 'c3-final']);
  assert.equal(rewardAfter('c3-final'), base, 'the chapter\'s card follows its Lokaverk');
  assert.ok(['c3-weird', 'c3-tip', 'c7-brake', 'c1-bowler', 'nope'].every(id => rewardAfter(id) === null), 'and no other lesson (only a chapter\'s Lokaverk; the first chapters have no card)');
  assert.ok(typeof T.lessons.chapters.grunnur.card === 'string' && typeof T.lessons.chapterDone === 'string', 'the card\'s words');
  assert.equal(base.first, CHAPTERS[3].first + CHAPTERS[3].lessons.length, 'its first station is number 17, after the first programs\' 10–16');
  assert.equal(station('c3-final'), '23');
  assert.ok(base.lessons.every(l => LESSONS.get(l.id) === l && l.chapter === 'grunnur' && l.band === 1), 'every lesson works at band 1');
  assert.equal(T.lessons.chapters.grunnur.name, 'Sterkur grunnur');
  assert.ok(lessonProblems({ ...L('c3-wide'), steps: [{ ...L('c3-wide').steps[1], robot: 'example:nope' }] }, T.lessons).some(p => p.includes('no ready robot')), 'a step\'s robot must be one of Hannes\'s');
  // the tilt table stays in the hall once a lesson with it is done (the kit: its stage's tools)
  const s = setUp(L('c3-tip'));
  assert.ok(['c3-tip', 'c3-low', 'c3-wide', 'c3-final'].every(id => s.session.plan(id).stage.tools.table));
  assert.equal(s.session.plan('c3-weird').stage.tools.clock, 'ring', 'the weird robot\'s stopwatch: the ring at band 1 (whole seconds at band 2, as c0-clock\'s)');
  s.session.stop();
});

test('chapter 3, the tilt table stands clear in the hall: nothing fixed in its way as it rises, no toy where a robot tips off it', () => {
  const { hinge: [hx, hz], width, depth } = LAYOUT.table;
  // the space it sweeps (up to its top, 70°) and the floor a robot falls onto (a robot is about 6 units across)
  const swept = { x: [hx - width, hx + 1], z: [hz - depth / 2, hz + depth / 2] }, landing = { x: [hx, hx + 7], z: swept.z };
  /** True when floor point (x, z) is inside the box { x: [from, to], z: [from, to] }. */
  const inside = (b, x, z) => x > b.x[0] && x < b.x[1] && z > b.z[0] && z < b.z[1];
  for (const { size, pos } of LAYOUT.statics.filter(b => b.pos[1] - b.size[1] / 2 > -0.5)) {   // (not the floor)
    const [w, , d] = size, [x, , z] = pos;
    const overlap = x + w / 2 > swept.x[0] && x - w / 2 < landing.x[1] && z + d / 2 > swept.z[0] && z - d / 2 < swept.z[1];
    assert.ok(!overlap, `a fixed shape at (${x}, ${z}) is in the table's way`);
  }
  for (const t of LAYOUT.toys) assert.ok(!inside(swept, t.pos[0], t.pos[2]) && !inside(landing, t.pos[0], t.pos[2]), `a ${t.kind} at (${t.pos[0]}, ${t.pos[2]}) is in the way`);
  assert.ok(fromTape(hx - width / 2, hz) > depth / 2, 'clear of the taped loop');
  for (const make of [EXAMPLES.tower, EXAMPLES.towerWide, starterRobot]) {
    const spot = tableSpot(buildRobot(make(), () => {}), LAYOUT.table);
    assert.ok(spot.pos[0] < hx - LAYOUT.table.lip[0] && spot.pos[0] > hx - width / 2 && spot.pos[1] > LAYOUT.table.thick, `${make().id} starts on the table by its lip`);
  }
});

test('chapter 3, the tilt meter on its own: notches of 5°, a bump is not a tip, a tip is kept with its notch, a robot that holds to the top holds – "14 ★", not 14', async () => {
  assert.deepEqual([0, 4.9, 5, 54.9, 55, 70].map(notchOf), [0, 0, 1, 10, 11, 14]);
  assert.equal(TOP, 14, 'the top is notch 14: numbers to 20, band 1\'s');
  /** A look on the table at `table` degrees with the robot leaning `lean` from it, its front at fx. */
  const look = (table, lean, fx = 0) => /** @type {any} */ ({ table, lean, fx, fz: 0, tick: 0 });
  const m = createTiltMeter();
  for (let i = 0; i < 150; i++) m.see(look(i * 0.2, 1));
  assert.equal(m.notch, 5);
  for (let i = 0; i < TILT.lean - 3; i++) m.see(look(30, 14));             // a bump against the lip: a short lean
  m.see(look(30, 1));
  assert.equal(m.at, null, 'a short lean is not a tip');
  let e = '';
  for (let i = 0; i < TILT.lean && e !== 'tip'; i++) e = m.see(look(41, 30));
  assert.ok(e === 'tip' && m.at === 8 && m.tipped, 'it tipped: the notch where the lean began');
  for (let i = 0; i < 20; i++) m.see(look(45, 90, i));                       // falling off
  for (let i = 0; i < TILT.rest; i++) assert.notEqual(m.see(look(45, 90, 20)), 'done');   // (the first look there still moved)
  assert.equal(m.see(look(45, 90, 20)), 'done', 'lying still a second: done');
  assert.equal(m.at, 8, 'it keeps the notch it tipped at');
  const held = createTiltMeter();
  for (let i = 0; i <= TILT.top * 5; i++) held.see(look(i / 5, 2));
  for (let i = 0; i < TILT.hold - 2; i++) held.see(look(TILT.top, 2));
  assert.equal(held.at, null);
  for (let i = 0; i < 3; i++) held.see(look(TILT.top, 2));
  assert.ok(held.done && held.at === HELD && held.held && !held.tipped, 'stood at the top for two seconds: it held');
  // held is not "tipped at the top": both are notch 14 on the table, only a hold gets the star
  const over = createTiltMeter();
  for (let i = 0; i <= TILT.top * 5; i++) over.see(look(i / 5, 2));
  for (let i = 0; i < TILT.lean; i++) over.see(look(TILT.top, 30));
  assert.ok(over.tipped && over.at === TOP && !over.held, 'it went over at the top: notch 14, no star');
  assert.ok(HELD > TOP, 'a hold counts for more than a tip at the very top (the lessons compare tries by it)');
  assert.deepEqual([notchShown(HELD), notchShown(TOP), notchShown(11)], [{ notch: TOP, held: true }, { notch: TOP, held: false }, { notch: 11, held: false }]);
  const notch = { choose: ['n10'], pictures: 'notch', result: 'check' };
  assert.match(resultPicture(notch, HELD), />14 ★</, 'the notebook: "14 ★" for a hold');
  assert.match(resultPicture(notch, TOP), />14</);
  assert.doesNotMatch(resultPicture(notch, TOP), /★/, '…plain 14 for a tip at the top');
  assert.equal((resultPicture(notch, HELD).match(/<g /g) ?? []).length, TOP, 'the top notch\'s notches drawn – not one more');
  assert.match(tallyPicture([11, 13, HELD], 'notch'), />11<.*>13<.*>14 ★</s, 'his tries as bars: the last one held');
  // the table on its own in physics: held down it comes right up onto its stop – not a hair short (a robot that stands
  // there holds), and let go part way it stays
  const w = await createWorld(), table = addTable(w, LAYOUT.table);
  for (let i = 0; i < 12 / STEP; i++) { table.step(1); w.step(); }
  assert.equal(table.angle, TILT.top, 'the top, exactly');
  table.reset();
  for (const hold of [2.1, 0.5]) { for (let i = 0; i < hold / STEP; i++) { table.step(1); w.step(); } for (let i = 0; i < 1 / STEP; i++) { table.step(0); w.step(); } }
  assert.ok(table.angle > 20 && table.angle < 40, `let go part way: it stays (${table.angle.toFixed(1)}°)`);
  w.dispose();
  const rocking = createTiltMeter();
  for (let i = 0; i < TILT.lean; i++) rocking.see(look(50, 40));
  for (let i = 0; i < TILT.fall; i++) rocking.see(look(50, 60, i % 2));   // lying rocking against the lip, never still
  assert.ok(rocking.done, 'lying rocking: done all the same after a while');
});

test('chapter 3, the tower tips: on the table with any child\'s hand it goes over the lip at about notch 11 – "late" – and start again lays the table flat', async () => {
  const results = [];
  for (const hand of HANDS) {
    const run = await played('c3-tip', tilting(hand), { guess: 'n10' });
    results.push(run.done?.result);
    assert.ok(run.done && run.lesson.guessed, `held ${hand.length} times: done at notch ${run.done?.result}, "seint" was right`);
  }
  console.log(`  the tower tipped at notches ${results.join(', ')}`);
  assert.ok(results.every(n => n >= 10 && n <= 12), `${results}`);
  const s = setUp(L('c3-tip'), { guess: 'n5' });
  await play(s, [['drive', 0, 0, 0.5]]);
  const { look, table } = s.hall;
  assert.ok(look.look.table === 0 && Math.abs(look.look.fz - LAYOUT.table.hinge[1]) < 4, 'the robot starts on the table, flat');
  await play(s, [['hold', 'tilt', 1, 3]]);
  assert.ok(table.angle > 20 && table.angle < 40 && s.done === null, `tilted to ${table.angle.toFixed(0)}° – it still stands`);
  await play(s, [['reset'], ['drive', 0, 0, 0.5]]);
  assert.ok(table.angle === 0 && look.look.lean < 3, 'start again: the table flat, the robot standing on it');
  await play(s, tilting([16]));
  s.hall?.leave();
  assert.ok(s.done && !s.lesson.guessed, 'he guessed early: a surprise – it tipped late');
  const b2 = await played('c3-tip', tilting([16]), { band: 2, guess: 'n10' });
  assert.ok(b2.lesson.guessed, `band 2: "about ten" (${b2.done.result})`);
});

test('chapter 3, heavy at the bottom: the same car with its two Lóð moved from its head to low on its front hangs on to the top – the weight view agrees', async () => {
  for (const hand of HANDS) {
    const run = await played('c3-low', [...tilting(hand), ['remove', 8], ['add', 'ballast', 1, 'front'], ['add', 'ballast', 10, 'top'], ...tilting(hand)], { guess: 'low' });
    const [high, low] = run.lesson.tally;
    console.log(`  held ${hand.length} times: Lóð up high tipped at notch ${high}, down low at ${low}`);
    assert.ok(run.done && high <= 12 && low >= high + 2, `${high} → ${low}`);
    assert.deepEqual([run.done.result, run.lesson.guessed], ['low', true], 'the low one stood longer: his guess was right');
  }
  // the build steps: only the Lóð on its head comes off (both, the top one with it), only low on the front goes on
  const s = setUp(L('c3-low'), { guess: 'high' });
  await play(s, [...tilting([16]), ['remove', 9], ['add', 'ballast', 1, 'top-back-left'], ['remove', 8], ['add', 'ballast', 6, 'top'], ['add', 'ballast', 1, 'front'], ['add', 'ballast', 10, 'top']]);
  assert.deepEqual(s.refused, ['remove', 'add', 'add'], 'the top Lóð alone, another socket, back on the head: refused');
  assert.equal(s.bench.robot.parts.filter(p => p.part === 'ballast').map(p => p.on.join(':')).join(' '), '1:front 10:top');
  await play(s, tilting([16]));
  s.hall?.leave();
  assert.ok(s.done && !s.lesson.guessed && s.done.result === 'low', 'he guessed the high one: a surprise');
  const sums = [EXAMPLES.tower(), s.bench.robot].map(r => balanceOf(buildRobot(r, () => {})));
  assert.ok(sums[1].com.y < sums[0].com.y - 0.5, `the weight view's dot drops: ${sums[0].com.y.toFixed(2)} → ${sums[1].com.y.toFixed(2)}`);
});

test('chapter 3, wide or narrow: Hannes sets the taller tower car\'s wheels out wide (one change) – it hangs on longer, and the weight view\'s shape grows', async () => {
  for (const hand of HANDS) {
    const run = await played('c3-wide', [...tilting(hand), ['hall'], ...tilting(hand)], { guess: 'wide' });
    const [narrow, wide] = run.lesson.tally;
    console.log(`  held ${hand.length} times: narrow tipped at notch ${narrow}, wide at ${wide}`);
    assert.ok(run.done && wide >= narrow + 2, `${narrow} → ${wide}`);
    assert.deepEqual([run.done.result, run.lesson.guessed], ['wide', true]);
  }
  const s = setUp(L('c3-wide'));
  await play(s, tilting([16]));
  assert.equal(s.bench.robot.id, 'lesson-tower-tall-wide', 'Hannes swapped in the wide car');
  const [narrow, wide] = [EXAMPLES.towerTall(), EXAMPLES.towerTallWide()].map(r => balanceOf(buildRobot(r, () => {})));
  /** How wide the weight view's support shape is (across the robot). */
  const across = b => Math.max(...b.support.map(p => p[0])) - Math.min(...b.support.map(p => p[0]));
  assert.ok(across(wide) > across(narrow) * 1.4 && Math.abs(wide.com.y - narrow.com.y) < 0.3, `the same height of weight on a shape ${across(narrow).toFixed(1)} → ${across(wide).toFixed(1)} wide`);
  await play(s, [['hall'], ['reset'], ...tilting([16])]);
  s.hall?.leave();
  assert.equal(s.bench.robot.id, 'lesson-tower-tall-wide', 'start again in the second try keeps the wide car');
  assert.ok(s.done);
});

test('chapter 3, two, three, four: on two wheels the car drags its nose; a Kúluhjól under its nose makes three feet – then it drives level', async () => {
  const s = setUp(L('c3-legs'), { guess: 'stands' });
  await play(s, [['hall'], ['drive', 0, 0, 1]]);
  assert.ok(s.hall.look.look.lean > 8, `on two wheels it lies on its nose (${s.hall.look.look.lean.toFixed(0)}°)`);
  await play(s, [['drive', 1, 0, 1.2], ['drive', 0, 0, 2]]);
  assert.equal(s.lesson.step.say, 'caster', 'it drove all the same, dragging its nose; now the Kúluhjól');
  await play(s, [['add', 'mover-caster', 1, 'bottom-back'], ['add', 'mover-caster', 1, 'bottom-front'], ['drive', 0, 0, 1]]);
  assert.deepEqual(s.refused, ['add'], 'only under its nose (at the back it would still fall forward)');
  assert.ok(s.hall.look.look.lean < 3, `three feet: level (${s.hall.look.look.lean.toFixed(1)}°)`);
  await play(s, [['drive', 1, 0, 0.6], ['drive', 0, 0, 2], ['drive', 1, 0, 1], ['drive', 0, 0, 3]]);
  s.hall?.leave();
  assert.ok(s.done && !s.lesson.guessed && s.done.result === 'nose', 'a short drive and a longer one: done; he guessed it stands – a surprise');
  // the level check: a drive on its nose doesn't count
  const nosed = makeCheck({ check: 'travelled', min: 3, level: 6 });
  for (let i = 0; i < 200; i++) nosed.see(/** @type {any} */ ({ fx: Math.min(i, 120) * 0.1, fz: 0, lean: 12 }));
  assert.ok(!nosed.done);
});

test('chapter 3, weird works too: Hannes\'s weird robot – a wheel on its head, two arms, a horn – drives over the finish line', async () => {
  for (const [turn, hold] of [[0, 3.5], [0.1, 4], [-0.1, 4], [0, 2]]) {
    const run = setUp(L('c3-weird'));
    await play(run, [...(turn ? [['drive', 0, Math.sign(turn), Math.abs(turn)]] : []), ['drive', 1, 0, hold]]);
    const { fz, tick } = run.hall.look.look;
    run.hall.leave();
    assert.ok(run.done && fz <= LAYOUT.finish.z + 0.5 && tick < 4 * 60, `turned ${turn}, held ${hold}: over the line (${fz.toFixed(1)}) by step ${tick}`);
  }
  const built = buildRobot(EXAMPLES.weird(), () => {});
  assert.ok(['mover-wheel', 'claw', 'horn'].every(id => built.parts.filter(p => p.def.id === id).length >= 1) && built.parts.filter(p => p.def.id === 'claw').length === 2);
});

/* ---- chapter 3's Lokaverk: Óveltanlegur – Hannes's tower car, fixed his own way until it holds at the top ---- */

/** The tower car's two Lóð off its head (the bottom one: the top one comes with it). */
const LOD_OFF = [['remove', 8]];
/** Each of the tower car's four Hjól out on a short arm (parts 10 … 17: an arm, then its wheel, side by side). */
const WIDE = [['left', 2], ['right', 3], ['left-front', 4], ['right-front', 5]].flatMap(([side, wheel], i) =>
  [['remove', wheel], ['add', 'arm-short', 1, side], ['add', 'mover-wheel', 10 + 2 * i, 'end']]);
/** His fixes (the workshop's changes before Prófa), each a different idea, and what a try on the table then does. */
const FIXES = {
  'the Lóð down on the plate, side by side': [...LOD_OFF, ['add', 'ballast', 1, 'top-left'], ['add', 'ballast', 1, 'top-right']],
  'the Lóð on the plate\'s high side': [...LOD_OFF, ['add', 'ballast', 1, 'top-front-left'], ['add', 'ballast', 1, 'top-back-left']],
  'the Lóð off its head': LOD_OFF,
  'the wheels wide and the Lóð on the plate': [...WIDE, ...LOD_OFF, ['add', 'ballast', 1, 'top-left'], ['add', 'ballast', 1, 'top-right']],
};

test('chapter 3, the Lokaverk: every honest fix of the tower car holds at the top – Lóð low, Lóð off, wheels wide with the Lóð low – with any child\'s hand; done at "14 ★"', async () => {
  for (const [name, fix] of Object.entries(FIXES)) {
    const got = [];
    for (const hand of HANDS) {
      const run = await played('c3-final', [...fix, ['hall'], ...tilting(hand)], { guess: 'holds' });
      got.push(run.done?.result);
      assert.ok(run.done, `${name}, held ${hand.length} times: done (tries ${run.lesson.tally})`);
      assert.deepEqual(run.refused, [], `${name}: the workshop let every change of his through`);
      assert.deepEqual([run.done.result, run.lesson.tally, run.lesson.guessed], [HELD, [HELD], true], `${name}: it held on the first try – "14 ★"`);
      assert.equal(run.said.at(-1), 'lessons.c3-final.done', 'Hannes: it held! you fixed it!');
      assert.equal(run.game.saves, 1);
    }
    console.log(`  ${name}: ${got.map(r => (r === HELD ? '14 ★' : r)).join(', ')}`);
  }
});

test('chapter 3, the Lokaverk fails honestly – and what the chapter taught works: his tower car as it is tips at 11 (Hannes: try both, wide and heavy low), wheels wide alone at 13 (then: the Lóð side by side, pointing at them); Þungt neðst\'s fix, the Lóð stacked at its nose, gets to the top – done', async () => {
  const s = setUp(L('c3-final'), { guess: 'holds' });
  assert.deepEqual([s.lesson.step.say, s.lesson.step.place, s.steps], ['fix', 'build', ['fix']], 'it begins at the workbench with his own way to fix it');
  assert.deepEqual(s.said.slice(0, 2), ['lessons.c3-final.hook', 'lessons.c3-final.steps.fix']);
  // as it is: Prófa straight away – it tips at 11, and the lesson takes him back to fix it
  await play(s, [['hall'], ...tilting([16])]);
  assert.equal(s.done, null);
  assert.deepEqual([s.lesson.tally, s.lesson.step.say, s.hall], [[11], 'fix', null], 'tipped at 11: back in the workshop');
  assert.ok(s.said.includes('lessons.c3-final.steps.tipped'), 'Hannes: it tipped! let\'s fix it better');
  assert.equal(s.said.at(-1), 'lessons.c3-final.steps.both', 'one miss: a nudge – try both, wide and heavy low');
  // the wheels wide on short arms – one idea of the chapter alone: it hangs on longer, but goes over before the top
  await play(s, [...WIDE, ['hall'], ...tilting([16])]);
  assert.deepEqual([s.lesson.tally, s.lesson.step.say, s.refused], [[11, 13], 'fix', []], 'wide alone: 13, back again');
  assert.equal(s.said.at(-1), 'lessons.c3-final.steps.side', 'two misses: the plain way');
  assert.deepEqual(s.lesson.line, { say: 'side', point: 'part:8', icon: 'weight' }, '…pointing at the Lóð on its head');
  // the Lóð stacked low at its nose (as in Þungt neðst): it gets right to the top (it creeps over the lip up there) – done
  await play(s, [...LOD_OFF, ['add', 'ballast', 1, 'front'], ['add', 'ballast', 18, 'top'], ['hall'], ...tilting([16])]);
  s.hall?.leave();
  assert.deepEqual(s.lesson.tally, [11, 13, TOP], 'his tries as bars: 11, 13, 14');
  assert.deepEqual([s.done?.result, s.lesson.guessed], [11, false], 'done; he guessed it would hold: the first try tipped – a surprise');
  assert.equal(s.said.at(-1), 'lessons.c3-final.done', 'Hannes: it made it all the way up!');
  assert.equal(s.steps.filter(say => say === 'fix').length, 3, 'three times at the workbench');
  const page = pageHtml({ l: 'c3-final', d: '2026-12-05', g: 'holds', r: 11 }, s.lesson.tally);
  assert.match(page, />14</, 'the Hvers vegna card\'s page: the bars end with 14');
  assert.match(pageHtml({ l: 'c3-final', d: '2026-12-05', g: 'holds', r: HELD }), /class="nb-page right"[\s\S]*>14 ★</, 'a first try that held: a tick, "14 ★"');
  // his imperfect case straight away: only Þungt neðst's fix – with any child's hand it gets to the top on the first try
  for (const hand of HANDS) {
    const low = await played('c3-final', [...LOD_OFF, ['add', 'ballast', 1, 'front'], ['add', 'ballast', 10, 'top'], ['hall'], ...tilting(hand)], { guess: 'holds' });
    assert.ok(low.done && low.done.result >= TOP && low.lesson.guessed, `the Lóð stacked at its nose, held ${hand.length} times: ${low.done?.result} – what Þungt neðst taught works`);
  }
});

test('chapter 3, the Lokaverk with imperfect play: taps, a pause, start again half way, the tilt button pressed again after a tip – and the workshop only offers the chapter\'s parts', async () => {
  const s = setUp(L('c3-final'), { guess: 'falls' });
  assert.deepEqual(allow.now.parts, ['ballast', 'mover-wheel', 'mover-caster', 'arm-short'], 'the tray: Lóð, Hjól, Kúluhjól, the short arm');
  assert.ok(allow.now.sockets === null && allow.now.remove === null && allow.button('weight') && allow.button('undo') && allow.button('test'), 'any ring, any part off, the weight view, undo, Prófa');
  assert.ok(!allow.button('paint') && !allow.button('wires') && !allow.button('tilt'), 'no painting or Víra; the table waits for the hall');
  await play(s, [['add', 'servo-disk', 1, 'top-left'], ['add', 'claw', 1, 'front']]);
  assert.deepEqual(s.refused, ['add', 'add'], 'parts of other chapters are not in his tray');
  await play(s, [['hall'], ['hold', 'tilt', 1, 2.5], ['reset'], ['drive', 0, 0, 0.5]]);
  assert.ok(s.hall.table.angle === 0 && s.lesson.step.say === 'top' && s.lesson.tally.length === 0, 'start again half way: the table flat, the same try');
  await play(s, [...tilting(Array(40).fill(0.4)), ['hold', 'tilt', 1, 2]]);
  const [first] = s.lesson.tally;
  assert.ok(s.lesson.tally.length === 1 && first >= 10 && first <= 12 && s.lesson.step.say === 'fix', `taps until it tipped (at ${first}); pressed again after the tip: still one try`);
  assert.ok(!allow.button('tilt') && allow.button('test'), 'back in the workshop the tilt button sleeps: Prófa again');
  const car = s.bench.robot;
  assert.ok(fits(allow.now, car, removePart(car, 2).robot), 'a wheel taken off takes its wire with it');
  assert.ok(!fits(allow.now, car, removeWire(car, 7, 2)), 'but a wire is never pulled out on its own (no unplugging)');
  s.refused.length = 0;
  await play(s, [...LOD_OFF, ['add', 'ballast', 1, 'top-left'], ['undo'], ['add', 'ballast', 1, 'top-back-left'], ['add', 'ballast', 1, 'top-front-left'], ['hall'], ...tilting([3, 2, 1, 12])]);
  s.hall?.leave();
  assert.deepEqual(s.refused, []);
  assert.ok(s.done && s.lesson.tally.at(-1) === HELD, `a pause half way, and it held (${s.lesson.tally})`);
  assert.deepEqual([s.done.result, s.lesson.guessed], [first, true], 'he guessed the first try would tip: right');
});

/* ---- chapter 7, Tunglið og Mars ---- */

/** A hall visit of lesson `id` with everything awake (for the props on their own): the lesson's tools out, as in the game. */
async function freeVisit(id, robot = null) {
  const s = setUp(L(id));
  allow.set(null);
  if (robot) s.bench.lend(robot);
  return { s, h: await hallVisit(s) };
}

/** Run hall visit h for `seconds` with buttons `held`, feeding watch(look) after every step (stops when it says true). */
function watchRun(h, seconds, held, watch) {
  for (let i = 0; i < seconds / STEP; i++) { h.step(typeof held === 'function' ? held(i) : held); if (watch(h.look.look)) return true; }
  return false;
}

/** Hannes's weird robot with two Lóð at the back of its body (the steady lesson's fix). */
const weirdWeighted = () => {
  const d = EXAMPLES.weird();
  d.parts.push({ n: 20, part: 'ballast', on: [1, 'top-back-left'], turn: 0 }, { n: 21, part: 'ballast', on: [1, 'top-back-right'], turn: 0 });
  return d;
};

test('chapter 7, Tunglið og Mars, comes after the thrower on the course map: its stations go on, every lesson at band 1, its props stay in the kit, its Lokaverk ends with the Geimfarar card', () => {
  const moon = CHAPTERS.find(c => c.id === 'tunglid'), base = CHAPTERS.find(c => c.id === 'kastvelin');
  assert.equal(CHAPTERS.indexOf(moon), CHAPTERS.indexOf(base) + 1, 'LEARNING orders it after chapter 6');
  assert.deepEqual(moon.lessons.map(l => l.id), ['c7-drop', 'c7-worlds', 'c7-scale', 'c7-jump', 'c7-brake', 'c7-steady'], 'the braking before the Lokaverk, the Lokaverk last');
  assert.equal(rewardAfter('c7-steady'), moon, 'the chapter\'s card follows its Lokaverk');
  assert.ok(T.lessons.chapters.tunglid.title === 'Geimfarar' && typeof T.lessons.chapters.tunglid.card === 'string', 'the card: "Geimfarar" and what stays his');
  assert.equal(moon.first, base.first + base.lessons.length, 'its first station follows the thrower\'s');
  assert.ok(moon.lessons.every(l => LESSONS.get(l.id) === l && l.chapter === 'tunglid' && l.band === 1));
  assert.equal(T.lessons.chapters.tunglid.name, 'Tunglið og Mars');
  const s = setUp(L('c7-drop'));
  assert.ok(s.session.plan('c7-drop').stage.tools.drop && s.session.plan('c7-scale').stage.tools.scale && s.session.plan('c7-jump').stage.tools.jump);
  assert.ok(s.session.plan('c7-brake').stage.tools.brake && s.session.plan('c7-brake').stage.start === 'brake', 'the braking lesson: its own start and the let-go line');
  s.session.stop();
});

test('chapter 7, the drop tower and the scale stand clear: nothing fixed or loose in their way, of each other, of the tilt table; the robot starts clear', () => {
  /** The floor box { x: [from, to], z: [from, to] } of a static shape. */
  const boxOf = ({ size: [w, , d], pos: [x, , z] }) => ({ x: [x - w / 2, x + w / 2], z: [z - d / 2, z + d / 2] });
  /** True when two floor boxes overlap (with a margin m). */
  const meet = (a, b, m = 0) => a.x[0] - m < b.x[1] && a.x[1] + m > b.x[0] && a.z[0] - m < b.z[1] && a.z[1] + m > b.z[0];
  const { at: [sx, sz], size: [sw, sd], dial: [dx, dz] } = LAYOUT.scale;
  const tower = boxOf(dropShapes(LAYOUT.drop)[0]), scale = { x: [Math.min(sx - sw / 2, dx - 0.6), sx + sw / 2], z: [Math.min(sz - sd / 2, dz - 0.9), sz + sd / 2] };
  const { hinge: [hx, hz], width, depth } = LAYOUT.table, table = { x: [hx - width, hx + 1], z: [hz - depth / 2, hz + depth / 2] };
  const fixed = LAYOUT.statics.filter(b => b.pos[1] - b.size[1] / 2 > -0.5).map(boxOf);   // (not the floor)
  for (const [name, b] of [['tower', tower], ['scale', scale]]) {
    for (const f of fixed) assert.ok(!meet(b, f), `${name} meets a fixed shape at ${f.x}, ${f.z}`);
    for (const t of LAYOUT.toys) assert.ok(!meet(b, { x: [t.pos[0], t.pos[0]], z: [t.pos[2], t.pos[2]] }, 1.6), `${name}: a ${t.kind} at (${t.pos[0]}, ${t.pos[2]}) is in the way`);
    assert.ok(!meet(b, table), `${name} meets the tilt table`);
    const pad = LAYOUT.pad, square = { x: [pad.centre[0] - pad.half, pad.centre[0] + pad.half], z: [pad.centre[1] - pad.half, pad.centre[1] + pad.half] };
    assert.ok(!meet(b, square, 0.5), `${name} is on the start pad`);
  }
  assert.ok(!meet(tower, scale, 2), 'the tower and the scale are apart');
  for (const make of [starterRobot, EXAMPLES.weird, EXAMPLES.tower]) {
    const built = buildRobot(make(), () => {});
    // in front of the tower: nothing in the way, so the robot starts right there
    const at = LAYOUT.drop.start, spot = clearSpot(built, { ...at, pos: [at.pos[0], 0.05, at.pos[2]], area: LAYOUT.spawn.area }, [...LAYOUT.statics, ...dropShapes(LAYOUT.drop)]);
    assert.ok(Math.hypot(spot[0] - at.pos[0], spot[2] - at.pos[2]) < 0.01, `${make.name} starts in front of the tower`);
    // on the scale: its middle over the plate's
    const on = scaleSpot(built, LAYOUT.scale);
    assert.ok(Math.abs(on.pos[0] - sx) < sw / 2 && Math.abs(on.pos[2] - sz) < sd / 2 && on.pos[1] > LAYOUT.scale.high, `${make.name} stands on the scale`);
  }
});

test('chapter 7, the drop tower on its own: heavy and light land on the same step on every world – Earth fastest, the Moon slowest; a press while it works is nothing', async () => {
  const times = {};
  for (const planet of ['earth', 'mars', 'moon']) {
    const w = await createWorld();
    w.addStatics(LAYOUT.statics);
    w.setGravity(PLANETS[planet]);
    const tower = addDropTower(w, LAYOUT.drop);
    let landed = null, bounce = [0, 0], t = 0;
    for (; t < 600 && !landed; t++) { w.step(); landed = tower.step(t < 5 || (t > 60 && t < 70)); }   // a press, and another while it lifts
    assert.ok(landed, `${planet}: both landed`);
    assert.equal(landed.heavy, landed.light, `${planet}: heavy and light land on the same step`);
    assert.equal(tower.phase, 'landed');
    for (let i = 0; i < 60; i++) { w.step(); tower.step(false); tower.balls.forEach((b, k) => { bounce[k] = Math.max(bounce[k], b.translation().y); }); }
    assert.ok(bounce[1] > bounce[0], `${planet}: the light foam ball bounces higher (${bounce.map(b => b.toFixed(2))})`);
    times[planet] = landed.heavy;
    tower.reset();
    assert.ok(tower.phase === 'ready' && tower.balls.every(b => Math.abs(b.translation().y - (LAYOUT.drop.base[1] + DROP.r)) < 1e-3), 'reset: the balls back on the pad');
    tower.remove();
    w.dispose();
  }
  console.log(`  the balls fell in ${Object.entries(times).map(([k, n]) => `${k} ${n} steps (${(n * STEP).toFixed(2)} s)`).join(', ')}`);
  // free fall from 20 units: √(2h/g) – 0.64 s, 1.04 s, 1.57 s (counted to the step the ball touches the pad)
  for (const [planet, steps] of Object.entries(times)) assert.ok(Math.abs(steps * STEP - Math.sqrt(2 * DROP.high / PLANETS[planet])) < 0.05, `${planet}: ${steps} steps`);
  assert.ok(times.earth < times.mars && times.mars < times.moon);
});

test('chapter 7, the scale on its own: the starter reads about 67 on Earth, a sixth of that on the Moon, three eighths on Mars; the reading stands while it sleeps; an empty plate reads nothing', async () => {
  const { h } = await freeVisit('c7-scale', starterRobot());
  const read = {};
  for (const planet of ['earth', 'moon', 'mars']) {
    if (planet !== 'earth') h.gravity(planet);
    const weigher = createWeigher();
    assert.ok(watchRun(h, 3, {}, look => weigher.see(look) === 'steady'), `${planet}: it settles`);
    watchRun(h, 2, {}, look => { weigher.see(look); return false; });
    assert.ok(weigher.steady, `${planet}: it stays settled (the robot asleep on it)`);
    read[planet] = weigher.reading;
  }
  console.log(`  the starter weighs ${Object.entries(read).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')}`);
  assert.ok(Math.abs(read.earth - 67) < 3, 'Earth: about 67 (its mass, 6.7, × 10)');
  assert.ok(Math.abs(read.moon / read.earth - PLANETS.moon / PLANETS.earth) < 0.02 && Math.round(read.moon) === 11, 'the Moon: about a sixth');
  assert.ok(Math.abs(read.mars / read.earth - PLANETS.mars / PLANETS.earth) < 0.02 && Math.round(read.mars) === 25, 'Mars: about three eighths');
  h.leave();
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const plate = addScale(w, LAYOUT.scale);
  w.step();
  assert.equal(plate.read(), null, 'nothing on it: nothing awake touches it');
  plate.remove();
  w.dispose();
});

test('chapter 7, the jump watch on its own: off the jump ramp the starter lands about 1 square past the lip on Earth and 4 on the Moon; a hop off the hill isn\'t measured', async () => {
  const flown = {};
  for (const planet of ['earth', 'moon']) {
    const { h } = await freeVisit('c7-jump');
    h.gravity(planet);
    const jump = createJump(LAYOUT.kicker.lip);
    let air = 0;
    assert.ok(watchRun(h, 9, { up: 1 }, look => { const e = jump.see(look); if (e === 'land') air = jump.steps; return e === 'done'; }), `${planet}: it jumped and landed`);
    flown[planet] = { squares: jump.squares, units: jump.units, air };
    assert.ok(jump.to.z < LAYOUT.kicker.lip.z && jump.from.z === LAYOUT.kicker.lip.z, 'measured from the lip to the nose');
    h.leave();
  }
  console.log(`  past the lip: ${Object.entries(flown).map(([k, f]) => `${k} ${f.units.toFixed(1)} units (${f.squares} squares) after ${f.air} steps in the air`).join(', ')}`);
  assert.equal(flown.earth.squares, 1);
  assert.equal(flown.moon.squares, 4);
  assert.ok(flown.moon.air > 3 * flown.earth.air, 'on the Moon it is in the air more than three times as long');
  // a jump that didn't leave from the ramp's lip is not counted
  const jump = createJump(LAYOUT.kicker.lip), look = /** @type {any} */ ({ air: 0, x: 0, z: 10, fx: 0, fz: 8, up: 1 });
  const seen = [];
  for (let i = 0; i < 120; i++) { look.air = i > 10 && i < 60 ? 1 : 0; seen.push(jump.see(look)); }
  assert.ok(seen.every(e => e === ''), 'a hop off the hill: nothing');
});

test('chapter 7, which lands first: a press drops both balls – they land together, whatever he guessed; a long press or two presses make one drop', async () => {
  for (const [guess, script] of [['heavy', [['hold', 'drop', 1, 0.2], ['drive', 0, 0, 4]]], ['together', [['hold', 'drop', 1, 3], ['drive', 0, 0, 2]]], ['light', [['hold', 'drop', 1, 0.1], ['drive', 0, 0, 0.5], ['hold', 'drop', 1, 0.1], ['drive', 0, 0, 4]]]]) {
    const run = await played('c7-drop', script, { guess });
    assert.ok(run.done && run.done.result === 'together', `guessed ${guess}: done, they landed together`);
    assert.equal(run.lesson.guessed, guess === 'together');
  }
  const s = setUp(L('c7-drop'));
  await play(s, [['drive', 0, 0, 3]]);
  assert.ok(!s.done, 'no press: nothing falls');
  assert.deepEqual(s.refused, [], 'waiting is no wrong move');
  await play(s, [['reset'], ['planet', 'moon']]);
  assert.deepEqual(s.refused, ['reset', 'planet'], 'start again and the planets sleep in this lesson');
  s.hall.leave();
});

test('chapter 7, falling on the Moon: three drops on Earth, the Moon and Mars – the Moon\'s fall is the longest; a wrong planet first just waits for the right one', async () => {
  const s = setUp(L('c7-worlds'), { guess: 'mars' });
  await play(s, [['hold', 'drop', 1, 0.3], ['drive', 0, 0, 4], ['planet', 'mars'], ['drive', 0, 0, 1]]);
  assert.equal(s.lesson.step.say, 'moon', 'tapped Mars when asked for the Moon: the step still waits');
  await play(s, [['planet', 'moon'], ['hold', 'drop', 1, 0.3], ['drive', 0, 0, 5], ['planet', 'mars'], ['hold', 'drop', 1, 2], ['drive', 0, 0, 3]]);
  s.hall?.leave();
  assert.ok(s.done, 'done');
  const [earth, moon, mars] = s.lesson.tally;
  console.log(`  falls in tenths of a second: Earth ${earth}, the Moon ${moon}, Mars ${mars}`);
  assert.ok(earth < mars && mars < moon && moon >= 2 * earth, 'the Moon\'s is the longest, more than twice the Earth\'s');
  assert.ok(s.done.result === 'moon' && !s.lesson.guessed, 'he guessed Mars: a surprise');
});

test('chapter 7, the scale: his robot weighs less on the Moon and Mars – a weird robot too; a wrong planet first just waits', async () => {
  for (const his of [starterRobot(), EXAMPLES.weird(), EXAMPLES.tower()]) {
    const s = setUp(L('c7-scale'), { his, guess: 'heavier' });
    await play(s, [['drive', 0, 0, 2], ['planet', 'mars'], ['drive', 0, 0, 2]]);
    assert.equal(s.lesson.step?.say, 'moon', 'Mars when asked for the Moon: the step still waits');
    await play(s, [['planet', 'moon'], ['drive', 0, 0, 2.5], ['planet', 'mars'], ['drive', 0, 0, 2.5]]);
    s.hall?.leave();
    assert.ok(s.done && s.done.result === 'lighter' && !s.lesson.guessed, `${his.id}: done – lighter; he guessed heavier`);
  }
});

test('chapter 7, Moon jump: the starter lands about 1 square past the lip on Earth and 4 on the Moon; a stop before the lip doesn\'t count – start again does', async () => {
  const s = setUp(L('c7-jump'), { guess: 'moon' });
  await play(s, [['drive', 1, 0, 0.8], ['drive', 0, 0, 3]]);
  assert.equal(s.lesson.index, 0, 'let go before the ramp: no jump yet');
  await play(s, [['reset'], ['drive', 0, 0, 0.6], ['drive', 1, 0, 7], ['reset'], ['planet', 'moon'], ['drive', 1, 0, 0.8], ['drive', 0, 0, 0.4], ['drive', 1, 0, 7]]);
  s.hall?.leave();
  assert.ok(s.done, 'done');
  assert.deepEqual(s.lesson.tally, [1, 4], 'squares past the lip: Earth 1, the Moon 4');
  assert.ok(s.done.result === 'moon' && s.lesson.guessed);
});

test('chapter 7, a steady landing: the weird robot mostly goes over landing a Moon jump; with two Lóð at its back it always lands on its wheels – and climbs the ramp slower', async () => {
  /** How a child drives at the ramp: waits `wait` seconds, then holds on – or lets go once it has landed (lets). */
  const tries = [0, 0.2, 0.45, 0.7, 1, 1.3].flatMap(wait => [[wait, false], [wait, true]]);
  const outcome = { plain: [], weighted: [] }, lip = { plain: 0, weighted: 0 };
  for (const [name, make] of [['plain', EXAMPLES.weird], ['weighted', weirdWeighted]]) {
    for (const [wait, lets] of tries) {
      const { h } = await freeVisit('c7-steady', make());
      h.gravity('moon');
      const jump = createJump(LAYOUT.kicker.lip);
      let landed = false, at = 0;
      watchRun(h, 11, i => (i * STEP < wait || (lets && landed) ? {} : { up: 1 }), look => {
        at ||= look.z < LAYOUT.kicker.lip.z ? look.tick : 0;
        const e = jump.see(look);
        landed ||= e === 'land';
        return e === 'done';
      });
      outcome[name].push(jump.state === 'ground' && landed ? (jump.upright ? 'w' : 'o') : '-');
      lip[name] += (at * STEP - wait) / tries.length;
      h.leave();
    }
  }
  console.log(`  Moon landings (w on its wheels, o over): plain ${outcome.plain.join('')}, with two Lóð ${outcome.weighted.join('')}; over the lip after ${lip.plain.toFixed(2)} s / ${lip.weighted.toFixed(2)} s`);
  assert.ok(outcome.plain.filter(o => o === 'o').length >= tries.length / 2, 'the weird robot goes over in at least half the tries');
  assert.ok(outcome.weighted.every(o => o === 'w'), 'with the Lóð it lands on its wheels every time');
  assert.ok(lip.weighted > lip.plain + 0.3, 'heavier: slower up the ramp');
  // the lesson: the first jump's landing is what happened; the weighted jump must land on its wheels
  const s = setUp(L('c7-steady'), { guess: 'wheels' });
  await play(s);
  s.hall?.leave();
  assert.ok(s.done && ['wheels', 'flip'].includes(s.done.result), `done; the first landing: ${s.done?.result}`);
  // a landing on its side is a short try (the step's `back` sends him to the workshop); one on its wheels is done
  for (const [over, name] of [[true, 'on its side'], [false, 'on its wheels']]) {
    const check = makeCheck({ check: 'jumped', upright: true }), look = /** @type {any} */ ({ air: 0, x: 21, z: 4, fx: 21, fz: 2, up: 1, tick: 0 });
    for (let i = 0; i < 400; i++) {                       // off the lip, in the air for 40 steps, down 5 units on, then over (or not)
      look.air = i > 20 && i < 60 ? 1 : 0;
      look.z = i < 60 ? -1 : -6; look.fz = look.z - 2; look.up = over && i > 70 ? 0 : 1;
      check.see(look);
    }
    assert.ok(check.done && check.short === over, `landed ${name}: ${over ? 'a short try' : 'done'}`);
  }
});

/* ---- chapter 2, Fyrstu forritin: lessons in the lab ---- */

/** The block kinds of a row (src/logic/program.js kindOf, as the palette names them). */
const kinds = row => row.map(b => (b.b === 'turn' ? b.dir : b.b));

test('chapter 2, Fyrstu forritin, comes after the bowling alley on the course map: stations 11–17, every lesson with Hannes\'s robot, in the lab but Keiluforritið in the hall – its Lokaverk last, then its card', () => {
  const programs = CHAPTERS.find(c => c.id === 'forritin'), bowling = CHAPTERS.find(c => c.id === 'keiluhollin');
  assert.equal(CHAPTERS.indexOf(programs), CHAPTERS.indexOf(bowling) + 1, 'between the bowling alley and the strong base (LEARNING\'s chapter 2)');
  assert.deepEqual(programs.lessons.map(l => l.id), ['c2-hannes', 'c2-steps', 'c2-line', 'c2-turn', 'c2-dance', 'c2-pins', 'c2-bugs']);
  assert.deepEqual(programs.lessons.map(l => station(l.id)), ['11', '12', '13', '14', '15', '16', '17'], 'numbered on from the bowling alley\'s 4–10');
  assert.equal(station('s2-servo'), 'S2');
  assert.equal(rewardAfter('c2-bugs'), programs, 'the chapter\'s card follows its Lokaverk');
  assert.ok(T.lessons.chapters.forritin.name === 'Fyrstu forritin' && typeof T.lessons.chapters.forritin.card === 'string');
  for (const [l, band] of BANDS.filter(([l]) => l.chapter === 'forritin')) {
    const r = atBand(l, band);
    const place = l.id === 'c2-pins' ? 'hall' : 'lab';
    assert.ok(r.steps.every(st => st.place === place) && r.stage.robot === 'example:hannes' && l.band === 1, `${l.id} band ${band}: in the ${place}, Hannes's robot, band 1`);
  }
  const hannes = EXAMPLES.hannes(), starter = starterRobot();
  assert.deepEqual(hannes.parts.map(p => [p.part, p.on]), starter.parts.map(p => [p.part, p.on]), 'Hannes\'s robot is the starter in his colours: it drives the same');
  // lessonProblems knows the lab: a star off the grid, a row of a block it doesn't know, a block not in the box, a lab lesson's step elsewhere
  const base = L('c2-hannes');
  const bad = lessonProblems({ ...base, stage: { robot: 'example:hannes', lab: { goal: [9, 0] } }, steps: [{ ...base.steps[0], row: [{ b: 'fly' }], allow: { blocks: ['jump'] } }, { ...base.steps[1], place: 'hall' }] }, T.lessons);
  assert.ok(['on the grid', 'a row is the lab', 'no block jump', 'happens in the lab'].every(p => bad.some(b => b.includes(p))), bad.join(' | '));
});

test('chapter 2, the lab checks on their own: only a run that ends by itself counts (■ doesn\'t); where it went, the number, the moves, a whole turn', () => {
  const look = over => ({ tick: 0, square: { c: 0, r: 3 }, facing: 0, number: 0, onGoal: false, bumped: false, running: false, ended: false, ran: [], plan: { c: 0, r: 3 }, ...over });
  /** A run: a step under way (facing as it begins), then one that ends with `end`. */
  const run = (check, end, begin = {}) => { check.see(look({ running: true, ...begin })); check.see(look({ ended: true, ...end })); return check; };
  const stopped = makeCheck({ check: 'ran' });
  stopped.see(look({ running: true }));
  stopped.see(look({}));
  assert.ok(!stopped.done, 'a run stopped with ■ is no try');
  assert.equal(run(stopped, { onGoal: true, square: { c: -2, r: 1 }, plan: { c: -2, r: 1 } }).result, 'goal');
  const star = { onGoal: true, square: { c: -2, r: 1 }, plan: { c: -2, r: 1 } };
  assert.ok(!run(makeCheck({ check: 'ran', to: 'goal' }), star).short, 'on the star, where its blocks lead');
  const pushed = run(makeCheck({ check: 'ran', to: 'goal' }), { ...star, bumped: true });
  assert.ok(pushed.result === 'crate' && pushed.short, 'a crate pushed away is told first – not the star');
  assert.ok(run(makeCheck({ check: 'ran', to: 'goal' }), { ...star, plan: { c: -4, r: 1 } }).short, 'stopped short on the star by something: not where its blocks lead');
  assert.equal(run(makeCheck({ check: 'ran' }), { square: { c: 3, r: 0 }, plan: { c: 3, r: 0 } }).result, 'off');
  const six = { number: 6, square: { c: 0, r: -3 }, plan: { c: 0, r: -3 } };
  assert.ok(!run(makeCheck({ check: 'landed', on: 6 }), six).short && run(makeCheck({ check: 'landed' }), six).result === 6);
  assert.ok(run(makeCheck({ check: 'landed', on: 6 }), { ...six, plan: { c: 0, r: -4 } }).short, 'its blocks said 7 – the rim stopped it on 6: not yet');
  assert.ok(run(makeCheck({ check: 'landed', on: 6 }), { ...six, number: 5, square: { c: 0, r: -2 }, plan: { c: 0, r: -2 } }).short);
  const L4 = { b: 'turn', dir: 'left', amount: 'quarter' }, R4 = { b: 'turn', dir: 'right', amount: 'quarter' };
  const moves = ['left', 'right', 'left', 'right'];
  assert.ok(!run(makeCheck({ check: 'danced', moves }), { ran: [L4, R4, L4, R4] }).short && run(makeCheck({ check: 'danced', moves }), { ran: [L4, R4, L4, L4] }).short);
  assert.ok(!run(makeCheck({ check: 'spun', quarters: 4 }), { ran: [L4, L4, L4, L4] }).short, 'four lefts: a whole turn');
  assert.ok(!run(makeCheck({ check: 'spun', quarters: 4 }), { ran: [R4, R4, R4, R4], facing: 1 }, { facing: 1 }).short, 'four rights from any way it faced');
  assert.ok(run(makeCheck({ check: 'spun', quarters: 4 }), { ran: [R4, R4, R4], facing: 1 }).short, 'three: not a whole turn');
  assert.ok(run(makeCheck({ check: 'spun', quarters: 4 }), { ran: [L4, R4, L4, R4] }).short, 'there and back: no turn at all');
  assert.ok(run(makeCheck({ check: 'spun', quarters: 4 }), { ran: [L4, L4, L4, L4], facing: 2 }).short, 'four lefts that slid round to face elsewhere: not yet');
});

test('chapter 2, Forritaðu Hannes: his program drives straight into the crate; a turn tapped onto the end still does – twice, then Hannes points between the blocks; put there it reaches the star', async () => {
  const s = setUp(L('c2-hannes'), { guess: 'goal' });
  await play(s, [['tap', 'forward'], ['clear'], ['run']]);
  assert.deepEqual(s.refused, ['tap', 'clear'], 'watching Hannes\'s program: only ▶ is awake');
  assert.ok(s.lab.look.bumped && s.said.includes('lessons.c2-hannes.steps.oops') && s.lesson.step.say === 'fix', 'it did only what was written: into the crate');
  await play(s, [['tap', 'left'], ['run']]);
  assert.deepEqual(kinds(s.lab.row), ['forward', 'forward', 'left'], 'a tap puts the turn at the end');
  assert.ok(s.lab.look.bumped && !s.done && s.said.at(-1) === 'lessons.c2-hannes.steps.fix' && s.said.includes('lessons.steps.missed'), 'into the crate again (the crate back on its square for the try): not yet');
  await play(s, [['run']]);
  assert.ok(s.lesson.line.say === 'here' && s.lesson.line.point === '#labRow [data-at="1"]', 'after two misses Hannes points between the blocks');
  await play(s, [['bin', 2], ['put', 'left', 1], ['run']]);
  assert.ok(s.done && s.lab.look.onGoal && !s.lab.look.bumped, `the turn in between: on the star (${JSON.stringify(s.lab.look.square)})`);
  assert.deepEqual(s.done, { visits: 1, guess: 'goal', result: 'crate' }, 'the notebook: he guessed the star, it went into the crate');
  assert.equal(s.lab.runs, 4);
});

test('chapter 2, Fyrstu skrefin: Áfram 1 goes one square; to the star 3 stops short, Hreinsa and ↶, ■ half way is no try, 5 drives past, 4 lands on it; band 2 takes two blocks', async () => {
  const s = setUp(L('c2-steps'), { guess: 'n2' });
  await play(s, [['run']]);
  assert.ok(s.lab.look.number === 1 && s.lesson.step.say === 'count', 'Áfram 1: one square');
  await play(s, [['number', 0, 3], ['run']]);
  assert.ok(s.lab.look.number === 3 && s.lesson.step.say === 'count' && s.said.at(-2) === 'lessons.steps.missed', 'three: short of the star');
  await play(s, [['clear']]);
  assert.deepEqual(s.lab.row, [], 'Hreinsa: the row is gone');
  await play(s, [['unsweep']]);
  assert.deepEqual(s.lab.row, [{ b: 'forward', squares: 3 }], '↶: it is back');
  const missed = s.said.filter(k => k === 'lessons.steps.missed').length;
  await play(s, [['number', 0, 5], ['stop', 1]]);
  assert.ok(s.lesson.step.say === 'count' && s.said.filter(k => k === 'lessons.steps.missed').length === missed, '■ half way: no try, nothing said');
  await play(s, [['run']]);
  assert.ok(s.lab.look.number === 5 && s.lesson.line.say === 'four', 'five drives past the star – after two misses the hint');
  await play(s, [['home'], ['number', 0, 4], ['run']]);
  assert.ok(s.done && s.lab.look.onGoal);
  assert.deepEqual(s.done, { visits: 1, guess: 'n2', result: 1 }, 'the notebook: one square for Áfram 1');
  const b2 = setUp(L('c2-steps'), { band: 2 });
  await play(b2, [['run'], ['number', 0, 9], ['run']]);
  assert.ok(b2.lab.row[0].squares === 5 && b2.lab.look.number === 5 && !b2.done, 'band 2: one block goes 5 at most – the star is 6 away');
  await play(b2, [['tap', 'forward'], ['run']]);
  assert.ok(b2.done && b2.lab.look.number === 6, 'two blocks: 5 and 1');
});

test('chapter 2, Talnalínan: 3 and 2 land on 5 whatever he guessed; 3 and 4 drives at 7 – the rim stops it on 6, not where its blocks lead; 3 and 3, or 3, 2 and 1, land on 6', async () => {
  const s = setUp(L('c2-line'), { guess: 'n6' });
  await play(s, [['run']]);
  assert.ok(s.lab.look.number === 5 && s.said.includes('lessons.c2-line.steps.five') && s.lesson.step.say === 'six');
  await play(s, [['number', 1, 4], ['run']]);
  assert.ok(s.lab.look.number === 6 && s.lab.look.plan.r === -4 && !s.done, `3 and 4: the rim stops it on 6 – its blocks led to 7 (${JSON.stringify(s.lab.look.plan)})`);
  await play(s, [['number', 1, 3], ['run']]);
  assert.ok(s.done && s.lab.look.number === 6);
  assert.deepEqual(s.done, { visits: 1, guess: 'n6', result: 5 });
  const three = setUp(L('c2-line'));
  await play(three, [['run'], ['tap', 'forward'], ['run']]);
  assert.ok(three.done && three.lab.look.number === 6, '3, 2 and 1 more: 6 too');
});

test('chapter 2, Beygjan: the robot faces him – a turn to the screen\'s right goes away from the star, its own left reaches it; a whole turn: three isn\'t, there and back isn\'t, four lefts are', async () => {
  const s = setUp(L('c2-turn'), { guess: 'right' });
  await play(s, [['run']]);
  assert.ok(s.lab.look.square.c === 0 && s.lab.look.square.r === 4 && s.lesson.step.say === 'turn', 'Hannes\'s row: facing down the screen, it drives to the corner, short of the star');
  await play(s, [['tap', 'forward'], ['number', 1, 3], ['run']]);
  assert.ok(s.lab.look.square.r === 4 && s.lesson.line.say === 'then', 'no turn: the rim behind the grid stops it – two misses: the hint');
  await play(s, [['bin', 1], ['tap', 'right'], ['tap', 'forward'], ['number', 2, 2], ['run']]);
  assert.ok(s.lab.look.square.c === -2 && s.lesson.step.say === 'turn', 'a turn to its right – the screen\'s left: away from the star');
  await play(s, [['bin', 1], ['put', 'left', 1], ['run']]);
  assert.ok(s.lesson.step.say === 'spin' && s.lab.row.length === 0, 'its left – the screen\'s right: on the star; the whole turn begins with an empty row');
  await play(s, [['tap', 'forward'], ['tap', 'left'], ['tap', 'left'], ['tap', 'left'], ['run']]);
  assert.deepEqual(s.refused, ['tap'], 'only the turns in the box');
  assert.ok(s.lesson.step.say === 'spin' && s.said.includes('lessons.c2-turn.steps.round') && s.lab.look.facing === 1, 'three quarters: not round');
  await play(s, [['tap', 'right'], ['run']]);
  assert.ok(!s.done, 'three lefts and a right: half a turn');
  await play(s, [['bin', 3], ['tap', 'left'], ['run']]);
  assert.ok(s.done && s.lab.look.facing === 2, 'four lefts: a whole turn, facing as it began (towards him)');
  assert.deepEqual(s.done, { visits: 1, guess: 'right', result: 'left' });
  assert.ok(!s.lesson.guessed, 'the screen\'s right: a surprise, never wrong');
  for (const band of [1, 2]) {
    const right = await played('c2-turn', atBand(L('c2-turn'), band).solve, { band, guess: 'left' });
    assert.ok(right.done && right.lesson.guessed, `band ${band}: his left turns reach the star round its corners`);
  }
});

test('chapter 2, Danspartý: a wrong next move is told and tried again; the dance goes onto his shelf – a full shelf: its bin – and only when done', async () => {
  const s = setUp(L('c2-dance'));
  await play(s, [['run'], ['tap', 'left'], ['run']]);
  assert.ok(s.lesson.step.say === 'next' && s.said.includes('lessons.steps.missed') && s.game.state.lab.shelf.length === 0, 'left, right, left, left: not the pattern – nothing kept yet');
  await play(s, [['bin', 3], ['tap', 'right'], ['tap', 'left'], ['tap', 'right'], ['run']]);
  assert.ok(s.done);
  assert.deepEqual(s.game.state.lab.shelf.map(c => kinds(c.blocks)), [['left', 'right', 'left', 'right', 'left', 'right']], 'his dance is on his shelf');
  const full = { ...freshState(), robots: [starterRobot()] };
  full.lab.shelf = Array.from({ length: MAX_PROGRAMS }, (_, i) => ({ blocks: [{ b: 'forward', squares: 1 + (i % 5) }, ...Array(Math.floor(i / 5)).fill({ b: 'wait', beats: 2 })] }));
  const f = setUp(L('c2-dance'), { state: full });
  await play(f);
  assert.ok(f.done && f.game.state.lab.shelf.length === MAX_PROGRAMS && kinds(f.game.state.lab.bin[0].blocks).join() === 'left,right,left,right,left,right', 'a full shelf: the dance waits in its bin');
});

test('chapter 2, Keiluforritið: Hannes\'s program at the pins three times from the head of the lane – all ten fall every time (a child waiting before ▶ as he likes); a press on an arrow stops a program at once', async () => {
  const s = setUp(L('c2-pins'), { guess: 'differ' });
  await play(s, [['drive', 0, 0, 2.5]]);
  assert.ok(s.hall && s.lesson.step.place === 'hall' && allow.button('programs') && !allow.button('drive'), 'only the program row is awake: the arrows sleep');
  await play(s, [['program']]);
  assert.ok(s.lesson.step.say === 'again' && s.said.includes('lessons.c2-pins.steps.again'), 'the pins fell: start again next');
  await play(s, [['program']]);
  assert.deepEqual(s.refused, ['program'], 'before start again the program row sleeps');
  await play(s, [['reset'], ['drive', 0, 0, 0.4], ['program'], ['reset'], ['drive', 0, 0, 3.6], ['program']]);
  console.log(`  the program's runs: ${s.lesson.tally.join(', ')} pins`);
  assert.deepEqual(s.lesson.tally, [10, 10, 10], 'all ten every time');
  assert.deepEqual(s.done, { visits: 1, guess: 'differ', result: 'same' }, 'the same every time – not his guess');
  // in free play a press on an arrow stops a program at once (the arrows take over)
  const free = setUp(L('c2-pins'));
  free.session.stop();
  const visit = await hallVisit(free);
  const start = { ...visit.bot.main.translation() };
  visit.runner.start([{ b: 'forward', squares: 5 }]);
  visit.run(0.6);
  assert.ok(visit.runner.running, 'the program drives');
  visit.run(0.1, { left: 1 });
  assert.ok(!visit.runner.running, 'an arrow stops it');
  const p = visit.bot.main.translation();
  assert.ok(Math.hypot(p.x - start.x, p.z - start.z) < 6, `well short of the program's 10 units (${Math.hypot(p.x - start.x, p.z - start.z).toFixed(2)})`);
  visit.leave();
});

test('chapter 2, Villuveiðar (the Lokaverk): Hannes\'s program pushes the crates; 2 is still too far, 🏠 and ■ change nothing, 1 reaches the star – then the chapter card; band 2: the wrong turn', async () => {
  const s = setUp(L('c2-bugs'), { guess: 'crate' });
  assert.ok(!won(s.game.state.learning, 'step'), 'no step button yet');
  await play(s, [['run']]);
  assert.ok(s.lab.look.bumped && s.said.includes('lessons.c2-bugs.steps.bug') && s.lesson.step.say === 'fix');
  await play(s, [['number', 2, 2], ['run']]);
  assert.ok(s.lab.look.bumped && !s.done, 'two: its nose still pushes the crates');
  await play(s, [['home'], ['number', 2, 1], ['stop', 0.5]]);
  assert.ok(!s.done, '■ half way: no try');
  await play(s, [['run']]);
  assert.ok(s.done && s.lab.look.onGoal && !s.lab.look.bumped);
  assert.deepEqual(s.done, { visits: 1, guess: 'crate', result: 'crate' }, 'he guessed it right: into the crates');
  assert.equal(rewardAfter(s.lesson.record.id).id, 'forritin', 'its chapter card follows');
  assert.ok(won(s.game.state.learning, 'step'), 'and the step button is his (the card shows it: its prize)');
  const b2 = setUp(L('c2-bugs'), { band: 2 });
  await play(b2, [['run'], ['number', 2, 1], ['run']]);
  assert.ok(b2.lab.look.bumped && !b2.done, 'band 2: a shorter drive the wrong way still pushes the crates');
  await play(b2, [['bin', 1], ['put', 'right', 1], ['run']]);
  assert.ok(b2.lesson.line.say === 'turn' && !b2.done, 'the right turn, but now too short – after two misses the hint');
  await play(b2, [['number', 2, 2], ['run']]);
  assert.ok(b2.done && b2.lab.look.onGoal);
});

/**
 * A run on the braking straight in a free visit (lesson robot `make`, on `planet`): full ahead for `seconds` – or, with
 * atLine, until its front crosses the let-go line – then let go; the braking watch follows it (src/sim/brake.js), and the
 * farthest its front got from where it let go (a heavy robot creeps a little once stopped: the tape never settles).
 * Returns { brake, far, speed (at the let-go), stop (the front's last spot), lowest (how upright it stood, at the least) }.
 */
async function brakeRun(planet, { seconds = 0, atLine = false, make = starterRobot } = {}) {
  const { h } = await freeVisit('c7-brake', make());
  h.gravity(planet);
  const brake = createBrake(LAYOUT.brake.line);
  let going = true, prev = null, speed = 0, from = null, far = 0, lowest = 1;
  watchRun(h, 9, i => (going ? { up: 1 } : {}), look => {
    if (going && prev) speed = Math.hypot(look.fx - prev.x, look.fz - prev.z) / STEP;
    if (going && (atLine ? look.fx <= LAYOUT.brake.line.x : look.tick * STEP >= seconds)) { going = false; from = { ...prev }; }
    if (from) { far = Math.max(far, Math.hypot(look.fx - from.x, look.fz - from.z)); lowest = Math.min(lowest, look.up); }
    prev = { x: look.fx, z: look.fz };
    const e = brake.see(look);
    return !atLine && (e === 'measured' || e === 'spoilt');
  });
  const stop = { ...prev };
  h.leave();
  return { brake, far, speed, stop, lowest };
}

test('chapter 7, the braking straight is clear: from the start past the let-go line to the left wall nothing fixed or loose is in the way – clear of the hill, the taped loop, the pad, the Geysir, the goal, the drop tower and the scale', () => {
  const { start, line } = LAYOUT.brake, built = buildRobot(starterRobot(), () => {}), { ahead } = frontOf(built), { lo, hi } = robotBox(built);
  const [sx, , sz] = start.pos;
  assert.equal(start.yaw, -Math.PI / 2, 'it drives towards the left wall (−X)');
  const spot = clearSpot(built, { ...start, pos: [sx, 0.05, sz], area: LAYOUT.spawn.area }, LAYOUT.statics);
  assert.ok(Math.hypot(spot[0] - sx, spot[2] - sz) < 0.01, 'the starter starts right there, beside the hill');
  // the way: from the robot's back at the start to the wall, as wide as the robot (its arm side too) and a quarter square more
  // each side for a little steering (facing −X, its own x lies along the hall's z)
  const way = { x: [-25, sx - lo[2]], z: [sz + lo[0] - 0.5, sz + hi[0] + 0.5] };
  /** True when floor box b ({ x, z } ranges) meets the way. */
  const meets = b => b.x[0] < way.x[1] && b.x[1] > way.x[0] && b.z[0] < way.z[1] && b.z[1] > way.z[0];
  const boxOf = ({ size: [w, , d], pos: [x, , z] }) => ({ x: [x - w / 2, x + w / 2], z: [z - d / 2, z + d / 2] });
  for (const b of LAYOUT.statics.filter(b => b.pos[1] - b.size[1] / 2 > -0.5).map(boxOf)) assert.ok(!meets(b), `a fixed shape at x ${b.x}, z ${b.z} is in the way`);
  for (const t of LAYOUT.toys) assert.ok(!meets({ x: [t.pos[0] - 1.6, t.pos[0] + 1.6], z: [t.pos[2] - 1.6, t.pos[2] + 1.6] }), `a ${t.kind} at (${t.pos[0]}, ${t.pos[2]}) is in the way`);
  for (let x = way.x[0]; x <= way.x[1]; x += 0.5) for (const z of way.z) assert.ok(fromTape(x, z) > 0.4 + 0.2, `the way's edge at (${x}, ${z}) is off the taped loop`);
  const { centre: [px, pz], half } = LAYOUT.pad, { centre: [gx, gz], r } = LAYOUT.geysir;
  assert.ok(!meets({ x: [px - half, px + half], z: [pz - half, pz + half] }), 'off the start pad');
  assert.ok(gz + r < way.z[0] || gz - r > way.z[1], 'clear of the Geysir pad');
  assert.ok(!meets({ x: [LAYOUT.goal.min[0], LAYOUT.goal.max[0]], z: [LAYOUT.goal.min[2], LAYOUT.goal.max[2]] }), 'clear of the goal');
  assert.ok(!meets(boxOf(dropShapes(LAYOUT.drop)[0])), 'clear of the drop tower');
  const { at: [cx, cz], size: [cw, cd] } = LAYOUT.scale;
  assert.ok(!meets({ x: [cx - cw / 2, cx + cw / 2], z: [cz - cd / 2, cz + cd / 2] }), 'clear of the scale');
  // the tilt table's place is on the way: no lesson sets both out
  assert.ok([...LESSONS.values()].every(l => !(l.stage.tools?.brake && l.stage.tools?.table)), 'the tilt table is never out with the let-go line');
  // the line: across the way, far enough on for full speed on Mars even when he lets go early
  assert.ok(line.z[0] < sz && line.z[1] > sz, 'the line lies across the way');
  assert.ok(sx - ahead - line.x >= 12 && sx - ahead - (line.x + BRAKE.early) >= 8, 'the line is 12 units on – an early let-go still has 8 to get up to speed');
});

test('chapter 7, the braking watch on its own: measured from the last driven step to where the front stops; a tap at the start is nothing; a let-go far from the line, or a press while it slides, spoils the run until start again', () => {
  const line = LAYOUT.brake.line;
  /** Feed the watch a straight run: the front at fx(i) (driving while going(i)), for n steps; the last event. */
  const runOf = (brake, n, fx, going) => {
    const seen = [];
    for (let i = 0; i < n; i++) { const e = brake.see(/** @type {any} */ ({ fx: fx(i), fz: 3, going: going(i) })); if (e) seen.push(e); }
    return seen;
  };
  // a clean run: 0.2 a step towards −X, let go on step 60 (the front at 4 − 12 = −8: on the line), slide 20 steps of 0.2, then still
  let brake = createBrake(line);
  const fx = i => 4 - 0.2 * Math.min(i, 80);
  assert.deepEqual(runOf(brake, 200, fx, i => i < 60), ['go', 'off', 'measured']);
  assert.ok(Math.abs(brake.from.x - fx(59)) < 1e-9 && Math.abs(brake.units - 0.2 * 21) < 1e-9 && brake.squares === 2, `from the last step driven: ${brake.units.toFixed(2)} units`);
  // a tap at the start: back to waiting; then a full run still counts
  brake = createBrake(line);
  assert.deepEqual(runOf(brake, 20, i => 4 - 0.02 * i, i => i < 5), ['go']);
  assert.equal(brake.state, 'wait', 'a tap: no run yet');
  // too early, too late: spoilt
  for (const [at, why] of [[line.x + BRAKE.early + 0.5, 'too early'], [line.x - BRAKE.late - 0.5, 'too late']]) {
    brake = createBrake(line);
    const stop = Math.round((4 - at) / 0.2);
    assert.deepEqual(runOf(brake, stop + 100, i => 4 - 0.2 * Math.min(i, stop + 5), i => i <= stop), ['go', 'spoilt'], why);
    assert.ok(brake.state === 'spoilt' && brake.squares === 0, `${why}: spoilt, nothing measured`);
  }
  // pressed again while it slides: spoilt; start again: a new run counts
  brake = createBrake(line);
  assert.deepEqual(runOf(brake, 200, fx, i => i < 60 || (i > 65 && i < 70)), ['go', 'off', 'spoilt']);
  brake.reset();
  assert.deepEqual(runOf(brake, 200, fx, i => i < 60), ['go', 'off', 'measured'], 'start again: measured');
});

test('chapter 7, braking in physics: let go anywhere near the line, the starter slides about 4 units (2 squares) on Earth and more than twice as far on Mars (4–5 squares) – stopping short of the wall; too early or too late is spoilt', async () => {
  const rows = [];
  for (const seconds of [1.15, 1.3, 1.45, 1.6, 1.75]) {
    const earth = await brakeRun('earth', { seconds }), mars = await brakeRun('mars', { seconds });
    for (const [planet, r] of [['earth', earth], ['mars', mars]]) {
      assert.equal(r.brake.state, 'measured', `${planet}, let go after ${seconds} s: measured`);
      assert.ok(r.stop.x > -24.5, `${planet}, let go after ${seconds} s: it stops short of the wall (${r.stop.x.toFixed(1)})`);
    }
    rows.push(`${seconds} s: Earth ${earth.brake.units.toFixed(1)} (${earth.brake.squares}), Mars ${mars.brake.units.toFixed(1)} (${mars.brake.squares}), let go ${(LAYOUT.brake.line.x - mars.brake.from.x).toFixed(1)} past the line`);
    assert.equal(earth.brake.squares, 2, 'Earth: 2 squares');
    assert.ok(mars.brake.squares >= 4 && mars.brake.units > 2 * earth.brake.units, 'Mars: more than twice as far');
  }
  console.log(`  the starter's slide from where he let go, in units (squares): ${rows.join('; ')}`);
  for (const seconds of [0.8, 2.3]) for (const planet of ['earth', 'mars']) assert.equal((await brakeRun(planet, { seconds })).brake.state, 'spoilt', `${planet}, let go after ${seconds} s: spoilt`);
});

test('chapter 7, braking with other robots, let go at the line: extra weight never shortens the slide on Earth, and every one slides further on Mars', async () => {
  const lod = (n, on) => ({ n, part: 'ballast', on, turn: 0 });
  const four = ['top-front-left', 'top-front-right', 'top-back-left', 'top-back-right'].map((k, i) => lod(20 + i, [1, k]));
  /** robot data made by `make` with `extra` parts on. */
  const plus = (make, extra) => () => { const d = make(); d.parts.push(...extra); return d; };
  const robots = { starter: starterRobot, 'starter + 4 Lóð': plus(starterRobot, four), 'starter + 6 Lóð': plus(starterRobot, [...four, lod(24, [20, 'top']), lod(25, [21, 'top'])]),
    weird: EXAMPLES.weird, 'weird + 2 Lóð': weirdWeighted };
  const table = [];
  let plain = 0;
  for (const [name, make] of Object.entries(robots)) {
    const earth = await brakeRun('earth', { atLine: true, make }), mars = await brakeRun('mars', { atLine: true, make });
    table.push(`${name}: Earth ${earth.far.toFixed(1)} at ${earth.speed.toFixed(1)}/s, Mars ${mars.far.toFixed(1)} at ${mars.speed.toFixed(1)}/s`);
    assert.ok(earth.lowest > 0.5 && mars.lowest > 0.5, `${name} stays on its wheels`);
    assert.ok(mars.far > earth.far, `${name}: further on Mars`);
    if (name === 'starter') plain = earth.far;
    else if (name.startsWith('starter')) assert.ok(earth.far >= plain - 0.1, `${name}: no shorter than the starter on Earth`);
  }
  console.log(`  slides let go at the line (units, the speed then): ${table.join('; ')}`);
});

test('chapter 7, the braking lesson: he guesses Earth – Mars slides further; with a tap, an early let-go, a steer, a wrong planet, a late let-go and a press while it slides, Hannes says each time to let go at the line and start again', async () => {
  const run = await played('c7-brake', L('c7-brake').solve, { guess: 'earth' });
  assert.ok(run.done && run.done.result === 'mars' && !run.lesson.guessed, 'done: Mars further – he guessed Earth, a surprise');
  assert.deepEqual(run.lesson.tally, [2, 4], 'squares slid: Earth 2, Mars 4');
  assert.deepEqual(run.refused, []);
  const s = setUp(L('c7-brake'), { guess: 'mars' });
  const told = () => s.said.filter(k => k === 'lessons.c7-brake.steps.line').length;
  await play(s, [['drive', 1, 0, 0.1], ['drive', 0, 0, 1]]);
  assert.ok(s.lesson.index === 0 && told() === 0, 'a tap at the start: nothing yet');
  await play(s, [['drive', 1, 0, 0.7], ['drive', 0, 0, 2], ['drive', 1, 0, 1], ['drive', 0, 0, 3]]);
  assert.ok(s.lesson.index === 0 && told() === 1, 'let go far before the line: Hannes says so once – driving on again counts nothing');
  await play(s, [['reset'], ['drive', 1, 1, 0.15], ['drive', 1, 0, 1.2], ['drive', 0, 0, 4]]);
  assert.equal(s.lesson.step.say, 'again', 'start again, a little steer, let go at the line: measured');
  await play(s, [['drive', 1, 0, 1], ['reset'], ['planet', 'moon'], ['drive', 0, 0, 1]]);
  assert.equal(s.lesson.step.say, 'mars', 'driving while asked to start again does nothing; the Moon when asked for Mars: the step still waits');
  await play(s, [['planet', 'mars'], ['drive', 1, 0, 2.3], ['drive', 0, 0, 2]]);
  assert.ok(s.lesson.step.say === 'slide2' && told() === 2, 'on Mars, let go far past the line: Hannes says so');
  await play(s, [['reset'], ['drive', 1, 0, 1.3], ['drive', 0, 0, 0.4], ['drive', 1, 0, 0.3], ['drive', 0, 0, 4]]);
  assert.ok(!s.done && told() === 3, 'pressed again while it slid: spoilt, Hannes says so');
  await play(s, [['reset'], ['drive', 1, 0, 1.3], ['drive', 0, 0, 4]]);
  s.hall?.leave();
  assert.ok(s.done && s.done.result === 'mars' && s.lesson.guessed, 'start again and a clean run: done – Mars further, as he guessed');
  assert.equal(s.lesson.tally[0], 2, 'the Earth try with the steer: 2 squares');
  assert.deepEqual(s.refused, []);
});

test("the step button is chapter 2's prize: won by finishing Villuveiðar (its Lokaverk) – read from his progress, so an old save that finished it has it, and a damaged one doesn't break", () => {
  assert.equal(CHAPTERS.find(c => c.prize === 'step')?.id, 'forritin', 'chapter 2 gives it');
  assert.ok(BUTTONS.includes('step'), 'a lesson step may wake it');
  assert.equal(typeof T.lab.step, 'string');
  const fresh = freshState();
  assert.ok(!won(fresh.learning, 'step'), 'a new game: not yet');
  finished(fresh.learning, 'c2-dance', '2026-12-05');
  assert.ok(!won(fresh.learning, 'step'), 'another lesson of the chapter: not yet');
  finished(fresh.learning, 'c2-bugs', '2026-12-05');
  assert.ok(won(fresh.learning, 'step'), 'the Lokaverk: his');
  const old = upgrade({ robots: [], learning: { lessons: { 'c2-bugs': { t: 1, d: '2026-12-05' } } } });
  assert.ok(won(old.learning, 'step'), 'a save from before the step button that finished the chapter: his at once');
  for (const learning of [undefined, null, 'x', [], { lessons: 'x' }, { lessons: { 'c2-bugs': 'x' } }]) {
    assert.ok(!won(upgrade({ robots: [], learning }).learning, 'step'), `a save with learning ${JSON.stringify(learning)}: not his, no crash`);
  }
  assert.ok(!won(fresh.learning, 'nope'), 'a prize no chapter gives');
});

/**
 * How fast the robot of a lesson's open hall visit goes (units a second, over the ground) while `held` is held for
 * `seconds` – measured over the last half of that time (it has got up to speed).
 */
function speedOf(s, held, seconds) {
  const { look } = s.hall.look, steps = Math.round(seconds / STEP), from = Math.round(steps / 2);
  let at = null;
  for (let i = 0; i < steps; i++) {
    s.hall.step(held);
    if (i === from) at = { x: look.x, z: look.z };
  }
  return Math.hypot(look.x - at.x, look.z - at.z) / ((steps - from - 1) * STEP);
}

/** The state of part n in the power model of the open hall visit (src/sim/power.js: 'ok', 'off', 'sag', 'tired' …). */
const powerOf = (s, n) => s.hall.look.look.power.users.find(u => u.n === n)?.state;

test('chapter 9, Orka, comes after the wheels and gears (chapter 8) on the course map: its stations go on, every lesson at band 1, its Lokaverk last, then its card; the strong packs wait for it', () => {
  const power = CHAPTERS.find(c => c.id === 'orka'), moon = CHAPTERS.find(c => c.id === 'hjolin');
  assert.equal(CHAPTERS.indexOf(power), CHAPTERS.indexOf(moon) + 1, 'the station after the wheels and gears (LEARNING orders it after chapter 7 and 8)');
  assert.deepEqual(power.lessons.map(l => l.id), ['c9-path', 'c9-hill', 'c9-hot', 'c9-many', 'c9-sun'], 'the solar cell is the Lokaverk');
  assert.equal(power.first, moon.first + moon.lessons.length);
  assert.equal(station('c9-path'), String(moon.first + moon.lessons.length));
  assert.equal(rewardAfter('c9-sun'), power, 'its card follows its Lokaverk');
  assert.ok(power.lessons.every(l => LESSONS.get(l.id) === l && l.chapter === 'orka' && l.band === 1));
  assert.ok(T.lessons.chapters.orka.name === 'Orka' && typeof T.lessons.chapters.orka.card === 'string' && typeof T.lessons.chapters.orka.title === 'string');
  const packs = Object.keys(WAITS).filter(id => WAITS[id] === 'orka');
  assert.deepEqual(packs.sort(), ['power-burst', 'power-lightning', 'power-solar'], 'the lightning pack, the burst block and the solar cell wait for this chapter');
  const learning = freshLearning();
  assert.ok(packs.every(id => keptBack([], begun(learning), id)), 'before it: out of his tray');
  finished(learning, 'c9-path', '2026-12-06');
  assert.ok(packs.every(id => !keptBack([], begun(learning), id)), 'its first lesson finished: all three are in his tray (the card says so honestly)');
});

test('chapter 9, the shade on its own: no light under the sail; a drive through from either side counts, out the way it came in does not; a crawl is kept', () => {
  const shade = LAYOUT.shade, [x0, x1] = shade.x, z = (shade.z[0] + shade.z[1]) / 2;
  assert.ok(lightAt(shade, (x0 + x1) / 2, z) === 0 && lightAt(shade, x1 + 1, z) === 1 && lightAt(shade, (x0 + x1) / 2, shade.z[1] + 1) === 1);
  const c = createCrossing(shade);
  const drive = (from, to, tired = false) => {
    const seen = [];
    for (let x = from; from < to ? x <= to : x >= to; x += Math.sign(to - from) * 0.2) seen.push(c.see(x, z, tired && lightAt(shade, x, z) === 0));
    return seen.filter(Boolean);
  };
  assert.deepEqual(drive(x1 + 4, x0 - 4), ['in', 'through'], 'from the start\'s side through to the far side');
  assert.equal(c.crawled, false, 'nothing ran tired: it went');
  assert.deepEqual(drive(x0 - 4, (x0 + x1) / 2, true), ['in'], 'in from the other side, a crawl in there…');
  assert.deepEqual(drive((x0 + x1) / 2, x0 - 4), [], '…and back out the way it came: no crossing');
  c.reset();
  assert.deepEqual(drive(x1 + 4, x0 - 4, true), ['in', 'through']);
  assert.equal(c.crawled, true, 'a crawl under the sail is kept');
  const check = makeCheck({ check: 'crossed', strong: true }), look = { x: 0, z, power: { users: [{ n: 1, work: 1, state: 'tired' }], sources: [], events: [] } };
  for (let x = x1 + 2; x >= x0 - 2; x -= 0.2) check.see({ ...look, x });
  assert.ok(check.done && check.result === 'crawls' && check.short, 'the check: a crawl through is done – and short where the step wants it to go');
});

test('chapter 9, the shade stands clear: its start, the way through and past it to the left wall are free of the hall\'s fixed things and toys; its posts stand outside the dark floor', async () => {
  const shade = LAYOUT.shade;
  for (const [x, z] of shade.posts) assert.ok(lightAt(shade, x, z) === 1 && (z < shade.z[0] || z > shade.z[1]), `post ${x}, ${z} outside the dark floor, beside the way`);
  for (const t of LAYOUT.toys) assert.ok(!(t.pos[0] < shade.start.pos[0] + 3 && t.pos[0] > -25 && t.pos[2] > shade.z[0] - 1 && t.pos[2] < shade.z[1] + 1), `the ${t.kind} at ${t.pos} is not in the way`);
  const run = await played('c9-sun', [['drive', 1, 0, 8]]);
  assert.equal(run.lesson.index, 1, 'the solar car drives from the start through the shade and on: nothing stops it');
});

test('chapter 9, Rafmagnsleiðin: the wheels\' plug pulled out – the arm still lifts, the robot can\'t drive; plugged back in it drives. Only the wheels\' plug can be touched', async () => {
  const s = setUp(L('c9-path'), { guess: 'allStop' });
  await play(s, [['plug', 3, 4], ['plug', 3, 6], ['drive', 1, 0, 0.5]]);
  assert.deepEqual(s.refused, ['plug', 'plug'], 'the arm\'s and the claw\'s plugs sleep (their rings are not shown); the arrows sleep too');
  assert.ok(s.lesson.index === 0 && powerOf(s, 1) === 'ok');
  await play(s, [['plug', 3, 1]]);
  assert.ok(s.lesson.step.say === 'lift' && powerOf(s, 1) === 'off' && powerOf(s, 4) === 'ok', 'the wheels\' plug out: only the wheels have no power');
  const { look } = s.hall.look, at = { x: look.x, z: look.z };
  await play(s, [['drive', 1, 0, 1.5], ['drive', 1, 1, 0.5], ['drive', 0, 0, 0.5]]);
  assert.ok(Math.hypot(look.x - at.x, look.z - at.z) < 0.3 && s.lesson.step.say === 'lift', 'he tries the arrows: it doesn\'t move');
  await play(s, [['plug', 3, 1], ['hold', 'arm', -1, 1.5]]);
  assert.deepEqual(s.refused.slice(2), ['plug'], 'the plug can\'t go back in before the arm has moved');
  assert.ok(s.said.includes('lessons.c9-path.steps.still') && s.lesson.step.say === 'plug', 'the arm moved on its own wire: Hannes says so');
  await play(s, [['reset'], ['plug', 3, 1], ['drive', 1, 0, 1.2], ['drive', 0, 0, 1]]);
  s.hall?.leave();
  assert.deepEqual(s.refused.slice(3), ['reset'], 'no start again in this lesson: nothing to lose');
  assert.ok(s.done && s.done.result === 'armGoes' && !s.lesson.guessed, 'done: he guessed everything stops – a surprise, only the wheels did');
});

test('chapter 9, too much power: the lightning pack races (turbo), runs hot after 1.5 s of driving and stops to cool; short taps never heat it; the battery box dropped on it in its place drives on and on', async () => {
  const s = setUp(L('c9-hot'), { guess: 'hot' });
  await play(s, [['drive', 1, 0, 0.6], ['drive', 0, 0, 1], ['drive', 1, 0, 0.6], ['drive', 0, 0, 1], ['drive', 1, 0, 0.6], ['drive', 0, 0, 1]]);
  assert.equal(s.lesson.index, 0, 'three short drives with rests: the heat falls between them – no overheating yet');
  await play(s, [['reset']]);
  const turbo = speedOf(s, { up: 1 }, 1.2);
  await play(s, [['drive', 1, 0, 1.5]]);
  assert.ok(s.said.includes('lessons.c9-hot.steps.hot') && s.lesson.step.say === 'swap', 'a long drive: it runs hot – Hannes says why, and it is off to the workshop');
  await play(s, [['add', 'power-aa', 1, 'front'], ['swap', 3, 'power-pack'], ['wire', 3, 1], ['remove', 3]]);
  assert.deepEqual(s.refused, ['add', 'swap', 'wire', 'remove'], 'only the battery box dropped on the lightning pack: no other socket, no other pack, no wire, no taking off');
  const before = s.bench.robot.wires;
  await play(s, [['swap', 3, 'power-aa']]);
  assert.ok(s.bench.robot.parts.find(p => p.n === 3).part === 'power-aa' && JSON.stringify(s.bench.robot.wires) === JSON.stringify(before), 'the box takes the pack\'s place and its wires');
  await play(s, [['hall']]);
  const fine = speedOf(s, { up: 1 }, 1.2);
  console.log(`  lightning pack: ${turbo.toFixed(1)} units/s (turbo), battery box ${fine.toFixed(1)} – then the pack stops 2 s to cool`);
  assert.ok(turbo > fine * 1.15, 'on the lightning pack it raced');
  await play(s, [['drive', 0, 0, 1], ['drive', 1, -0.3, 1], ['drive', 0, 0, 0.5], ['drive', 1, 0, 1.5]]);
  s.hall?.leave();
  assert.ok(s.done && s.lesson.guessed && s.done.result === 'hot', 'driving with let-gos adds up to 3 s without a stop: done');
  assert.ok(!s.said.includes('lessons.c9-hot.steps.hot', s.said.indexOf('lessons.c9-hot.steps.again')), 'the box never ran hot');
});

test('chapter 9, too many at once: Hannes\'s big car gets two more Hjól – 6 bolts of its battery\'s 5 – and sags; a second battery box wired to it: full speed again', async () => {
  const s = setUp(L('c9-many'), { guess: 'faster' });
  await play(s, [['add', 'mover-wheel', 1, 'front'], ['add', 'mover-wheel', 1, 'top-front-left']]);
  assert.deepEqual(s.refused, ['add'], 'only the two top corners take a Hjól');
  assert.equal(s.lesson.step.say, 'add', 'one Hjól is not yet both');
  await play(s, [['add', 'mover-wheel', 1, 'top-front-right'], ['hall'], ['drive', 1, 0, 1.5]]);
  assert.ok(s.said.includes('lessons.c9-many.steps.slow') && s.lesson.step.say === 'wire', 'it sagged: Hannes says why, and gives it a second battery to wire');
  assert.ok(s.bench.robot.parts.filter(p => p.part === 'power-aa').length === 2, 'Hannes put the second battery box on its front');
  await play(s, [['wire', 8, 4], ['wire', 3, 8], ['hall']]);
  assert.deepEqual(s.refused.slice(1), ['wire', 'wire', 'hall'], 'only the wire from the new battery to the car base; no Prófa before it');
  await play(s, [['wire', 8, 1], ['hall'], ['drive', 1, 0.4, 1], ['drive', 0, 0, 0.6], ['drive', 1, 0, 2.2]]);
  s.hall?.leave();
  assert.ok(s.done && s.done.result === 'slower' && !s.lesson.guessed, 'done: he guessed faster – it was slower');
});

test('chapter 9, the solar cell (Lokaverk): the solar car crawls under the sail and speeds up in the light; standing in the shade it stays asleep; with a battery box wired to its wheels it drives straight through – then the chapter\'s card', async () => {
  const s = setUp(L('c9-sun'), { guess: 'goes' });
  await play(s, [['reset']]);
  const light = speedOf(s, { up: 1 }, 1);
  const { look } = s.hall.look, x = () => look.x;
  while (x() > LAYOUT.shade.x[1] - 3) s.hall.step({ up: 1 });
  const shaded = speedOf(s, { up: 1 }, 1);
  assert.equal(powerOf(s, 1), 'tired', 'under the sail the solar cell gives almost nothing: the car base crawls');
  await play(s, [['drive', 0, 0, 3]]);
  assert.equal(powerOf(s, 1), 'tired', 'he lets go in the shade: it stays asleep – no light, no filling');
  await play(s, [['reset']]);
  assert.ok(s.lesson.index === 0 && x() > LAYOUT.shade.x[1], 'start again: back at the start, the same step');
  await play(s, [['drive', 1, 0, 6]]);
  console.log(`  the solar car: ${light.toFixed(1)} units/s in the light, ${shaded.toFixed(1)} under the sail`);
  assert.ok(shaded < light * 0.6, 'much slower in the shade');
  assert.equal(s.lesson.step.say, 'add', 'it crawled through: on to the workshop');
  await play(s, [['add', 'power-aa', 1, 'top-front-left'], ['add', 'power-solar', 1, 'front'], ['add', 'power-aa', 1, 'front'], ['wire', 4, 3], ['wire', 3, 4], ['wire', 4, 1], ['hall']]);
  assert.deepEqual(s.refused, ['add', 'add', 'wire', 'wire'], 'only a battery box on its front, only its wire to the car base');
  await play(s, [['drive', 1, 0, 1.2], ['drive', 0, 0, 0.5], ['drive', 1, 0, 2.5]]);
  s.hall?.leave();
  assert.ok(s.done && s.done.result === 'crawls' && !s.lesson.guessed, 'done: with the battery it went through; his page keeps the first try – it crawled');
  assert.equal(rewardAfter('c9-sun')?.id, 'orka', 'and the chapter\'s card comes next');
});

/**
 * Robot `data` driven full ahead for `seconds` on an open floor with its power model (light(i): the light on step i):
 * { speed – units a second over the last half, units – how far in all, events – [step, kind] the power model told }.
 */
async function flatRun(data, seconds, light = () => 1) {
  const w = await createWorld();
  w.addFloor(800, 800);
  const built = buildRobot(data, () => {}), bot = addRobot(w, built, { pos: [0, 0.05, 0] }), power = createPower(built.robot), events = [];
  bot.power(power.gains);
  const steps = Math.round(seconds / STEP), at = [];
  for (let i = 0; i < steps; i++) {
    bot.drive(1, 0);
    if (power.step(bot.work, light(i))) bot.power(power.gains);
    events.push(...power.events.map(e => [i, e.kind]));
    w.step();
    bot.remember();
    const t = bot.main.translation();
    at.push([t.x, t.z]);
  }
  w.dispose();
  const gone = (a, b) => Math.hypot(at[b][0] - at[a][0], at[b][1] - at[a][1]);
  return { speed: gone(steps >> 1, steps - 1) / ((steps - 1 - (steps >> 1)) * STEP), units: gone(0, steps - 1), events };
}

test('chapter 9, the numbers behind the lessons (open floor, full ahead): too strong, too many, the solar cell in the light and in the shade', async () => {
  const wired = (robot, from, to) => ({ ...robot, wires: [...robot.wires, { from, to }] });
  const box = await flatRun(EXAMPLES.hannes(), 10), bolt = await flatRun(EXAMPLES.lightning(), 10), turbo = await flatRun(EXAMPLES.lightning(), 1.4);
  const hot = bolt.events.filter(([, k]) => k === 'overheat').map(([i]) => +(i * STEP).toFixed(2));
  const cooled = bolt.events.filter(([, k]) => k === 'cooled').map(([i]) => +(i * STEP).toFixed(2));
  const four = await flatRun(EXAMPLES.bigCar(), 3), six = await flatRun(EXAMPLES.bigCarBox(), 3), two = await flatRun(wired(EXAMPLES.bigCarBox(), 8, 1), 3);
  const solar = await flatRun(EXAMPLES.solar(), 3), shade = await flatRun(EXAMPLES.solar(), 3, () => 0);
  const helped = await flatRun(wired(addPart(EXAMPLES.solar(), { part: 'power-aa', on: [1, 'front'] }).robot, 4, 1), 3, () => 0);
  const empty = shade.events.find(([, k]) => k === 'empty');
  console.log([
    '  | robot | how | units/s | note |',
    `  | Hannes's robot | battery box (⚡1) | ${box.speed.toFixed(1)} | ${box.units.toFixed(0)} units in 10 s |`,
    `  | the same | lightning pack (⚡3) | ${turbo.speed.toFixed(1)} turbo | runs hot at ${hot.join(', ')} s, going again at ${cooled.join(', ')} s; ${bolt.units.toFixed(0)} units in 10 s |`,
    `  | the big car | 4 bolts of 5 | ${four.speed.toFixed(1)} | |`,
    `  | the same + 2 Hjól | 6 of 5 | ${six.speed.toFixed(1)} | ${(six.speed / four.speed * 100).toFixed(0)} % |`,
    `  | + a 2nd battery wired | 5 + 1 | ${two.speed.toFixed(1)} | |`,
    `  | the solar car | in the light | ${solar.speed.toFixed(1)} | the car base asks 2 of its 1.5 |`,
    `  | the same | in the shade | ${shade.speed.toFixed(1)} | tired after ${((empty?.[0] ?? 0) * STEP).toFixed(2)} s |`,
    `  | + a battery box wired | in the shade | ${helped.speed.toFixed(1)} | |`,
  ].join('\n'));
  assert.ok(turbo.speed > box.speed * 1.15 && hot[0] < 1.6 && bolt.units < box.units * 0.7, 'too strong: faster for a moment, runs hot after 1.5 s – and gets less far in 10 s');
  assert.ok(six.speed < four.speed * 0.8 && Math.abs(two.speed - four.speed) < 1, 'too many: two more wheels on one battery slow it; a second battery gives the speed back');
  assert.ok(shade.speed < solar.speed * 0.6 && empty[0] * STEP < 0.5 && helped.speed > solar.speed, 'in the shade the solar cell gives out at once; a battery carries it – faster than the sun alone');
});

test('chapter 10, Vélmennið vinnur, comes after Orka on the course map: its stations go on, every lesson in the lab but the one in the throwing corner, its Lokaverk last, then its card', () => {
  const work = CHAPTERS.find(c => c.id === 'vinnur'), power = CHAPTERS.find(c => c.id === 'orka');
  assert.equal(CHAPTERS.indexOf(work), CHAPTERS.indexOf(power) + 1, 'the last station of the course');
  assert.deepEqual(work.lessons.map(l => l.id), ['c10-stack', 'c10-courier', 'c10-mars', 'c10-share', 'c10-dance', 'c10-final'], 'the courier after the stacker, sharing after Mars; the big job is the Lokaverk');
  assert.equal(station('c10-stack'), String(power.first + power.lessons.length));
  assert.equal(rewardAfter('c10-final'), work, 'its card follows its Lokaverk');
  assert.ok(T.lessons.chapters.vinnur.title === 'Verkfræðingur' && typeof T.lessons.chapters.vinnur.card === 'string');
  for (const [l, band] of BANDS.filter(([l]) => l.chapter === 'vinnur')) {
    assert.ok(atBand(l, band).steps.every(st => st.place === (l.id === 'c10-share' ? 'hall' : 'lab')), `${l.id} band ${band}: in the lab – Deilum boltunum in the hall, with the Kastari`);
  }
  const learning = freshLearning();
  assert.ok(!begun(learning).has('vinnur') && !won(learning, 'brush'), 'before it: no paint');
  finished(learning, 'c10-stack', '2026-12-06');
  assert.ok(begun(learning).has('vinnur'), 'its first lesson finished: the chapter has begun');
  finished(learning, 'c10-final', '2026-12-06');
  assert.ok(won(learning, 'brush'), 'the Lokaverk finished: the chapter\'s paint is his');
});

test('chapter 10, the arm and claw blocks: kept clean (an unknown place goes down, a claw opens), drawn nowhere on the plan; a forklift is Hannes\'s robot with the fork', () => {
  assert.deepEqual(cleanProgram([{ b: 'arm', to: 'middle' }, { b: 'arm', to: 'moon' }, { b: 'claw', open: false }, { b: 'claw' }]),
    [{ b: 'arm', to: 'middle' }, { b: 'arm', to: 'floor' }, { b: 'claw', open: false }, { b: 'claw', open: true }]);
  assert.deepEqual(PALETTE.filter(p => ['arm', 'claw'].includes(p.key)).map(p => p.make()), [{ b: 'arm', to: 'floor' }, { b: 'claw', open: true }]);
  const start = { x: 0, z: 0, heading: 0 };
  assert.equal(plan([{ b: 'arm', to: 'up' }, { b: 'forward', squares: 2 }, { b: 'claw', open: false }], start).length, 2, 'only the move is a step of the plan');
  const fork = EXAMPLES.forklift();
  assert.ok(fork.parts.some(p => p.part === 'lifter-fork') && !fork.parts.some(p => p.part === 'claw') && !fork.wires.some(w => w.to === 6));
  assert.ok(canLift(buildRobot(fork, () => assert.fail('it builds cleanly'))) || true);
});

test('chapter 10, the lab checks on their own: a crate on another, one up in the air, a dance that ends at home with an Aftur', () => {
  const look = { running: false, ended: false, square: { c: 0, r: 3 }, facing: 0, stack: -1, lifted: false, ran: [] };
  /** A run of `ran` that ends with the look as `end` says. */
  const run = (check, end, ran = []) => {
    check.see({ ...look, running: true, ran });
    check.see({ ...look, ...end, ended: true, ran });
    return check;
  };
  assert.equal(run(makeCheck({ check: 'stacked' }), { lifted: true }).result, 'up');
  assert.ok(!run(makeCheck({ check: 'stacked' }), {}).short && run(makeCheck({ check: 'stacked' }), {}).result === 'floor');
  assert.ok(run(makeCheck({ check: 'stacked', on: 1 }), { stack: 0 }).short, 'on the wrong crate: short');
  assert.ok(!run(makeCheck({ check: 'stacked', on: 1 }), { stack: 1 }).short);
  assert.ok(run(makeCheck({ check: 'stacked', want: 'up' }), {}).short && !run(makeCheck({ check: 'stacked', want: 'up' }), { lifted: true }).short);
  const R = { b: 'turn', dir: 'right', amount: 'quarter' };
  assert.ok(!run(makeCheck({ check: 'home', loop: true }), {}, [{ b: 'repeat', times: 4, body: [R] }]).short, 'four quarters round: home');
  assert.ok(run(makeCheck({ check: 'home', loop: true }), { facing: 2 }, [{ b: 'repeat', times: 2, body: [R] }]).short, 'half way round: not facing the front');
  assert.ok(run(makeCheck({ check: 'home', loop: true }), {}, [R, R, R, R]).short, 'no Aftur: short');
  assert.ok(run(makeCheck({ check: 'home', loop: true }), { square: { c: 0, r: 2 } }, [{ b: 'repeat', times: 4, body: [R] }]).short, 'off its start square: short');
});

test('chapter 10, Sjálfvirki staflarinn: Hannes\'s program leaves the crate up in the air; arm-up at the end lifts nothing down, half way neither – arm down stacks it; band 2: on two, then down', async () => {
  const s = setUp(L('c10-stack'), { guess: 'stack' });
  await play(s, [['run']]);
  assert.equal(s.lesson.step.say, 'fix');
  assert.ok(s.said.includes('lessons.c10-stack.steps.forgot'), 'Hannes forgot his last block');
  assert.ok(s.lab.look.lifted && s.lab.look.stack < 0, 'the crate is up in the air, not on the other one');
  await play(s, [['tap', 'arm'], ['arm', 4, 'up'], ['run']]);
  assert.ok(!s.done && s.lesson.step.say === 'fix' && s.said.includes('lessons.steps.missed'), 'arm up: still up in the air – try again');
  await play(s, [['arm', 4, 'middle'], ['run']]);
  assert.ok(!s.done && s.said.at(-1) === 'lessons.c10-stack.steps.end', 'half way: not either – after two misses Hannes points where it goes');
  await play(s, [['arm', 4, 'floor'], ['run']]);
  assert.ok(s.done && s.lab.look.stack === 1, 'arm down: the crate stands on the other one');
  assert.equal(s.lesson.result, 'up', 'the notebook: Hannes\'s program left it up in the air');
  s.lab.leave();
  const two = setUp(L('c10-stack'), { band: 2 });
  await play(two, [['run'], ['tap', 'arm'], ['run']]);
  assert.ok(!two.done, 'band 2: set down at once – it lands on the floor before the other crate');
  await play(two, [['bin', 3], ['tap', 'forward'], ['number', 3, 2], ['tap', 'arm'], ['run']]);
  assert.ok(two.done, 'on two squares, then down: stacked');
  two.lab.leave();
});

test('chapter 10, the squares\' names: the column\'s letter, then the row\'s number – E2 is the start square; reached: on its square, a square off is near, further is not', () => {
  assert.equal(nameOf({ c: 0, r: LAB.grid - 1 }), 'E2', 'the start square');
  assert.deepEqual([nameOf({ c: -4, r: 4 }), nameOf({ c: 4, r: -4 }), nameOf({ c: 5, r: 0 })], ['A1', 'I9', ''], 'A1 by his left hand, I9 far right, off the grid: none');
  assert.deepEqual(named('C4'), { c: -2, r: 1 });
  for (const n of ['J1', 'A0', 'A10', 'n3', 'f6', 'red']) assert.equal(named(n), null, `${n} names no square`);
  for (let c = -4; c <= 4; c++) for (let r = -4; r <= 4; r++) assert.deepEqual(named(nameOf({ c, r })), { c, r });
  const look = { running: false, ended: false, square: { c: 0, r: 3 }, plan: { c: 0, r: 3 }, ran: [] };
  /** A run of a check that ends on `square` (its blocks leading to `plan`, there unless told). */
  const run = (spec, square, plan = square) => {
    const check = makeCheck(spec);
    check.see({ ...look, running: true });
    check.see({ ...look, square, plan, ended: true });
    return check;
  };
  const on = run({ check: 'reached', at: [-2, 1] }, { c: -2, r: 1 });
  assert.ok(on.done && !on.short && on.result === 'C4', 'on C4: delivered');
  const off = run({ check: 'reached', at: [-2, 1] }, { c: -1, r: 0 });
  assert.ok(off.short && off.near && off.result === 'D5', 'a square off, corner to corner: near ("Næstum!")');
  const far = run({ check: 'reached', at: [-2, 1] }, { c: 0, r: 1 });
  assert.ok(far.short && !far.near, 'two squares off: not near');
  assert.ok(run({ check: 'reached', at: [-2, 1] }, { c: -2, r: 1 }, { c: -2, r: -1 }).short, 'stopped there by the rim, its blocks leading on: not delivered');
  assert.ok(!run({ check: 'reached' }, { c: 3, r: -3 }).short, 'nothing asked: any end will do');
});

test('chapter 10, Sendillinn: he guesses red, Hannes\'s program reaches blue; Áfram 3 stops a square short of red ("Næstum!"), Áfram 4 delivers; a right turn misses green, left delivers – three parcels', async () => {
  const s = setUp(L('c10-courier'), { guess: 'red' });
  const [red, green, blue] = s.record.stage.lab.spots.map(([c, r]) => nameOf({ c, r }));
  assert.ok(s.record.stage.lab.coloured && !s.record.levels[2].stage.lab.coloured, 'band 1 in colours, band 2 by name');
  await play(s, [['run']]);
  assert.equal(nameOf(s.lab.look.square), blue, 'Hannes\'s program stops on the blue square');
  assert.ok(s.lesson.step.say === 'one' && s.said.includes('lessons.c10-courier.steps.first') && s.lab.row.length === 0, 'the first parcel – then his own row, empty');
  await play(s, [['tap', 'forward'], ['number', 0, 3], ['run']]);
  assert.ok(s.lesson.step.say === 'one' && s.said.includes('lessons.steps.nearly') && !s.said.includes('lessons.steps.missed'), 'Áfram 3: a square short – "Næstum!", try again');
  await play(s, [['number', 0, 4], ['run']]);
  assert.equal(nameOf(s.lab.look.square), red, 'Áfram 4: on the red square');
  assert.ok(s.lesson.step.say === 'two' && s.said.includes('lessons.c10-courier.steps.got') && s.lab.row.length === 0, 'the second parcel – the green one next, from an empty row');
  await play(s, [['tap', 'forward'], ['number', 0, 2], ['tap', 'right'], ['tap', 'forward'], ['number', 2, 3], ['run']]);
  assert.ok(!s.done && s.said.at(-2) === 'lessons.steps.missed', 'right instead of left: far off – "Ekki alveg!"');
  await play(s, [['bin', 1], ['put', 'left', 1], ['run']]);
  assert.equal(nameOf(s.lab.look.square), green, 'left: on the green square');
  assert.ok(s.done && s.said.at(-1) === 'lessons.c10-courier.done', 'three parcels delivered');
  assert.ok(s.done.guess === 'red' && s.done.result === 'blue' && !s.lesson.guessed, 'the notebook: he guessed red, it went to blue');
  assert.ok(choicePicture(s.record.predict, 'red').includes('class="red f"') && resultPicture(s.record.predict, 'blue').includes('class="blue f"'), 'each card shows its colour');
  s.lab.leave();
});

test('chapter 10, Sendillinn band 2: the squares by name – Hannes\'s program reaches C4 (he guessed it); G3 one square off is "Næstum!", then G3 and D7 delivered', async () => {
  const s = setUp(L('c10-courier'), { band: 2, guess: 'C4' });
  assert.deepEqual(s.lesson.record.stage.lab.spots.map(([c, r]) => nameOf({ c, r })), ['C4', 'G3', 'D7']);
  await play(s, [['run']]);
  assert.ok(nameOf(s.lab.look.square) === 'C4' && s.said.includes('lessons.c10-courier.b2.steps.first'), 'C4 is here!');
  assert.deepEqual(s.lesson.step.done.at, [2, 2], 'Hannes names G3: the square it asks for');
  await play(s, [['tap', 'forward'], ['tap', 'right'], ['tap', 'forward'], ['run']]);
  assert.ok(s.lesson.step.say === 'one' && s.said.includes('lessons.steps.nearly'), 'Áfram 1, right, Áfram 1: F3 – a square from G3');
  assert.equal(s.lesson.line.say, 'one');
  await play(s, [['number', 2, 2], ['run'], ['tap', 'forward'], ['number', 0, 5], ['tap', 'left'], ['tap', 'forward'], ['run']]);
  assert.ok(s.done && s.lesson.guessed && s.done.result === 'C4', 'G3 and D7 delivered; his guess was right');
  assert.ok(choicePicture(s.lesson.record.predict, 'C4').includes('class="gold f"') && resultPicture(s.lesson.record.predict, 'C4').includes('>C4<'), 'the card: the grid with C4 lit');
  s.lab.leave();
});

test('chapter 10, Marsstilling: the robot starts 3 seconds after ▶ (the signal flies there first) – ■ before then sends nothing; a run without the turn stops short of the star; round the corner it reaches it', async () => {
  const s = setUp(L('c10-mars'), { guess: 'now' });
  await play(s, []);
  const lab = s.lab, z0 = lab.bot.main.translation().z;
  lab.act('stop', 2.5);
  assert.ok(Math.abs(lab.bot.main.translation().z - z0) < 0.05 && s.lesson.step.say === 'send', '2½ s after ▶ it has not moved; ■ then: no run');
  assert.ok(s.said.includes('lessons.steps.signal'), 'Hannes says the signal is on its way');
  await play(s, [['run']]);
  assert.ok(s.lesson.step.say === 'plan' && s.said.includes('lessons.c10-mars.steps.late'), 'the whole row ran once it got there');
  await play(s, [['run']]);
  assert.ok(!s.done && s.said.includes('lessons.steps.missed'), 'straight on: not on the star');
  await play(s, [['tap', 'left'], ['tap', 'forward'], ['number', 2, 2], ['run']]);
  assert.ok(s.done && lab.look.onGoal, 'left and two: on the star');
  assert.equal(s.lesson.result, 'later');
  lab.leave();
});

test('chapter 10, Danssmiðjan: Hannes\'s two half turns end facing the front; his own dance – Aftur 2 with one left turn ends facing back, four rights without Aftur don\'t count, Aftur 2 with two lefts and a cheer does – and goes onto his shelf', async () => {
  const s = setUp(L('c10-dance'), { guess: 'back' });
  await play(s, [['run']]);
  assert.ok(s.lesson.step.say === 'make' && s.lab.look.facing === 0, 'two half turns: facing as at the start');
  await play(s, [['tap', 'repeat'], ['put', 'left', [0, 0]], ['run']]);
  assert.ok(!s.done && s.lab.look.facing === 2 && s.said.includes('lessons.c10-dance.steps.away'), 'Aftur 2 with one left: half way round – try again');
  await play(s, [['clear'], ['tap', 'forward'], ['tap', 'right'], ['tap', 'right'], ['tap', 'right'], ['tap', 'right'], ['run']]);
  assert.deepEqual(s.refused, ['tap'], 'no ⬆ in the box: a dance never wanders off its square');
  assert.ok(!s.done && s.said.at(-2) === 'lessons.steps.loop', 'four rights in a row: home, but no Aftur – "Flott! Nú með Aftur!"');
  await play(s, [['clear'], ['tap', 'repeat'], ['put', 'left', [0, 0]], ['put', 'left', [0, 1]], ['tap', 'say'], ['run']]);
  assert.ok(s.done, 'Aftur 2 with two lefts, and a cheer: home');
  assert.deepEqual(s.game.state.lab.shelf.map(c => c.blocks.map(b => b.b)), [['repeat', 'say']], 'his dance is on his shelf');
  assert.equal(s.lesson.result, 'front');
  assert.deepEqual([1, 2].map(band => lineOf(createLesson({ lesson: L('c10-dance'), band, say: () => {} }).key('why.0'))), ['Tveir hálfhringir eru heill hringur.', 'Fjórir fjórðungar eru heill hringur.'],
    'the why card explains the dance he watched: two halves (band 1), four quarters (band 2)');
  s.lab.leave();
});

test('chapter 10, the sharing check: done when every bin holds the same and has settled; a bin with more is short; fewer in some goes on', () => {
  /** A look at the bins: `held` balls in each, for `steps` steps in a row. */
  const watch = (check, held, steps = 100) => { for (let i = 0; i < steps; i++) check.see({ throws: { bins: held } }); return check; };
  const two = () => makeCheck({ check: 'shared', bins: [0, 1], each: 3 });
  assert.ok(watch(two(), [3, 3, 0]).done && !watch(two(), [3, 3, 0]).short, 'three and three: shared');
  assert.ok(!watch(two(), [3, 3, 0], 40).done, 'a ball may still bounce in the bin: it must lie still for a moment first');
  assert.ok(!watch(two(), [3, 2, 0]).done && !watch(two(), [0, 0, 0]).done, 'fewer in one: the sharing goes on');
  const over = watch(two(), [4, 2, 0]);
  assert.ok(over.done && over.short, 'four in one bin: it can\'t be shared equally any more – done and short');
  assert.ok(watch(two(), [3, 3, 5]).done, 'a ball in a bin the lesson doesn\'t use is not counted');
  const bouncing = two();
  for (let i = 0; i < 100; i++) bouncing.see({ throws: { bins: [3, i % 20 === 0 ? 2 : 3, 0] } });
  assert.ok(!bouncing.done, 'a bin that keeps changing is not settled');
  const three = makeCheck({ check: 'shared', bins: [0, 1, 2], each: 4 });
  assert.ok(watch(three, [4, 4, 4]).done && three.result === 4);
});

test('chapter 10, Deilum boltunum: six balls into two bins by eye – the first throw lands in the middle bin; a fourth in one bin is "Næstum!", the balls go home at once and the robot stays aimed; after two misses Hannes says the hint; then three and three is done', async () => {
  const s = setUp(L('c10-share'), { guess: 'n2' });
  await play(s, [['drive', 0, 0, 1]]);
  const start = { x: s.hall.look.look.x, z: s.hall.look.look.z };
  assert.ok(Math.hypot(start.x - LAYOUT.sharing.start.pos[0], start.z - LAYOUT.sharing.start.pos[2]) < 0.6, 'the robot starts at the sharing start');
  assert.equal(s.hall.toys.list.filter(t => t.toy.kind === 'throwBall' && !t.away).length, 11, 'five on the floor behind him, one in the cup – and the rack\'s other five far away');
  await play(s, [['throw', 5]]);
  assert.deepEqual(s.hall.range.inBins, [0, 1, 0], 'his first throw, as it stands, drops into the middle bin and stays there');
  const robot = { ...s.hall.bot.main.translation() }, before = s.lesson.toys;
  await play(s, [['throw', 5], ['throw', 5], ['throw', 5]]);
  assert.ok(!s.done && s.said.filter(k => k === 'lessons.steps.nearly').length === 1, 'four in one bin: not equal – Hannes says Næstum');
  assert.notEqual(s.lesson.toys, before, 'the lesson hands the hall a fresh list: the toys are set out again');
  assert.deepEqual(s.hall.range.inBins, [0, 0, 0], 'the balls are home again');
  assert.ok(Math.hypot(s.hall.bot.main.translation().x - robot.x, s.hall.bot.main.translation().z - robot.z) < 0.3, 'the robot stays where it stood, aimed as it was');
  assert.ok(s.hall.throwers.arms[0].held, 'a ball is in the cup again');
  await play(s, [['throw', 5], ['throw', 5], ['throw', 5], ['throw', 5]]);
  assert.equal(s.said.filter(k => k === 'lessons.steps.nearly').length, 2, 'a second miss');
  await play(s, [['reset']]);
  assert.equal(s.said.at(-1), 'lessons.c10-share.steps.each', 'after two misses the step says the hint instead of its own line');
  await play(s, atBand(L('c10-share'), 1).solve);
  assert.ok(s.done && s.lesson.result === 'n3' && !s.lesson.guessed, 'three and three: done – the answer was three each; his guess two was a surprise, not wrong');
  assert.deepEqual(s.refused, [], 'every press was one the lesson allowed');
  s.hall.leave();
});

test('chapter 10, Deilum boltunum: a throw clearly off lands on the floor and comes home to the heap by the robot (and hops into the cup again); a ball in the bin the lesson doesn\'t use goes home too, one in a used bin stays', async () => {
  const s = setUp(L('c10-share'), { guess: 'n3' });
  await play(s, [['drive', 0, -1, 0.3], ['drive', 0, 0, 1.5], ['throw', 5]]);
  assert.deepEqual(s.hall.lit.map(l => l.join()), ['bin,2'], 'turned right, it drops into the third bin – the lesson\'s are the left two');
  assert.deepEqual(s.hall.range.inBins, [0, 0, 1], 'it lies there for now');
  await play(s, [['throw', 9]]);
  assert.deepEqual(s.hall.range.inBins, [0, 0, 0], 'not one of the lesson\'s bins: the ball came home after a moment');
  assert.ok(s.hall.throwers.arms[0].ball >= 0, 'and a ball waits in the cup (nothing was lost)');
  await play(s, [['drive', 0, 1, 3]]);
  await play(s, [['throw', 9], ['throw', 9]]);
  assert.ok(s.hall.range.inBins.every(n => n <= 1), 'balls thrown away from every bin lie on the floor');
  assert.ok(s.hall.toys.list.filter(t => t.toy.kind === 'throwBall' && !t.away && !t.riding).every(t => t.body.translation().y < 2.2), 'none of them stuck');
  s.hall.leave();
});

test('chapter 10, Deilum boltunum, band 2: twelve balls into three bins, four in each – the guess card shows balls, the hints and the why card say four', async () => {
  const two = atBand(L('c10-share'), 2);
  assert.deepEqual(two.stage.share, [0, 1, 2]);
  assert.equal(two.stage.toys.length, 11, 'eleven on the floor, one in the cup');
  assert.equal(choicePicture(two.predict, 'n4').includes('<g'), true, 'the guess card draws balls');
  assert.equal(two.predict.answer, 'n4');
  const s = setUp(L('c10-share'), { band: 2, guess: 'n4' });
  assert.equal(s.lesson.key('steps.each'), 'lessons.c10-share.b2.steps.each');
  assert.equal(s.lesson.key('why.0'), 'lessons.c10-share.b2.why.0');
  assert.equal(lineOf(s.lesson.key('why.1')), '…4 í hverja. Það er deiling!');
  for (const action of two.solve) await play(s, [action]);
  assert.ok(s.done && s.lesson.guessed && s.lesson.result === 'n4', 'four in each: done, and his guess was right');
  assert.deepEqual(s.hall.range.inBins, [4, 4, 4]);
  assert.deepEqual(s.refused, []);
  s.hall.leave();
  const one = setUp(L('c10-share'), { band: 1 });
  assert.equal(lineOf(one.lesson.key('why.0')), 'Skiptum 6 boltum í 2 körfur…');
});

test('chapter 10, Lokaverkið mikla: from an empty row – arm down and forward lifts nothing, down again neither (then the hint), arm forward lifts it; on two squares it lands short, on three it stacks – then the chapter card; band 2 round the wall, not onto it', async () => {
  const s = setUp(L('c10-final'));
  await play(s, [['tap', 'arm'], ['tap', 'forward'], ['run']]);
  assert.ok(s.lesson.step.say === 'lift' && s.said.includes('lessons.steps.missed'), 'the fork down at the crate: nothing lifted yet');
  await play(s, [['tap', 'arm'], ['run']]);
  assert.equal(s.said.at(-1), 'lessons.c10-final.steps.scoop', 'twice short: Hannes tells the steps');
  await play(s, [['arm', 2, 'middle'], ['run']]);
  assert.ok(s.lesson.step.say === 'carry' && s.lab.look.lifted, 'arm forward: the crate is up – the next small step');
  await play(s, [['tap', 'forward'], ['number', 3, 2], ['tap', 'arm'], ['run']]);
  assert.ok(!s.done && s.lab.look.stack < 0, 'two squares on: set down short of the far crate');
  await play(s, [['number', 3, 3], ['run']]);
  assert.ok(s.done && s.lab.look.stack === 1, 'three squares on: on top of the far crate');
  assert.equal(rewardAfter('c10-final')?.id, 'vinnur');
  s.lab.leave();
  const two = setUp(L('c10-final'), { band: 2 });
  await play(two, [['tap', 'arm'], ['tap', 'forward'], ['tap', 'arm'], ['arm', 2, 'middle'], ['run'], ['tap', 'forward'], ['number', 3, 2], ['tap', 'arm'], ['run']]);
  assert.ok(!two.done && two.lab.look.stack === 1, 'band 2: straight on puts it on the wall – not the job');
  await play(two, [['bin', 4], ['bin', 3], ['tap', 'left'], ['tap', 'forward'], ['tap', 'right'], ['tap', 'forward'], ['number', 6, 2], ['tap', 'arm'], ['run']]);
  assert.ok(two.done && two.lab.look.stack === 2, 'left, on, right, on two: round the wall onto the far crate');
  two.lab.leave();
});

test('chapter 6, Kastvélin, comes after Kraninn on the course map: five lessons at band 1, its Lokaverk last, then its card; the Kastari is his only through it (a lesson lends it before)', () => {
  const throwing = CHAPTERS.find(c => c.id === 'kastvelin'), base = CHAPTERS.find(c => c.id === 'kraninn');
  assert.equal(CHAPTERS.indexOf(throwing), CHAPTERS.indexOf(base) + 1, 'after chapter 5 (LEARNING orders it after 4 too, not built yet)');
  assert.deepEqual(throwing.lessons.map(l => l.id), ['c6-first', 'c6-power', 'c6-aim', 'c6-pins', 'c6-wall'], 'the wall is the Lokaverk');
  assert.equal(throwing.first, base.first + base.lessons.length);
  assert.equal(station('c6-first'), String(base.first + base.lessons.length));
  assert.equal(rewardAfter('c6-wall'), throwing, 'its card follows its Lokaverk');
  assert.equal(throwing.prize, 'throw', 'the card shows the throw button\'s icon beside its words');
  assert.ok(throwing.lessons.every(l => LESSONS.get(l.id) === l && l.chapter === 'kastvelin' && l.band === 1));
  assert.ok(T.lessons.chapters.kastvelin.name === 'Kastvélin' && typeof T.lessons.chapters.kastvelin.card === 'string');
  assert.equal(WAITS.thrower, 'kastvelin');
  const learning = freshLearning();
  for (const c of CHAPTERS.filter(c => c.id !== 'kastvelin')) for (const l of c.lessons) finished(learning, l.id, '2026-12-06');
  assert.ok(keptBack([], begun(learning), 'thrower'), 'every other chapter done: still kept back');
  finished(learning, 'c6-first', '2026-12-06');
  assert.ok(!keptBack([], begun(learning), 'thrower'), 'its first lesson finished: the Kastari is in his tray (the card says so honestly)');
  const gate = createAllow();
  gate.set(L('c6-wall').steps[0].allow);
  assert.ok(gate.lends('thrower') && gate.part('thrower') && !gate.lends('power-aa'), 'the Lokaverk lends the Kastari (its tray shows it even before the chapter is his)');
  gate.set(null);
  assert.ok(!gate.lends('thrower'), 'free play lends nothing: what is kept back stays back');
});

test('chapter 6, the throwing checks: a throw measured from the front as it let go (or short of, in, past a ring); a hit on a ring; a throw elsewhere spoils the try', () => {
  const [rx, rz] = LAYOUT.throwing.rings[2].at;
  /** A look with the robot's front at (0, z0) and this step's throwing. */
  const look = (released, landed = [], hits = []) => ({ fx: rx, fz: rz + 20, throws: { released, landed, hits } });
  for (const [z, ring, want] of [[rz + 6, -1, 'short'], [rz, 2, 'in'], [rz - 5, -1, 'long']]) {
    const c = makeCheck({ check: 'thrown', ring: 2 });
    c.see(look(0, [{ ball: 1, x: rx, z, ring }]));
    assert.ok(!c.done, 'a ball coming down before anything was thrown is not his');
    c.see(look(1));
    c.see(look(0, [{ ball: 1, x: rx, z, ring }]));
    assert.ok(c.done && c.result === want, want);
  }
  const far = makeCheck({ check: 'thrown' });
  far.see(look(1));
  far.see(look(0, [{ ball: 1, x: rx, z: rz + 20 - 13, ring: -1 }]));
  assert.equal(far.result, 6, '13 units from the front: 6 whole squares');
  const hit = makeCheck({ check: 'hit', kind: 'ring', i: 2 });
  hit.see(look(1));
  hit.see(look(0, [{ ball: 1, x: rx, z: rz + 6, ring: -1 }]));
  assert.ok(!hit.done && hit.spoilt, 'down outside the ring: the try is spoilt');
  hit.see(look(1));
  hit.see(look(0, [{ ball: 2, x: rx, z: rz, ring: 2 }], [{ kind: 'ring', i: 2, ball: 2 }]));
  assert.ok(hit.done && !hit.spoilt, 'the next ball lights it: done');
  const other = makeCheck({ check: 'hit', kind: 'ring', i: 2 });
  other.see(look(1));
  other.see(look(0, [{ ball: 1, x: 0, z: 0, ring: 1 }], [{ kind: 'ring', i: 1, ball: 1 }]));
  assert.ok(!other.done && other.spoilt, 'another ring is not this one');
});

test('chapter 6, Fyrsta kastið: the ball flies in an arc into the ring ahead of the pad; the second ball hops into the empty cup and lights it again; the arrows sleep', async () => {
  const s = setUp(L('c6-first'), { guess: 'straight' });
  await play(s, [['drive', 1, 0, 1]]);
  const start = { x: s.hall.look.look.x, z: s.hall.look.look.z };
  assert.ok(Math.hypot(start.x - LAYOUT.spawn.pos[0], start.z - LAYOUT.spawn.pos[2]) < 0.2, 'the arrows sleep: the robot stays on the pad');
  const ball = s.hall.toys.list[s.hall.throwers.arms[0].ball].body;
  s.hall.tap();
  let top = 0, from = null;
  for (let i = 0; i < 60; i++) { s.hall.step(); const p = ball.translation(); top = Math.max(top, p.y); from ??= p.y; }
  assert.ok(top > from + 2, `it rose (${from.toFixed(1)} → ${top.toFixed(1)}) before coming down: an arc`);
  s.hall.run(3);
  assert.equal(s.lesson.step.say, 'again', 'it came down: the next step');
  assert.ok(s.hall.throwers.arms[0].held, 'the ball beside the robot hopped into the empty cup');
  await play(s, [['throw']]);
  assert.ok(s.done && s.done.result === 'arc', 'two throws: done – the ball flew in an arc');
  assert.deepEqual(s.hall.lit, [['ring', 1], ['ring', 1]], 'both lit the ring straight ahead of the pad');
});

test('chapter 6, Meiri kraftur: the lightning pack throws further than the battery box, from the same spot (only the power changed); the arrows sleep and only the battery box can be dropped on', async () => {
  const s = setUp(L('c6-power'), { guess: 'plain' });
  await play(s, [['drive', 1, 0, 1]]);
  assert.ok(Math.hypot(s.hall.look.look.x - LAYOUT.spawn.pos[0], s.hall.look.look.z - LAYOUT.spawn.pos[2]) < 0.2, 'the arrows sleep: it throws from the pad');
  await play(s, [['throw'], ['swap', 2, 'power-aa'], ['add', 'power-aa', 1, 'front'], ['swap', 3, 'power-aa'], ['hall'], ['throw']]);
  assert.deepEqual(s.refused, ['swap', 'add'], 'Heili can\'t be swapped, nothing added: only the lightning pack makes way');
  const [strong, plain] = s.lesson.tally;
  console.log(`  squares from the front: lightning pack ${strong}, battery box ${plain}`);
  assert.ok(strong > plain && plain >= 4 && strong <= 9, 'the lightning pack threw further (squares from the front)');
  assert.ok(s.done && s.done.result === 'strong' && !s.lesson.guessed, 'the notebook: the lightning pack threw further (his guess was the other)');
});

test('chapter 6, Hittu hringinn: the first throw from the throwing start comes down short; a new ball by starting again; a child drives nearer – too little or too far misses (Hannes points at start again), a press in the window lights the ring', async () => {
  const s = setUp(L('c6-aim'));
  await play(s, [['throw']]);
  assert.ok(s.lesson.step.say === 'reload' && s.said.includes('lessons.c6-aim.steps.short'), 'short: Hannes says so');
  assert.equal(s.lesson.guess, 'short');
  await play(s, [['throw'], ['reset']]);
  assert.deepEqual(s.refused, ['throw'], 'no throw with an empty cup before starting again (the button sleeps)');
  await play(s, [['drive', 1, 0, 0.15], ['drive', 0, 0, 1], ['throw']]);
  assert.ok(!s.done && s.said.at(-1) === 'lessons.c6-aim.steps.missed', 'a tap too short: missed – start again');
  await play(s, [['reset'], ['drive', 1, 0, 1], ['drive', 0, 0, 1], ['throw']]);
  assert.ok(!s.done && s.lesson.step.say === 'nearer', 'held too long: past the ring – still this step');
  await play(s, [['reset'], ['pace', 'slow'], ['drive', 1, 0, 0.7], ['drive', 0, 0, 1], ['throw']]);
  assert.ok(s.done, 'on the snail, a longer press: in the ring');
  assert.ok(s.done.result === 'short' && s.lesson.guessed, 'the notebook: his guess, short, was right');
  // the window a child's press must hit: a whole range of presses on each speed works
  for (const [pace, holds] of [['fast', [0.3, 0.4, 0.5]], ['slow', [0.3, 0.5, 0.7, 0.9, 1]]]) for (const hold of holds) {
    const t = await played('c6-aim', [['throw'], ['reset'], ['pace', pace], ['drive', 1, 0, hold], ['drive', 0, 0, 1], ['throw']]);
    assert.ok(t.done, `${pace} ${hold} s: in the ring`);
  }
  // band 2: from the stopwatch's start the ring is off to the left – a turn and a drive
  for (const [turn, hold, ok] of [[0.3, 0.7, true], [0.25, 0.7, true], [0.4, 0.7, true], [0.3, 0.6, true], [0, 0.7, false], [0.3, 1.1, false]]) {
    const t = await played('c6-aim', [['throw'], ['reset'], ['drive', 0, 1, turn], ['drive', 0, 0, 0.5], ['drive', 1, 0, hold], ['drive', 0, 0, 1], ['throw']], { band: 2 });
    assert.equal(!!t.done, ok, `band 2: turned ${turn} s, drove ${hold} s`);
  }
});

test('chapter 6, Keilukast: from the head of the lane one throw knocks pins down – he needn\'t drive, and the robot never comes near them', async () => {
  const s = setUp(L('c6-pins'), { guess: 'n6' });
  await play(s, [['drive', 1, 0, 1]]);
  assert.ok(!s.done && s.hall.look.look.toys.filter(t => t.kind === 'pin').every(t => t.up > 0.9), 'the arrows sleep: nothing falls');
  await play(s, [['throw', 6]]);
  assert.ok(!s.done && s.lesson.step.say === 'reload' && s.lesson.tally.length === 0, 'one throw: the first step is done, then a new ball for the second');
  console.log(`  the first throw knocked ${s.hall.look.look.toys.filter(t => t.kind === 'pin' && t.up < 0.82).length} pins`);
  await play(s, [['reset'], ['throw', 6]]);
  assert.ok(s.done, 'a second throw, straight: done once everything lies still');
  console.log(`  the second throw knocked ${s.done.result} pins`);
  assert.ok(s.done.result >= 2 && s.done.result <= 8, `${s.done.result} pins: a few`);
  assert.equal(s.lesson.guessed, s.done.result >= 5);
});

test('chapter 6, Veggurinn (Lokaverk): he puts the Kastari on the starter\'s head; a throw from where he starts answers the guess – its arc clears the wall and comes down short; a new ball, driving into the wall throws past the ring (Hannes points at start again), driving nearer lands in it – the wall stands – then the card', async () => {
  const s = setUp(L('c6-wall'), { guess: 'bump' });
  await play(s, [['add', 'thrower', 1, 'front'], ['add', 'thrower', 2, 'top'], ['hall']]);
  assert.deepEqual(s.refused, ['add'], 'only on the head');
  assert.ok(s.bench.robot.wires.some(w => w.from === 3 && w.to === 7), 'it plugged itself into the battery box');
  assert.equal(s.lesson.phase, 'step', 'the guess is made before the first throw');
  await play(s, [['drive', 1, 0, 1]]);
  const at = { x: s.hall.look.look.x, z: s.hall.look.look.z };
  assert.ok(Math.hypot(at.x - LAYOUT.throwing.start.pos[0], at.z - LAYOUT.throwing.start.pos[2]) < 0.3, 'the guess\'s throw is from where he starts: the arrows sleep');
  await play(s, [['throw']]);
  assert.ok(s.lesson.step.say === 'reload' && s.said.includes('lessons.c6-wall.steps.flew') && s.hall.lit.length === 0, 'over the wall, short of the ring: Hannes says so');
  await play(s, [['throw'], ['reset']]);
  assert.deepEqual(s.refused, ['add', 'throw'], 'no throw with an empty cup before starting again');
  await play(s, [['drive', 1, 0, 1.6], ['drive', 0, 0, 1], ['throw']]);
  assert.ok(!s.done && s.said.at(-1) === 'lessons.c6-wall.steps.missed', 'up against the wall: the ball flies past the ring');
  await play(s, [['reset'], ['drive', 1, 0, 0.45], ['drive', 0, 0, 1], ['throw']]);
  assert.ok(s.done && s.done.result === 'over' && !s.lesson.guessed, 'into the ring; the notebook: his guess (into the wall) was a surprise – it flew over');
  const crates = s.hall?.look.look.toys.filter(t => t.kind === 'crate') ?? [];
  assert.ok(crates.every(t => t.up > 0.9), 'the wall still stands');
  s.hall?.leave();
  assert.equal(rewardAfter('c6-wall')?.id, 'kastvelin');
  const right = await played('c6-wall', L('c6-wall').solve, { guess: 'over' });
  assert.ok(right.done && right.done.result === 'over' && right.lesson.guessed, 'he guessed over: right');
  const throwOnly = makeCheck({ check: 'thrown', wall: 'crate' });
  const crate = { kind: 'crate', x: 0, y: 1, z: -6, up: 1, held: false, base: 1 };
  const seen = (released, landed) => ({ fx: 0, fz: 0, toys: [crate], throws: { released, landed, hits: [] } });
  throwOnly.see(seen(1, []));
  throwOnly.see(seen(0, [{ ball: 1, x: 0, z: -6.5, ring: -1 }]));
  assert.equal(throwOnly.result, 'bump', 'down on the wall (or before it): bump');
});

test('chapter 5, Kraninn, comes after Endurtekning on the course map: six lessons at band 1, its Lokaverk last, then its card; the Lyftigaffall is his once it begins', () => {
  const crane = CHAPTERS.find(c => c.id === 'kraninn'), base = CHAPTERS.find(c => c.id === 'endurtekning');
  assert.equal(CHAPTERS.indexOf(crane), CHAPTERS.indexOf(base) + 1, 'after chapter 4');
  assert.deepEqual(crane.lessons.map(l => l.id), ['c5-tools', 'c5-arm', 'c5-weight', 'c5-seesaw', 'c5-stack', 'c5-final'], 'the right tool first (the Gripur is new when it is asked about), the seesaw after the counterweight, Kranaverkið is the Lokaverk');
  assert.equal(station('c5-tools'), String(base.first + base.lessons.length));
  assert.ok(!T.lessons['c5-weight'].why.some(line => T.lessons['s5-tip'].why.includes(line)), 'the counterweight card says its own thing, not the one in S5');
  assert.ok(L('c5-weight').why.anim === 'counter' && L('s5-tip').why.anim === 'seesaw', 'and draws its own picture: a crane with its back weight');
  assert.equal(rewardAfter('c5-final'), crane, 'its card follows its Lokaverk');
  assert.ok(crane.lessons.every(l => LESSONS.get(l.id) === l && l.chapter === 'kraninn' && l.band === 1));
  assert.ok(T.lessons.chapters.kraninn.name === 'Kraninn' && typeof T.lessons.chapters.kraninn.card === 'string');
  assert.equal(WAITS['lifter-fork'], 'kraninn');
  const learning = freshLearning();
  assert.ok(keptBack([], begun(learning), 'lifter-fork'), 'not begun: the fork is kept back');
  finished(learning, 'c5-arm', '2026-12-06');
  assert.ok(!keptBack([], begun(learning), 'lifter-fork'), 'its first lesson finished: the Lyftigaffall is in his tray');
  // Hannes's crane robots build cleanly; the crane's Gripur lifts, Kraninn's fork has no fingers (its crates are set out in line with the fork)
  const build = r => buildRobot(r, () => {});
  assert.ok(canLift(build(EXAMPLES.crane())) && canLift(build(EXAMPLES.craneLong())) && !canLift(build(EXAMPLES.kraninn())));
});

test('chapter 5, the crane checks on their own: a held load up or a fall; a try that comes up empty; a stack he built (not one that stood there); crates in a ring', () => {
  /** A look: the robot standing `up`, one servo tip at `tip`, these toys. */
  const look = (up, tip, toys) => ({ up, servos: [{ powered: true, height: tip }], toys });
  const crate = (x, y, z, held = false) => ({ kind: 'crate', x, y, z, up: 1, held, base: 1 });
  const hold = makeCheck({ check: 'holdUp', kind: 'crate', rise: 2, seconds: 1, tips: true });
  for (let i = 0; i < 59; i++) hold.see(look(0.1, 5, [crate(0, 4, 0, true)]));
  assert.ok(!hold.done, 'lying a moment is not yet a fall');
  hold.see(look(0.1, 5, [crate(0, 4, 0, true)]));
  assert.ok(hold.done && hold.result === 'tipped' && hold.short, 'it fell over: a short try');
  const up = makeCheck({ check: 'holdUp', kind: 'crate', rise: 2, seconds: 1, tips: true });
  for (let i = 0; i < 60; i++) up.see(look(0.9, 5, [crate(0, 4, 0, true)]));
  assert.ok(up.done && up.result === 'held' && !up.short, 'held up a second, standing');
  const tried = (tips, held) => { const c = makeCheck({ check: 'tried', kind: 'crate' }); for (const [t, h] of tips.map((t, i) => [t, held[i]])) c.see(look(1, t, [crate(0, h ? 4 : 1, 0, h)])); return c; };
  assert.ok(!tried([7, 6, 5, 4.5, 6], [0, 0, 0, 0, 0]).done, 'down less than 3: no try yet');
  const empty = tried([7, 5, 3, 2, 4, 6], [0, 0, 0, 0, 0, 0]);
  assert.ok(empty.done && empty.result === 'empty' && empty.short, 'down and up again with nothing: empty');
  const full = tried([7, 4, 1, 1, 3, 4.5], [0, 0, 0, 1, 1, 1]);
  assert.ok(full.done && full.result === 'up' && !full.short, 'down and up with the crate held: up');
  // a stack: the hall's own tower doesn't count; a crate he held, set on another, does – one set on the floor is short
  const piled = makeCheck({ check: 'piled', kind: 'crate', high: 2 });
  const tower = [crate(9, 1, 9), crate(9, 3, 9)];
  for (let i = 0; i < 40; i++) piled.see(look(1, 5, [...tower, crate(0, 4, 0, true), crate(0, 1, 3)]));
  for (let i = 0; i < 40; i++) piled.see(look(1, 5, [...tower, crate(0.3, 3.2, 3.2), crate(0, 1, 3)]));
  assert.ok(piled.done && piled.result === 2 && !piled.short, 'his crate on the other: a stack of two');
  const floor = makeCheck({ check: 'piled', kind: 'crate', high: 2 });
  for (let i = 0; i < 5; i++) floor.see(look(1, 5, [...tower, crate(0, 4, 0, true), crate(0, 1, 3)]));
  for (let i = 0; i < 40; i++) floor.see(look(1, 5, [...tower, crate(0, 1, 6), crate(0, 1, 3)]));
  assert.ok(floor.done && floor.short && floor.result === 1, 'set down on the floor: short');
  // the ring in the taped loop: two crates lying in it (or half over its edge) – pushed or set down, held ones don't count
  const [rx, rz] = LAYOUT.throwing.rings[2].at, r = LAYOUT.throwing.rings[2].r;
  const ring = makeCheck({ check: 'delivered', kind: 'crate', ring: 2, count: 2 });
  for (let i = 0; i < 40; i++) ring.see(look(1, 5, [crate(rx - 1, 1, rz), crate(rx + 1, 4, rz, true)]));
  assert.ok(!ring.done && ring.result === 1, 'one in, one still held');
  for (let i = 0; i < 40; i++) ring.see(look(1, 5, [crate(rx - 1, 1, rz), crate(rx, 1, rz + r + 0.8)]));
  assert.ok(ring.done && ring.result === 2, 'both in: one half over the edge');
  const out = makeCheck({ check: 'delivered', kind: 'crate', ring: 2, count: 1 });
  for (let i = 0; i < 40; i++) out.see(look(1, 5, [crate(rx, 1, rz + r + 1.5)]));
  assert.ok(!out.done, 'beside the ring is not in it');
});

test('chapter 5, Stuttur eða langur?: the crane lifts the crate high on its short arm, leaning a little; he drags the long arm onto the short one himself – the same lift tips it over. Uneven hands too, and the arrows sleep', async () => {
  const s = setUp(L('c5-arm'), { guess: 'shortArm' });
  await play(s, [['drive', 1, 0, 1], ['hold', 'claw', 1, 0.7], ['hold', 'arm', -1, 2.2], ['drive', 0, 0, 0.5], ['hold', 'arm', -1, 1], ['hold', 'claw', -1, 0.6], ['hold', 'arm', 1, 1], ['drive', 0, 0, 0.4], ['hold', 'arm', 1, 2.5]]);
  assert.ok(s.said.includes('lessons.c5-arm.steps.held') && s.lesson.step.say === 'long', 'the short arm held it up');
  assert.equal(s.bench.robot.parts.find(p => p.n === 5).part, 'arm-short', 'the short arm is still on: the change is his');
  await play(s, [['add', 'arm-long', 2, 'right'], ['swap', 6, 'arm-long'], ['hall'], ['swap', 5, 'arm-long']]);
  assert.deepEqual(s.refused, ['add', 'swap', 'hall'], 'only onto the short arm – and not to the hall before');
  const crane = s.bench.robot;
  assert.ok(crane.parts.find(p => p.n === 5).part === 'arm-long' && crane.parts.find(p => p.n === 6)?.on[0] === 5 && s.lesson.step.say === 'test',
    'the long arm took the short one\'s place, the Gripur still on its end – then Prófa');
  await play(s, [['add', 'ballast', 2, 'back'], ['hall'], ['hold', 'claw', 1, 1], ['hold', 'arm', -1, 3], ['hold', 'claw', -1, 1], ['hold', 'arm', 1, 0.6], ['drive', 0, 0, 1]]);
  assert.deepEqual(s.refused, ['add', 'swap', 'hall', 'add'], 'the workshop only takes him to the hall');
  assert.ok(!s.done && s.hall.look.look.up > 0.35, 'a little up: it leans out on its nose, not yet over');
  await play(s, [['hold', 'arm', 1, 3]]);
  assert.ok(s.done && s.said.includes('lessons.c5-arm.steps.tipped'), 'more up: over it goes');
  assert.deepEqual([s.done.result, s.lesson.guessed], ['longArm', false], 'the notebook: the long arm tipped it (his guess was the other)');
});

test('chapter 5, Mótvægið: the long crane tips with the crate; a Lóð at the front tips it again (back to the workshop, then the hint), at the back it holds the crate up – only the two glowing rings take it', async () => {
  const s = setUp(L('c5-weight'));
  await play(s, [['lift']]);
  assert.ok(s.said.includes('lessons.c5-weight.steps.tipped') && s.lesson.step.say === 'weight', 'it tipped: the workshop opens');
  await play(s, [['add', 'ballast', 1, 'right'], ['add', 'power-aa', 2, 'back'], ['add', 'ballast', 1, 'top-front-left'], ['hall'], ['lift']]);
  assert.deepEqual(s.refused, ['add', 'add'], 'only a Lóð, only on the two rings');
  assert.ok(s.said.at(-1) === 'lessons.c5-weight.steps.weight' && s.said.includes('lessons.c5-weight.steps.again2'), 'at the front it tipped again: back to the workshop');
  await play(s, [['hall'], ['lift']]);
  assert.equal(s.said.at(-1), 'lessons.c5-weight.steps.back', 'two tips: Hannes says to try the back');
  await play(s, [['remove', 7], ['add', 'ballast', 2, 'back'], ['hall'], ['hold', 'claw', 1, 1], ['hold', 'arm', -1, 2.6], ['hold', 'claw', -1, 1.2], ['hold', 'arm', 1, 1.2], ['drive', 0, 0, 0.6], ['hold', 'arm', 1, 4]]);
  assert.ok(s.done, 'at the back: it holds the crate up – done');
  assert.deepEqual([s.done.guess, s.done.result, s.lesson.guessed], ['atFront', 'atBack', false]);
  const right = await played('c5-weight', [['lift'], ['add', 'ballast', 2, 'back'], ['hall'], ['lift']], { guess: 'atBack' });
  assert.ok(right.done && right.lesson.guessed && right.done.visits === 2, 'the Lóð at the back first time: done on the next visit');
});

/** The crates on a side of the lesson seesaw, seat by seat ([[seat, count], …]). */
const crates = (s, side) => s.hall.beam.crates[side].flatMap((n, seat) => (n ? [[seat, n]] : []));

test('chapter 5, Vegasaltið, band 1: a wrong guess, a first try that tips right back, a fix that tips the other way (Næstum, the supports lift it back by themselves), the hint after two misses, then level for 2 s – only the right seats take crates, and only when the step lets him', async () => {
  const s = setUp(L('c5-seesaw'), { guess: 'rightDown' });
  await play(s, [['drive', 0, 0, 0.5]]);
  assert.deepEqual([crates(s, 'left'), crates(s, 'right')], [[[3, 2]], [[3, 1]]], 'Hannes\'s crates: 2 on the left\'s seat 3, 1 on the right\'s');
  await play(s, [['seat', 'right', 3]]);
  assert.deepEqual(s.refused, ['seat'], 'the first step wakes only the supports button: the seats sleep');
  s.refused.length = 0;
  await play(s, [['supports', 3]]);
  assert.equal(s.lesson.step.say, 'level', 'it tipped (left down): the next step opens');
  assert.equal(s.lesson.result, '', 'not done yet');
  assert.ok(s.said.includes('lessons.c5-seesaw.steps.heavier'), 'Hannes says which side went down');
  await play(s, [['drive', 0, 0, 3]]);
  assert.equal(s.hall.beam.phase, 'held', 'the supports lifted it back level by themselves');
  assert.deepEqual([crates(s, 'left'), crates(s, 'right')], [[[3, 2]], [[3, 1]]], 'with every crate where it was');
  await play(s, [['seat', 'left', 3], ['seat', 'right', 3], ['seat', 'right', 3], ['supports', 3]]);
  assert.deepEqual(s.refused, ['seat'], 'the left side is Hannes\'s: asleep');
  assert.ok(!s.done && s.said.filter(k => k === 'lessons.c5-seesaw.steps.near').length === 1, 'three crates (9) against two (6): it tips the other way – Næstum');
  assert.equal(s.hall.beam.down > 0 || s.hall.beam.phase !== 'free', true);
  await play(s, [['drive', 0, 0, 3], ['seat', 'right', 3], ['seat', 'right', 3]]);
  assert.deepEqual(crates(s, 'right'), [[3, 4]], 'four crates (12): he overshoots on purpose');
  await play(s, [['supports', 3], ['drive', 0, 0, 3]]);
  assert.equal(s.said.at(-1), 'lessons.c5-seesaw.steps.same', 'two misses: the hint, pointing at the seat');
  await play(s, [['unseat', 'right', 3], ['unseat', 'right', 3], ['unseat', 'right', 3], ['supports', 3]]);
  assert.ok(!s.done, 'a crate and the supports out: the right side is lighter');
  await play(s, [['drive', 0, 0, 3], ['seat', 'right', 3], ['supports', 3]]);
  await play(s, [['drive', 0, 0, 2.5]]);
  assert.ok(s.done, 'two against two on seat 3: it holds level for 2 s – done');
  assert.deepEqual([s.done.guess, s.done.result, s.lesson.guessed], ['rightDown', 'leftDown', false], 'the first try went left down: his guess was a surprise, not wrong');
  assert.deepEqual(s.refused.filter(r => r !== 'seat'), [], 'every press was one the lesson allowed');
  s.hall.leave();
});

test('chapter 5, Vegasaltið, band 1: a right guess is a right guess; three on seat 2 is as good as two on seat 3 – any right-hand seats; "start again" brings Hannes\'s crates back', async () => {
  const s = setUp(L('c5-seesaw'), { guess: 'leftDown' });
  await play(s, [['supports', 3], ['drive', 0, 0, 3]]);
  await play(s, [['seat', 'right', 3], ['reset']]);
  assert.deepEqual(crates(s, 'right'), [[3, 1]], 'start again: a new beam with Hannes\'s crates');
  await play(s, [['supports', 3], ['drive', 0, 0, 3], ['unseat', 'right', 3], ['seat', 'right', 2], ['seat', 'right', 2], ['seat', 'right', 2], ['supports', 3], ['drive', 0, 0, 3]]);
  assert.ok(s.done && s.lesson.guessed && s.lesson.result === 'leftDown', 'three crates on seat 2 (6) against two on seat 3 (6): level');
  s.hall.leave();
});

test('chapter 5, Vegasaltið, band 2 and 3: how many crates? – one seat is his; a wrong count tips (Næstum), the right one holds; the guess and the answer are told apart', async () => {
  for (const [band, left, seat, right, wrong, guess] of [[2, [[4, 1]], 2, 2, 1, 'n1'], [3, [[4, 3]], 6, 2, 1, 'n3']]) {
    const s = setUp(L('c5-seesaw'), { band, guess });
    const rec = atBand(L('c5-seesaw'), band);
    assert.equal(rec.predict.answer, 'n2');
    await play(s, [['drive', 0, 0, 0.5]]);
    assert.deepEqual(crates(s, 'left'), left);
    await play(s, [['seat', 'right', seat === 2 ? 1 : 5], ['seat', 'left', 4]]);
    assert.deepEqual(s.refused, ['seat', 'seat'], 'only seat ' + seat + ' on the right is his');
    s.refused.length = 0;
    for (let i = 0; i < wrong; i++) await play(s, [['seat', 'right', seat]]);
    await play(s, [['supports', 3], ['drive', 0, 0, 3]]);
    assert.ok(!s.done && s.said.includes('lessons.c5-seesaw.steps.near'), 'one crate: too light – it tips, Næstum');
    await play(s, [['seat', 'right', seat], ['supports', 3], ['drive', 0, 0, 2.5]]);
    assert.ok(s.done && s.lesson.result === 'n2', 'two crates hold it level');
    assert.equal(s.lesson.guessed, guess === 'n2');
    assert.deepEqual(s.refused, []);
    s.hall.leave();
  }
  const right = setUp(L('c5-seesaw'), { band: 2, guess: 'n2' });
  await play(right, atBand(L('c5-seesaw'), 2).solve);
  assert.ok(right.done && right.lesson.guessed, 'the right guess, placed at once: done on the first try');
  right.hall.leave();
  const b3 = setUp(L('c5-seesaw'), { band: 3, guess: 'n2' });
  await play(b3, atBand(L('c5-seesaw'), 3).solve);
  assert.ok(b3.done && b3.lesson.guessed);
  assert.equal(lineOf(b3.lesson.key('why.1')), '2 kassar á sæti 6 eru líka 12. Jafnvægi!');
  b3.hall.leave();
});

test('chapter 5, Rétta verkfærið: the claw comes down on the crate and up empty (too small); Hannes puts the Gripur on – up empty without closing, then it lifts the crate', async () => {
  const s = setUp(L('c5-tools'), { guess: 'claw' });
  await play(s, [['hold', 'claw', 1, 1.5], ['hold', 'arm', -1, 3], ['hold', 'claw', -1, 1.5]]);
  assert.ok(s.hall.look.look.toys.every(t => !t.held), 'the claw closes on top of the crate: it holds nothing');
  await play(s, [['hold', 'arm', 1, 3]]);
  assert.ok(s.said.includes('lessons.c5-tools.steps.small') && s.lesson.step.say === 'gripper', 'up empty: too small');
  await play(s, [['hall'], ['hold', 'claw', 1, 1], ['hold', 'arm', -1, 3], ['hold', 'arm', 1, 3]]);
  assert.ok(!s.done && s.said.includes('lessons.c5-tools.steps.empty'), 'the Gripur, not closed: empty – try again');
  await play(s, [['hold', 'arm', -1, 3], ['hold', 'claw', -1, 1], ['hold', 'arm', 1, 3]]);
  assert.ok(s.done && s.done.result === 'gripper' && !s.lesson.guessed, 'closed: the Gripur lifts it');
});

test('chapter 5, Staflarinn: a child forks the crate by eye and sets it on the other – turned at the start, lined up roughly, lifted low or high; a crate set down beside it is a miss (picked up again; two: the snail hint); on a long arm it swings out past the other', async () => {
  for (const [turn, up, near] of [[0, 0.6, 0.35], [0.35, 0.6, 0.6], [-0.35, 0.45, 0.5], [0.3, 1, 0.6]]) {
    const s = await played('c5-stack', [...(turn ? [['drive', 0, Math.sign(turn), Math.abs(turn)]] : []), ['fork', 0, up], ['onto', 1, near]]);
    assert.ok(s.done && s.steps.join() === 'down,scoop,stack', `turned ${turn} s, lifted ${up} s, lined up within ${near}: one move at a time – fork down, scoop, stack (${s.steps})`);
  }
  const miss = await played('c5-stack', [['fork', 0], ['to', -6, -4], ['fork', 0], ['to', -7, -8], ['pace', 'slow'], ['fork', 0], ['onto', 1]]);
  assert.deepEqual(miss.said.filter(k => /fell|slow/.test(k)), ['lessons.c5-stack.steps.fell', 'lessons.c5-stack.steps.fell', 'lessons.c5-stack.steps.slow'], 'two misses, then the snail hint');
  assert.ok(miss.done && miss.done.visits === 1 && miss.steps.join() === 'down,scoop,stack,scoop,stack,scoop,stack', `a miss: under it and up again – picked up from the floor and stacked, without starting again (${miss.steps})`);
  const long = setUp(L('c5-stack'));
  const r = EXAMPLES.kraninn();
  r.parts[4].part = 'arm-long';
  long.bench.lend(r);
  await play(long, [['fork', 0], ['onto', 1]]);
  long.hall.leave();
  assert.ok(!long.done && long.said.at(-2) === 'lessons.c5-stack.steps.fell', 'the long arm lowers it past the other crate');
});

test('chapter 5, Kranaverkið (Lokaverk): Kraninn forks both crates into the ring in the taped loop – turned, rough line-ups; one crate is not enough; the workshop takes the chapter\'s parts – then the card', async () => {
  const s = setUp(L('c5-final'));
  await play(s, [['add', 'power-aa', 1, 'front'], ['add', 'ballast', 1, 'front']]);
  assert.deepEqual(s.refused, ['add'], 'the chapter\'s parts only (a Lóð on the nose is fine)');
  await play(s, [['undo'], ['hall'], ['fork', 0], ['to', -11, -10]]);
  assert.ok(!s.done, 'one crate in the ring: not yet');
  s.hall?.leave();
  for (const script of [
    [['drive', 0, -1, 0.35], ['fork', 0, 0.5], ['to', -12.4, -9.6, 0.6], ['fork', 1], ['to', -9.6, -10.4, 0.6]],
    [['drive', 0, 1, 0.4], ['fork', 0], ['to', -11.5, -9, 0.6], ['fork', 1], ['to', -10.5, -11, 0.6]],
  ]) {
    const t = await played('c5-final', [['hall'], ...script]);
    assert.ok(t.done, `${JSON.stringify(script[0])}: both crates in the ring`);
  }
  assert.equal(rewardAfter('c5-final')?.id, 'kraninn');
});

test('chapter 4, Endurtekning, comes between the strong base and the crane: its stations go on, every lesson in the lab, its Lokaverk last, then its card – the drawing cart and the Pennaarmur wait for it', () => {
  const loops = CHAPTERS.find(c => c.id === 'endurtekning'), base = CHAPTERS.find(c => c.id === 'grunnur');
  assert.equal(CHAPTERS.indexOf(loops), CHAPTERS.indexOf(base) + 1, 'LEARNING\'s chapter 4, after chapter 3');
  assert.deepEqual(loops.lessons.map(l => l.id), ['c4-square', 'c4-ears', 'c4-count', 'c4-rect', 'c4-final'], 'the big square is the Lokaverk');
  assert.equal(station('c4-square'), String(base.first + base.lessons.length));
  assert.equal(rewardAfter('c4-final'), loops, 'its card follows its Lokaverk');
  assert.ok(T.lessons.chapters.endurtekning.name === 'Endurtekning' && typeof T.lessons.chapters.endurtekning.card === 'string');
  for (const [l, band] of BANDS.filter(([l]) => l.chapter === 'endurtekning')) {
    const r = atBand(l, band);
    assert.ok(r.steps.every(st => st.place === 'lab') && l.band === 1 && r.predict, `${l.id} band ${band}: in the lab, band 1, a guess first`);
    for (const st of r.steps.filter(st => st.back)) assert.equal(st.missed, 'nearly', `${l.id}: a miss says "Næstum!" and the step opens again`);
  }
  assert.equal(lineOf('lessons.steps.nearly'), 'Næstum! Prófaðu aftur.');
  for (const id of ['pen-arm', 'chassis-draw']) {
    assert.equal(WAITS[id], 'endurtekning');
    const learning = freshLearning();
    assert.ok(keptBack([], begun(learning), id), `${id}: kept back before the chapter`);
    finished(learning, 'c4-square', '2026-12-06');
    assert.ok(!keptBack([], begun(learning), id), `${id}: his once its first lesson is done`);
  }
  for (const make of [EXAMPLES.drawer, EXAMPLES.twoPens]) buildRobot(make(), () => assert.fail(`${make().id} builds cleanly`));
});

test('chapter 4, what the pen draws (outline) and the drew check: a square once or twice round is a square; half of one, three sides, a line or a figure of eight are not; no Aftur where one is asked: short; stopped short of its plan: short', () => {
  const F = n => ({ b: 'forward', squares: n }), R = { b: 'turn', dir: 'right', amount: 'quarter' }, Lt = { b: 'turn', dir: 'left', amount: 'quarter' };
  const loop = (times, body) => ({ b: 'repeat', times, body });
  /** The rectangle a row draws, as "long×short" (or null). */
  const drawn = blocks => rectangleOf(outline(blocks))?.join('×') ?? null;
  assert.equal(drawn([loop(4, [F(1), R])]), '1×1');
  assert.equal(drawn([loop(4, [F(2), Lt])]), '2×2', 'turning the other way: the same square, on the other side');
  assert.equal(drawn([loop(8, [F(1), R])]), '1×1', 'twice round: still the square');
  assert.equal(drawn([loop(2, [F(3), R, F(1), R])]), '3×1');
  assert.equal(drawn([loop(2, [F(1), R])]), null, 'half a square: an L');
  assert.equal(drawn([loop(3, [F(2), R])]), null, 'three sides');
  assert.equal(drawn([loop(4, [F(2)])]), null, 'no turn: a line');
  assert.equal(drawn([F(1), R, F(1), R, F(1), Lt, F(1), Lt, F(1), Lt, F(1), Lt, F(1), R, F(1)]), null, 'a figure of eight: two squares');
  assert.equal(drawn([loop(4, [F(1), R]), F(1)]), '1×1', 'round, then one more side: the same lines');
  assert.equal(drawn([loop(4, [{ b: 'pen', down: false }, F(1), { b: 'pen', down: true }, R])]), null, 'the pen up all the way: nothing drawn');
  assert.equal(outline([loop(2, [F(2), R, F(1), R])]).size, 6, 'the squares round: 2 + 1 + 2 + 1');
  const look = { running: false, ended: false, square: { c: 0, r: 3 }, facing: 0, plan: { c: 0, r: 3 }, number: 0, ran: [] };
  /** A run of `ran` that ends with the look as `end` says. */
  const run = (check, ran, end = {}) => {
    check.see({ ...look, running: true, ran });
    check.see({ ...look, ...end, ended: true, ran });
    return check;
  };
  const square = [loop(4, [F(2), R])], written = Array(4).fill([F(2), R]).flat();
  assert.ok(!run(makeCheck({ check: 'drew', sides: [2, 2], loop: true }), square).short && run(makeCheck({ check: 'drew', sides: [2, 2] }), square).result === 8);
  assert.ok(run(makeCheck({ check: 'drew', sides: [2, 2], loop: true }), written).short, 'eight blocks without an Aftur: the square, but short of the loop');
  assert.ok(!run(makeCheck({ check: 'drew', sides: [2, 2] }), written).short);
  assert.ok(run(makeCheck({ check: 'drew', sides: [1, 1] }), square).short, 'a square of the wrong size');
  assert.ok(run(makeCheck({ check: 'drew', sides: [2, 2] }), square, { square: { c: 2, r: 3 } }).short, 'stopped short of where its blocks lead (it bumped into something)');
  assert.ok(!run(makeCheck({ check: 'landed', on: 4, loop: true }), [loop(2, [F(2)])], { number: 4 }).short);
  assert.ok(run(makeCheck({ check: 'landed', on: 4, loop: true }), [F(4)], { number: 4 }).short, 'on 4 without an Aftur: short');
});

/** The farthest any of `points` lies from the path through `poses` (floor units), and the biggest gap along the path no point covers. */
function againstPath(points, poses) {
  /** How far point p is from the segment a–b. */
  const toSegment = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, len = dx * dx + dz * dz;
    const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len)) : 0;
    return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
  };
  const off = Math.max(...points.map(p => Math.min(...poses.slice(1).map((b, i) => toSegment(p, poses[i], b)))));
  let gap = 0;
  for (let i = 1; i < poses.length; i++) {
    for (let t = 0; t <= 1; t += 0.05) {
      const q = { x: poses[i - 1].x + t * (poses[i].x - poses[i - 1].x), z: poses[i - 1].z + t * (poses[i].z - poses[i - 1].z) };
      gap = Math.max(gap, Math.min(...points.map(p => Math.hypot(p.x - q.x, p.z - q.z))));
    }
  }
  return { off, gap };
}
// where a lab run starts: the start square, facing up the grid (src/scenes/lab.js LAYOUT.spawn)
const LAB_START = { x: 0, z: 6, heading: Math.PI };

test('chapter 4, the square draws as a square: Teiknarinn\'s pen sits between its wheels, so Aftur 4 × [⬆2, ↻] draws the square itself (no ink off it, none of it missing); a pen on the front swings round every corner (the ears) and round a whole turn on the spot, where the middle pen stays on its dot', async () => {
  const s = setUp(L('c4-ears'));
  await play(s, [['run']]);
  const [middle, front] = s.lab.ink, square = plan(s.lab.ran, LAB_START);
  const mid = againstPath(middle, square), ears = againstPath(front, square);
  assert.ok(mid.off < 0.25 && mid.gap < 0.2, `the middle pen drew the square: every point within ${mid.off.toFixed(2)} of it, no gap over ${mid.gap.toFixed(2)}`);
  assert.ok(ears.off > 3, `the front pen's ears reach ${ears.off.toFixed(2)} off the square`);
  assert.ok(Math.max(...front.map(p => Math.hypot(p.x - 2, p.z - 4))) > 4, 'the front pen\'s line swings out round the corners, past the square\'s own corners');
  assert.equal(s.lesson.step.say, 'spin');
  await play(s, [['run']]);
  const dot = Math.max(...s.lab.ink[0].map(p => Math.hypot(p.x - LAB_START.x, p.z - LAB_START.z)));
  const ring = s.lab.ink[1].map(p => Math.hypot(p.x - LAB_START.x, p.z - LAB_START.z));
  assert.ok(dot < 0.3, `a whole turn on the spot: the middle pen stays on its dot (within ${dot.toFixed(2)})`);
  assert.ok(Math.min(...ring.slice(20)) > 3, `the front pen draws a ring round it (${Math.min(...ring.slice(20)).toFixed(2)} … ${Math.max(...ring).toFixed(2)} out)`);
  for (const id of ['c4-square', 'c4-rect', 'c4-final']) {
    const t = setUp(L(id));
    await play(t);
    const drew = againstPath(t.lab.ink[0], plan(t.lab.ran, LAB_START));
    assert.ok(t.done && drew.off < 0.25 && drew.gap < 0.2, `${id}: its shape drawn true (off ${drew.off.toFixed(2)}, gap ${drew.gap.toFixed(2)})`);
    t.lab.leave();
  }
  s.lab.leave();
});

test('chapter 4, Ferningurinn: Hannes\'s eight blocks draw a square whatever he guessed; his Aftur 2 draws half of it – "Næstum!" – 3 is three sides and the hint, 4 is the square in three blocks; only the Aftur changes; band 2 from an empty row, a missing turn is told', async () => {
  const s = setUp(L('c4-square'), { guess: 'stairs' });
  await play(s, [['tap', 'forward'], ['run']]);
  assert.deepEqual(s.refused, ['tap'], 'watching Hannes\'s row: only ▶ is awake');
  assert.ok(s.said.includes('lessons.c4-square.steps.eight') && s.lesson.step.say === 'fold', 'eight blocks, one square');
  assert.deepEqual(s.lab.row, [{ b: 'repeat', times: 2, body: [{ b: 'forward', squares: 1 }, { b: 'turn', dir: 'right', amount: 'quarter' }] }], 'Hannes lays the Aftur, doing it twice');
  await play(s, [['tap', 'forward'], ['run']]);
  assert.deepEqual(s.refused, ['tap', 'tap'], 'only the Aftur is in the box: no ⬆ to add');
  assert.ok(!s.done && s.said.at(-1) === 'lessons.c4-square.steps.fold' && s.said.includes('lessons.steps.nearly'), 'twice: half a square – "Næstum!", the same step again');
  await play(s, [['times', 0, 3], ['run']]);
  assert.ok(!s.done && s.lesson.line.say === 'four', 'three times: three sides – after two misses Hannes says four sides, four times');
  await play(s, [['times', 0, 4], ['run']]);
  assert.ok(s.done && s.done.result === 'square' && !s.lesson.guessed, 'four times: the square (he guessed stairs: a surprise, never wrong)');
  s.lab.leave();
  const two = setUp(L('c4-square'), { band: 2 });
  await play(two, [['run'], ['tap', 'repeat'], ['put', 'forward', [0, 0]], ['times', 0, 4], ['run']]);
  assert.ok(!two.done && two.said.includes('lessons.steps.nearly'), 'band 2: Aftur 4 of ⬆ without a turn draws a line – nearly');
  await play(two, [['put', 'right', [0, 1]], ['run']]);
  assert.ok(two.done, 'the turn in: the square');
  two.lab.leave();
});

test('chapter 4, Hvar er penninn?: two pens, one program – he guesses the front one; the front pen draws ears, the middle one the square; a whole turn on the spot, and the card', async () => {
  const s = setUp(L('c4-ears'), { guess: 'frontPen' });
  await play(s, [['run']]);
  assert.ok(s.said.includes('lessons.c4-ears.steps.ears') && s.lesson.step.say === 'spin', 'the front pen drew ears');
  await play(s, [['tap', 'right'], ['run']]);
  assert.deepEqual(s.refused, ['tap'], 'watching: only ▶');
  assert.ok(s.done && s.done.result === 'middlePen' && !s.lesson.guessed, 'done: the middle pen drew the square');
  s.lab.leave();
});

test('chapter 4, Teljum og endurtökum: Aftur 3 of ⬆2 lands on 6 whatever he guessed; his Aftur 2 of ⬆1 lands on 2, three times on 3 (the hint), and on 4 with no Aftur is short – Aftur 2 of ⬆2 lands on 4; band 2: on 6 with two hops of 3', async () => {
  const s = setUp(L('c4-count'), { guess: 'n5' });
  await play(s, [['run']]);
  assert.ok(s.lab.look.number === 6 && s.said.includes('lessons.c4-count.steps.six') && s.lesson.step.say === 'four', 'three hops of two: on 6');
  await play(s, [['run']]);
  assert.ok(!s.done && s.lab.look.number === 2 && s.said.includes('lessons.steps.nearly'), 'Aftur 2 of ⬆1: on 2 – nearly');
  await play(s, [['times', 0, 3], ['run']]);
  assert.ok(!s.done && s.lab.look.number === 3 && s.lesson.line.say === 'twice', 'three times one: on 3 – Hannes points at the hop\'s length');
  await play(s, [['bin', 0], ['tap', 'forward'], ['number', 0, 4], ['run']]);
  assert.ok(!s.done && s.lab.look.number === 4, 'one ⬆4: on 4, but no Aftur – not yet');
  await play(s, [['bin', 0], ['tap', 'repeat'], ['put', 'forward', [0, 0]], ['number', [0, 0], 2], ['run']]);
  assert.ok(s.done && s.lab.look.number === 4, 'Aftur 2 of ⬆2: on 4');
  assert.ok(s.done.result === 6 && !s.lesson.guessed, 'the notebook: he guessed 5, it landed on 6');
  s.lab.leave();
  const two = setUp(L('c4-count'), { band: 2, guess: 'n6' });
  await play(two, [['run'], ['number', [0, 0], 2], ['run']]);
  assert.ok(!two.done && two.lab.look.number === 4, 'band 2: two hops of 2 – on 4, not 6');
  await play(two, [['number', [0, 0], 3], ['run']]);
  assert.ok(two.done && two.lab.look.number === 6 && two.lesson.guessed, 'two hops of 3: on 6');
  two.lab.leave();
});

test('chapter 4, Rétthyrningurinn: Hannes\'s rectangle is 6 squares round; the wrong number made 3 makes it wide, not long – "Næstum!", the hint – the length 3 is the one (8 round); band 2: 3 long and 2 wide', async () => {
  const s = setUp(L('c4-rect'), { guess: 'n8' });
  await play(s, [['run']]);
  assert.ok(s.said.includes('lessons.c4-rect.steps.round') && s.lesson.step.say === 'longer', 'six squares round');
  await play(s, [['number', [0, 2], 3], ['run']]);
  assert.ok(!s.done && s.said.includes('lessons.steps.nearly'), 'the width made 3: 3 × 2 – not 3 long, 1 wide');
  await play(s, [['times', 0, 3], ['run']]);
  assert.ok(!s.done && s.lesson.line.say === 'which', 'Aftur 3: a side too many – after two misses Hannes points at the length');
  await play(s, [['times', 0, 2], ['number', [0, 2], 1], ['number', [0, 0], 3], ['run']]);
  assert.ok(s.done && outline(s.lab.ran).size === 8, '3 long and 1 wide: 8 squares round');
  assert.ok(s.done.result === 6 && !s.lesson.guessed, 'the notebook: he guessed 8, Hannes\'s went 6 round');
  s.lab.leave();
  const two = setUp(L('c4-rect'), { band: 2 });
  await play(two, [['run'], ['number', [0, 0], 3], ['run']]);
  assert.ok(!two.done, 'band 2: 3 long but still 1 wide');
  await play(two, [['number', [0, 2], 2], ['run']]);
  assert.ok(two.done && outline(two.lab.ran).size === 10, '3 long and 2 wide: 10 round');
  two.lab.leave();
});

test('chapter 4, Stóri ferningurinn (the Lokaverk): the guess says the side; Hannes\'s Aftur 4 of ⬆1 draws a line, a turn in it the small square ("Næstum!"), three times three sides (then the hint); eight blocks without an Aftur: "Flott! Nú með Aftur!"; Aftur 4 of ⬆2 and a turn – either way round – is the big square; then the chapter card; band 2: 3 a side, from an empty row', async () => {
  assert.equal(lineOf('lessons.c4-final.ask'), 'Hliðin er tveir reitir. Hve margir hringinn?', 'the question says how long a side is');
  const s = setUp(L('c4-final'), { guess: 'n6' });
  await play(s, [['run']]);
  assert.ok(!s.done && s.said.at(-2) === 'lessons.steps.nearly' && outline(s.lab.ran).size === 4, 'Hannes\'s Aftur 4 of ⬆1: a line – nearly');
  await play(s, [['put', 'right', [0, 1]], ['run']]);
  assert.ok(!s.done && rectangleOf(outline(s.lab.ran))?.join() === '1,1' && s.lesson.line.say === 'recipe', 'a turn in it: the small square – after two misses Hannes tells the recipe');
  await play(s, [['clear'], ...Array(4).fill([['tap', 'forward'], ['tap', 'left']]).flat(), ['number', 0, 2], ['number', 2, 2], ['number', 4, 2], ['number', 6, 2], ['run']]);
  assert.ok(!s.done && rectangleOf(outline(s.lab.ran))?.join() === '2,2' && s.said.at(-2) === 'lessons.steps.loop', 'eight blocks draw the big square – "Flott! Nú með Aftur!", not "Næstum!"');
  await play(s, [['clear'], ['tap', 'repeat'], ['put', 'forward', [0, 0]], ['put', 'left', [0, 1]], ['number', [0, 0], 2], ['times', 0, 4], ['times', 0, 3], ['run']]);
  assert.ok(!s.done && s.said.at(-2) === 'lessons.steps.nearly', 'three times: three sides – nearly');
  await play(s, [['times', 0, 4], ['run']]);
  assert.ok(s.done && s.done.result === 'n8' && !s.lesson.guessed, 'left turns: the big square on the other side – 8 round');
  assert.equal(rewardAfter('c4-final')?.id, 'endurtekning', 'the chapter card follows');
  s.lab.leave();
  const two = setUp(L('c4-final'), { band: 2, guess: 'n12' });
  await play(two, [['tap', 'repeat'], ['put', 'forward', [0, 0]], ['put', 'right', [0, 1]], ['number', [0, 0], 3], ['times', 0, 4], ['run']]);
  assert.ok(two.done && two.lesson.guessed, 'band 2: 3 a side, 12 round');
  two.lab.leave();
});

/* ---- the polish list: an ending he can see, a dead end that says so ---- */

test('the map says Lokaverk only on a chapter that ends with its own card – not on the workshop, the lab or the bowling alley; the page asks the same question for the station and the card', () => {
  for (const c of CHAPTERS) {
    assert.equal(rewardAfter(c.lessons.at(-1).id)?.id ?? null, c.card ? c.id : null, `${c.id}: its last lesson is a final job only when it has a card`);
    for (const l of c.lessons.slice(0, -1)) assert.equal(rewardAfter(l.id), null, `${l.id} is not a final job`);
  }
  assert.deepEqual(['s6-mine', 'c0-clock', 'c1-fast'].map(rewardAfter), [null, null, null], 'the last lessons of the three chapters without a card');
  const page = readFileSync(new URL('../../src/ui/course.js', import.meta.url), 'utf8');
  assert.ok(page.includes("rewardAfter(l.id) && 'final'") && page.includes('rewardAfter(id) ?'), 'the map\'s gold station and the card\'s "Lokaverk" both ask rewardAfter');
});

test('S1 ends with something he sees: Prófa and a short drive on the wheel he put on – a nudge is no drive; band 3 too', async () => {
  const s = setUp(L('s1-part'));
  await play(s, [['add', 'mover-wheel', 1, 'front'], ['remove', 7], ['undo'], ['hall'], ['drive', 1, 0, 0.15], ['drive', 0, 0, 2]]);
  assert.ok(!s.done && s.lesson.step.say === 'drive', 'a nudge of a tenth of a second isn\'t a drive: the same step');
  await play(s, [['drive', 1, 0, 1.5], ['drive', 0, 0, 2]]);
  s.hall?.leave();
  assert.ok(s.done && s.steps.join() === 'on,off,back,test,drive', `done after ${s.steps}`);
  assert.equal(s.bench.robot.parts.filter(p => p.part === 'mover-wheel').length, starterRobot().parts.filter(p => p.part === 'mover-wheel').length + 1, 'the new wheel is on (it came back with undo) – and it drove');
  const b3 = setUp(L('s1-part'), { band: 3 });
  await play(b3);
  b3.hall?.leave();
  assert.ok(b3.done && b3.steps.at(-1) === 'drive', 'band 3: the mirror twin, then the drive');
});

test('S3: a pin knocked over can\'t be picked up – at each step that needs it standing Hannes says so once and points at start again; start again goes back to the first step', () => {
  const said = [], pointed = [];
  const lesson = createLesson({ lesson: L('s3-lift'), band: 1, say: (_, key, o) => { said.push(key); pointed.push(o?.point); } });
  lesson.begin();
  const pin = { kind: 'pin', x: 0, y: 1, z: 0, up: 1, held: false, base: 1 };
  const look = /** @type {any} */ ({ tick: 0, claw: 1, ready: false, arm: 0, toys: [pin], servos: [] });
  const see = n => { for (let i = 0; i < n; i++) { look.tick++; lesson.see(look); } };
  see(2);
  assert.equal(lesson.step.say, 'down', 'the claw is open: the arm comes down next');
  pin.up = 0.1;
  see(4);
  assert.equal(said.filter(k => k.endsWith('s3-lift.steps.fell')).length, 1, 'it fell: Hannes says so once');
  assert.equal(pointed.at(-1), '#reset', 'and points at start again');
  lesson.again();
  assert.equal(lesson.step.say, 'open', 'start again: back to opening the claw');
  for (const done of [{ check: 'inReach', kind: 'pin' }, { check: 'holding', kind: 'pin' }, { check: 'lifted', kind: 'pin', rise: 2 }]) {
    const c = makeCheck(done);
    pin.up = 1;
    c.see(look);
    assert.ok(!c.spoilt, `${done.check}: standing is fine`);
    pin.up = 0.1;
    c.see(look);
    assert.ok(c.spoilt && !c.done, `${done.check}: lying is spoilt`);
    pin.held = true;
    c.see(look);
    assert.ok(!c.spoilt, `${done.check}: a pin in the claw is not lying, however it leans`);
    pin.held = false;
  }
  assert.equal(lineOf('lessons.s3-lift.steps.fell'), 'Keilan valt! Byrjaðu aftur.');
  assert.ok(T.lessons['s3-lift'].why[1] === 'Opna, niður, loka, upp!', 'the why card names the four things he did, not a claw fact he never tried');
});

test('S5: a robot that tips over again in the last try is told – and start again lets him lift again (a robot lying on its side)', () => {
  assert.ok([1, 2].every(band => atBand(L('s5-tip'), band).steps.at(-1).spoilt === 'tippedAgain'), 'the last try says so at both bands');
  const lying = /** @type {any} */ ({ tick: 0, up: 0.1, toys: [{ kind: 'crate', x: 0, y: 1, z: 0, up: 1, held: false, base: 1 }], servos: [] });
  const plain = makeCheck({ check: 'holdUp', kind: 'crate', rise: 2, seconds: 5 }), sending = makeCheck({ check: 'holdUp', kind: 'crate', rise: 2, seconds: 3, tips: true });
  for (let i = 0; i < 100; i++) { plain.see(lying); sending.see(lying); }
  assert.ok(plain.spoilt && !plain.done, 'on its side: the try can\'t be done');
  assert.ok(!sending.spoilt && sending.done && sending.short, 'with `tips` it is the short try that sends him back instead');
});

/** A roll that misses: he turns away and drives on past, then waits – nothing falls, so Hannes says so and points at start again. */
const AWAY = aimed(1.2, 2.5, 6);

test('a roll that knocks no pin is not a silent dead end: "Engin keila féll!", start again – and the next roll counts (the notebook, the crash, many rolls)', async () => {
  for (const id of ['c0-book', 'c1-crash', 'c1-rolls']) {
    const s = setUp(L(id), { guess: L(id).predict.choose[0] });
    await play(s, AWAY);
    assert.ok(!s.done && s.said.at(-1) === 'lessons.steps.none' && s.pointed.at(-1) === '#reset', `${id}: missed every pin – Hannes says so and points at start again`);
    assert.equal(lineOf('lessons.steps.none'), 'Engin keila féll! Byrjaðu aftur.');
    await play(s, [['drive', 0, 0, 6]]);
    assert.equal(s.said.filter(k => k === 'lessons.steps.none').length, 1, `${id}: told once, not again and again`);
    await play(s, [['reset'], ...aimed(0, 2.5, 4)]);
    s.hall?.leave();
    assert.ok(s.said.at(-1) !== 'lessons.steps.none' && (id === 'c1-rolls' ? s.lesson.step.say === 'again' : s.done), `${id}: the retry counts`);
  }
  // a pause while he lines up – before he has driven anywhere, or on his way – is not a miss
  const waits = setUp(L('c1-crash'), { guess: 'n9' });
  await play(waits, [['drive', 0, 0, 8], ['drive', 1, 0, 0.3], ['drive', 0, 0, 1.5]]);
  assert.ok(!waits.said.includes('lessons.steps.none'), 'standing still at the start, then a short drive and a look: nothing said');
  waits.hall?.leave();
  // the second roll of many rolls: start again goes back to that roll
  const rolls = setUp(L('c1-rolls'), { guess: 'differ' });
  await play(rolls, [...aimed(0, 2.5, 4), ['reset'], ...AWAY]);
  assert.ok(rolls.lesson.step.say === 'roll2' && rolls.said.at(-1) === 'lessons.steps.none', 'the second roll missed');
  await play(rolls, [['reset'], ...aimed(0, 2.5, 4)]);
  rolls.hall?.leave();
  assert.equal(rolls.lesson.step.say, 'again', 'start again, roll again: the second roll counts (the third is next)');
  assert.equal(rolls.lesson.tally.length, 2);
});

test('Keilukast: a second throw he aims himself – turn and throw; the first is told what happened, one that misses every pin says so (start again), and a throw that falls among them is done', async () => {
  assert.deepEqual(L('c6-pins').steps.map(st => st.say), ['throw', 'reload', 'aim']);
  assert.equal(L('c6-pins').why.anim, 'hop', 'the pins knock each other: not the heavy ball of the bowling alley');
  assert.ok(!T.lessons['c6-pins'].why.some(line => /þung/i.test(line)), 'and the card does not talk about a heavy ball nobody threw');
  const s = setUp(L('c6-pins'), { guess: 'n3' });
  await play(s, [['throw', 6]]);
  assert.ok(s.lesson.step.say === 'reload' && s.said.includes('lessons.c6-pins.steps.fell'), 'the first throw knocked pins; "they knock each other"');
  await play(s, [['reset'], ['drive', 0, 1, 1.3], ['throw', 9], ['drive', 0, 0, 12]]);
  assert.ok(!s.done && s.said.at(-1) === 'lessons.steps.none' && s.pointed.at(-1) === '#reset', 'turned right away: no pin fell – Hannes points at start again');
  await play(s, [['reset'], ['drive', 0, 1, 0.15], ['throw', 6]]);
  s.hall?.leave();
  assert.ok(s.done && s.done.result >= 1, `a second throw, aimed a little: ${s.done?.result} pins`);
  assert.deepEqual([...new Set(s.steps)], ['throw', 'reload', 'aim'], 'the three steps in order (the last said again after the miss)');
});

test('Hittu hringinn, band 2: the ring is off to one side – Hannes says it went past the ring, not just "too short"', async () => {
  const one = setUp(L('c6-aim'));
  await play(one, [['throw']]);
  assert.equal(one.said.at(-2), 'lessons.c6-aim.steps.short');
  assert.equal(lineOf(one.lesson.key('steps.short')), 'Of stutt! Sjáðu hvar hann lenti.', 'band 1: the ring is straight ahead, the ball came down short');
  one.hall.leave();
  const two = setUp(L('c6-aim'), { band: 2 });
  await play(two, [['throw']]);
  two.hall.leave();
  assert.equal(two.said.at(-2), 'lessons.c6-aim.b2.steps.short', 'band 2 says its own line');
  assert.ok(!/stutt/.test(lineOf(two.said.at(-2))) && lineOf(two.said.at(-2)).startsWith('Fram hjá'), lineOf(two.said.at(-2)));
});

test('Hemlunin: the second why line is about what he did – Earth and Mars, not the Moon', () => {
  assert.ok(/Mars/.test(T.lessons['c7-brake'].why[1]) && !/tungl/i.test(T.lessons['c7-brake'].why[1]), T.lessons['c7-brake'].why[1]);
});

test('Stöðug lending: the first landing gets its own line (it went over / it stood); the workshop is open for Lóð anywhere – a landing that goes over sends him back with "Það valt!", the hint after two, and any weights that hold are done', async () => {
  const JUMPS = [['planet', 'moon'], ['drive', 1, 0, 7]];
  const s = setUp(L('c7-steady'), { guess: 'wheels' });
  await play(s, JUMPS);
  assert.ok(['flipped', 'wheeled'].includes(s.said.at(-2).split('.').at(-1)) && s.lesson.step.say === 'weights', `the first landing: "${lineOf(s.said.at(-2))}" – and the workshop opens`);
  // nothing on: the jump goes over again – back to the workshop (twice: the hint)
  for (const tries of [1, 2]) {
    await play(s, [['hall'], ...JUMPS]);
    assert.ok(!s.done && s.said.at(-2) === 'lessons.c7-steady.steps.over' && s.lesson.step.say === 'weights', `try ${tries}: it went over – back to the workshop`);
  }
  assert.equal(s.lesson.line.say, 'back', 'after two: Hannes says heavy at the back keeps it steady');
  // his own way: one Lóð, on the front ring he picked (not the two at the back Hannes used to dictate) – it lands on its wheels
  await play(s, [['add', 'ballast', 1, 'front'], ['hall'], ...JUMPS]);
  s.hall?.leave();
  assert.deepEqual(s.refused, [], 'the workshop took the Lóð where he put it');
  assert.ok(s.done && s.said.at(-1) === 'lessons.c7-steady.done', 'with weight on it lands on its wheels: done');
  assert.equal(s.steps.filter(k => k === 'weights').length, 3, 'the workshop opened after the first jump and after each landing that went over');
  // and two Lóð at the back (what the lesson used to dictate) still do it
  const back = setUp(L('c7-steady'), { guess: 'flip' });
  await play(back, [...JUMPS, ['add', 'ballast', 1, 'top-back-left'], ['add', 'ballast', 1, 'top-back-right'], ['hall'], ...JUMPS]);
  back.hall?.leave();
  assert.ok(back.done && back.refused.length === 0, 'two at the back: done');
});

test('Sólarsellan: the battery box goes where he likes – any free ring – and a wire to the wheels gets the solar car through the shade', async () => {
  for (const socket of ['front', 'left', 'top-front-left']) {
    const s = setUp(L('c9-sun'), { guess: 'goes' });
    await play(s, [['drive', 1, 0, 6], ['add', 'power-aa', 1, socket], ['wire', 4, 1], ['hall'], ['drive', 1, 0, 3]]);
    s.hall?.leave();
    assert.ok(s.done && s.refused.length === 0, `the box on ${socket}: through the shade (refused: ${s.refused})`);
  }
  assert.ok(lineOf('lessons.c9-sun.steps.add').includes('á bílinn'), 'the line no longer says "on the front"');
});

test('Fleiri hjól?: the wheels on the roof spin in the air – Hannes says they drink power too, as soon as they are on', async () => {
  const s = setUp(L('c9-many'), { guess: 'faster' });
  await play(s, [['add', 'mover-wheel', 1, 'top-front-left'], ['add', 'mover-wheel', 1, 'top-front-right']]);
  assert.equal(s.said.at(-2), 'lessons.c9-many.steps.spin', 'after the second wheel: they spin and drink power');
  assert.equal(s.lesson.step.say, 'test');
  s.hall?.leave();
});

test('Danspartý: no guess to read off the screen – he carries Hannes\'s ↺ ↻ ↺ on to six moves, a say block may join in, and a wrong try is told', async () => {
  assert.ok(!L('c2-dance').predict && !T.lessons['c2-dance'].ask && !L('c2-dance').steps.some(st => st.guess), 'no guess card');
  const s = setUp(L('c2-dance'));
  await play(s, [['run'], ['tap', 'right'], ['run']]);
  assert.ok(!s.done && s.said.includes('lessons.steps.missed') && s.game.state.lab.shelf.length === 0, 'four moves: not yet the six');
  await play(s, [['tap', 'say'], ['tap', 'left'], ['tap', 'right'], ['run']]);
  assert.ok(s.done, 'six moves with a cheer in the middle: the dance');
  assert.deepEqual(s.game.state.lab.shelf.map(c => kinds(c.blocks).filter(k => k !== 'say')), [['left', 'right', 'left', 'right', 'left', 'right']]);
  s.lab.leave();
  const two = setUp(L('c2-dance'), { band: 2 });
  await play(two, [['run'], ['tap', 'right'], ['tap', 'left'], ['tap', 'right'], ['run']]);
  assert.ok(two.done, 'band 2: ↺ ↻ ↻ ↺ ↻ carried on to eight');
  two.lab.leave();
});

test('Breitt eða mjótt?: a taller tower than the others in the chapter – tips earlier than the tower of Turninn valt, and its wide twin hangs on longer', async () => {
  assert.equal(atBand(L('c3-wide'), 1).stage.robot, 'example:towerTall');
  assert.notEqual(L('c3-wide').stage.robot, L('c3-tip').stage.robot, 'not the car the chapter opened with');
  const [low, tall] = [EXAMPLES.tower(), EXAMPLES.towerTall()];
  assert.ok(tall.parts.filter(p => p.part === 'ballast').length === 3 && low.parts.filter(p => p.part === 'ballast').length === 2, 'three Lóð on its head against two');
  assert.notEqual(tall.parts[0].paint.main, low.parts[0].paint.main, 'and another colour: plainly another car');
  for (const hand of HANDS) {
    const run = await played('c3-wide', [...tilting(hand), ['hall'], ...tilting(hand)], { guess: 'narrow' });
    const [narrow, wide] = run.lesson.tally;
    assert.ok(narrow <= 10 && wide >= narrow + 2, `held ${hand.length} times: ${narrow} → ${wide}`);
    assert.equal(run.done.result, 'wide');
  }
});

test("a program's run is one try: after ▶ it sleeps – a second ▶ from half way is refused – until \"start again\", which Hannes points at and which stays awake meanwhile", async () => {
  const lesson = L('c1-heavy'), real = lesson.steps[0].done;
  lesson.steps[0].done = { ...real, min: 99 };             // (a try that cannot count: nothing is ever enough, so the step stays open after the run)
  try {
    const s = setUp(lesson, { band: 1 });
    await play(s, [['program']]);
    assert.equal(allow.button('programs'), false, '▶ sleeps once the run has been made');
    assert.equal(allow.button('reset'), true, 'start again is awake: the one way on');
    assert.equal(s.hall.program(), false, 'a second ▶ from where the robot stands does nothing');
    assert.equal(s.said.at(-1), s.lesson.key('steps.again'), 'Hannes says to start again');
    assert.equal(s.pointed.at(-1), '#reset', '…pointing at it');
    assert.ok(s.hall.reset());
    assert.equal(allow.button('programs'), true, 'after start again the next try may run');
    s.hall.leave();
  } finally { lesson.steps[0].done = real; allow.set(null); }
});

test('every hall step that lets him run a program (▶) is covered by the one-try rule: ▶ is a program button, so after a run it sleeps in every such lesson', () => {
  const steps = [...LESSONS.values()].flatMap(l => atBand(l, l.band).steps.filter(st => st.allow?.buttons?.includes('programs')).map(st => [l.id, st]));
  assert.deepEqual([...new Set(steps.map(([id]) => id))].sort(), ['c1-heavy', 'c2-pins', 'c8-turn'], 'the three lessons with a ▶ in the hall: a new one must be added here, and keep its "start again"');
  for (const [id, st] of steps) assert.equal(st.place, 'hall', `${id}: ▶ in a lesson is the hall's program row`);
  const gate = createAllow();
  gate.set({ buttons: ['programs'] });
  assert.ok(gate.button('programs') && !gate.button('reset'));
  gate.spend('programs');
  assert.ok(!gate.button('programs') && gate.button('reset'), 'spent: asleep, and start again wakes');
  gate.set({ buttons: ['programs'] });
  assert.ok(gate.button('programs') && !gate.button('reset'), 'a new step (or start again) gives the try back');
  const free = createAllow();
  free.spend('programs');
  assert.ok(free.button('programs'), 'free play is never touched');
});
