// @ts-check
/* ---------------------------------------------------------------
   The lab session: his robot on the lab's grid (src/scenes/lab.js),
   in physics, doing the program he lays out in blocks (src/ui/lab.js,
   src/logic/program.js) – "predict, then test" (D-106).
   He lays blocks in a row; ▶ runs them through the block runner
   (src/logic/run.js) on the physics steps, from where the robot
   stands now – as many as its brain remembers (memoryOf; an Aftur
   counts once, and the blocks inside it once each: fit). A longer row,
   kept from a bigger brain, runs its first ones: on every ▶ the red
   line after them pulses and Hannes says the brain's number ("Ég man
   bara 12!", D-119). A block added to a full row: Hannes says the
   brain remembers no more. While it runs, the block that runs is lit, ■ stops it,
   and a gold trail of light grows on the floor behind the robot (the
   last run's trail stays, faint, to compare). A say block shows a
   speech bubble over the robot.
   Once chapter 2 is won (canStep), the step button runs it one block
   at a time – the same runner, paced (src/logic/run.js): a tap runs
   the next block, then the robot waits; ▶ runs the rest. While it
   waits he may change his row: that ends the stepped run where the
   robot stands. A stepped run that reaches its end is told about
   like any other.
   Before a run he may plant his guess: the flag (tap 🚩, then a
   square – or drag the flag onto one). When the run ends:
     on the flag             gold sparks, a fanfare, "Beint á fánann!"
     plan on the flag, the   "you guessed right – it slid": a robot
     robot not               whose wheels skid in a turn (a car on
                             four driven wheels) stops off its square
     a square away / further a dashed line from the flag to where it
                             stopped, and Hannes says so (no score)
   Without a flag Hannes asks for a guess (a tip that fades once he
   plants flags himself); a robot that slid off its way or drove into
   the rim gets its why. The start-square button puts the robot back on
   the start square and clears the trails and the flag.
   His programs are his, not the robot's: Forritin mín (src/ui/shelf.js)
   keeps them on cards, and a card loads into this robot's row (it may
   drive differently: another robot, an honest lesson). A row he leaves
   (a card loaded, Hreinsa) that is on no card goes to the shelf's bin.
   The power model runs as in the hall (src/sim/power.js): a robot
   without power to its wheels stays put, and Hannes says why.
   His row may hold arm and claw blocks: they are in the box for a robot
   with that part – in a lesson when its step allows them, in free play
   from the start (D-177: what the theatre shows he can build) – and the
   arm and claw move as the hall's buttons move them.
   A pen arm (src/sim/pen.js) goes down as the lab opens: wherever the
   robot drives, its nib draws a glowing line on the grid (src/gfx/ink.js
   lab.ink). The lines stay – run after run, even after a trip to the
   workshop – until the start-square button takes the robot home. A
   pen block in his row lifts it or puts it down (in the box for a
   robot with a pen). A pen that draws nothing while the robot drives:
   Hannes says why (no power, or it doesn't reach the floor).
   A lesson in the lab (teach, src/learn/session.js lab): its gold star,
   crates and number strip on the grid, the grab help (src/sim/grab.js:
   a fork scoops a crate as the arm lifts, a claw holds what it closes
   on – as in the test hall), its row laid for him (and a
   later step's row as that step opens), a look after every physics
   step for its checks (src/learn/look.js createLabLook). Meanwhile
   Hannes says only the lesson's lines, every ▶ starts from the start
   square with the crates back on their squares (each run a fresh
   try; the last run's trail stays, faint, to compare), and nothing of
   the lab is saved – not the row, not the shelf, not its bin. A run
   that ends on the star throws sparks; one that pushed a crate thuds.
   A courier lesson (Sendillinn) sets out coloured squares (`spots`):
   the one the open step asks for breathes – or, named (not coloured),
   its column and row light up and cross – and a run that ends on it
   (or, with nothing asked, on any of them still waiting), where its
   blocks lead, pops a parcel up over it: sparks, a fanfare. The
   squares' names lie round the grid, except while a number strip is
   out.
   A lesson far away (its `delay`: Mars) sends the row like a signal:
   Hannes says it is on its way, and the robot starts that many seconds
   after ▶ (counted in physics steps).
   Time comes in only through frame(dt); the steps count ticks, so the
   simulation itself never reads the clock.
   --------------------------------------------------------------- */
import { Vector3, Object3D } from 'three/webgpu';
import '../parts/index.js';
import { createLoop } from '../core/loop.js';
import { play, hum } from '../core/sound.js';
import { diary } from '../core/diary.js';
import { playFanfare } from '../core/music.js';
import { feel } from '../core/feel.js';
import { buildRobot, disposeRobot } from '../parts/build.js';
import { addRobot, standOn } from '../sim/robot.js';
import { createLimbs } from '../sim/limbs.js';
import { createGrab } from '../sim/grab.js';
import { createPens } from '../sim/pen.js';
import { inkOf } from '../gfx/paint.js';
import { screenPoint } from '../gfx/screen.js';
import { createPower } from '../sim/power.js';
import { addToys } from '../sim/toys.js';
import { labCrates, MOST_CRATES } from '../learn/stage.js';
import { createLabLook } from '../learn/look.js';
import { createRunner, SQUARE } from '../logic/run.js';
import { plan, squareOf, verdict, memoryOf, setAside, takeBack, sizeOf, fit, kindOf, choosable, SAY } from '../logic/program.js';
import { fill } from '../core/report.js';
import { T } from '../text/is.js';
import { createWires } from '../gfx/cable.js';
import { createRobotLights } from '../gfx/eyeglow.js';
import { createLabUI } from '../ui/lab.js';
import { createShelf } from '../ui/shelf.js';
import { pointAt } from '../ui/hannes.js';
import { allow } from '../learn/allow.js';
import { onGrid } from './lab.js';

const HEAD = 3.4;                                    // the speech bubble's spot over the robot's middle (units)
// what Hannes says after a run that didn't end on his flag, or without one (verdict in src/logic/program.js)
// Hannes's tip about a block's chooser, by the block: the arm, claw and pen (a picture to choose) have their own, the others (a number, a line) share one
const chooserTipOf = kind => (kind === 'arm' || kind === 'claw' || kind === 'pen' ? 'partBlockTip' : 'blockTip');
const SAYS = { slid: 'labSlid', near: 'labNear', miss: 'labMiss', wall: 'labWall', drift: 'labDrift' };

/**
 * Start a lab session in the built lab. physics = the physics module (src/sim/world.js), robotData = a saved robot,
 * program = his saved row for this robot (a list of blocks), onProgram(blocks) = he changed it (save it), store = his
 * shelf of programs in the save ({ shelf, bin, keep(shelf, bin) }), hannes = the helper, camera, orbit = the lab's
 * camera control, calm() = true for calm motion, canStep() = true once he has the step button (chapter 2 won), onBack() = back to the workshop, onTheatre() = onto the theatre's stage.
 * Returns { enter(), leave(), frame(dt), still, busy, robotData, later(), dispose() }.
 */
export async function createLabRun({ lab, physics, robotData, program, onProgram, store, hannes, camera, orbit, calm, canStep, onBack, onTheatre }) {
  const w = await physics.createWorld();
  w.addStatics(lab.statics);
  for (const trail of [lab.trail, lab.before, lab.miss]) trail.clear();   // (a new robot: the old one's trails and flag go)
  lab.flag.hide();
  const built = buildRobot(robotData, RA.report);
  lab.scene.add(built.group);
  const bot = addRobot(w, built, lab.spawn);
  /** Where it starts facing `yaw` (it is put there): the middle of its wheels on the start square. @param {number} yaw */
  const startFacing = yaw => { bot.reset(lab.spawn.pos, yaw); return { pos: standOn(bot, built, { ...lab.spawn, yaw }, lab.statics), yaw }; };
  let startPose = startFacing(lab.spawn.yaw);                // (a lesson may turn it round: teach)
  const limbs = createLimbs(bot, built, physics.STEP);
  createWires(built);
  const lights = createRobotLights(built);
  const power = createPower(built.robot);
  /** Tell the robot's motors and its lights how well each part works on its power now. */
  function regain() { bot.power(power.gains); lights.power(power.gains); }
  regain();
  const wheels = limbs.joints.wheel;
  // the pen arms: down from the start, drawing in their paint's colour, each its own line (a new one: not on from before)
  const pens = createPens(w, bot, built, physics.STEP), inks = pens.pens.map(p => inkOf(p.ink));
  pens.down(true);
  lab.ink.lift();
  // the parts the arm, claw and pen blocks move: a servo that lifts, a claw's fingers, a pen arm's pen
  const parts = { arm: limbs.joints.arm.some(j => j.lifts), claw: limbs.joints.claw.length > 0, pen: pens.pens.length > 0 };

  const memory = memoryOf(robotData);                 // how many blocks its brain runs (the row's places)
  const state = {
    blocks: program,                 // his program now
    ran: [],                         // the blocks of the last run (the first `memory` of his row)
    flag: 'none',                    // his guess: 'none', 'set' (planted for the next run), 'told' (the last run's result shows)
    from: null,                      // where the running program started ({ x, z, heading }), for the plan
    warned: false,                   // Hannes said the wheels have no power (once a run)
    choosing: false,                 // he is choosing a square for the flag
    aside: false,                    // Hreinsa put the row it swept into the shelf's bin (↶ takes it back out)
    moved: false,                    // the robot has run since it was last put on the start square (a lesson's ▶ puts it back first)
    tick: 0,                         // physics steps so far (a lesson's look counts them)
    signal: 0,                       // a lesson far away: physics steps until the sent row reaches the robot (0: none on its way)
    paced: false,                    // the row on its way goes one block at a time
  };
  /** @type {LabWatch | null} */
  let lesson = null;                 // a lesson watching (teach): its things are out, its look is read every step, nothing is saved
  /** @type {ReturnType<typeof addToys> | null} */
  let crates = null;                 // a lesson's crates in physics (src/sim/toys.js)
  /** @type {ReturnType<typeof createGrab> | null} */
  let grab = null;                   // the grab help with a lesson's crates
  /** @type {ReturnType<typeof createLabLook> | null} */
  let sight = null;                  // a lesson's look (src/learn/look.js)
  /** @type {boolean[]} */
  let delivered = [];                // a courier lesson's spots that have their parcel
  const placer = new Object3D();     // (a crate's pose, for its picture)
  const at = { x: 0, z: 0 }, head = new Vector3(), spot = { x: 0, y: 0 };

  /** Which way the robot faces on the floor (radians, as the runner counts: 0 = +Z, growing to the left). */
  function heading() {
    const r = bot.main.rotation();
    return Math.atan2(2 * (r.x * r.z + r.w * r.y), 1 - 2 * (r.x * r.x + r.y * r.y));
  }

  /** The square the robot stands on now. */
  function standingSquare() {
    bot.standing(at);
    return squareOf(at.x, at.z);
  }

  const runner = createRunner({
    /** The robot's main body (a new one after every reset). */
    get main() { return bot.main; },
    standing: bot.standing,
    reach: limbs.reach,
    /**
     * Drive the wheels, firmly (programs measure their moves) – if any wheel gets power; else Hannes says why, once a run
     * (a robot with no wheels at all just stands: nothing to plug in).
     */
    drive(forward, turn) {
      const live = wheels.some(j => (power.gains.get(j.n) ?? 0) > 0);
      if ((forward || turn) && wheels.length && !live && !state.warned) {
        state.warned = true;
        hannes.say('warning', 'noPowerWheels', { icon: 'plug' });
      }
      bot.drive(live ? forward : 0, live ? turn : 0, true);
    },
    lights: lights.set,
    /** The pens down (they draw) or up; true when they are there. */
    pen(down) { pens.down(down); return pens.there; },
    /** A note (no block of the lab plays one yet). */
    beep: () => false,
    /** A speech bubble with ready line `line` over the robot, with a chirp; false for a line the lab doesn't know. */
    say(line) {
      if (!SAY.includes(line)) return false;
      ui.say(line);
      play('chime', 0.7);
      return true;
    },
  }, RA.report);

  /**
   * One physics step: the program → motors, the power, the world; the trail grows behind the robot. A lesson sees the
   * step (a run that ended by itself on it, too).
   */
  function step() {
    const was = runner.running;
    runner.step();
    if (power.step(bot.work)) regain();
    w.step();
    bot.remember();
    grab?.step();
    draw();
    state.tick++;
    crates?.step(state.tick);
    if (state.signal > 0 && --state.signal === 0) start();
    if (bot.isWild()) {
      RA.report('RA-F02', 'lab');
      goHome(false);
      return;
    }
    if (was) {
      bot.standing(at);
      lab.trail.add(at.x, at.z);
      if (!runner.running) finished();
    }
    if (lesson) lesson.see(sight.read(state.tick, runner.running, was && !runner.running, state.ran));
  }
  const loop = createLoop({ step, hz: 1 / physics.STEP });

  /**
   * After a physics step: each pen's nib that touches the floor draws on (a lifted one ends its line); pens that drew
   * nothing while the robot drove: Hannes says why (not in a lesson: it has its own lines).
   */
  function draw() {
    pens.step();
    pens.pens.forEach((p, i) => (p.touching ? lab.ink.add(i, p.point.x, p.point.y, p.point.z, inks[i]) : lab.ink.lift(i)));
    if (!pens.dry || lesson) return;
    if (pens.dry === 'power') hannes.say('warning', 'noPowerPen', { icon: 'plug' });
    else hannes.say('warning', 'penHigh', { icon: 'penUp' });
  }

  const ui = createLabUI({
    program,
    memory,
    calm,
    /**
     * True when the box may show block `kind`: the arm, claw and pen blocks only for a robot with that part – in a lesson
     * when its step allows them, in free play always (the part is his).
     */
    offered: kind => !Object.hasOwn(parts, kind) || (parts[kind] && (!allow.held || allow.block(kind))),
    /** He changed his program: keep it, and save it (not a lesson's row). A stepped run waiting for its next block is over. */
    onChange(blocks) {
      state.blocks = blocks;
      if (runner.waiting) stop();
      if (!lesson) { onProgram(blocks); chooserTip(blocks); }
    },
    /** He chose something in a block's chooser: he knows it now (Hannes stops telling, for that kind of block). */
    onPick(kind) { if (!lesson) hannes.did(chooserTipOf(kind)); },
    /** He tried to add a block to a full row: Hannes says the brain remembers no more. */
    onFull: tooLong,
    /** Hreinsa sweeps his row away: a row on no card goes into the shelf's bin (nothing he made is lost; a lesson's row: nowhere). */
    onClear(blocks) {
      play('whoosh', 0.6);
      if (lesson) return;
      const bin = setAside(store.shelf, store.bin, blocks);
      state.aside = bin !== store.bin;
      store.keep(store.shelf, bin);
    },
    /** ↶ brought the swept row back: it leaves the bin again (if Hreinsa put it there). */
    onUndo(blocks) {
      if (state.aside && !lesson) store.keep(store.shelf, takeBack(store.bin, blocks));
      state.aside = false;
      play('pop');
    },
    /** Forritin mín: his shelf of programs opens (a running program stops: a card may change the row). */
    onShelf() {
      stop();
      guess(false);
      shelf.open();
    },
    onRun: runAll, onStep: stepOne, onStop: stop, onHome: () => goHome(true), onBack, onTheatre, onGuess: guess,
    /** He let the flag go over screen point (x, y): plant it on the square there (off the grid: nothing). */
    onDrop(x, y) { plant(lab.squareAt(x, y, camera)); },
    /** He drags the flag over screen point (x, y) (or let go off the screen: null): light the square under it. */
    onHover(x, y) { lab.hover(x === null ? null : lab.squareAt(x, y, camera)); lab.choosing(x !== null); },
  });

  /**
   * Hannes's first words about the chooser: once a block with something to choose lies in his row (the first of its kind
   * of block), he says to tap it and points at it – once, and not again after he has chosen something himself.
   * @param {Block[]} blocks
   */
  function chooserTip(blocks) {
    for (const kind of blocks.flatMap(b => [b, ...(b.body ?? [])]).map(kindOf).filter(choosable)) {
      /** Where the first block of this kind is in the row now (the row is drawn anew at every change). */
      const target = out => { const el = document.querySelector(`#labRow [data-kind="${kind}"]`); return el ? pointAt(el)(out) : null; };
      if (hannes.tip('tip', chooserTipOf(kind), { icon: 'blocks', target })) return;
    }
  }

  const shelf = createShelf({ store, row: () => state.blocks, load: ui.load, hannes });

  /** Hannes: the brain remembers no more blocks (pointing at the row). */
  function tooLong() {
    hannes.say('warning', 'labFull', { icon: 'brain', target: pointAt(document.getElementById('labRow')) });
  }

  /** ▶: run his program – or, while it goes one block at a time, the rest of it straight through. */
  function runAll() {
    if (state.signal) return;
    if (!runner.running) { run(false); return; }
    runner.pace(false);
    play('blip');
  }

  /**
   * The step button: a new run's first block; while it waits, the next block; while ▶ runs, it waits after the block
   * running now (and goes one block at a time from then on).
   */
  function stepOne() {
    hannes.did('labStepTip');
    if (state.signal) return;
    if (!runner.running) { run(true); return; }
    if (!runner.paced) runner.pace(true);
    else if (runner.waiting) runner.more();
    else return;
    play('blip');
  }

  /**
   * Run his program from where the robot stands – as much of it as the brain remembers (a longer row, from a bigger
   * brain, keeps the rest: Hannes says why it waits) – straight through, or one block at a time (paced: its first block
   * now). An empty row: Hannes points at the blocks.
   */
  function run(paced) {
    if (!state.blocks.length) {
      hannes.say('tip', 'labEmpty', { icon: 'robot', target: pointAt(document.getElementById('labBox')) });
      return;
    }
    guess(false);
    if (state.flag === 'told') clearFlag();
    if (lesson && state.moved) { home(); lab.ink.clear(); }   // a lesson's try: from the start square, the crates back, a clean floor
    state.moved = true;
    lab.before.copy(lab.trail);
    lab.trail.clear();
    bot.standing(at);
    state.from = { x: at.x, z: at.z, heading: heading() };
    state.warned = false;
    lab.trail.add(at.x, at.z);
    state.ran = fit(state.blocks, memory);
    state.paced = paced;
    if (lesson?.delay) {                              // far away: the row flies there first
      state.signal = Math.round(lesson.delay / physics.STEP);
      hannes.say('info', 'lessons.steps.signal', { icon: 'mars' });
    } else start();
    diary.note('programRun', String(sizeOf(state.ran)));
    if (!lesson) hannes.did('labTip');
    if (sizeOf(state.blocks) > memory) forgets();
    play('blip');
  }

  /** The row starts on the robot (as he pressed ▶, or once the signal has got there): straight through, or its first block. */
  function start() {
    runner.start(state.ran);
    if (state.paced) { runner.pace(true); runner.more(); }
  }

  /** ▶ with a row longer than the brain's memory: the red line pulses and Hannes says the brain's number (every time, D-119). */
  function forgets() {
    ui.pulse();
    hannes.say('warning', fill(T.hannesSays.labMemory, { n: memory }), { icon: 'brain', target: pointAt(document.querySelector('#labRow .lb-end') ?? document.getElementById('labRow')) });
  }

  /** ■: stop the program where it is (no result: it didn't finish). */
  function stop() { state.signal = 0; runner.stop(); }

  /**
   * The program has run to its end: how the guess went (see the top of this file), or – with no guess – why it went
   * where it went, or a nudge to guess first.
   */
  function finished() {
    const real = standingSquare(), guessed = state.flag === 'set' ? lab.flag.square : null;
    ui.mark(real);
    if (lesson) { tried(real); return; }
    const how = verdict(real, plan(state.ran, state.from), guessed, onGrid);
    /** Hannes's callout to the robot where it stopped. */
    const robot = out => screenPoint(camera, head.set(at.x, 1, at.z), out);
    if (guessed) {
      state.flag = 'told';
      if (how !== 'right') {                     // a dashed line from his flag to where it stopped
        lab.miss.clear();
        lab.miss.add(guessed.c * SQUARE, guessed.r * SQUARE);
        lab.miss.add(at.x, at.z);
      }
    }
    if (how === 'right') {
      lab.sparks.fire();
      playFanfare('built');
      feel('win');
      hannes.say('success', 'labRight', { icon: 'star' });
    } else if (how === 'ok') hannes.tip('tip', 'labGuessTip', { icon: 'flag', target: pointAt(document.getElementById('labFlag')) });
    else hannes.say('info', SAYS[how], { icon: how === 'slid' || how === 'drift' ? 'bulb' : 'robot', target: robot });
  }

  /**
   * A lesson's run has ended with the robot on square `real` (the lesson's check says what it means, and Hannes says the
   * lesson's line): on the gold star sparks and a fanfare; on a courier's spot its parcel pops up (parcelAt); a crate
   * pushed off its square, a thud.
   */
  function tried(real) {
    const goal = lesson.goal, spot = parcelAt(real);
    if (spot >= 0) {
      delivered[spot] = true;
      lab.deliver(spot);
      play('pop');
    } else if (goal && real.c === goal[0] && real.r === goal[1]) lab.starred();
    else {
      if (sight.look.bumped) feel('bump');
      return;
    }
    playFanfare('built');
    feel('win');
  }

  /**
   * The courier's spot whose parcel a run that ended on square `real` delivers: the one the open step asks for – or, with
   * nothing asked, any still waiting – when the robot stopped there, where its blocks lead; else −1.
   */
  function parcelAt(real) {
    const asked = lesson.asked, plan = sight.look.plan;
    if (real.c !== plan.c || real.r !== plan.r) return -1;
    return lesson.spots.findIndex(([c, r], i) => c === real.c && r === real.r && !delivered[i] && (!asked || (asked[0] === c && asked[1] === r)));
  }

  /** Start choosing a square for the flag (on), or stop: the squares breathe, the camera holds still meanwhile. */
  function guess(on) {
    if (on && runner.running) return;
    state.choosing = on;
    lab.choosing(on);
    ui.guessing(on);
    orbit.controls.enabled = !on;
    if (on) hannes.say('tip', 'labPick', { icon: 'flag' });
  }

  /** Plant his guess on square `square` (null = off the grid: he may try again). */
  function plant(square) {
    lab.hover(null);
    if (!square) { lab.choosing(state.choosing); return; }
    lab.miss.clear();
    lab.flag.at(square);
    state.flag = 'set';
    guess(false);
    feel('snap');
    play('pop');
    hannes.did('labGuessTip');
  }

  /** Take his flag and its dashed line away. */
  function clearFlag() {
    lab.flag.hide();
    lab.miss.clear();
    state.flag = 'none';
  }

  /** The robot back on the start square, power full, its pens down to draw – and a lesson's crates back on their squares. */
  function home() {
    stop();
    grab?.reset();
    bot.reset(startPose.pos, startPose.yaw);
    limbs.reset();
    pens.reset();
    pens.down(true);
    lab.ink.lift();
    power.reset();
    regain();
    crates?.tidy();
    state.moved = false;
  }

  /**
   * The robot back on the start square (home), the trails and the flag gone – and, with `clean` (🏠, a lesson coming or
   * going), the pens' lines too.
   * @param {boolean} clean
   */
  function goHome(clean) {
    guess(false);
    home();
    if (clean) lab.ink.clear();
    lab.trail.clear();
    lab.before.clear();
    clearFlag();
    ui.mark(standingSquare());
    play('blip');
  }

  /** While choosing: a tap on the 3D view plants the flag on the square under the finger. */
  function tapped(e) {
    if (!state.choosing || !(e.target instanceof HTMLCanvasElement)) return;
    plant(lab.squareAt(e.clientX, e.clientY, camera));
  }

  /** Draw a lesson's crates where their bodies are (the others not at all). */
  function drawCrates() {
    crates?.list.forEach(({ body }, i) => {
      const t = body.translation(), q = body.rotation();
      placer.position.set(t.x, t.y, t.z);
      placer.quaternion.set(q.x, q.y, q.z, q.w);
      placer.updateMatrix();
      lab.crate(i, placer.matrix);
    });
    lab.flush();
  }

  /**
   * A lesson sets out its things (its gold star, crates, number strip, coloured squares), lays its row and watches every step – or, null,
   * the lab is his own again (the things gone). The robot starts on the start square – turned round, facing the camera, when
   * the lesson asks (`turned`).
   * @param {LabWatch | null} watch
   */
  function teach(watch) {
    const was = lesson;
    lesson = watch;
    grab?.letGo();
    if (crates) for (const { body } of crates.list) w.remove(body);
    crates = watch?.crates.length ? addToys(w, labCrates(watch.crates), null, RA.report) : null;
    grab = crates && createGrab(w, bot, built, limbs, crates.list);
    putAway();
    const goal = watch?.goal ? { c: watch.goal[0], r: watch.goal[1] } : null;
    lab.star(goal);
    lab.numbers(!!watch?.strip);
    lab.labels(!watch?.strip);
    lab.spots((watch?.spots ?? []).map(([c, r]) => ({ c, r })), !!watch?.coloured);
    delivered = [];
    ask();
    sight = watch ? createLabLook({ bot, crates: crates?.list ?? [], goal }) : null;
    const yaw = lab.spawn.yaw + (watch?.turned ? Math.PI : 0);
    if (yaw !== startPose.yaw) startPose = startFacing(yaw);
    goHome(!!watch || !!was);                          // (his own drawing stays from visit to visit; a lesson's floor starts clean)
    if (!watch) return;
    watch.onStep(row => {
      if (row) ui.load(row);
      ask();
    });
    ui.load(watch.row);
  }

  /** The square the lesson's open step asks for, shown on the grid: a coloured spot breathes, a named one gets its cross. */
  function ask() {
    const asked = lesson?.asked;
    lab.ask(asked ? { c: asked[0], r: asked[1] } : null, !lesson?.coloured);
  }

  /** A lesson's things off the grid: no star, no numbers, no coloured squares or parcels, no crates drawn – the squares' names back. */
  function putAway() {
    for (let i = 0; i < MOST_CRATES; i++) lab.crate(i, null);
    lab.flush();
    lab.star(null);
    lab.numbers(false);
    lab.labels(true);
    lab.spots([], false);
    lab.ask(null, false);
  }

  /**
   * Every drawn frame: run the physics steps that are due, draw between them, show what runs (▶ or ■, the lit block, the
   * next one while a stepped run waits), move the speech bubble with the robot.
   */
  function frame(dt) {
    const alpha = loop.advance(dt);
    bot.sync(alpha);
    if (crates) drawCrates();
    ui.running(state.signal ? 'run' : !runner.running ? 'idle' : !runner.paced ? 'run' : runner.waiting ? 'wait' : 'step');
    ui.block(runner.at, runner.waiting ? runner.coming : -1, runner.round);
    ui.placeBubble(screenPoint(camera, head.copy(bot.main.translation()).setY(HEAD), spot));
    hum.set(bot.wheelSpeed());
  }
  frame(0);

  return /** @satisfies {Sealed} */ ({
    /**
     * The lab is on screen: show the blocks (the step button once he has it); Hannes says how it works – or, once he has
     * the step button, what it does (when his manners allow: help.js).
     */
    enter() {
      const stepper = canStep();
      ui.show(true);
      ui.stepper(stepper);
      addEventListener('pointerup', tapped);
      if (lesson) return;
      if (!(stepper && hannes.tip('tip', 'labStepTip', { icon: 'step', target: pointAt(document.getElementById('labStep')) }))) {
        hannes.tip('tip', 'labTip', { icon: 'robot', target: pointAt(document.getElementById('labBox')) });
      }
    },
    /** Back to the workshop: stop the program, hide the blocks, stop the hum, take away any message. */
    leave() {
      stop();
      guess(false);
      removeEventListener('pointerup', tapped);
      shelf.close();
      ui.show(false);
      hum.set(0);
      hannes.hide();
    },
    /** True while nothing moves: no program runs and the physics has put the robot to sleep (the picture may be drawn calmly). */
    get still() { return (!runner.running || runner.waiting) && bot.main.isSleeping(); },
    /** True while a program runs (not while a stepped run waits for a tap): Hannes keeps his unasked tips back. */
    get busy() { return runner.running && !runner.waiting; },
    teach,
    /** The robot this session was made for (the saved data), so the game can tell when his robot has changed. */
    robotData,
    /** What shows later in the lab and is made ready with it (nothing of the session's own). */
    later: () => [],
    /** End this session for good: its robot, cables, blocks and physics world go (the lab itself stays, a lesson's things put away). */
    dispose() {
      putAway();
      shelf.remove();
      ui.remove();
      lights.dispose();
      disposeRobot(built.group);
      w.dispose();
    },
    frame,
  });
}
