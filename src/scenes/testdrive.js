/* ---------------------------------------------------------------
   The test drive: his robot in the test hall (src/scenes/hall.js),
   with physics, the drive buttons (src/ui/drive.js) and its power
   wires (src/gfx/cable.js).

   Physics runs in fixed steps of 1/60 s (src/core/loop.js). Every step
   reads the buttons, drives the wheels and moves the arm and claw
   (only parts that get power move – src/sim/power.js), steps the
   world, and notes the poses; every frame draws in between the last
   two steps and the camera follows the robot.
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
import { play, hum } from '../core/sound.js';
import { feel } from '../core/feel.js';
import { buildRobot } from '../parts/build.js';
import { addRobot } from '../sim/robot.js';
import { createPoses } from '../sim/poses.js';
import { poweredParts } from '../sim/power.js';
import { createWires } from '../gfx/cable.js';
import { createDriveUI } from '../ui/drive.js';
import { pointAt } from '../ui/hannes.js';

const ARM = { min: 0, max: 1.5, rate: 1.6 };         // the arm: straight up (0) to pointing forward (1.5 rad); rad per second
const CLAW = { min: -0.1, max: 0.6, rate: 2.2 };     // claw fingers: closed to open (rad); rad per second
const WHIRR_TICKS = 22;                              // the servo sound again after this many steps while it moves
const BUMP = { drop: 5, ticks: 24 };                 // a felt bump: losing 5 units/s of speed in one step; at most every 0.4 s
const TIPPED_TICKS = 90;                             // lying on its side this long (1.5 s): Hannes says how to get up
const SQUARE = 2;                                    // one floor square (reitur) is 2 units

/**
 * Start the test drive in a built hall. physics = the physics module (src/sim/world.js), robotData = a saved robot,
 * hannes = the helper, camera = the camera, orbit = the hall's camera control, onBack() = back to the workshop.
 * Returns { enter(), leave(), frame(dt) }.
 */
export async function createTestDrive({ hall, physics, robotData, hannes, camera, orbit, onBack }) {
  const { STEP } = physics, w = await physics.createWorld();
  w.addStatics(hall.statics);
  const spawn = { pos: [hall.spawn.pos[0], 0.05, hall.spawn.pos[2]], yaw: hall.spawn.yaw };

  const built = buildRobot(robotData, RA.report);
  hall.scene.add(built.group);
  const bot = addRobot(w, built, spawn);
  const main = built.bodies[0].node;

  // crates: each mesh follows its own physics body
  const crates = hall.crates.map(c => ({ ...c, body: w.addBox(c.size, c.pos, c.mass) }));
  const cratePoses = createPoses(crates.length);
  /** Note every crate's pose after a step. */
  const noteCrates = () => { cratePoses.next(); for (let i = 0; i < crates.length; i++) cratePoses.note(i, crates[i].body); };
  noteCrates(); cratePoses.settle();

  // what moves: wheels, arm servos, claw fingers – each with the part it belongs to (for power)
  const joints = kind => built.bodies.filter(b => b.joint?.link.joint === kind).map(b => ({ key: b.key, n: b.joint.n }));
  const wheels = joints('motor'), arms = joints('servo'), fingers = joints('finger');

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

  const ui = createDriveUI({ onReset: reset, onBack, onPlug: togglePlug });
  ui.plugs(built.robot.wires.length);

  const lift = hall.view.target.y - hall.spawn.pos[1];  // the camera looks this far above the robot's feet
  const follow = new Vector3(), screen = new Vector3(), plugAt = new Vector3(), spot = { x: 0, y: 0 };
  const state = { arm: 0, claw: 0, whirr: 0, warned: null, bumpAt: -BUMP.ticks, speed: 0, tipped: 0, told: false, driven: 0 };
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

  /** True when every part in the list gets power; if not, Hannes says why (once per press, until it is fixed). */
  function hasPower(list, textKey) {
    let dead = null;
    for (const j of list) if (!powered.has(j.n)) dead = j;
    if (!dead) return true;
    if (state.warned !== textKey) {
      state.warned = textKey;
      hannes.say('warning', textKey, { icon: 'plug', target: plugTarget(dead.n) });
    }
    return false;
  }

  /** Move a joint target towards min or max (dir 1 = towards max) for one step; true if it moved. */
  function nudge(key, range, dir) {
    const next = Math.min(range.max, Math.max(range.min, state[key] + dir * range.rate * STEP));
    if (next === state[key]) return false;
    state[key] = next;
    return true;
  }

  /** One physics step: buttons → motors, step the world, then the checks (wild, bump, driven squares, tipped over). */
  function step(tick) {
    const { input } = ui;
    if ((input.forward || input.turn) && hasPower(wheels, 'noPowerWheels')) bot.drive(input.forward, input.turn);
    else bot.drive(0, 0);
    let moved = false;
    if (input.arm && hasPower(arms, 'noPowerArm') && nudge('arm', ARM, -input.arm)) {
      for (const a of arms) bot.aim(a.key, state.arm);
      moved = true;
    }
    if (input.claw && hasPower(fingers, 'noPowerClaw') && nudge('claw', CLAW, input.claw)) {
      for (const f of fingers) bot.aim(f.key, state.claw);
      moved = true;
    }
    if (moved && tick - state.whirr >= WHIRR_TICKS) { state.whirr = tick; play('whirr', 0.7); }
    if (!input.forward && !input.turn && !input.arm && !input.claw) state.warned = null;   // a new press may warn again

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

  /** Put the robot back on its wheels on the start pad, arm up and claw as built, the squares counter back to 0. */
  function reset() {
    bot.reset(spawn.pos, spawn.yaw);
    Object.assign(state, { arm: 0, claw: 0, speed: 0, tipped: 0, told: false, driven: 0 });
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
      state.warned = null;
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
    /** Back to the workshop: hide the buttons, stop the hum, take away any message about the hall. */
    leave() {
      ui.show(false);
      hum.set(0);
      hannes.hide();
    },
    frame,
  };
}
