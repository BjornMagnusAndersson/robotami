// @ts-check
/* ---------------------------------------------------------------
   The rolling marks (LEARNING.md chapter 9, lesson 63 "Hærra upp,
   lengra"): three marks up the ramp hill's back slope, a robot set on
   one and let go, and how far it rolls past the slope's foot. The
   hall's layout is LAYOUT.roll in src/scenes/hall.js (the marks, the
   foot, the sand behind it); pictures: src/scenes/hill.js.
   Two parts, like the tilt table (src/sim/tilt.js):
   - addHill: the physics side the test drive uses. putOn(i) is the
     pose of mark i (the robot tipped along the slope, facing down it,
     a hair over it); the test drive sets the robot there and holds it
     (hold(i): every piece frozen). letGo(): the pieces are free
     again and the wheel motors let go (coast), so any robot rolls
     down – a cart on Frjáls hjól and his own robot alike (a robot
     whose wheels hold would stand there: a dead end for a child).
     Past the foot the sand slows everything on it by a steady amount
     (ROLL.slow, units/s each second), so a roll ends before the back
     wall and a higher mark rolls clearly farther. The motors take
     hold again when he drives (drive()) or starts again (clear()).
   - createRoll: the watch (pure, deterministic: it reads the hall's
     look after every physics step – look.mark: the mark the robot is
     held on, look.rolling: the mark it was let go from, look.going: a
     drive button held, where its front is – and counts physics steps, like the tape and the braking watch). A
     roll begins when the robot is let go off a mark; it is measured
     once its front has stood still (MEASURE.still): the straight way
     from the slope's foot to where the front stopped, in units and in
     whole squares (as he counts them on the tape). Driving instead of
     letting go spoils the roll. Taking another mark, or the same one
     again, starts afresh.
   The lesson check (src/learn/checks.js rolled) and the tape he sees
   (src/scenes/measure.js) use this same watch.
   --------------------------------------------------------------- */
import { SQUARE, MEASURE, stillness } from './measure.js';
import { STEP } from './world.js';

/**
 * Where a robot is set down on mark `i` of the hill (`roll` = LAYOUT.roll): { pos, yaw, pitch } for bot.reset – the mark's
 * spot a hair over the slope, facing down it, tipped along it.
 * @param {RollLayout} roll
 * @param {number} i
 */
export function markAt(roll, i) {
  const { z, y } = roll.marks[i];
  return { pos: [roll.x, y + roll.lift, z], yaw: roll.yaw, pitch: roll.pitch };
}

/**
 * The hill's physics for a robot `bot` (src/sim/robot.js addRobot): { mark – the mark it is held on (−1: none), from – the
 * mark it was let go from and rolls on from (−1: none: not let go yet, or he has driven since), hold(i) – it was just set on
 * mark i: freeze it, letGo() – it rolls (the motors let go), drive() – he drives: the motors take hold again (and a held robot
 * is let go first), clear() – start again: nothing held, the motors hold, step() – once a physics step: the sand slows what
 * is on it }.
 * @param {any} bot
 * @param {RollLayout} roll
 */
export function addHill(bot, roll) {
  let mark = -1, from = -1, free = false;                 // free: the wheel motors have let go (a robot rolls on after it is let go)
  const [x0, x1] = roll.sand.x, [z0, z1] = roll.sand.z;   // (z0: the foot, z1: the back wall; the sand lies between them)
  return {
    /** The mark the robot is held on (−1: none). */
    get mark() { return mark; },
    /** The mark it was let go from (−1: none). */
    get from() { return from; },
    /** The robot was just set on mark i: every piece held where it is, the motors holding. @param {number} i */
    hold(i) {
      bot.hold(true);
      bot.coast(false);
      mark = i;
      from = -1;
      free = false;
    },
    /** Let go: the pieces are free and the motors let go, so it rolls down by itself. */
    letGo() {
      if (mark < 0) return;
      bot.hold(false);
      bot.coast(true);
      from = mark;
      mark = -1;
      free = true;
    },
    /** He drives (an arrow, a program): a held robot is let go, and the motors take hold again. */
    drive() {
      this.letGo();
      if (!free) return;
      bot.coast(false);
      free = false;
      from = -1;
    },
    /** Start again: the robot was set somewhere else (its bodies are new): nothing held, the motors hold. */
    clear() {
      mark = from = -1;
      free = false;
    },
    /** One physics step (before it): on the sand a steady slowing – what rolls on it loses `roll.slow` units/s every second. */
    step() {
      const t = bot.main.translation();
      if (t.x < x0 || t.x > x1 || t.z > z0 || t.z < z1) return;
      const v = bot.main.linvel(), speed = Math.hypot(v.x, v.z);
      if (speed > 0) bot.slow(Math.max(0, 1 - (roll.slow * STEP) / speed));
    },
  };
}

/**
 * The rolling watch (see the top) for hill layout `roll`: { see(look) – one physics step; returns 'held' on the step the
 * robot is set on a mark, 'go' on the step it is let go, 'measured' on the step the roll is measured, 'spoilt' on the
 * step he drives instead of letting go (or while it rolls) – reset(), and state ('wait' | 'held' | 'roll' | 'measured' |
 * 'spoilt'), mark (the mark it was held on last, −1 before any), from and to ({ x, z }: the foot, where the front
 * stopped), units, squares (of the last roll) }.
 * @param {RollLayout} roll
 */
export function createRoll(roll) {
  const still = stillness();
  const r = { state: 'wait', mark: -1, from: { x: 0, z: 0 }, to: { x: 0, z: 0 }, units: 0, squares: 0 };
  return {
    /** Start again: waiting, nothing measured. */
    reset() { still.reset(); Object.assign(r, { state: 'wait', mark: -1, units: 0, squares: 0 }); },
    /** One physics step's look. @param {HallLook} look */
    see(look) {
      if (look.mark >= 0) {                                // set on a mark (again, or another): a new roll begins from there
        const again = r.state === 'held' && r.mark === look.mark;
        Object.assign(r, { state: 'held', mark: look.mark, units: 0, squares: 0 });
        return again ? '' : 'held';
      }
      if (look.rolling >= 0 && (r.state === 'held' || r.state === 'wait')) {   // let go off a mark (a watch made late sees it too)
        Object.assign(r, { state: 'roll', mark: look.rolling, units: 0, squares: 0 });
        still.reset();
        return 'go';
      }
      if (r.state === 'held') {                            // off the mark without being let go: he drove (or started again)
        r.state = look.going ? 'spoilt' : 'wait';
        return look.going ? 'spoilt' : '';
      }
      if (r.state !== 'roll') return '';
      if (look.going) { r.state = 'spoilt'; return 'spoilt'; }
      if (still.see(look) < MEASURE.still.ticks) return '';
      r.from = { x: look.fx, z: roll.foot };
      r.to = { x: look.fx, z: look.fz };
      r.units = Math.max(0, roll.foot - look.fz);          // (down the slope is towards −Z)
      r.squares = Math.floor(r.units / SQUARE);
      r.state = 'measured';
      return 'measured';
    },
    get state() { return r.state; },
    get mark() { return r.mark; },
    get from() { return r.from; },
    get to() { return r.to; },
    get units() { return r.units; },
    get squares() { return r.squares; },
  };
}
