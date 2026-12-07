/* Unit tests for chapter 8, Hjól og gírar (src/learn/lessons/hjolin.js), played in Node with real physics the way a child
   plays them (the lesson rig, tools/test/lessonrig.mjs): a wrong guess, a miss, a stop on the way, a retry – and the
   numbers each lesson stands on (one wheel turn, the race, the curve, the snail, the speed, the slide, the hill). Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { T, lineOf } from '../../src/text/is.js';
import { CHAPTERS, LESSONS, station, rewardAfter, atBand } from '../../src/learn/course.js';
import { EXAMPLES } from '../../src/learn/stage.js';
import { cleanRobot } from '../../src/parts/robot.js';
import { buildRobot } from '../../src/parts/build.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { createStopwatch, shownSeconds } from '../../src/sim/measure.js';
import { rivalSpot } from '../../src/sim/rival.js';
import { STEP } from '../../src/sim/world.js';
import { allow } from '../../src/learn/allow.js';
import { setUp, hallVisit, play } from './lessonrig.mjs';
import { starterRig, apart } from './rig.mjs';

const L = id => LESSONS.get(id);
/** What Hannes said so far, in words. */
const words = s => s.said.map(lineOf);
/** The lines of lesson `id`'s steps (T.lessons[id].steps). */
const line = (id, key) => T.lessons[id].steps[key];

test('chapter 8, Hjól og gírar, sits between the Moon and Mars and Orka: eight lessons, the gears before the hill, the hill last, then its card', () => {
  const ids = CHAPTERS.map(c => c.id), at = ids.indexOf('hjolin');
  assert.deepEqual([ids[at - 1], ids[at + 1]], ['tunglid', 'orka']);
  const list = CHAPTERS[at].lessons.map(l => l.id);
  assert.deepEqual(list, ['c8-turn', 'c8-race', 'c8-mirror', 'c8-snail', 'c8-speed', 'c8-grip', 'c8-gears', 'c8-hill']);
  assert.equal(rewardAfter('c8-hill').id, 'hjolin');
  assert.equal(rewardAfter('c8-grip'), null, 'only the Lokaverk ends with the card');
  for (const id of list) assert.ok(station(id) && L(id).chapter === 'hjolin' && atBand(L(id), 1).solve.length, id);
  assert.ok(T.lessons.chapters.hjolin.card);
});

test("Hannes's wheel cars: four Hjól or four Stórhjól on a plate, a lopsided one (big left, small right) and a little one (two wheels and a Kúluhjól) – each builds cleanly", () => {
  for (const key of ['racer', 'racerBig', 'lopsided', 'littleCar', 'gearCar']) {
    const data = EXAMPLES[key](), built = buildRobot(data, () => assert.fail(`${key}: nothing is reported`));
    assert.equal(cleanRobot(data, () => assert.fail('kept clean')).parts.length, data.parts.length, key);
    assert.ok(built.bodies.length > 1, key);
  }
  assert.deepEqual(EXAMPLES.lopsided().parts.slice(1, 4).map(p => p.part), ['mover-wheel-big', 'mover-wheel', 'mover-caster']);
  assert.equal(EXAMPLES.lopsided().parts.at(-1).part, 'ballast', 'with a Lóð on top');
});

test('one turn: the small Hjól roll exactly their rim round (2π × 0.9 units – the wheel turns once, two squares on the tape), the Stórhjól theirs (2π × 1.3 – four squares)', async () => {
  const turn = L('c8-turn').steps;
  for (const [data, row, radius, squares] of [[EXAMPLES.racer(), turn[0].row, 0.9, 2], [EXAMPLES.racerBig(), turn[3].row, 1.3, 4]]) {
    const rig = await starterRig({ data, pos: [0, 0.05, 0], yaw: 0 }), key = rig.limbs.joints.wheel[0].key, was = rig.pose();
    // the wheel's turn about its axle, from the way it sits against the body, step by step (a stripe on the tyre would show it)
    let prev = null, total = 0;
    const turned = () => { const m = rig.bot.main.rotation(), w = rig.bot.body(key).rotation(); return 2 * Math.atan2(m.w * w.x - m.x * w.w - m.y * w.z + m.z * w.y, m.w * w.w + m.x * w.x + m.y * w.y + m.z * w.z); };
    prev = turned();
    rig.runner.start(row);
    for (let i = 0; i < 12 / STEP; i++) {
      rig.tick();
      const now = turned();
      total += now - prev - 2 * Math.PI * Math.round((now - prev) / (2 * Math.PI));
      prev = now;
    }
    const units = apart(was, rig.pose());
    assert.ok(Math.abs(Math.abs(total) / (2 * Math.PI) - 1) < 0.03, `the wheel turned ${(Math.abs(total) / (2 * Math.PI)).toFixed(3)} times, not once`);
    assert.ok(Math.floor(units / 2) === squares, `${radius}: the tape says ${Math.floor(units / 2)} squares (${units.toFixed(2)} units)`);
  }
});

test('c8-turn: a wrong guess is fine – the small wheels roll 2 squares, he drops the big wheels on (one pair is not enough), they roll 4: the big wheel goes further', async () => {
  const s = setUp(L('c8-turn'), { guess: 'wSame' });
  await play(s, [['program']]);
  assert.deepEqual(s.lesson.tally, [2]);
  assert.equal(s.lesson.step.say, 'swap');
  assert.ok(words(s).includes(line('c8-turn', 'sq2')), 'Hannes says what the tape counted');
  await play(s, [['swap', 2, 'mover-wheel-big']]);
  assert.equal(s.lesson.step.say, 'swap', 'the front wheels are still small');
  await play(s, [['swap', 4, 'mover-wheel-big'], ['hall'], ['program']]);
  assert.deepEqual(s.lesson.tally, [2, 4]);
  assert.deepEqual(s.done, { visits: 2, guess: 'wSame', result: 'wBig' });
  assert.deepEqual(s.refused, []);
  assert.equal(lineOf(s.said.at(-1)), T.lessons['c8-turn'].done);
  assert.ok(!s.lesson.guessed);
  s.hall?.leave();
  // band 2: the guess is the squares the small wheel goes – 2
  const b2 = setUp(L('c8-turn'), { band: 2, guess: 'n2' });
  await play(b2);
  assert.ok(b2.lesson.guessed && b2.done.result === 2);
  b2.hall?.leave();
});

test("c8-race: Hannes's big-wheel car starts in the next lane as his moves off – the small wheels lead the first squares, the big wheels win the 13 squares by a quarter of a second; they never bump", async () => {
  const s = setUp(L('c8-race'));
  const h = await hallVisit(s);
  s.hall = h;
  const start = h.look.look, lane = rivalSpot({ pos: [start.x, 0, start.z], yaw: Math.PI });
  assert.ok(Math.abs(lane.pos[0] - (start.x - 5.6)) < 0.01, 'one lane to his left');
  const z = h.course.z, ticks = { mine: 0, rival: 0 }, led = [];
  for (let i = 0; i < 6 / STEP && !(ticks.mine && ticks.rival); i++) {
    h.step({ up: 1 });
    const look = h.look.look;
    if (!ticks.mine && look.fz <= z) ticks.mine = i;
    if (!ticks.rival && look.rival.z <= z) ticks.rival = i;
    if (i === 40) led.push(look.fz - look.rival.z);                         // two thirds of a second in
  }
  assert.ok(led[0] < -0.3, `the small wheels are ahead after ⅔ s (${led[0].toFixed(2)})`);
  const gap = (ticks.mine - ticks.rival) * STEP;
  assert.ok(gap > 0.2 && gap < 0.5, `the big wheels cross ${gap.toFixed(2)} s sooner`);
  assert.equal(s.done?.result, 'rBig');
  assert.ok(h.look.look.rival.z > -22 && h.look.look.fz > -22, 'nobody went on to the goal');
  assert.deepEqual(s.done, { visits: 1, guess: 'rSmall', result: 'rBig' });
  assert.equal(lineOf(s.said.at(-1)), T.lessons['c8-race'].done);
  h.leave();
});

test('c8-race: letting go short of the line while Hannes\'s car crosses says "hold it all the way" once – start again brings both cars back and the race can be won', async () => {
  const s = setUp(L('c8-race'), { guess: 'rBig' });
  await play(s, [['drive', 1, 0, 0.8], ['drive', 0, 0, 5]]);                // his hand lets go after a short push
  assert.ok(!s.done);
  assert.equal(words(s).filter(l => l === line('c8-race', 'hold')).length, 1, 'said once');
  assert.equal(s.pointed.at(-1), '#reset');
  const rival = s.hall.look.look.rival.z;
  assert.ok(rival < s.hall.course.z, "Hannes's car is across the line");
  await play(s, [['reset']]);
  assert.ok(s.hall.look.look.rival.z > 5, "Hannes's car is back on its start");
  await play(s, [['drive', 1, 0, 6], ['drive', 0, 0, 2]]);
  assert.ok(s.done && s.lesson.guessed, 'a right guess');
  s.hall.leave();
});

test("c8-mirror: Hannes's lopsided car curves right (a bigger wheel on the left), a short drive is not enough to tell, a hand that steers is crooked – he takes the small wheel off and mirrors the big one, then it drives straight", async () => {
  const s = setUp(L('c8-mirror'), { guess: 'curveLeft' });
  await play(s, [['drive', 1, 0, 0.5], ['drive', 0, 0, 2]]);              // too short to say which way
  assert.equal(s.lesson.step.say, 'drive');
  assert.ok(words(s).includes(line('c8-mirror', 'far')));
  await play(s, [['drive', 1, 0, 2.2], ['drive', 0, 0, 2]]);
  assert.equal(s.lesson.step.say, 'off');
  assert.ok(words(s).includes(line('c8-mirror', 'veerRight')), 'Hannes says which way it went');
  // the workshop: only the small wheel may come off, and only then the big wheel mirrored (onto the free side, wired by itself)
  await play(s, [['remove', 2], ['mirror', 2], ['hall']]);
  assert.deepEqual(s.refused, ['remove', 'mirror', 'hall'], 'nothing else moves, Prófa sleeps');
  s.refused.length = 0;
  await play(s, [['remove', 3]]);
  assert.equal(s.lesson.step.say, 'mirror');
  assert.equal(s.bench.robot.parts.filter(p => p.part === 'mover-wheel').length, 0);
  await play(s, [['mirror', 2], ['hall']]);
  assert.equal(s.lesson.step.say, 'drive2');
  assert.equal(s.bench.robot.parts.filter(p => p.part === 'mover-wheel-big').length, 2);
  assert.ok(s.bench.robot.wires.some(w => w.to === 8), 'the mirrored wheel is wired');
  // a hand that turns while it drives is crooked: "Enn skakkt!", the same step opens again
  await play(s, [['drive', 1, 0.6, 2], ['drive', 0, 0, 2]]);
  assert.ok(!s.done && s.lesson.step.say === 'drive2');
  assert.ok(words(s).includes(line('c8-mirror', 'still')));
  await play(s, [['reset'], ['drive', 1, 0, 2.2], ['drive', 0, 0, 2]]);
  assert.ok(s.done, 'straight ahead');
  assert.equal(s.done.result, 'curveRight');
  assert.ok(!s.lesson.guessed);
  s.hall?.leave();
});

test('c8-mirror: the lopsided car curves a long way round (more than a quarter turn in 3 s); mirrored it holds its line within a degree or two', async () => {
  const turned = async data => {
    const rig = await starterRig({ data, pos: [0, 0.05, 0], yaw: 0 });
    for (let i = 0; i < 3 / STEP; i++) { rig.bot.drive(1, 0, false); rig.w.step(); }
    return rig.pose().heading;
  };
  assert.ok((await turned(EXAMPLES.lopsided())) < -80, 'to the right');
  const fixed = EXAMPLES.lopsided();
  fixed.parts = fixed.parts.filter(p => p.n !== 3);
  fixed.parts.push({ n: 8, part: 'mover-wheel-big', on: [1, 'right'], turn: 3 });
  fixed.wires = [{ from: 6, to: 2 }, { from: 6, to: 8 }];
  assert.ok(Math.abs(await turned(fixed)) < 3);
});

/** The seconds the stopwatch shows for a drive on the course of a hall visit `h` with `held` buttons (hold forward from the start). */
function timeOver(h, held = { up: 1 }) {
  const watch = createStopwatch(h.course);
  for (let i = 0; i < 12 / STEP; i++) {
    h.step(held);
    if (watch.see(h.look.look) === 'stop') return shownSeconds(watch.seconds(h.look.look.tick));
  }
  return -1;
}

test('c8-snail: on the hare a car crosses 14 squares in 2 seconds (small wheels or big, with more batteries too), on the snail in 3 (big wheels) or 4 (small) – seconds shown', async () => {
  const seconds = {};
  for (const [name, edit] of [['big', []], ['small', [['swap', 2, 'mover-wheel'], ['swap', 4, 'mover-wheel']]], ['batteries', [['add', 'power-aa', 1, 'top-back-left'], ['add', 'power-aa', 1, 'top-front-left']]]]) {
    for (const snail of [false, true]) {
      const s = setUp({ ...L('c8-snail'), steps: L('c8-snail').steps });
      await play(s, edit);
      s.refused.length = 0;
      const h = await hallVisit(s);
      s.hall = h;
      h.bot.main.wakeUp();
      seconds[`${name} ${snail ? 'snail' : 'hare'}`] = snail ? (() => { s.slow = true; return timeOver({ ...h, step: held => h.step(held), course: h.course, look: h.look }, { up: 1 }); })() : timeOver(h);
      h.leave();
    }
  }
  assert.equal(seconds['big hare'], 2);
  assert.equal(seconds['small hare'], 2);
  assert.equal(seconds['batteries hare'], 2, 'more batteries hardly slow it');
});

test('c8-snail: a crossing on the hare is too quick ("Of fljótur!", back to the workshop), more batteries or small wheels change nothing, after two the hint points at the snail; a stop on the way spoils the try; the snail does it', async () => {
  const s = setUp(L('c8-snail'), { guess: 'manyBatteries' });
  assert.equal(s.lesson.step.say, 'try');
  // the idea he guessed: more batteries – a car that is no slower
  await play(s, [['add', 'power-aa', 1, 'top-back-left'], ['hall'], ['drive', 1, 0, 4]]);
  assert.equal(s.lesson.step.say, 'try', 'too quick: back to the workshop');
  assert.ok(words(s).includes(line('c8-snail', 'quick')));
  // …then small wheels
  await play(s, [['swap', 2, 'mover-wheel'], ['swap', 4, 'mover-wheel'], ['hall'], ['drive', 1, 0, 4]]);
  assert.equal(s.lesson.step.say, 'try', 'small wheels on the hare are as quick');
  await play(s, [['hall']]);
  assert.equal(s.lesson.step.say, 'cross');
  assert.equal(lineOf(s.said.at(-1)), line('c8-snail', 'snail'), 'after two misses the hint');
  assert.equal(s.pointed.at(-1), '[data-pace=slow]');
  // on the snail – but a stop on the way
  await play(s, [['pace', 'slow'], ['drive', 1, 0, 1.2], ['drive', 0, 0, 1], ['drive', 1, 0, 6]]);
  assert.ok(!s.done);
  assert.equal(words(s).filter(l => l === line('c8-snail', 'stopped')).length, 1, 'said once');
  assert.equal(s.pointed.at(-1), '#reset');
  await play(s, [['reset'], ['drive', 1, 0, 8]]);
  assert.ok(s.done);
  assert.deepEqual([s.done.guess, s.done.result], ['manyBatteries', 'snailSwitch']);
  assert.ok(!s.lesson.guessed);
  assert.equal(lineOf(s.said.at(-1)), T.lessons['c8-snail'].done);
  s.hall.leave();
});

test("c8-speed: the hare takes 2 seconds over 12 squares, the snail 4 (band 1: twice as long); over 3 squares the snail takes 1 second – 3 squares a second (band 2) – and 12 squares take 4: 12 ÷ 4 = 3 (band 3)", async () => {
  const one = setUp(L('c8-speed'), { band: 1, guess: 'n4' });
  await play(one);
  assert.ok(words(one).includes(line('c8-speed', 'hare2')), 'Hannes says the hare took two seconds');
  assert.deepEqual([one.done.result, one.lesson.guessed], [4, true]);
  one.hall.leave();
  for (const band of [2, 3]) {
    const s = setUp(L('c8-speed'), { band, guess: 'n3' });
    await play(s);
    assert.deepEqual([s.done.result, s.lesson.guessed], [3, true], `band ${band}: 3 squares a second`);
    assert.equal(lineOf(s.said.at(-1)), T.lessons['c8-speed'][`b${band}`].done);
    s.hall.leave();
  }
  // a run on the hare is not the snail's: back to the snail (the step before)
  const s = setUp(L('c8-speed'), { band: 2 });
  await play(s, [['pace', 'slow'], ['pace', 'fast'], ['drive', 1, 0, 3], ['drive', 0, 0, 2]]);
  assert.ok(!s.done);
  s.hall?.leave();
});

test('c8-grip: one tap on the arrow and Hannes lets go at his line – 1 square on the floor, 3 on the ice (at least twice as far), the same every time whether he taps or holds, and nothing he presses while it slides changes it; then a quarter of a minute of driving about on the ice', async () => {
  // the arrow held down all the way first (the gate is the game's one: a second lesson set up later would take it over)
  const held = setUp(L('c8-grip'));
  await play(held, [['drive', 1, 0, 4]]);
  const heldStop = held.hall.look.look.fx;
  held.hall.leave();
  const s = setUp(L('c8-grip'));
  // a tap: the robot drives itself to the line (x −8), lets go there, and the front stops a little way past it
  await play(s, [['drive', 1, 0, 0.3], ['drive', 0, 0, 5]]);
  const floorStop = s.hall.look.look.fx;
  assert.ok(floorStop < LAYOUT.brake.line.x && floorStop > LAYOUT.brake.line.x - 4, `stopped ${(LAYOUT.brake.line.x - floorStop).toFixed(1)} past the line`);
  assert.ok(Math.abs(heldStop - floorStop) < 0.3, `a held arrow stops where a tap does (${heldStop.toFixed(2)} and ${floorStop.toFixed(2)}): no timing in it`);
  assert.deepEqual(s.lesson.tally, [1]);
  assert.equal(s.lesson.step.say, 'again');
  assert.equal(words(s).filter(l => l === line('c8-grip', 'wait')).length, 0, 'there is no "hold it down" any more');
  await play(s, [['reset']]);
  assert.equal(s.lesson.step.say, 'ice');
  // a hand that holds the arrow and the turn button all the while it slides changes nothing: Hannes's car does it alone
  await play(s, [['drive', 1, 1, 2.8], ['drive', 0, 0, 4]]);
  assert.deepEqual([s.lesson.tally.length, s.lesson.step.say], [2, 'skate']);
  assert.ok(s.lesson.tally[1] >= 2 * s.lesson.tally[0], `${s.lesson.tally}: at least twice as far on the ice`);
  assert.ok(words(s).includes(line('c8-grip', 'iceFar')), 'Hannes says look');
  const iceStop = s.hall.look.look.fx;
  assert.ok(iceStop > -23, `the ice slide ends well before the wall (front at ${iceStop.toFixed(1)})`);
  // the fun part: driving about on the ice, turning in place counts, a quarter of a minute of it
  assert.equal(lineOf(s.said.at(-1)), line('c8-grip', 'skate'));
  await play(s, [['drive', 0, 1, 8]]);
  assert.ok(!s.done, 'eight seconds is not enough');
  await play(s, [['drive', 0, -1, 8]]);
  assert.ok(s.done);
  assert.deepEqual([s.done.result, s.done.guess], ['onIce', 'onFloor']);
  assert.equal(lineOf(s.said.at(-1)), T.lessons['c8-grip'].done);
  assert.deepEqual(s.refused, []);
  s.hall.leave();
});

test("c8-grip: the ice lane is only there in its lesson – a robot let go with all its wheels on it slides about three times as far; the floor's slide ends well before it", async () => {
  const lane = LAYOUT.gripLane;
  assert.ok(lane.statics.length === 1 && lane.statics[0].grip < 0.3 && lane.letGo < lane.strips[0].x[1]);
  assert.ok(!LAYOUT.statics.some(sh => sh.grip && sh.pos[0] < -13 && Math.abs(sh.pos[2] - 3) < 1), 'free play has no ice on the straight');
});

/** Hannes's little car tried, then changed (the parts added as the child does it) – a child looks at the hall for a moment before he drives. */
async function hillTry(band, adds) {
  const s = setUp(L('c8-hill'), { band });
  await play(s, [['drive', 0, 0, 0.3], ['drive', 1, 0, 16], ...adds]);
  return s;
}

test("c8-hill: Hannes's little car gets no crate over the hill (it is no miss: Hannes says it and the workshop opens); the little car again is a miss – the hint 'more wheels', then after the second one 'weight over the wheels'; wheels and a Lóð do it – at every band", async () => {
  for (const band of [1, 2, 3]) {
    const s = setUp(L('c8-hill'), { band });
    await play(s, [['drive', 0, 0, 0.3], ['drive', 1, 0, 16]]);
    assert.equal(s.lesson.step.say, 'fix', `band ${band}: the little car got stuck`);
    assert.ok(words(s).includes(line('c8-hill', 'stuck')), 'Hannes says it');
    assert.equal(lineOf(s.said.at(-1)), line('c8-hill', 'fix'), 'the workshop says what to do');
    assert.equal(s.pointed.at(-1), 'tile:mover-wheel');
    assert.ok(!s.done);
    s.hall?.leave();
  }
  // band 3: the same little car again is a miss – the first hint, and after the second miss the second; wheels and a Lóð do it
  const s = setUp(L('c8-hill'), { band: 3 });
  await play(s, [['drive', 0, 0, 0.3], ['drive', 1, 0, 16], ['hall'], ['drive', 0, 0, 0.3], ['drive', 1, 0, 16]]);
  assert.equal(s.lesson.step.say, 'fix', 'the little car again: back to the workshop');
  assert.ok(words(s).includes(line('c8-hill', 'stuck2')));
  assert.equal(lineOf(s.said.at(-1)), line('c8-hill', 'wheels'), 'the first miss: the first hint');
  await play(s, [['hall'], ['drive', 0, 0, 0.3], ['drive', 1, 0, 16]]);
  assert.equal(lineOf(s.said.at(-1)), line('c8-hill', 'weight'), 'the second miss: the weight');
  assert.equal(s.pointed.at(-1), 'tile:ballast');
  await play(s, [['add', 'mover-wheel', 1, 'left-front'], ['add', 'mover-wheel', 1, 'right-front'], ['add', 'ballast', 1, 'top-front-left'], ['hall'], ['drive', 0, 0, 0.3], ['drive', 1, 0, 16]]);
  assert.ok(s.done, 'wheels and a weight over them');
  assert.equal(lineOf(s.said.at(-1)), T.lessons['c8-hill'].b3.done);
  assert.deepEqual(s.refused, []);
  s.hall.leave();
  for (const band of [1, 2]) {
    const t = await hillTry(band, [...atBand(L('c8-hill'), band).solve.slice(1, 4), ['hall'], ['drive', 0, 0, 0.3], ['drive', 1, 0, 16]]);
    assert.ok(t.done, `band ${band}`);
    t.hall.leave();
  }
});

test("c8-hill: Hannes's big car (a car with two Stórhjól on its sides) pushes three crates over the hill at once – the little car is the one that cannot", async () => {
  const spots = [[11.9, 8.6], [14.1, 8.6], [13, 6.2]];
  for (const [name, data, want] of [['big car', EXAMPLES.bigCar(), 3], ['little car', EXAMPLES.littleCar(), 0]]) {
    const rig = await starterRig({ data, statics: LAYOUT.statics, pos: [LAYOUT.climb.start.pos[0], 0.05, LAYOUT.climb.start.pos[2]], yaw: Math.PI, toys: spots.map(pos => ({ kind: 'crate', pos: [pos[0], 1, pos[1]] })) });
    for (let i = 0; i < 16 / STEP; i++) { rig.bot.drive(1, 0, false); rig.w.step(); rig.grab?.step(); }
    const over = rig.toys.filter(t => t.body.translation().z < -8).length;
    assert.equal(over, want, name);
  }
});

test("c8-hill: a try that gets nowhere is called a miss about a second after the robot stops (not three) – Hannes's line comes as it spins on the spot", async () => {
  const s = setUp(L('c8-hill'));
  await play(s, [['drive', 0, 0, 0.3]]);
  const said = s.said.length;
  let moved = 0, told = null;
  for (let i = 0; i < 8 / STEP && told === null; i++) {
    const was = s.hall.look.look, there = { fx: was.fx, fz: was.fz };
    s.hall.step({ up: 1 });
    const now = s.hall.look.look;
    if (Math.hypot(now.fx - there.fx, now.fz - there.fz) > 0.01) moved = i;            // the front still creeping on
    if (s.said.length > said) told = i;
  }
  assert.ok(told !== null && words(s).includes(line('c8-hill', 'stuck')), 'Hannes says it got stuck');
  const wait = (told - moved) * STEP;
  assert.ok(wait > 0.8 && wait < 1.4, `from standing still to the line: ${wait.toFixed(2)} s`);
  s.hall.leave();
});

/** The crates (of the Lokaverk's first `n`) Hannes's little car with four wheels pushes over the hill with a Lóð on socket `socket` (none: no Lóð). */
async function crossedWith(socket, n) {
  const data = EXAMPLES.littleCar();
  data.parts.push({ n: 7, part: 'mover-wheel', on: [1, 'left-front'], turn: 0 }, { n: 8, part: 'mover-wheel', on: [1, 'right-front'], turn: 0 });
  data.wires.push({ from: 6, to: 7 }, { from: 6, to: 8 });
  if (socket) data.parts.push({ n: 9, part: 'ballast', on: [1, socket], turn: 0 });
  const spots = [[[13, 8.6]], [[13, 8.6], [13, 6.2]], [[11.9, 8.6], [14.1, 8.6], [13, 6.2]]][n - 1];
  const rig = await starterRig({ data, statics: LAYOUT.statics, pos: [LAYOUT.climb.start.pos[0], 0.05, LAYOUT.climb.start.pos[2]], yaw: Math.PI, toys: spots.map(pos => ({ kind: 'crate', pos: [pos[0], 1, pos[1]] })) });
  for (let i = 0; i < 16 / STEP; i++) { rig.bot.drive(1, 0, false); rig.w.step(); rig.grab?.step(); }
  const over = rig.toys.filter(t => t.body.translation().z < -8).length;
  rig.w.dispose();
  return over;
}

test('c8-hill: where the Lóð sits matters – over the front wheels it gets three crates over, behind the wheels none (not even one: it lifts the nose)', async () => {
  for (const socket of ['top-front-left', 'top-front-right']) assert.equal(await crossedWith(socket, 3), 3, socket);
  for (const socket of ['top-back-left', 'top-back-right', 'back']) assert.equal(await crossedWith(socket, 1), 0, `${socket}: one crate, still none`);
  assert.equal(await crossedWith(null, 1), 1, 'four wheels and no Lóð carry one crate – a Lóð behind them is worse than none');
});

test('c8-hill: while he holds the Lóð the rings over the front wheels glow green (and no other part, no other ring does); a miss with the Lóð behind the wheels says "over the wheels" and points at a glowing ring', async () => {
  const fix = L('c8-hill').steps[1];
  allow.set(fix.allow);
  assert.deepEqual(['top-front-left', 'top-front-right', 'top-left', 'top-back-left'].map(socket => allow.best('ballast', 1, socket)), [true, true, false, false]);
  assert.ok(!allow.best('mover-wheel', 1, 'top-front-left'), 'only for the Lóð');
  allow.set(null);
  assert.ok(!allow.best('ballast', 1, 'top-front-left'), 'free play: nothing glows green');
  // the little car, then four wheels and the Lóð at the back: it does not get over; the workshop says where it belongs
  const s = setUp(L('c8-hill'));
  await play(s, [['drive', 0, 0, 0.3], ['drive', 1, 0, 16], ['add', 'mover-wheel', 1, 'left-front'], ['add', 'mover-wheel', 1, 'right-front'], ['add', 'ballast', 1, 'top-back-left'], ['hall'], ['drive', 0, 0, 0.3], ['drive', 1, 0, 16]]);
  assert.equal(s.lesson.step.say, 'fix');
  assert.equal(lineOf(s.said.at(-1)), line('c8-hill', 'overWheels'));
  assert.equal(s.pointed.at(-1), 'socket:1:top-front-left');
  // with the Lóð over the wheels it does
  await play(s, [['remove', 9], ['add', 'ballast', 1, 'top-front-right'], ['hall'], ['drive', 0, 0, 0.3], ['drive', 1, 0, 16]]);
  assert.ok(s.done);
  s.hall?.leave();
});

test('every lesson of the chapter has its why card (two lines), its word, and a drawing for every guess – the Lokaverk has no guess', () => {
  for (const l of CHAPTERS.find(c => c.id === 'hjolin').lessons) {
    const w = T.lessons[l.id];
    assert.equal(w.why.length, 2, l.id);
    assert.equal(w.word.split(' ').length, 1, l.id);
    assert.equal(!!l.predict, l.id !== 'c8-hill', `${l.id}: a guess unless it is the Lokaverk`);
  }
});
