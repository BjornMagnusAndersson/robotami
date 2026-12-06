// @ts-check
/* ---------------------------------------------------------------
   The block runner: it makes a robot do a program, one block at a
   time, in step with the physics (D-007). This is the seed of the
   lab's interpreter (M3); it plays the ready-made dances
   (src/logic/dances.js) and the programs he makes himself in the
   test hall (Forrita: src/ui/program.js, src/logic/program.js).

   A program is plain data: a list of blocks. A block is an object
   whose `b` says which block it is. The ids and field names are
   saved in his programs later – NEVER rename one:

     { b: 'forward', squares: 1 }      drive forward that many floor squares (1 square = 2 units)
     { b: 'back', squares: 1 }         drive backwards
     { b: 'turn', dir: 'left' | 'right', amount: 'eighth' | 'quarter' | 'half' | 'full' }   turn on the spot
     { b: 'arm', to: 'up' | 'middle' | 'down' | 'floor' }   the arm: up, half way down, down a quarter turn (forward),
                                       or down to where the tool meets the floor (each robot its own: src/sim/limbs.js)
     { b: 'claw', open: true | false }
     { b: 'pen', down: true | false }  the pen arm's pen down onto the floor (it draws) or up (src/sim/pen.js)
     { b: 'wait', beats: 1 }           stand still (a beat is half a second unless the program has its own)
     { b: 'lights', color: 'ruby' }    the colour of the robot's lights (a gem colour key from src/gfx/paint.js)
     { b: 'beep', note: 'C5' }         play a note (the names in NOTES, src/core/sound.js)
     { b: 'repeat', times: 3, body: [ …blocks ] }
     { b: 'say', line: 'hello' }       a speech bubble over the robot with one of the ready lines (SAY_LINES in
                                       src/logic/program.js; its words are in src/text/is.js)

   How it runs: step() is called once every physics step, before the
   world moves. It never looks at the clock – only at step counts and
   at where the robot really is. "Forward 1 square" ends when the
   robot has really moved 2 units, and a quarter turn when it has
   really turned 90° – it slows down in time to stop right there – so
   a program lands where it should on a slope too. A block that can't
   get there (a wall, no power) gives up after a while and the program
   goes on.
   The runner remembers where the robot should be standing and which
   way it should be facing after each block (like a map and a
   compass): the next block starts from that and not from the last
   block's tiny miss, so small misses don't add up over a long
   program. If the robot was knocked far off (or a block gave up), it
   starts again from where it really is.
   A block the runner doesn't know, or with a value it can't use, is
   skipped and logged (RA-L01).
   With a beat (a dance), every block starts on a half beat, so the
   moves and the notes keep time, and lights and beeps take no time.
   Without one (his own programs) lights and beeps take a moment
   (FLASH), so he sees each block light up and hears each note, and a
   speech bubble stays SAY beats before the next block begins.
   One block at a time (pace, the lab's step button): a block runs
   to its end as always, then the program waits – the robot standing
   – until more() lets the next one begin; pace(false) runs the rest
   straight through. It is the same program run the same way, so it
   ends on the same square as a run straight through.
   Nothing is made while a program runs (numbers only).
   --------------------------------------------------------------- */

import { ARM } from '../sim/limbs.js';

export const SQUARE = 2;                 // one floor square (reitur) is 2 units
const BEAT = 30;                         // physics steps in a beat when the program gives none (half a second)
const FLASH = 15;                        // steps a light or a beep takes in a program without a beat (a quarter of a second)
const SAY = 3;                           // beats a speech bubble stays before the next block begins
const TURNS = { eighth: Math.PI / 4, quarter: Math.PI / 2, half: Math.PI, full: Math.PI * 2 };
/** Places along the arm's way (src/sim/limbs.js): radians from up, or the robot's own floor place. */
const ARM_TO = { up: 0, middle: ARM.middle, down: ARM.down, floor: /** @type {const} */ ('floor') };

// Driving a distance. Speeds are shares of top speed (the `forward` of drive). It speeds up gently (`ramp` per step)
// and slows down in time to stop on the spot: the speed allowed is √(`brake` × units to go), never under `creep`;
// within `near` units it is there. `hold` (per radian off) and `steer` (at most) keep it facing the right way;
// beside its line it leans back towards it: `pull` radians per unit off, `lean` at most, straight again at the end.
const DRIVE = { cruise: 0.7, creep: 0.05, brake: 0.12, ramp: 0.05, near: 0.02, hold: 8, steer: 0.3, pull: 0.3, lean: 0.12 };
// Turning on the spot, the same way: speeds are shares of the full turning speed (the `turn` of drive), in radians.
// Pushed off its spot while it turns, it drives back a little: `pull` (share of top speed per unit off), `push` at most.
// `brake` is as hard as the tyres can stop the robot's own turning (its arm swings round with it): harder (1.2) and the
// starter robot slid on past the end of a quarter turn by up to 7°, which nothing after the last block corrects
const SPIN = { cruise: 1, creep: 0.05, brake: 0.9, ramp: 0.08, near: 0.006, pull: 1.2, push: 0.15 };
const LOST = { turn: 0.2, way: 0.5 };    // further off than this (radians, units) from where it should be: start from where it really is
const PATIENCE = { start: 90, perSquare: 60, perQuarter: 75, limb: 150 };   // steps before a block gives up
const MAX = { squares: 50, times: 99, beats: 120, depth: 8, instant: 64 };

/** An angle brought into −π … π (the short way round). */
const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

/** True when v is a usable number from just above 0 up to max. */
const amount = (v, max) => Number.isFinite(v) && v > 0 && v <= max;

/**
 * Make a runner for one robot. rig = what it can do with the robot:
 *   main            the robot's main physics body (read every step: it changes when the robot is reset)
 *   standing(out)   write where the robot stands on the floor into out.x and out.z (src/sim/robot.js)
 *   drive(f, t)     set the wheels, as drive() of src/sim/robot.js with firm = true (moves are measured)
 *   reach(limb, p)  move 'arm' or 'claw' one step towards place p (0 = up or closed, 'floor' = down to the floor); true
 *                   when it is there (src/sim/limbs.js)
 *   pen(down)       tell the pens to go down (true: they draw) or up; true when they are there (src/sim/pen.js; optional:
 *                   without it every pen block is skipped)
 *   lights(color)   set the lights to a gem colour; false if it doesn't know the colour
 *   beep(note)      play a note; false if it doesn't know the note
 *   say(line)       show a speech bubble with ready line `line`; false if it doesn't know the line (optional: a dance
 *                   has no say block; without it every say block is skipped)
 * report(code, detail) logs an error code (RA.report in the game).
 * Returns { start(blocks, beat), stop(), step(), pace(on), more(), running, block, at, round, paced, waiting, coming }.
 */
export function createRunner(rig, report) {
  // where we are in the program: a stack of block lists (the program, then the body of each repeat we are inside)
  const lists = new Array(MAX.depth + 1).fill(null), index = new Int32Array(MAX.depth + 1), left = new Int32Array(MAX.depth + 1);
  const times = new Int32Array(MAX.depth + 1);        // how many times each list is done in all
  let depth = -1;                        // the innermost list we are in; −1 = no program
  let block = null;                      // the block running now
  let age = 0;                           // steps this block has run
  let ticks = 0;                         // steps since the program started
  let beat = 0;                          // steps per beat of this program (0 = no beat to keep)
  let paced = false;                     // one block at a time: after each block it waits for more()
  let granted = false;                   // (paced) the next block may begin
  let facing = 0;                        // the way the robot should be facing now (radians)
  const spot = { x: 0, z: 0 };           // where the robot should be standing now
  const real = { x: 0, z: 0 };           // where it really stands (read with rig.standing)
  // what the running block measures
  let goal = 0, side = 1, patience = 0;  // how far to go (units or radians), which way (1 or −1), when to give up
  /** @type {number | 'floor'} */
  let place = 0;                         // arm and claw: the place to go to (see reach)
  let dirX = 0, dirZ = 0;                // forward / back: the way the robot faces while it drives
  let headingBefore = 0, turned = 0;     // turn: the heading one step ago, and how far it has turned

  /** Which way the robot really faces on the floor, in radians (0 = towards +Z, growing to the left). */
  function heading() {
    const r = rig.main.rotation();
    return Math.atan2(2 * (r.x * r.z + r.w * r.y), 1 - 2 * (r.x * r.x + r.y * r.y));
  }

  /** The robot is wherever it really is now: forget where it should have been. */
  function landed() {
    facing = heading();
    rig.standing(spot);
  }

  /** The way it really faces now – after starting again from where it really is, if the robot was knocked far off. */
  function bearings() {
    const now = heading();
    rig.standing(real);
    if (Math.abs(wrap(now - facing)) > LOST.turn || Math.hypot(real.x - spot.x, real.z - spot.z) > LOST.way) landed();
    return now;
  }

  /** The next block of the program (stepping out of finished repeats), or null at the end. */
  function next() {
    while (depth >= 0) {
      if (index[depth] < lists[depth].length) return lists[depth][index[depth]++];
      if (--left[depth] > 0) index[depth] = 0;
      else lists[depth--] = null;
    }
    return null;
  }

  /** Which list holds the next block (−1: the program is over), without moving on – like next(), only looking. */
  function ahead() {
    for (let d = depth; d >= 0; d--) if (index[d] < lists[d].length || (left[d] > 1 && lists[d].length)) return d;
    return -1;
  }

  /** Skip a block that can't run, and log it (RA-L01). Returns false ("this block is over"). */
  function skip(b) {
    report('RA-L01', String(b?.b ?? b));
    return false;
  }

  /**
   * Begin block b. Returns true if it takes time (step() then works on it every step), false if it is already
   * over: a light or a beep in a dance, a repeat (its body is entered) or a block that can't run.
   */
  function begin(b) {
    age = 0;
    switch (b?.b) {
      case 'forward': case 'back': {
        if (!amount(b.squares, MAX.squares)) return skip(b);
        bearings();
        dirX = Math.sin(facing); dirZ = Math.cos(facing);
        goal = b.squares * SQUARE; side = b.b === 'forward' ? 1 : -1;
        spot.x += dirX * goal * side; spot.z += dirZ * goal * side;      // where this block should end
        patience = PATIENCE.start + b.squares * PATIENCE.perSquare;
        return true;
      }
      case 'turn':
        if (!Object.hasOwn(TURNS, b.amount) || (b.dir !== 'left' && b.dir !== 'right')) return skip(b);
        side = b.dir === 'left' ? 1 : -1;
        headingBefore = bearings(); turned = 0;
        goal = TURNS[b.amount] + side * wrap(facing - headingBefore);   // the turn, and the last block's tiny miss
        facing = wrap(facing + side * TURNS[b.amount]);
        patience = PATIENCE.start + TURNS[b.amount] / TURNS.quarter * PATIENCE.perQuarter;
        return true;
      case 'arm':
        if (!Object.hasOwn(ARM_TO, b.to)) return skip(b);
        place = ARM_TO[b.to];
        return true;
      case 'claw':
        if (typeof b.open !== 'boolean') return skip(b);
        place = b.open ? Infinity : 0;           // as open as it goes, or closed
        return true;
      case 'pen':
        return typeof b.down === 'boolean' && !!rig.pen ? true : skip(b);
      case 'wait':
        if (!amount(b.beats, MAX.beats)) return skip(b);
        goal = Math.round(b.beats * (beat || BEAT));
        return true;
      case 'lights': case 'beep':
        if (!(b.b === 'lights' ? rig.lights(b.color) : rig.beep(b.note))) return skip(b);
        goal = FLASH;
        return !beat;                    // a moment of its own, unless it keeps a dance's time
      case 'say':
        if (!rig.say?.(b.line)) return skip(b);
        goal = SAY * (beat || BEAT);
        return true;
      case 'repeat':
        if (!Number.isInteger(b.times) || !amount(b.times, MAX.times) || !Array.isArray(b.body) || depth >= MAX.depth) return skip(b);
        depth++;
        lists[depth] = b.body; index[depth] = 0; left[depth] = times[depth] = b.times;
        return false;
      default: return skip(b);
    }
  }

  /** A driving or turning block is over: stop the wheels. If it gave up, the robot is wherever it got to. */
  function arrive() {
    rig.drive(0, 0);
    if (age > patience) landed();
    return true;
  }

  /** Work on the running block for one step. Returns true when it is over. */
  function work(b) {
    age++;
    if (b.b === 'forward' || b.b === 'back') {
      rig.standing(real);
      const togo = ((spot.x - real.x) * dirX + (spot.z - real.z) * dirZ) * side;      // along its line
      if (togo <= DRIVE.near || age > patience) return arrive();
      const speed = Math.min(DRIVE.cruise, age * DRIVE.ramp, Math.max(DRIVE.creep, Math.sqrt(togo * DRIVE.brake)));
      const beside = (real.x - spot.x) * dirZ - (real.z - spot.z) * dirX;             // how far left of its line
      const lean = Math.max(-DRIVE.lean, Math.min(DRIVE.lean, -side * beside * DRIVE.pull)) * Math.min(1, togo);
      const steer = Math.max(-DRIVE.steer, Math.min(DRIVE.steer, wrap(facing + lean - heading()) * DRIVE.hold));
      rig.drive(side * speed, steer);
      return false;
    }
    if (b.b === 'turn') {
      const now = heading();
      turned += wrap(now - headingBefore) * side;
      headingBefore = now;
      const togo = goal - turned;
      if (togo <= SPIN.near || age > patience) return arrive();
      rig.standing(real);
      const ahead = (spot.x - real.x) * Math.sin(now) + (spot.z - real.z) * Math.cos(now);   // its spot is this far in front
      rig.drive(Math.max(-SPIN.push, Math.min(SPIN.push, ahead * SPIN.pull)),
        side * Math.min(SPIN.cruise, age * SPIN.ramp, Math.max(SPIN.creep, Math.sqrt(togo * SPIN.brake))));
      return false;
    }
    if (b.b === 'arm' || b.b === 'claw') return rig.reach(b.b, place) || age > PATIENCE.limb;
    if (b.b === 'pen') return rig.pen(b.down) || age > PATIENCE.limb;
    return age >= goal;                  // wait, say, and a light or a beep without a beat
  }

  /** The program is over (or was stopped): forget it and stop the wheels. */
  function end() {
    while (depth >= 0) lists[depth--] = null;
    block = null;
    rig.drive(0, 0);
  }

  return {
    /**
     * Start a program: blocks = the list of blocks; stepsPerBeat > 0 = keep time (a dance): every block starts on
     * a half beat, and "wait" counts these beats.
     */
    start(blocks, stepsPerBeat = 0) {
      end();
      depth = 0; lists[0] = blocks; index[0] = 0; left[0] = times[0] = 1;
      ticks = 0; beat = stepsPerBeat;
      paced = granted = false;
      landed();
    },

    /**
     * One block at a time (on): the block running now ends as always, then it waits for more(). Off: it runs the rest
     * straight through.
     */
    pace(on) { paced = on; granted = false; },

    /** One block at a time: let the next block begin (it waits again after it). */
    more() { if (paced && depth >= 0) granted = true; },

    /** Stop the program where it is. */
    stop() { if (depth >= 0) end(); },

    /** True while a program is running. */
    get running() { return depth >= 0; },

    /** The block that is running now (for showing it in the program), or null. */
    get block() { return block; },

    /**
     * Where in the program the running block is: its place in the list, or – inside a repeat – [the repeat's place, its
     * place inside it] (deeper repeats, in a dance: the place of the one they are in); −1 when no block runs.
     * @returns {number | [number, number]}
     */
    get at() { return !block ? -1 : depth > 0 ? [index[0] - 1, index[1] - 1] : index[0] - 1; },

    /**
     * Which time round the repeat it is in is going (1, 2 …) – for the block running now, or while it waits for the next
     * block, the one that block is in; 0 outside a repeat.
     */
    get round() {
      const d = block ? depth : ahead();
      if (d < 1) return 0;
      return times[1] - left[1] + 1 + (!block && index[1] >= lists[1].length ? 1 : 0);
    },

    /** True while it runs one block at a time. */
    get paced() { return paced; },

    /** True while it runs one block at a time and waits for more() to begin the next block (the robot stands). */
    get waiting() { return paced && !block && !granted && ahead() >= 0; },

    /**
     * Where in the program the next block is, as `at` says it (a repeat comes next: its first block inside), or −1 at the
     * end (or while a block runs).
     * @returns {number | [number, number]}
     */
    get coming() {
      const d = block ? -1 : ahead();
      if (d < 0) return -1;
      if (d > 0) return [index[0] - 1, index[1] < lists[1].length ? index[1] : 0];
      const next = lists[0][index[0]];
      return next?.b === 'repeat' && Array.isArray(next.body) && next.body.length ? [index[0], 0] : index[0];
    },

    /** One physics step of the program. Call it before the world steps. */
    step() {
      if (depth < 0) return;
      const onTime = !beat || ticks % Math.max(1, beat >> 1) === 0;
      ticks++;
      // begin the next block; blocks that take no time (a dance's lights and beeps, entering a repeat) follow in the same step
      // (one block at a time: only once more() lets it – and the program is over as soon as no block is left)
      for (let n = 0; !block; n++) {
        if (!onTime || n > MAX.instant) return;
        if (paced && !granted) { if (ahead() < 0) end(); return; }
        const b = next();
        if (depth < 0) { end(); return; }
        if (begin(b)) { block = b; granted = false; }
      }
      if (work(block)) block = null;
    },
  };
}
