/* ---------------------------------------------------------------
   The test drive: his robot in the test hall (src/scenes/hall.js),
   with physics, the drive buttons (src/ui/drive.js) and its power
   wires (src/gfx/cable.js).

   Physics runs in fixed steps of 1/60 s (src/core/loop.js). Every step
   reads the buttons, drives the wheels and moves the arm and claw
   (only parts that get power move – src/sim/power.js), steps the
   world, and notes the poses; every frame draws in between the last
   two steps and the camera follows the robot.
   The dance button plays a ready-made program (src/logic/dances.js)
   through the block runner (src/logic/run.js), which takes the place
   of the buttons until the dance is over or he stops it; then the
   robot tidies up (arm up, claw closed) and the buttons work again.
   What he feels: the motor hums with the wheels' speed, the servo
   whirrs while it moves, a hard hit on a wall or a crate thumps.
   Hannes explains: no power (a wire unplugged), the robot on its
   side, and the robot put back when the physics went wild (RA-F02).
   Time comes in only through frame(dt); the steps count ticks, so the
   simulation itself never reads the clock.
   --------------------------------------------------------------- */
import { Vector3 } from 'three/webgpu';
import '../parts/index.js';
import { createLoop } from '../core/loop.js';
import { play, hum, NOTES } from '../core/sound.js';
import { feel } from '../core/feel.js';
import { buildRobot, disposeRobot } from '../parts/build.js';
import { addRobot } from '../sim/robot.js';
import { createLimbs, ARM, CLAW } from '../sim/limbs.js';
import { createPoses } from '../sim/poses.js';
import { poweredParts } from '../sim/power.js';
import { createRunner, SQUARE } from '../logic/run.js';
import { DANCES } from '../logic/dances.js';
import { createWires } from '../gfx/cable.js';
import { createRobotLights } from '../gfx/eyeglow.js';
import { createDriveUI } from '../ui/drive.js';
import { pointAt } from '../ui/hannes.js';

const HAND_SPIN = 0.5;                               // the buttons turn at half speed: he can aim, and it doesn't skid on (owner)
const WHIRR_TICKS = 22;                              // the servo sound again after this many steps while it moves
const BUMP = { drop: 5, ticks: 24 };                 // a felt bump: losing 5 units/s of speed in one step; at most every 0.4 s
const TIPPED_TICKS = 90;                             // lying on its side this long (1.5 s): Hannes says how to get up
const NO_POWER = { wheel: 'noPowerWheels', arm: 'noPowerArm', claw: 'noPowerClaw' };   // what Hannes says, per kind of joint
const DANCE = DANCES[0];                             // the dance the button plays
const TIDY = [{ b: 'arm', to: 'up' }, { b: 'claw', open: false }];   // after a dance: the robot as it was

/**
 * Start the test drive in a built hall. physics = the physics module (src/sim/world.js), robotData = a saved robot,
 * hannes = the helper, camera = the camera, orbit = the hall's camera control, onBack() = back to the workshop.
 * Returns { enter(), leave(), frame(dt), still, robotData, dispose() }.
 */
export async function createTestDrive({ hall, physics, robotData, hannes, camera, orbit, onBack }) {
  const { STEP } = physics, w = await physics.createWorld();
  w.addStatics(hall.statics);
  const spawn = { pos: [hall.spawn.pos[0], 0.05, hall.spawn.pos[2]], yaw: hall.spawn.yaw };

  const built = buildRobot(robotData, RA.report);
  hall.scene.add(built.group);
  const bot = addRobot(w, built, spawn);
  const main = built.bodies[0].node;
  const limbs = createLimbs(bot, built, STEP);         // the arm and claw, and which joints belong to which part (for power)
  const lights = createRobotLights(built.group);

  // crates: each mesh follows its own physics body
  const crates = hall.crates.map(c => ({ ...c, body: w.addBox(c.size, c.pos, c.mass) }));
  const cratePoses = createPoses(crates.length);
  /** Note every crate's pose after a step. */
  const noteCrates = () => { cratePoses.next(); for (let i = 0; i < crates.length; i++) cratePoses.note(i, crates[i].body); };
  noteCrates(); cratePoses.settle();

  const wires = createWires(built);
  const powered = new Set();
  /** Work out which parts get power from the wires plugged in now, and tell the robot. */
  function repower() {
    const plugged = built.robot.wires.filter((_, i) => wires.plugged(i));
    powered.clear();
    for (const n of poweredParts(built.robot, plugged)) powered.add(n);
    bot.power(powered);
  }
  repower();

  const ui = createDriveUI({ onReset: reset, onBack, onPlug: togglePlug, onDance: () => dance(!state.dancing) });
  ui.plugs(built.robot.wires.length);

  const lift = hall.view.target.y - hall.spawn.pos[1];  // the camera looks this far above the robot's feet
  const follow = new Vector3(), screen = new Vector3(), plugAt = new Vector3(), spot = { x: 0, y: 0 };
  const state = { tick: 0, whirr: 0, bumpAt: -BUMP.ticks, speed: 0, tipped: 0, told: false, driven: 0, dancing: false };
  const warned = new Set();                             // the "no power" messages Hannes has said (not again until it is fixed)
  const last = new Vector3().copy(bot.main.translation());

  /** The screen point of world point p (written into out, an { x, y } object), or null when it is behind the camera. */
  function toScreen(p, out) {
    screen.copy(p).project(camera);
    if (screen.z > 1) return null;
    out.x = (screen.x + 1) / 2 * innerWidth;
    out.y = (1 - screen.y) / 2 * innerHeight;
    return out;
  }

  /** Hannes's callout to the plug of the wire that feeds part n (or no callout if no wire does). */
  function plugTarget(n) {
    const i = built.robot.wires.findIndex(wire => wire.to === n);
    return i < 0 ? null : out => toScreen(wires.plugPoint(i, plugAt), out);
  }

  /** True when every joint of this kind ('wheel', 'arm', 'claw') gets power; if not, Hannes says why (once, until it is fixed). */
  function hasPower(kind) {
    let dead = null;
    for (const j of limbs.joints[kind]) if (!powered.has(j.n)) dead = j;
    if (!dead) return true;
    if (!warned.has(kind)) {
      warned.add(kind);
      hannes.say('warning', NO_POWER[kind], { icon: 'plug', target: plugTarget(dead.n) });
    }
    return false;
  }

  /** Set the wheels (forward and turn from −1 to 1; firm = hold the speed exactly: see drive() in src/sim/robot.js) – if they get power. */
  function drive(forward, turn, firm) {
    if ((forward || turn) && hasPower('wheel')) bot.drive(forward, turn, firm);
    else bot.drive(0, 0, firm);
  }

  /**
   * Move the arm or the claw one step towards an angle, with the servo's whirr. Returns true when there is nothing
   * (more) to do: it is there, or it gets no power.
   */
  function reach(limb, angle) {
    if (!hasPower(limb) || limbs.reach(limb, angle)) return true;
    if (state.tick - state.whirr >= WHIRR_TICKS) { state.whirr = state.tick; play('whirr', 0.7); }
    return false;
  }

  // programs drive the robot the same way the buttons do (same power rule, same sounds)
  const runner = createRunner({
    /** The robot's main body (a new one after every reset). */
    get main() { return bot.main; },
    standing: bot.standing, reach,
    /** Programs hold their speeds exactly (their moves are measured). */
    drive: (forward, turn) => drive(forward, turn, true),
    lights: lights.set,
    /** Play a note by name; false for a name that is no note. */
    beep(note) {
      if (!Object.hasOwn(NOTES, note)) return false;
      play('note', 0.8, NOTES[note]);
      return true;
    },
  }, RA.report);

  /** Start the dance (on = true), or end it: the robot stops, its lights go back and it tidies up. */
  function dance(on) {
    if (on === state.dancing) return;
    state.dancing = on;
    ui.dancing(on);
    warned.clear();
    if (on) {
      runner.start(DANCE.blocks, DANCE.beat);
      hannes.say('success', 'dance', { icon: 'dance' });
    } else {
      lights.set(null);
      runner.start(TIDY);
    }
  }

  /** One physics step: the program or the buttons → motors, step the world, then the checks (wild, bump, driven squares, tipped over). */
  function step(tick) {
    const { input } = ui, pressing = input.forward || input.turn || input.arm || input.claw;
    state.tick = tick;
    if (runner.running && !state.dancing && pressing) runner.stop();      // he takes over while the robot tidies up
    if (runner.running) {
      runner.step();
      if (!runner.running) dance(false);                                 // danced to the end
    } else {
      drive(input.forward, input.turn * HAND_SPIN, false);
      if (input.arm) reach('arm', input.arm > 0 ? ARM.min : ARM.max);
      if (input.claw) reach('claw', input.claw > 0 ? CLAW.max : CLAW.min);
      if (!pressing) warned.clear();                                     // a new press may warn again
    }

    w.step();
    bot.remember();
    noteCrates();

    if (bot.isWild()) {
      RA.report('RA-F02', 'starter');
      reset();
      hannes.say('info', 'wild', { icon: 'reset' });
      return;
    }
    for (const c of crates) if (w.isWild(c.body)) putBack(c);

    // a hard hit: the robot loses a lot of speed in one step
    const p = bot.main.translation(), v = bot.main.linvel(), speed = Math.hypot(v.x, v.z);
    if (state.speed - speed > BUMP.drop && tick - state.bumpAt > BUMP.ticks) { state.bumpAt = tick; feel('bump'); }
    state.speed = speed;

    // squares driven: the path along the floor, counted in whole squares
    const along = Math.hypot(p.x - last.x, p.z - last.z);
    if (along > 0.001) state.driven += along;
    last.set(p.x, p.y, p.z);

    // on its side for a while: Hannes points at the start-again button (once, until it stands again)
    const r = bot.main.rotation(), up = 1 - 2 * (r.x * r.x + r.z * r.z);      // how much the robot's top points up
    state.tipped = up < 0.35 ? state.tipped + 1 : 0;
    if (state.tipped === TIPPED_TICKS && !state.told) {
      state.told = true;
      hannes.say('tip', 'tipped', { icon: 'reset', target: pointAt(document.getElementById('reset')) });
    }
    if (up > 0.9) state.told = false;
  }
  const loop = createLoop({ step, hz: 1 / STEP });

  /** A crate whose physics went wild goes back to where it started, standing still (RA-F02). */
  function putBack(c) {
    RA.report('RA-F02', 'crate');
    c.body.setTranslation({ x: c.pos[0], y: c.pos[1], z: c.pos[2] }, true);
    c.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    c.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    c.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  /** End any dance or tidying up at once (the robot is about to be put back, or he leaves the hall). */
  function halt() {
    dance(false);
    runner.stop();
  }

  /** Put the robot back on its wheels on the start pad, arm up and claw as built, the squares counter back to 0. */
  function reset() {
    halt();
    bot.reset(spawn.pos, spawn.yaw);
    limbs.reset();
    Object.assign(state, { speed: 0, tipped: 0, told: false, driven: 0 });
    last.copy(bot.main.translation());
    play('blip');
  }

  /** Tap on plug ring i: pull wire i's plug out, or push it back in. */
  function togglePlug(i) {
    const on = !wires.plugged(i);
    wires.plug(i, on);
    repower();
    if (on) {
      feel('zap');
      warned.clear();
      hannes.say('success', 'powerBack', { icon: 'plug' });
    } else feel('snap');
  }

  /** Every drawn frame: run the physics steps that are due, draw between them, follow the robot, move the plug rings. */
  function frame(dt) {
    const alpha = loop.advance(dt);
    bot.sync(alpha);
    for (let i = 0; i < crates.length; i++) cratePoses.place(i, crates[i].mesh, alpha);
    orbit.follow(follow.set(main.position.x, main.position.y + lift, main.position.z));
    ui.squares(Math.floor(state.driven / SQUARE));
    if (state.dancing) ui.block(runner.block);
    for (let i = 0; i < built.robot.wires.length; i++) ui.placePlug(i, toScreen(wires.plugPoint(i, plugAt), spot), wires.plugged(i));
    hum.set(bot.wheelSpeed());
  }
  frame(0);

  return {
    /** The hall is on screen: show the buttons; the first time, Hannes says how to drive. */
    enter(first) {
      ui.show(true);
      if (first) hannes.say('tip', 'driveTip', { icon: 'wheel' });
    },
    /** Back to the workshop: end any dance, hide the buttons, stop the hum, take away any message about the hall. */
    leave() {
      halt();
      ui.show(false);
      hum.set(0);
      hannes.hide();
    },
    /** True while nothing moves: no dance, and the physics has put the robot to sleep (the picture may be drawn calmly). */
    get still() { return !state.dancing && bot.main.isSleeping(); },
    /** The robot this drive was made for (the saved data), so the game can tell when his robot has changed. */
    robotData,
    /** End this test drive for good: its robot, cables, buttons and physics world go (the hall itself stays). */
    dispose() {
      ui.remove();
      disposeRobot(built.group);
      w.dispose();
    },
    frame,
  };
}
