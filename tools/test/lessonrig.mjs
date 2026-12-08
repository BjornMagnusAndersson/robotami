/* Playing a lesson in Node, the way the game plays it: the real session (src/learn/session.js – the lesson engine, its
   checks and the lesson gate), the real workbench (src/workshop/bench.js, with a shop that only builds; every change
   asks the gate), and for each visit to the test hall the real hall (its walls, ramps and toys), the robot in physics
   with its power model, the arm and claw, the creep near a toy and the grab help – the lesson's toys staged where the
   game stages them (a step that brings its own toys sets them out as it opens). The hold buttons count only while the
   gate has them awake (steer, src/ui/drive.js), as on the page, and so does the speed switch (it stays as he set it
   from visit to visit, as while the game is open). Like the page (src/ui/course.js), the rig goes where each step happens: into the hall for a hall step, out of
   it for a workshop step; the guess is made with the first choice on the card unless told otherwise. Hannes's flag (the
   tape's lesson) is planted where the game plants it, and the lesson told where. Buttons are held like a
   child holds them (seconds, a direction), never set to exact angles. A plug ring is tapped only while the gate has it
   awake (its wire allowed, src/scenes/testdrive.js plugAwake); with the shade out no light falls on the robot under
   it (src/sim/shade.js) and its posts stand in the world; "start again" fills the power, as in the game. ▶ in the
   hall's program row runs the lesson's program through the block runner from where the robot stands (as much as its
   brain remembers), as src/scenes/testdrive.js does – a held button would stop it. A robot with a Kastari starts with a
   ball in its cup and throws on a tap of the throw button (while it is awake), as in the game (src/sim/throw.js): the
   lesson sees the balls let go, where they come down, the rings and bins they light and how many lie in each bin (a sharing
   lesson: its bins keep their balls and the balls that miss come home to the heap by the robot). A race has Hannes's car in the
   next lane (src/sim/rival.js): it starts as his robot moves off, and "start again" puts it back. Where Hannes lets the robot go by
   himself (a step's `auto` let-go: Grip), the arrow counts no more past his line. A step that sets the hall up itself (`fresh`) or lets the
   robot drive itself (`runs`: Sanngjörn prófun) is served once its line is said, as src/scenes/testdrive.js does; a step that brings another
   ready robot ends the visit (the game makes a new one on the spot: `stale`) and the next visit goes on with the speed switch where it was.
   The lesson seesaw (Vegasaltið, src/sim/seesaw.js) stands in the hall with Hannes's crates: a tap on a seat puts a crate on, a tap on a
   crate takes one off, a tap on "Stoðir burt!" takes the supports away – only while the gate has them awake and the
   seat is one the lesson opens (src/scenes/seesawrun.js).
   In the lab (as src/scenes/labrun.js runs a lesson there): the lab's grid in physics, the robot on the start square
   (turned round, facing the camera, when the lesson asks),
   the lesson's crates (with the grab help), gold star and row, his row's edits as his fingers make them
   (src/logic/program.js) – only what the gate has awake – and ▶ running the row through the block runner, every run
   from the start square (a lesson far away: once its signal has got there). Its pens go down as it opens and draw as
   in the lab (src/sim/pen.js): what each nib drew on the last run is kept (lab.ink: a list of floor points per pen).
   Used by lessons.test.mjs. */
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createWorld, STEP, PLANETS } from '../../src/sim/world.js';
import { addRobot, clearSpot, standOn } from '../../src/sim/robot.js';
import { createLimbs, armButton } from '../../src/sim/limbs.js';
import { createGrab, GRAB } from '../../src/sim/grab.js';
import { addToys } from '../../src/sim/toys.js';
import { createPower } from '../../src/sim/power.js';
import { createPens } from '../../src/sim/pen.js';
import { createThrowers, createRange } from '../../src/sim/throw.js';
import { addTable, tableSpot } from '../../src/sim/tilt.js';
import { addDropTower } from '../../src/sim/drop.js';
import { addScale, scaleSpot } from '../../src/sim/scale.js';
import { addHill, markAt } from '../../src/sim/roll.js';
import { addSeesaw } from '../../src/sim/seesaw.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { LAYOUT as LAB } from '../../src/scenes/lab.js';
import { createRunner } from '../../src/logic/run.js';
import { PALETTE, SAY, memoryOf, insert, change, remove, move, fit } from '../../src/logic/program.js';
import { createBench } from '../../src/workshop/bench.js';
import { addPart, removePart, addWire, mirrorPart, plugIn, swapPart, gearPart } from '../../src/workshop/edit.js';
import { lightAt } from '../../src/sim/shade.js';
import { freshState } from '../../src/core/save.js';
import { createSession } from '../../src/learn/session.js';
import { allow } from '../../src/learn/allow.js';
import { stageToys, pacedCourse, labCrates, flagSpot, EXAMPLES } from '../../src/learn/stage.js';
import { addRival, rivalSpot } from '../../src/sim/rival.js';
import { createLook, createLabLook, standingHeight } from '../../src/learn/look.js';
import { fromTape } from '../../src/learn/checks.js';
import { steer, paceOf } from '../../src/ui/drive.js';

const HAND_SPIN = 0.5;                                     // the turn buttons' speed (src/scenes/testdrive.js)
// a script's button and direction → the hold button a child presses (src/ui/drive.js)
const KEYS = { forward: ['up', 'down'], turn: ['left', 'right'], arm: ['armUp', 'armDown'], claw: ['open', 'close'], tilt: ['tilt', 'tilt'], drop: ['drop', 'drop'] };

/**
 * Set a lesson up as the game does and begin it: { game, bench, session, lesson, said (Hannes's lines, in order),
 * pointed (what each of them pointed at: the same places as said, null where it points at nothing), steps (the step
 * lines said, in order), done, refused (script actions the gate didn't let happen) }. his = his robot
 * (saved data; default the starter), state = a whole save to play in instead, band = the band it runs at, guess = the
 * choice he taps on the guess card (default the first) – or a function of the lesson that picks it (a flag's choices
 * are picked as it begins). probe: a watcher of the play (the lesson walk, tools/lesson-walk.mjs) – told each line
 * Hannes says (said), each step opened (stepped), every physics step in the hall or lab (tick) and each thing the
 * script does (action).
 */
export function setUp(record, { his = starterRobot(), state = null, band = record.band, guess = null, slow = false, probe = null } = {}) {
  allow.set(null);
  const game = { state: state ?? { ...freshState(), robots: [his] }, saves: 0, persist() { game.saves++; } };
  const shop = { showRobot: r => buildRobot(r, () => {}), assemble: () => null };
  const bench = createBench({ game, shop, calm: () => true });
  bench.show();
  const out = { game, bench, said: [], pointed: [], steps: [], done: null, refused: [], record, hall: null, lab: null, slow, probe };
  out.session = createSession({
    game, bench, today: () => '2026-12-04',
    say: (level, key, options) => { out.said.push(key); out.pointed.push(options?.point ?? null); probe?.said(level, key, options); },
    onStep: (lesson, read, back) => {
      probe?.stepped(lesson, read, back);
      if (lesson.phase === 'guess') lesson.choose(typeof guess === 'function' ? guess(lesson) : guess ?? lesson.choices[0]);
      else { out.steps.push(lesson.step.say); lesson.tellStep(); }
    },
    onDone: result => { out.done = result; probe?.done(result); },
  });
  out.session.begin(record.id, band);
  out.lesson = out.session.lesson;
  return out;
}

/**
 * A visit to the test hall with the robot on the workbench, the lesson watching: { w, bot, limbs, grab, toys, staged, course,
 * snailTry (the try is driven on the snail), flag (Hannes's flag: { from, at }, or null), look, step(held), run(seconds, held), reset(), stale, leave() }. held: the hold
 * buttons a child has a finger on ({ armDown: 1 } …); only the awake ones count. goingOn: the visit goes on with another robot (a step's ready
 * robot put on in the hall): the speed switch stays as it was.
 */
export async function hallVisit(setup, goingOn = false) {
  const { bench, session } = setup;
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const robot = bench.robot, built = buildRobot(robot, () => {});
  const watch = session.hall();
  if (watch && !goingOn) setup.slow = false;               // a lesson's visit starts on the hare (src/scenes/testdrive.js teach)
  // the start pad – or, with the stopwatch out, its course's start, and its stand at the finish line; or, with the drop
  // tower out, in front of it; or the start of the place the lesson names (the bowling lane, the jump ramp); or, with
  // the tilt table or the scale out, on it – as in the game
  const tools = watch?.tools ?? {};
  const start = tools.clock ? LAYOUT.finish.start : tools.drop ? LAYOUT.drop.start : watch?.start ? LAYOUT[watch.start].start : LAYOUT.spawn;
  const table = tools.table ? addTable(w, LAYOUT.table) : null;
  if (tools.shade) w.addStatics(LAYOUT.shade.statics);
  if (tools.grip) w.addStatics(LAYOUT.gripLane.statics);
  const tower = tools.drop ? addDropTower(w, LAYOUT.drop) : null;
  const scale = tools.scale ? addScale(w, LAYOUT.scale) : null;
  const spawn = table ? tableSpot(built, LAYOUT.table) : scale ? scaleSpot(built, LAYOUT.scale)
    : { pos: clearSpot(built, { ...start, pos: [start.pos[0], 0.05, start.pos[2]], area: LAYOUT.spawn.area }, LAYOUT.statics), yaw: start.yaw };
  // a paced finish line (the stopwatch's lesson): laid where this robot needs the try's seconds, as the game lays it
  const paced = await pacedCourse(watch, built, spawn), course = paced ?? LAYOUT.finish;
  watch?.course(paced);
  const flag = watch?.flag ? flagSpot(built, spawn, watch.flag) : null;   // Hannes's flag (the tape's lesson), as the hall plants it
  watch?.planted(flag?.at ?? null);
  const snailTry = !!paced?.slow;                          // a try laid for the snail is driven on it (src/scenes/testdrive.js teach)
  const snail = () => setup.slow || snailTry;
  const bot = addRobot(w, built, spawn);
  const rival = watch?.rival ? addRival(w, buildRobot(EXAMPLES[watch.rival.slice(8)](), () => {}), rivalSpot(spawn), course.z) : null;   // Hannes's car in the next lane (a race)
  let beam = watch?.seesaw ? addSeesaw(w, LAYOUT.balance, watch.seesaw) : null;   // the lesson seesaw, with Hannes's crates on
  const hill = tools.hill ? addHill(bot, LAYOUT.roll) : null;   // the hill's marks (src/sim/roll.js), while they are out
  const limbs = createLimbs(bot, built, STEP);
  const toys = addToys(w, LAYOUT.toys, LAYOUT.goal, () => {});
  if (watch?.tools.clock) w.addStatics(course.statics);
  let setOut = watch?.toys ?? [], staged = [];
  const grab = createGrab(w, bot, built, limbs, toys.list);
  const power = createPower(built.robot);
  bot.power(power.gains);
  const on = n => (power.gains.get(n) ?? 0) > 0;
  // the throwing arms and the throwing corner, as the test hall has them
  const throwers = createThrowers(w, bot, built, toys.list, grab.holds), range = createRange(LAYOUT.throwing, toys.list, grab.holds, throwers.byCup, watch?.share.length ? { keep: watch.share, home: LAYOUT.sharing.heap } : undefined);
  /** Set the lesson's toys out (its open step's), every other toy back in its place – and a ball in every cup. */
  const stage = () => {
    setOut = watch?.toys ?? [];
    staged = watch ? stageToys(setOut, built, spawn, LAYOUT.toys, standingHeight) : [];
    throwers.letGo();
    toys.tidy(staged);
    range.reset();
    throwers.fill();
  };
  stage();
  const throws = { released: 0, landed: range.landed, hits: range.hits, bins: range.inBins };
  const lit = [];                                         // every ring and bin the balls lit on this visit ([kind, i], in turn)
  let tapped = false;                                     // the throw button went down (taken by the next step)
  const servos = limbs.joints.arm, servo = servos[Math.max(0, servos.findIndex(j => j.lifts))];
  let planet = 'earth', landed = null;                    // the gravity switch (every visit begins on Earth); the drop tower's balls landed this step
  let light = 1;                                          // how much light falls on the robot (0 under the shade's sail)
  const look = createLook({ bot, built, limbs, grab, toys: toys.list, gain: n => power.gains.get(n) ?? 0, table: () => table,
    planet: () => planet, weight: () => (scale ? scale.read() : 0), dropped: () => landed, slow: snail, power, light: () => light, hill: hill ?? undefined, throws, arm: () => input.arm, rival: () => rival?.at ?? null, seesaw: () => beam });
  const out = new Set();                                  // the wires whose plugs he has pulled out ('from:to')
  const input = { forward: 0, turn: 0, arm: 0, claw: 0, boost: 0, throw: 0, tilt: 0, drop: 0 };
  let tick = 0;
  let autoRun = false;                                    // Hannes's run is on (the arrow was tapped; see step)
  let handled = -1;                                       // the opening of the step whose hand work was done last (src/scenes/testdrive.js)
  // his programs run as in the hall: firmly, if the wheels have power
  const runner = createRunner({
    /** The robot's main body. */
    get main() { return bot.main; },
    standing: bot.standing, reach: limbs.reach,
    /** Drive firmly, if the wheels have power. */
    drive(f, t) { const live = limbs.joints.wheel.some(j => on(j.n)); bot.drive(live ? f : 0, live ? t : 0, true); },
    lights: () => true, beep: () => true, say: line => SAY.includes(line),
  }, () => {});

  /** One physics step with the buttons held as given (the test hall's step, src/scenes/testdrive.js): a program, or the buttons. */
  function step(held = {}) {
    const hand = watch?.hand;                                    // Hannes's own part of the step: set the hall up fresh, let the robot drive
    if (hand && hand.n !== handled) {
      handled = hand.n;
      if (hand.fresh) restart();
      if (hand.runs) { setup.slow = hand.runs.slow; autoRun = true; }
    }
    const { forward, turn, arm, claw, tilt, drop } = steer(held, allow.button, input);
    if (runner.running && (forward || turn || arm || claw || tilt || drop)) runner.stop();
    if (hill && (forward || turn)) hill.drive();                 // driving lets a robot held on a mark go
    const pace = paceOf(snail(), grab.creep ? GRAB.creep : 1);
    const wheels = limbs.joints.wheel.some(j => on(j.n));
    // Hannes's run (Grip): a tap on the arrow and the robot drives itself to his line, no steering (src/scenes/testdrive.js)
    const auto = watch?.letGo != null;
    autoRun &&= auto;
    if (auto && forward > 0) autoRun = true;
    const ahead = auto ? +(autoRun && look.look[watch.letGo.axis] > watch.letGo.at) : forward;
    if (runner.running) runner.step();
    else if ((ahead || (!auto && turn)) && wheels) bot.drive(ahead * pace, auto ? 0 : turn * HAND_SPIN * pace, false); else bot.drive(0, 0, false);
    if (arm && servo && on(servo.n)) limbs.reach('arm', armButton(arm), servo.key);
    if (claw && limbs.joints.claw.some(j => on(j.n))) limbs.reach('claw', claw > 0 ? Infinity : 0);
    const at = bot.main.translation();
    light = tools.shade ? lightAt(LAYOUT.shade, at.x, at.z) : 1;
    if (power.step(bot.work, light)) bot.power(power.gains);
    if (table?.step(tilt)) bot.main.wakeUp();
    hill?.step();
    rival?.step(look.look);
    w.step();
    beam?.step();
    landed = tower?.step(!!drop) ?? null;
    bot.remember();
    rival?.bot.remember();
    grab.step();
    const fling = tapped && throwers.arms.some(a => on(a.n));
    tapped = false;
    throws.released = 0;
    for (const e of throwers.step(fling)) if (e.kind === 'release') { range.thrown(e.ball); throws.released++; }
    for (const hit of range.step()) lit.push([hit.kind, hit.i]);
    toys.step(++tick);
    const seen = look.read(tick);
    setup.probe?.tick({ place: 'hall', held: { forward, turn, arm, claw, tilt, drop }, running: runner.running, look: seen, bot });
    watch?.see(seen);
    if (watch && watch.toys !== setOut) stage();
  }
  /** Where the robot's first fork hangs now (its body's middle) – its main body's middle without one. */
  const hanger = () => (grab.forks[0] ? bot.body(grab.forks[0].key) : bot.main).translation();
  /** The way the robot faces (radians about up; 0 = +z). */
  const heading = () => { const r = bot.main.rotation(); return Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.x * r.x + r.y * r.y)); };
  /** The robot back on the pad, the lesson's toys set out, the lesson back to the visit's first step (a step that sets itself up: its try anew). */
  function restart() {
    autoRun = false;
    grab.reset();
    throwers.reset();
    table?.reset();
    tower?.reset();
    runner.stop();
    bot.reset(spawn.pos, spawn.yaw);
    rival?.reset();
    limbs.reset();
    power.reset();
    bot.power(power.gains);
    toys.tidy(staged);
    range.reset();
    watch?.again();
    throwers.fill();
    if (beam) { beam.remove(); beam = addSeesaw(w, LAYOUT.balance, watch.seesaw); }   // (a new world in the game: Hannes's crates again)
  }
  /** True once the lesson has put another robot on the workbench: this visit's robot is the old one (the game makes a new visit). */
  const stale = () => bench.robot !== robot;
  /** Hold the buttons in `held` for `seconds` (stops once the lesson is done, or brings another robot). */
  const hold = (seconds, held = {}) => { for (let i = 0; i < seconds / STEP && !setup.done && !stale(); i++) step(held); };
  /**
   * A child steering by eye: point ref() (what he lines up – the fork, a held crate) towards floor point (x, z) with
   * short taps – a turn while it points well off, a drive when in line (longer while far), a look after each – until
   * it is within `near` and not off to one side of it by more than 0.6 (a crate beside the tines is not scooped;
   * at most 160 taps).
   */
  function byEye(x, z, ref, near) {
    for (let k = 0; k < 160 && !setup.done; k++) {
      const r = ref(), gap = Math.atan2(x - r.x, z - r.z) - heading(), off = Math.atan2(Math.sin(gap), Math.cos(gap)), far = Math.hypot(x - r.x, z - r.z);
      if (far < near && Math.abs(far * Math.sin(off)) < 0.6) return;
      if (Math.abs(off) > 0.12 && far > 1) hold(0.12, { [off > 0 ? 'left' : 'right']: 1 });
      else hold(far > 4 ? 0.3 : 0.12, { up: 1 });
      hold(0.3);
    }
  }
  return {
    w, bot, limbs, grab, toys, look, step, table, tower, scale, course, snailTry, flag,
    /** Where the lesson's toys were set out last ([{ i, pos, yaw }]). */
    get staged() { return staged; },
    /** The world the gravity switch is on now. */
    get planet() { return planet; },
    /** A tap on a planet of the gravity switch (only while it is awake): the world pulls like it from the next step on. */
    gravity(key) {
      if (!allow.button('planets')) return false;
      planet = key;
      w.setGravity(PLANETS[key]);
      return true;
    },
    /**
     * A tap on the plug ring of the wire from part `from` to part `to` (only while it is awake: the plugs are, and the
     * gate lets him touch that wire): pulled out, or pushed back in – the power model feels it from the next step.
     */
    plug(from, to) {
      const key = `${from}:${to}`;
      if (!allow.button('plugs') || !allow.wire(from, to)) return false;
      if (!out.delete(key)) out.add(key);
      power.plug(built.robot.wires.filter(w => !out.has(`${w.from}:${w.to}`)));
      return true;
    },
    /**
     * ▶ in the program row (only while it is awake, with the lesson's program): it runs from where the robot stands to
     * its end, then the hall goes on a few seconds (the pins settle). False when the gate didn't let it.
     */
    program() {
      if (!allow.button('programs') || !watch?.program) return false;
      runner.start(fit(watch.program, memoryOf(bench.robot)));
      allow.spend('programs');                              // (a run is one try: ▶ sleeps until "start again", src/scenes/testdrive.js runProgram)
      for (let i = 0; i < 60 / STEP && runner.running && !setup.done; i++) step();
      if (!setup.done) watch.programOver();
      for (let i = 0; i < 6 / STEP && !setup.done; i++) step();
      return true;
    },
    /** A tap on the hill's mark i (0 = the lowest; only while its tile is awake): the robot is set on it, held. */
    mark(i) {
      if (!hill || !allow.button(`mark${i + 1}`)) return false;
      const at = markAt(LAYOUT.roll, i);
      grab.reset();
      bot.reset(at.pos, at.yaw, at.pitch);
      hill.clear();
      limbs.reset();
      power.reset();
      bot.power(power.gains);
      hill.hold(i);
      step();                                              // (the lesson sees it held, as on the next frame)
      return true;
    },
    /** A press on the let-go button (only while it is awake and the robot is held on a mark). */
    letGo() {
      if (!hill || !allow.button('letgo') || hill.mark < 0) return false;
      hill.letGo();
      step();
      return true;
    },
    /** The hill's marks' physics (null while they are not out). */
    hill,
    /** The block runner his programs run with here. */
    runner,
    /** Hold the buttons in `held` for `seconds` (stops once the lesson is done). */
    run: hold,
    /** "Start again" (only while it is awake): the robot back on the pad, the lesson's toys set out, the lesson back to the visit's first step. */
    reset() {
      if (!allow.button('reset')) return false;
      restart();
      return true;
    },
    /** True once the lesson has put another robot on the workbench. */
    get stale() { return stale(); },
    /** The lesson seesaw's physics (null without one). */
    get beam() { return beam; },
    /**
     * A tap on a seat of the lesson seesaw (only while the gate has the seats awake, the lesson opens that seat and the
     * supports hold the beam): a crate goes on (put) or the top one comes off. False when it didn't happen.
     * @param {'left' | 'right'} side @param {number} seat @param {boolean} put
     */
    seat(side, seat, put) {
      if (!beam || !allow.button('seats') || !watch.seesaw.free.includes(`${side === 'left' ? 'l' : 'r'}${seat}`)) return false;
      return put ? beam.add(side, seat) : beam.take(side, seat);
    },
    /** A tap on "Stoðir burt!" (only while the gate has it awake): the supports go; the hall goes on for `seconds` (the beam swings, settles, is lifted back). */
    supports(seconds = 3) {
      if (!beam || !allow.button('supports') || !beam.out()) return false;
      hold(seconds);
      return true;
    },
    /** A tap on the throw button (only while it is awake): the next step throws, as in the game. */
    tap() {
      if (!allow.button('throw')) return false;
      tapped = true;
      return true;
    },
    /** The throwing arms (src/sim/throw.js) and the throwing corner; every ring and bin lit on this visit ([kind, i]). */
    throwers, range, lit,
    /**
     * A child forks crate `i` (a toy of the hall, by its index) by eye: arm down, then taps of the drive buttons – a turn
     * while the fork points off it, a short drive when in line – until the fork's tips reach it, then arm up for `up`
     * seconds (the crate is scooped and lifted). Stops once the lesson is done.
     */
    scoop(i, up = 0.6) {
      const c = look.look.toys[i];
      hold(1.5, { armDown: 1 });
      byEye(c.x, c.z, () => hanger(), 2.2);
      hold(up, { armUp: 1 });
      hold(0.5);
    },
    /**
     * A child carries what the fork holds over floor point (x, z) by eye – lining the held crate up with it, until it is
     * within `near` – sets it down (arm down until the fork rests) and backs away.
     */
    carry(x, z, near = 0.35) {
      const held = grab.forks[0]?.carrying ?? -1;
      if (held >= 0) byEye(x, z, () => look.look.toys[held], near);
      hold(1.2, { armDown: 1 });
      hold(0.5);
      hold(1, { down: 1 });
      hold(1.5);
    },
    /** Leave the hall: the world goes. */
    leave() { w.dispose(); },
  };
}

/**
 * A visit to the lab with the robot on the workbench, the lesson watching (as src/scenes/labrun.js): { w, bot, look,
 * row, ran, runs, step(), act(what, ...args), leave() }. act() does what his finger does – a block tapped in the box
 * ('tap', kind: at the end of his row) or dragged in ('put', kind, place), a block's number chosen ('number', i, n), an arm
 * block's place ('arm', i, 'up' | 'middle' | 'floor'),
 * binned ('bin', i) or moved ('move', from, to), Hreinsa ('clear') and its ↶ ('unsweep'), ▶ ('run': to its end),
 * ▶ and ■ after a while ('stop', seconds), the robot home ('home') – and returns false when the gate didn't let it.
 * Every ▶ starts from the start square with the crates back on their squares, as in a lesson.
 */
export async function labVisit(setup) {
  const { bench, session } = setup;
  const w = await createWorld();
  w.addStatics(LAB.statics);
  const built = buildRobot(bench.robot, () => {});
  const watch = session.lab();
  const spawn = { ...LAB.spawn, yaw: LAB.spawn.yaw + (watch?.turned ? Math.PI : 0) };   // (a lesson may turn it round)
  const bot = addRobot(w, built, spawn);
  const start = standOn(bot, built, spawn, LAB.statics);
  const limbs = createLimbs(bot, built, STEP);
  const power = createPower(built.robot);
  bot.power(power.gains);
  const pens = createPens(w, bot, built, STEP);
  pens.down(true);
  const crates = addToys(w, labCrates(watch?.crates ?? []), null, () => {});
  const grab = createGrab(w, bot, built, limbs, crates.list);
  const goal = watch?.goal ? { c: watch.goal[0], r: watch.goal[1] } : null;
  const sight = createLabLook({ bot, crates: crates.list, goal });
  const memory = memoryOf(bench.robot);
  const out = { w, bot, look: sight.look, row: watch?.row ?? [], ran: [], runs: 0, swept: null, moved: false, pens, ink: pens.pens.map(() => []) };
  watch?.onStep(row => { if (row) { out.row = row; out.swept = null; } });
  let tick = 0, signal = 0;
  const runner = createRunner({
    /** The robot's main body. */
    get main() { return bot.main; },
    standing: bot.standing, reach: limbs.reach,
    /** Drive firmly, if the wheels have power (as the lab does). */
    drive(f, t) {
      const live = limbs.joints.wheel.some(j => (power.gains.get(j.n) ?? 0) > 0);
      bot.drive(live ? f : 0, live ? t : 0, true);
    },
    lights: () => true, beep: () => false, say: line => SAY.includes(line),
    /** The pens down or up; true when they are there (as the lab does). */
    pen(down) { pens.down(down); return pens.there; },
  }, () => {});

  /** One physics step: the program, the power, the world; the lesson sees it (a run that ended by itself on this step). */
  function step() {
    const was = runner.running;
    runner.step();
    if (power.step(bot.work)) bot.power(power.gains);
    w.step();
    bot.remember();
    grab.step();
    pens.step();
    pens.pens.forEach((p, i) => { if (p.touching) out.ink[i].push({ x: p.point.x, z: p.point.z }); });
    crates.step(++tick);
    if (signal > 0 && --signal === 0) runner.start(out.ran);
    const seen = sight.read(tick, runner.running, was && !runner.running, out.ran);
    setup.probe?.tick({ place: 'lab', held: {}, running: busy(), look: seen, bot });
    watch?.see(seen);
  }
  /** The robot back on the start square, power full, the crates on their squares (🏠, and every lesson ▶). */
  function home() {
    runner.stop();
    signal = 0;
    grab.reset();
    bot.reset(start, spawn.yaw);
    limbs.reset();
    pens.reset();
    pens.down(true);
    for (const line of out.ink) line.length = 0;
    power.reset();
    bot.power(power.gains);
    crates.tidy();
    out.moved = false;
  }
  /** ▶: the row runs from the start square (as much as the brain remembers). */
  function run() {
    if (!out.row.length) return;
    if (out.moved) home();
    out.moved = true;
    out.ran = out.row.slice(0, memory);
    out.runs++;
    if (watch?.delay) {                                     // far away: Hannes says the signal is on its way, and it flies there first
      signal = Math.round(watch.delay / STEP);
      setup.said.push('lessons.steps.signal');
    }
    else runner.start(out.ran);
  }
  /** True while the row runs or is on its way to the robot. */
  const busy = () => runner.running || signal > 0;
  /** His row is now `next` (an edit; ↶ can't bring a swept row back after it). */
  const edit = next => { out.row = next; out.swept = null; return true; };
  /** A new block of palette key `kind`. */
  const make = kind => PALETTE.find(p => p.key === kind).make();
  const ACTS = {
    tap: kind => allow.block(kind) && edit(insert(out.row, out.row.length, make(kind), memory)),
    put: (kind, at) => allow.block(kind) && edit(insert(out.row, at, make(kind), memory)),
    number: (i, n) => allow.edits && edit(change(out.row, i, { squares: n })),
    times: (i, n) => allow.edits && edit(change(out.row, i, { times: n })),
    arm: (i, to) => allow.edits && edit(change(out.row, i, { to })),
    bin: i => allow.edits && edit(remove(out.row, i)),
    move: (from, to) => allow.edits && edit(move(out.row, from, to)),
    clear: () => allow.button('clear') && !!out.row.length && (out.swept = out.row, out.row = [], true),
    unsweep: () => allow.button('clear') && !!out.swept && (out.row = out.swept, out.swept = null, true),
    home: () => allow.button('home') && (home(), true),
    run: () => {
      if (!allow.button('run')) return false;
      run();
      for (let i = 0; i < 60 / STEP && busy(); i++) step();
      for (let i = 0; i < 0.5 / STEP; i++) step();
      return true;
    },
    stop: seconds => {
      if (!allow.button('run')) return false;
      run();
      for (let i = 0; i < seconds / STEP && busy(); i++) step();
      runner.stop();
      signal = 0;
      for (let i = 0; i < 0.5 / STEP; i++) step();
      return true;
    },
  };
  return Object.assign(out, {
    step,
    /** Do what his finger does (see the top); false when the gate didn't let it. @param {string} what */
    act: (what, ...args) => ACTS[what](...args),
    /** Leave the lab: the world goes. */
    leave() { w.dispose(); },
  });
}

/** What a script does in the lab (labVisit act): outside the lab there is no such thing to touch. */
export const LAB_ACTIONS = ['tap', 'put', 'number', 'times', 'arm', 'bin', 'move', 'clear', 'unsweep', 'home', 'run', 'stop'];

/** The held buttons for a script's [button, direction] ('arm', -1 → { armDown: 1 }). */
const held = (button, dir) => ({ [KEYS[button][dir > 0 ? 0 : 1]]: 1 });

/**
 * Play a lesson's `solve` script (its band's own when it has one) – or another script – on a set-up lesson, going
 * where each step happens first (the hall for a hall step, out of it for a workshop step).
 * Steps: ['add', part, n, socket] · ['remove', n] · ['mirror', n] · ['swap', n, part] (the part dropped on part n) ·
 * ['gear', n] (a tap on the gear button of the wheel part n: the next gear for the wheels of its kind) · ['undo'] · ['wire', from, to] · ['hall'] (he
 * presses Prófa: a new visit, when Prófa is awake) · ['hold', 'arm' | 'claw' | 'forward' | 'turn' | 'tilt' | 'drop', dir, s] ·
 * ['fork', k, up] (a child forks the lesson's k-th toy by eye and lifts it: hallVisit scoop) · ['onto', k, near] (carries it over
 * the lesson's k-th toy by eye and sets it down there: hallVisit carry) · ['to', x, z, near] (…over floor point x, z) ·
 * ['throw', s] (a tap on the throw button, then s seconds – 3 unless told – for the ball to fly and come down) ·
 * ['planet', key] (a tap on the gravity switch) · ['mark', i] (a tap on the hill's mark i, 0 = the lowest) · ['letgo'] (the let-go button) · ['seat', side, seat] (a tap on a seat of
 * the lesson seesaw: a crate goes on) · ['unseat', side, seat] (a tap on its crates: one comes off) · ['supports', s] ("Stoðir burt!", then s seconds – 3 unless told) · ['program'] (▶ in the hall's program row: the lesson's program runs) ·
 * in the lab LAB_ACTIONS (labVisit act) ·
 * ['lift'] (claw open, arm down, close, arm up) · ['push'] (S6: steer the crate onto the taped line) · ['drive',
 * forward, turn, s] · ['reset'] (start again) · ['pace', 'slow' | 'fast'] (a tap on the speed switch, while it is
 * awake) · ['plug', from, to] (a tap on that wire's plug ring). A workshop action the gate refuses leaves the robot as it
 * was and is noted in setup.refused. Returns the hall visit open at the end (or null).
 */
export async function play(setup, script = setup.lesson.record.solve) {
  const { bench } = setup;
  const leave = () => { setup.hall?.leave(); setup.hall = null; };
  /** Go where the open step happens (the page does it by itself: src/ui/course.js reach). */
  const reach = async () => {
    const place = setup.session.lesson?.step?.place;
    if (setup.done) return;
    const was = setup.lab ? 'lab' : setup.hall ? 'hall' : 'shop';
    if (place && place !== 'lab' && setup.lab) { setup.lab.leave(); setup.lab = null; }
    if (place === 'lab' && !setup.lab) setup.lab = await labVisit(setup);
    if (place === 'hall' && setup.hall?.stale) { leave(); setup.hall = await hallVisit(setup, true); }   // (another ready robot: the game makes a new visit at once)
    if (place === 'hall' && !setup.hall) setup.hall = await hallVisit(setup);
    if (place && place !== 'hall' && setup.hall) leave();
    if (place && (setup.lab ? 'lab' : setup.hall ? 'hall' : 'shop') !== was) setup.probe?.place(place);
  };
  /** A change on the workbench, noted when the gate refused it. */
  const change = (what, robot) => { const was = bench.robot; bench.change(robot); if (bench.robot === was) setup.refused.push(what); };
  for (const [what, ...args] of script) {
    await reach();
    setup.probe?.action(what, args);
    const robot = bench.robot, hall = setup.hall;
    if (LAB_ACTIONS.includes(what)) { if (!setup.lab?.act(what, ...args)) setup.refused.push(what); continue; }
    if (what === 'hall') {
      if (!allow.button('test')) { setup.refused.push('hall'); continue; }
      leave();
      setup.hall = await hallVisit(setup);
    } else if (what === 'add') {                          // (a part plugs itself in where the gate allows it, as in the build screen)
      const { robot: next, n } = addPart(robot, { part: args[0], on: [args[1], args[2]] });
      change(what, plugIn(next, [n], allow.wire));
    } else if (what === 'remove') change(what, removePart(robot, args[0]).robot);
    else if (what === 'mirror') { const { robot: next, ns } = mirrorPart(robot, args[0]); change(what, plugIn(next, ns, allow.wire)); }
    else if (what === 'wire') change(what, addWire(robot, args[0], args[1]));
    else if (what === 'swap') change(what, swapPart(robot, args[0], args[1], { may: allow.wire }).robot);
    else if (what === 'gear') { if (allow.act('gear', args[0])) change(what, gearPart(robot, args[0]).robot); else setup.refused.push(what); }
    else if (what === 'undo') { if (!bench.undo()) setup.refused.push(what); }
    else if (!hall) setup.refused.push(what);            // a hall action in the workshop: there is no such button
    else if (what === 'reset') { if (!hall.reset()) setup.refused.push(what); }
    else if (what === 'program') { if (!hall.program()) setup.refused.push(what); }
    else if (what === 'pace') { if (allow.button('pace')) setup.slow = args[0] === 'slow'; else setup.refused.push(what); }
    else if (what === 'planet') { if (!hall.gravity(args[0])) setup.refused.push(what); }
    else if (what === 'mark') { if (!hall.mark(args[0])) setup.refused.push(what); }
    else if (what === 'letgo') { if (!hall.letGo()) setup.refused.push(what); }
    else if (what === 'seat' || what === 'unseat') { if (!hall.seat(args[0], args[1], what === 'seat')) setup.refused.push(what); }
    else if (what === 'supports') { if (!hall.supports(args[0])) setup.refused.push(what); }
    else if (what === 'plug') { if (!hall.plug(args[0], args[1])) setup.refused.push(what); }
    else if (what === 'hold') hall.run(args[2], held(args[0], args[1]));
    else if (what === 'fork') hall.scoop(hall.staged[args[0]].i, args[1]);
    else if (what === 'onto') { const t = hall.look.look.toys[hall.staged[args[0]].i]; hall.carry(t.x, t.z, args[1]); }
    else if (what === 'to') hall.carry(args[0], args[1], args[2]);
    else if (what === 'throw') { if (hall.tap()) hall.run(args[0] ?? 3); else setup.refused.push(what); }
    else if (what === 'drive') hall.run(args[2], { ...(args[0] && held('forward', args[0])), ...(args[1] && held('turn', args[1])) });
    else if (what === 'lift') {
      hall.run(1.5, held('claw', 1));
      hall.run(3, held('arm', -1));
      hall.run(1.5, held('claw', -1));
      hall.run(8, held('arm', 1));
    } else if (what === 'push') {             // he drives at the crate and taps the last bit until it is on the line
      const crate = hall.look.look.toys[hall.staged[0].i];
      for (let i = 0; i < 8 / STEP && fromTape(crate.x, crate.z) > 3; i++) hall.step(held('forward', 1));
      for (let taps = 0; taps < 20 && fromTape(crate.x, crate.z) > 0.8 && !setup.done; taps++) { hall.run(0.15, held('forward', 1)); hall.run(0.5); }
      hall.run(1.5);
    } else throw new Error(`unknown step ${what}`);
  }
  await reach();
  setup.hall?.run(1);
  return setup.hall ?? setup.lab;
}
