/* Playing a lesson in Node, the way the game plays it (src/ui/course.js with src/main.js and src/scenes/testdrive.js):
   the real workbench (src/workshop/bench.js, with a shop that only builds), the real lesson engine and checks, and for
   each visit to the test hall the real hall (its walls, ramps and toys), the robot in physics with its power model,
   the arm and claw buttons, the creep near a toy and the grab help – the lesson's toys staged where the game stages
   them. Buttons are held like a child holds them (seconds, a direction), never set to exact angles.
   Used by lessons.test.mjs. */
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot, clearSpot } from '../../src/sim/robot.js';
import { createLimbs } from '../../src/sim/limbs.js';
import { createGrab, GRAB } from '../../src/sim/grab.js';
import { addToys } from '../../src/sim/toys.js';
import { createPower } from '../../src/sim/power.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { createBench } from '../../src/workshop/bench.js';
import { addPart, removePart, addWire, freeSockets, mirrorPart } from '../../src/workshop/edit.js';
import { robotFacts } from '../../src/workshop/facts.js';
import { freshState } from '../../src/core/save.js';
import { createLesson } from '../../src/learn/engine.js';
import { lessonRobot, stageToys, BORROW } from '../../src/learn/stage.js';
import { createLook, standingHeight } from '../../src/learn/look.js';
import { fromTape } from '../../src/learn/checks.js';

const HAND_SPIN = 0.5;                                     // the turn buttons' speed (src/scenes/testdrive.js)

/**
 * Set a lesson up as the game does: { bench, lesson (the engine), said (Hannes's lines, in order), done, hall(),
 * play(script) }. his = his robot (saved data; default the starter), band = the band it runs at, unasked = an unasked
 * hint may come (his help level).
 */
export function setUp(record, { his = starterRobot(), band = 1, unasked = false } = {}) {
  const game = { state: freshState(), persist() {} };
  game.state.robots = [his];
  const shop = { showRobot: r => buildRobot(r, () => {}), assemble: () => null };
  const bench = createBench({ game, shop, calm: () => true });
  const said = [], out = { bench, said, done: null, record, visit: null };
  bench.show();
  out.lesson = createLesson({
    lesson: record, band, unasked: () => unasked,
    say: (level, key) => said.push(key),
    act: ({ borrow }) => bench.change(BORROW[borrow](bench.robot)),
    onDone: result => { out.done = result; },
  });
  let before = bench.robot;
  bench.onChange((built, why) => {
    out.lesson.edit({ why, before, after: built.robot, facts: robotFacts(built) });
    before = built.robot;
  });
  const { robot, lent } = lessonRobot(out.lesson.record.stage, bench.robot, r => buildRobot(r, () => {}));
  if (lent) bench.lend(robot);
  before = bench.robot;
  out.lesson.begin();
  if (out.lesson.record.predict) out.lesson.choose(out.lesson.record.predict.choose[0]);
  return out;
}

/**
 * A visit to the test hall with the robot on the workbench, the lesson watching: { w, bot, limbs, grab, toys, staged,
 * look, run(seconds, input), tool() }. input: { forward, turn, arm, claw } like the buttons (−1, 0, 1).
 */
export async function hallVisit(setup) {
  const { bench, lesson } = setup;
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const built = buildRobot(bench.robot, () => {});
  const spawn = { pos: clearSpot(built, { ...LAYOUT.spawn, pos: [LAYOUT.spawn.pos[0], 0.05, LAYOUT.spawn.pos[2]] }, LAYOUT.statics), yaw: LAYOUT.spawn.yaw };
  const bot = addRobot(w, built, spawn);
  const limbs = createLimbs(bot, built, STEP);
  const toys = addToys(w, LAYOUT.toys, LAYOUT.goal, () => {});
  const staged = stageToys(lesson.record.stage.toys ?? [], built, spawn, LAYOUT.toys, standingHeight);
  toys.tidy(staged);
  const grab = createGrab(w, bot, built, limbs, toys.list);
  const power = createPower(built.robot);
  bot.power(power.gains);
  const on = n => (power.gains.get(n) ?? 0) > 0;
  const servos = limbs.joints.arm, servo = servos[Math.max(0, servos.findIndex(j => j.lifts))];
  const look = createLook({ bot, built, limbs, grab, toys: toys.list, gain: n => power.gains.get(n) ?? 0 });
  let tick = 0;
  lesson.visit();

  /** One physics step with the buttons as given (the test hall's step, src/scenes/testdrive.js). */
  function step({ forward = 0, turn = 0, arm = 0, claw = 0 } = {}) {
    const creep = grab.creep ? GRAB.creep : 1;
    const wheels = limbs.joints.wheel.some(j => on(j.n));
    if ((forward || turn) && wheels) bot.drive(forward * creep, turn * HAND_SPIN * creep, false); else bot.drive(0, 0, false);
    if (arm && servo && on(servo.n)) limbs.reach('arm', arm > 0 ? 0 : Infinity, servo.key);
    if (claw && limbs.joints.claw.some(j => on(j.n))) limbs.reach('claw', claw > 0 ? Infinity : 0);
    if (power.step(bot.work)) bot.power(power.gains);
    w.step();
    bot.remember();
    grab.step();
    toys.step(++tick);
    lesson.see(look.read(tick));
  }
  return {
    w, bot, limbs, grab, toys, staged, look, step,
    /** Hold the buttons in `input` for `seconds` (or until the lesson is done, when `untilDone`). */
    run(seconds, input = {}, untilDone = false) {
      for (let i = 0; i < seconds / STEP && !(untilDone && setup.done); i++) step(input);
    },
    /** Leave the hall: the world goes, the lesson hears it. */
    leave() { w.dispose(); lesson.left(); },
  };
}

/**
 * Play a lesson's `solve` script (LEARNING §2: a record's scripted solution, its band's own when it has one) – or
 * another script – on a set-up lesson.
 * Steps: ['add', part, n?, socket?] (on the first free socket when none is given) · ['remove'] (the part added last)
 * · ['mirror'] (Spegla on the part added last)
 * · ['undo'] · ['wire', from, to] · ['hall'] (a new visit) · ['hold', 'arm' | 'claw' | 'forward' | 'turn', dir, s] ·
 * ['creep'] (forward until the ring says "close now", at most 6 s) · ['lift'] (claw open, arm down, close, arm up)
 * · ['push'] (S6: steer the crate onto the taped line) · ['drive', forward, turn, s].
 */
export async function play(setup, script = setup.lesson.record.solve) {
  let hall = null, last = null;
  const leave = () => { hall?.leave(); hall = null; };
  for (const [what, ...args] of script) {
    if (what === 'hall') { leave(); hall = await hallVisit(setup); continue; }
    if (['add', 'remove', 'undo', 'wire', 'mirror'].includes(what)) leave();     // back in the workshop
    const robot = setup.bench.robot;
    if (what === 'add') {
      const [part, n, socket] = args, spot = n ? { n, socket } : freeSockets(robot).find(f => addPart(robot, { part, on: [f.n, f.socket] }).n !== null);
      const added = addPart(robot, { part, on: [spot.n, spot.socket] });
      last = added.n;
      setup.bench.change(added.robot, { added: [added.n] });
    } else if (what === 'remove') setup.bench.change(removePart(robot, last).robot);
    else if (what === 'undo') setup.bench.undo();
    else if (what === 'wire') setup.bench.change(addWire(robot, args[0], args[1]));
    else if (what === 'mirror') setup.bench.change(mirrorPart(robot, last).robot);
    else if (what === 'hold') hall.run(args[2], { [args[0]]: args[1] }, true);
    else if (what === 'drive') hall.run(args[2], { forward: args[0], turn: args[1] }, true);
    else if (what === 'creep') {
      for (let i = 0; i < 6 / STEP && !hall.grab.ready; i++) hall.step({ forward: 1 });
      hall.run(0.3);
    } else if (what === 'lift') {
      hall.run(1.5, { claw: 1 });
      hall.run(3, { arm: -1 });
      hall.run(1.5, { claw: -1 });
      hall.run(8, { arm: 1 }, true);
    } else if (what === 'push') {             // he drives at the crate and taps the last bit until it is on the line
      const crate = hall.look.look.toys[hall.staged[0].i];
      for (let i = 0; i < 8 / STEP && fromTape(crate.x, crate.z) > 3; i++) hall.step({ forward: 1 });
      for (let taps = 0; taps < 20 && fromTape(crate.x, crate.z) > 0.8 && !setup.done; taps++) { hall.run(0.15, { forward: 1 }); hall.run(0.5, {}, true); }
      hall.run(1.5, {}, true);
    } else throw new Error(`unknown step ${what}`);
  }
  if (hall) hall.run(1, {}, true);
  return hall;
}
