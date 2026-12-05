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
import { PARTS } from '../../src/parts/registry.js';
import { CHAPTERS, LESSONS, lessonProblems, bandFor, atBand, nextLesson } from '../../src/learn/course.js';
import { freshLearning, cleanLearning, finished, isDone, noted } from '../../src/learn/progress.js';
import { EXAMPLES, lessonRobot, toolSpot, canLift } from '../../src/learn/stage.js';
import { fromTape, makeCheck } from '../../src/learn/checks.js';
import { allow, createAllow, fits, ALL, BUTTONS } from '../../src/learn/allow.js';
import { guessedRight, canGuess } from '../../src/learn/engine.js';
import { createTape, createStopwatch, shownSeconds } from '../../src/sim/measure.js';
import { createTiltMeter, notchOf, tableSpot, TILT, TOP } from '../../src/sim/tilt.js';
import { balanceOf } from '../../src/workshop/balance.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { freshState, upgrade } from '../../src/core/save.js';
import { createDiary } from '../../src/core/diary.js';
import { dayView, weekView } from '../../src/core/report.js';
import { createRng } from '../../src/core/rng.js';
import { addPart, removePart, turnPart, addWire, removeWire, freeSockets } from '../../src/workshop/edit.js';
import { withPaint } from '../../src/workshop/repaint.js';
import { robotFacts } from '../../src/workshop/facts.js';
import { steer } from '../../src/ui/drive.js';
import { randomRobot } from '../fuzz.mjs';
import { setUp, hallVisit, play } from './lessonrig.mjs';
import { choicePicture, resultPicture } from '../../src/ui/guesses.js';
import { pageHtml } from '../../src/ui/notebook.js';

const L = id => LESSONS.get(id);
const words = line => line.split(/\s+/).filter(w => /\p{L}/u.test(w)).length;
/** Every band a lesson is written for: [record, band]. */
const BANDS = [...LESSONS.values()].flatMap(l => [l.band, ...Object.keys(l.levels ?? {}).map(Number)].map(b => [l, b]));
// every hold button a child could press in the hall (src/ui/drive.js), and the gate name each belongs to
const HOLDS = { up: 'drive', down: 'drive', left: 'drive', right: 'drive', armUp: 'arm', armDown: 'arm', open: 'claw', close: 'claw', boost: 'boost', horn: 'horn', tilt: 'tilt' };

test('every lesson record is sound: its steps (place, gate, check, line), guess, animation and every line it needs', () => {
  const ids = CHAPTERS.flatMap(c => c.lessons.map(l => l.id));
  assert.equal(new Set(ids).size, ids.length, 'lesson ids are unique');
  assert.deepEqual(CHAPTERS.find(c => c.id === 'smidjan').lessons.map(l => l.id), ['s1-part', 's2-servo', 's3-lift', 's4-wire', 's5-tip', 's6-mine']);
  for (const l of LESSONS.values()) {
    assert.deepEqual(lessonProblems(l, T.lessons), [], l.id);
    assert.ok(l.band >= 1 && l.band <= 2, `${l.id}: written for band 1 or 2`);
    assert.ok(Array.isArray(l.solve) && l.solve.length, `${l.id} has a solve`);
  }
  for (const c of CHAPTERS) assert.ok(T.lessons.chapters[c.id]?.name && words(T.lessons.chapters[c.id].intro) <= 7, c.id);
  const broken = { ...L('s1-part'), steps: [{ say: 'nope', place: 'garden', allow: { parts: ['no-part'], buttons: ['fly'], sockets: ['left'] }, done: { check: 'magic' } }], levels: {} };
  assert.deepEqual(lessonProblems(broken, T.lessons).length, 6, 'a broken step is told: place, check, part, socket, button, line');
});

test('every line Hannes says in a lesson is at most 7 words, and the why card is 2 short lines', () => {
  for (const [l, band] of BANDS) {
    const s = setUp(l, { band });
    const keys = [s.lesson.key('hook'), s.lesson.key('done'), ...s.lesson.record.steps.flatMap(st => [st.say, st.after, st.spoilt].filter(Boolean).map(n => s.lesson.key(`steps.${n}`)))];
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
  const held = { up: 1, down: 0, left: 1, right: 0, armUp: 0, armDown: 1, open: 1, close: 0, boost: 1, horn: 1, tilt: 1 };
  assert.deepEqual(steer(held, gate.button, {}), { forward: 1, turn: 1, arm: -1, claw: 1, boost: 1, horn: 1, tilt: 1 }, 'every button counts');
});

/**
 * Try everything outside the open step's allow list (the robot on the workbench and the gate must not change): other
 * parts on every free socket, every part off, every wire, undo, paint, Prófa and every hall button.
 */
function probe(s, where) {
  const { bench } = s, robot = bench.robot, a = allow.now;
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
      if (a.parts.includes(part) && a.sockets.includes(`${f.n}:${f.socket}`)) continue;
      refused(add.robot, `${part} on ${f.n}:${f.socket}`);
    }
  }
  for (const p of robot.parts) if (Array.isArray(p.on) && !a.remove.includes(p.n)) refused(removePart(robot, p.n).robot, `taking ${p.n} off`);
  for (const p of robot.parts) refused(turnPart(robot, p.n), `turning ${p.n}`);
  refused(withPaint(robot, robot.parts.map(p => p.n), { main: 'ruby' }), 'paint');
  for (const from of robot.parts) for (const to of robot.parts) if (!a.wires.includes(`${from.n}:${to.n}`)) refused(addWire(robot, from.n, to.n), `a wire ${from.n}→${to.n}`);
  for (const w of robot.wires) refused(removeWire(robot, w.from, w.to), 'pulling a wire out');
  if (!a.buttons.includes('undo')) { assert.equal(bench.undo(), false, `${where}: undo`); assert.equal(bench.robot, robot); }
  for (const name of ['build', 'wires', 'paint', 'garage', 'course', 'back', 'dance', 'planets', 'garden', 'tidy', 'plugs', 'wish', 'gift', 'hannes', 'boost', 'horn']) {
    assert.equal(allow.button(name), false, `${where}: ${name} sleeps`);
  }
  for (const [key, name] of Object.entries(HOLDS)) {
    const input = steer({ [key]: 1 }, allow.button, {});
    if (!a.buttons.includes(name)) assert.ok(Object.values(input).every(v => v === 0), `${where}: ${key} does nothing`);
  }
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
    assert.ok(s.done, `${l.id} band ${band} is done (steps: ${s.steps.join(' > ')})`);
    assert.deepEqual(s.steps, record.steps.map(st => st.say), `${l.id} band ${band}: every step in order`);
    assert.deepEqual(s.refused, [], `${l.id} band ${band}: its own solution is never refused`);
    assert.equal(s.said.at(-1), `lessons.${l.id}.done`, 'the last line is the idea in words');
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
  ];
  for (const l of LESSONS.values()) {
    for (const seed of [1, 2]) {
      const rng = createRng(`${l.id}:${seed}`), s = setUp(l);
      let index = s.lesson.index;
      for (let i = 0; i < 40 && !s.done; i++) {
        const before = s.bench.robot, step = s.lesson.step, a = allow.now;
        await play(s, [rng.pick(ACTIONS)]);
        const after = s.bench.robot;
        const lent = !!s.lesson.step?.robot && after.id !== before.id;   // (a step that opened brought Hannes's own robot)
        assert.ok(after === before || fits(a, before, after) || lent || (a.buttons.includes('undo')), `${l.id} seed ${seed}: a change outside step ${step.say}`);
        assert.ok(s.lesson.index <= index + 1 || s.done, `${l.id}: steps open one by one`);
        index = s.lesson.index;
        if (!s.done) assert.equal(s.game.saves, 0, 'nothing saved before it is done');
      }
      s.hall?.leave();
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

test('chapter 0, the tape: a drive is measured from where the front stood to where it stopped; the flag guess goes with it', async () => {
  // a drive measured: he stands a moment, drives at the pins and lets go
  const tape = setUp(L('c0-tape'), { guess: 'f7' });
  await play(tape, [['drive', 0, 0, 0.2]]);
  const start = frontNow(tape);
  await play(tape, [['drive', 1, 0, 1.2], ['drive', 0, 0, 3]]);
  assert.ok(tape.done, 'measured once it stood still');
  assert.equal(tape.done.result, squaresBetween(start, frontNow(tape)), 'the tape counts the whole squares from the start to where it stopped');
  assert.ok(tape.done.result >= 5 && tape.done.result <= 8, `to the pins: ${tape.done.result} squares`);
  assert.equal(tape.lesson.guessed, Math.abs(7 - tape.done.result) <= 1, 'a flag a square off still counts as a good guess');
  assert.deepEqual(tape.game.state.learning.pages.at(-1), { l: 'c0-tape', d: '2026-12-04', g: 'f7', r: tape.done.result }, 'the notebook keeps the flag beside the tape');
  tape.hall.leave();

  // a nudge (less than 2 squares) is measured but doesn't end it: the next stop measures again from the start
  const nudge = setUp(L('c0-tape'));
  await play(nudge, [['drive', 0, 0, 0.2]]);
  const pad = frontNow(nudge);
  await play(nudge, [['drive', 1, 0, 0.12], ['drive', 0, 0, 2]]);
  assert.equal(nudge.done, null, 'a nudge is not the drive');
  await play(nudge, [['drive', 1, 0, 0.6], ['drive', 0, 0, 3]]);
  assert.equal(nudge.done.result, squaresBetween(pad, frontNow(nudge)), 'measured from the start pad, not from the nudge');
  nudge.hall.leave();

  // a wobbly stop: he taps forward again and again (never still for a second) – measured only where it really stops
  const wobbly = setUp(L('c0-tape'));
  await play(wobbly, [['drive', 0, 0, 0.2]]);
  const from = frontNow(wobbly);
  await play(wobbly, [['drive', 1, 0, 0.5], ...Array.from({ length: 4 }, () => [['drive', 0, 0, 0.5], ['drive', 1, 0, 0.08]]).flat()]);
  assert.equal(wobbly.done, null, 'still creeping: no measurement yet');
  await play(wobbly, [['drive', 0, 0, 3]]);
  assert.equal(wobbly.done.result, squaresBetween(from, frontNow(wobbly)), 'measured where it finally stood still');
  wobbly.hall.leave();

  // a restart: half way he presses "start again" – the tape starts over on the pad
  const again = setUp(L('c0-tape'));
  await play(again, [['drive', 0, 0, 0.2]]);
  const home = frontNow(again);
  await play(again, [['drive', 1, 0, 0.9], ['reset'], ['drive', 0, 0, 0.5]]);
  assert.ok(Math.hypot(frontNow(again).x - home.x, frontNow(again).z - home.z) < 0.5, 'back on the pad');
  assert.equal(again.done, null);
  await play(again, [['drive', 1, 0, 0.6], ['drive', 0, 0, 3]]);
  assert.equal(again.done.result, squaresBetween(home, frontNow(again)), 'measured from the pad after the restart');
  assert.ok(again.done.result < tape.done.result, 'the short drive after the restart, not the long one before it');
  again.hall.leave();

  // the same drive twice measures the same (the physics and the tape count steps, never a clock)
  const twice = [];
  for (let i = 0; i < 2; i++) {
    const s = setUp(L('c0-tape'));
    await play(s, [['drive', 1, 0, 0.7], ['drive', 0, 0, 0.3], ['drive', 0, -1, 0.3], ['drive', 1, 0, 0.4], ['drive', 0, 0, 3]]);
    twice.push(s.done);
    s.hall.leave();
  }
  assert.deepEqual(twice[0], twice[1]);
});

test('chapter 0, the stopwatch: on its own course it starts as the robot moves off and stops by itself at the finish line', async () => {
  const clock = setUp(L('c0-clock'), { guess: 'n3' });
  await play(clock, [['drive', 0, 0, 0.2]]);
  const start = frontNow(clock);
  assert.ok(Math.abs(start.x - LAYOUT.finish.start.pos[0]) < 0.5 && start.z > LAYOUT.finish.z + 20,
    `the robot starts on the course, the line 20 units and more ahead (${start.x.toFixed(1)}, ${start.z.toFixed(1)})`);
  await play(clock);
  assert.equal(clock.done.result, 2, 'full speed to the line: about two seconds (long enough to watch)');
  assert.equal(clock.lesson.guessed, true, 'his guess (3 seconds: 2 to 5) matched');
  assert.ok(clock.hall.look.look.fz <= LAYOUT.finish.z + 0.3, 'stopped as its front reached the line');
  clock.hall.leave();

  // he stops short of the line for 2 seconds, then drives on: the clock kept running
  const pause = setUp(L('c0-clock'), { guess: 'n3' });
  await play(pause, [['drive', 1, 0, 0.5], ['drive', 0, 0, 2], ['drive', 1, 0, 3]]);
  assert.equal(pause.done.result, 4, 'the pause is counted');
  assert.equal(pause.lesson.guessed, true);
  pause.hall.leave();

  // he stands short of it longer (3 s and more): the clock waits again and times the next go from where it stood
  const wait = setUp(L('c0-clock'));
  await play(wait, [['drive', 1, 0, 0.5], ['drive', 0, 0, 4], ['drive', 1, 0, 3]]);
  assert.equal(wait.done.result, 1, 'timed from the second go');
  wait.hall.leave();

  // a restart half way: the robot is back at the course's start and the clock starts again from 0
  const again = setUp(L('c0-clock'));
  await play(again, [['drive', 1, 0, 0.8], ['reset'], ['drive', 0, 0, 1]]);
  assert.ok(Math.hypot(frontNow(again).x - start.x, frontNow(again).z - start.z) < 0.5, 'back at the course start');
  await play(again, [['drive', 1, 0, 3]]);
  assert.equal(again.done.result, 2);
  again.hall.leave();

  assert.deepEqual(atBand(L('c0-clock'), 1).stage.tools, { clock: 'ring' }, 'band 1: a circle that fills');
  assert.deepEqual(atBand(L('c0-clock'), 2).stage.tools, { clock: 'seconds' }, 'band 2: whole seconds');
  const s = setUp(L('c0-clock'), { band: 2 });
  assert.deepEqual(s.session.hall().tools, { clock: 'seconds' }, 'the hall is told which tools to set out');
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

  // the flag: a guess of squares, good when it is at most one square off
  const record = L('c0-tape');
  assert.ok(canGuess(record.predict, 'f7') && canGuess(record.predict, 'f12') && !canGuess(record.predict, 'n6') && !canGuess(record.predict, 'fx'));
  assert.deepEqual([4, 5, 6, 7, 8].map(r => guessedRight(record, 'f6', r)), [false, true, true, true, false]);
  assert.ok(!canGuess(L('c0-clock').predict, 'f3'), 'a card guess takes only its choices');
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
  assert.deepEqual(bowling.lessons.map(l => l.id), ['c1-crash', 'c1-rolls', 'c1-domino', 'c1-bowler', 'c1-fast', 'c1-heavy']);
  assert.ok(bowling.first === CHAPTERS[1].first + CHAPTERS[1].lessons.length, 'its first station is number 4, after the lab\'s 1–3');
  assert.ok(bowling.lessons.every(l => LESSONS.get(l.id) === l && l.chapter === 'keiluhollin'));
  assert.equal(nextLesson('c0-book'), null, 'a chapter\'s last lesson leads to no other chapter\'s');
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
  await play(s, [...aimed(-0.2, 2, 3), ['reset'], ...aimed(-0.05, 2, 3)]);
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

test('chapter 1, heavy or light (the Lokaverk): the beach ball, then Hannes\'s heavy ball – the heavy one mostly knocks more, and it is his prize', async () => {
  const s = setUp(L('c1-heavy'), { guess: 'heavy' });
  await play(s, aimed(0.05, 0.75, 10));
  const ballAt = s.hall.staged.map(t => LAYOUT.toys[t.i].kind);
  assert.deepEqual(ballAt, ['ball'], 'first the beach ball in front of the robot');
  await play(s, [['reset'], ['drive', 0, 0, 0.1]]);
  const heavy = s.hall.staged.map(t => LAYOUT.toys[t.i].kind), i = LAYOUT.toys.findIndex(t => t.kind === 'ball');
  const beach = s.hall.toys.list[i].body.translation();
  assert.deepEqual(heavy, ['heavyBall'], 'after "start again" Hannes\'s heavy ball is set out in its place');
  assert.ok(Math.hypot(beach.x - LAYOUT.toys[i].pos[0], beach.z - LAYOUT.toys[i].pos[2]) < 0.1, 'and the beach ball is back on its spot by the goal');
  await play(s, aimed(0.05, 0.75, 10));
  s.hall?.leave();
  assert.deepEqual(s.steps, ['light', 'swap', 'heavy']);
  assert.ok(s.done && s.done.result === 'heavy' && s.lesson.guessed, `the heavy ball knocked more (${s.lesson.tally})`);
  assert.equal(L('c1-heavy').prize, 'heavyBall', 'the heavy ball is his once it is done (the hall sets it out: course.won)');
  assert.equal(CHAPTERS[2].lessons.at(-1).id, 'c1-heavy', 'it is the chapter\'s last lesson, the Lokaverk');
  // a child's uneven pushes, the same for both balls
  const results = [];
  for (const [turn, hold] of [[0, 0.6], [0.05, 0.75], [-0.08, 0.7], [0.1, 0.85], [-0.05, 0.9]]) {
    const run = await played('c1-heavy', [...aimed(turn, hold, 10), ['reset'], ...aimed(turn, hold, 10)], { guess: 'light' });
    assert.ok(run.done && run.lesson.tally.length === 2, `turned ${turn} s, pushed ${hold} s: done (${run.lesson.tally})`);
    results.push(run.done.result);
  }
  assert.ok(results.filter(r => r === 'heavy').length >= 4, `the heavy ball knocked more nearly every time (${results})`);
  assert.ok(lessonProblems({ ...L('c1-heavy'), prize: 'crate' }, T.lessons).some(p => p.includes('no prize toy')), 'a prize must be a prize toy of the hall');
});

test('the knocked and restarted checks on their own: falls counted once settled, touches only while a toy stands straight', () => {
  /** A look with the robot's front at (0, fz) and dominoes at z 0, −2, −4 leaning `ups`. */
  const look = (fz, ups) => /** @type {any} */ ({ fx: 0, fz, toys: ups.map((up, i) => ({ kind: 'domino', x: 0, z: -2 * i, y: 1, up })) });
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
  const lane = (fz, bz) => /** @type {any} */ ({ fx: 0, fz, toys: [{ kind: 'ball', x: 0, z: bz, y: 1, up: 1 }, ...[0, 1, 2].map(i => ({ kind: 'pin', x: i - 1, z: -10, y: 1.5, up: 1 }))] });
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

test('chapter 3, Sterkur grunnur, comes after the bowling alley on the course map: its stations go on from 10, every lesson in it', () => {
  assert.deepEqual(CHAPTERS.map(c => c.id), ['smidjan', 'stofan', 'keiluhollin', 'grunnur']);
  const base = CHAPTERS[3];
  assert.deepEqual(base.lessons.map(l => l.id), ['c3-tip', 'c3-legs', 'c3-low', 'c3-wide', 'c3-weird']);
  assert.equal(base.first, CHAPTERS[2].first + CHAPTERS[2].lessons.length, 'its first station is number 10, after the bowling alley\'s 4–9');
  assert.ok(base.lessons.every(l => LESSONS.get(l.id) === l && l.chapter === 'grunnur' && l.band === 1), 'every lesson works at band 1');
  assert.equal(T.lessons.chapters.grunnur.name, 'Sterkur grunnur');
  assert.ok(lessonProblems({ ...L('c3-wide'), steps: [{ ...L('c3-wide').steps[1], robot: 'example:nope' }] }, T.lessons).some(p => p.includes('no ready robot')), 'a step\'s robot must be one of Hannes\'s');
  // the tilt table stays in the hall once a lesson with it is done (the kit: its stage's tools)
  const s = setUp(L('c3-tip'));
  assert.ok(['c3-tip', 'c3-low', 'c3-wide'].every(id => s.session.plan(id).stage.tools.table));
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

test('chapter 3, the tilt meter on its own: notches of 5°, a bump is not a tip, a tip is kept with its notch, a robot that holds to the top holds', () => {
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
  assert.ok(held.done && held.at === TOP && !held.tipped, 'stood at the top for two seconds: it held');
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

test('chapter 3, wide or narrow: Hannes sets the tower car\'s wheels out wide (one change) – it hangs on longer, and the weight view\'s shape grows', async () => {
  for (const hand of HANDS) {
    const run = await played('c3-wide', [...tilting(hand), ['hall'], ...tilting(hand)], { guess: 'wide' });
    const [narrow, wide] = run.lesson.tally;
    console.log(`  held ${hand.length} times: narrow tipped at notch ${narrow}, wide at ${wide}`);
    assert.ok(run.done && wide >= narrow + 2, `${narrow} → ${wide}`);
    assert.deepEqual([run.done.result, run.lesson.guessed], ['wide', true]);
  }
  const s = setUp(L('c3-wide'));
  await play(s, tilting([16]));
  assert.equal(s.bench.robot.id, 'lesson-tower-wide', 'Hannes swapped in the wide car');
  const [narrow, wide] = [EXAMPLES.tower(), EXAMPLES.towerWide()].map(r => balanceOf(buildRobot(r, () => {})));
  /** How wide the weight view's support shape is (across the robot). */
  const across = b => Math.max(...b.support.map(p => p[0])) - Math.min(...b.support.map(p => p[0]));
  assert.ok(across(wide) > across(narrow) * 1.4 && Math.abs(wide.com.y - narrow.com.y) < 0.3, `the same height of weight on a shape ${across(narrow).toFixed(1)} → ${across(wide).toFixed(1)} wide`);
  await play(s, [['hall'], ['reset'], ...tilting([16])]);
  s.hall?.leave();
  assert.equal(s.bench.robot.id, 'lesson-tower-wide', 'start again in the second try keeps the wide car');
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
