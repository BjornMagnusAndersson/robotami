// @ts-check
/* ---------------------------------------------------------------
   The measuring tools' sums (LEARNING.md chapter 0, §4 "Measuring
   tools"): the tape (Málband) and the stopwatch (Skeiðklukka). Pure
   and deterministic: they read the hall's look after every physics
   step (src/learn/look.js – where the robot's front is, fx and fz, and
   the step's number) and count physics steps, never a clock. The
   lesson checks (src/learn/checks.js) and the tools he sees in the
   hall (src/scenes/measure.js) use these same ones, so what he sees
   and what the lesson counts always agree.
   Both follow the robot's front: the middle of its nose, down on the
   floor – the part that gets somewhere first.
   - The tape: a drive begins when the front moves off more than
     MEASURE.start from where it stood, and is measured once the robot
     has stood still for MEASURE.still.ticks: the tape lies from where
     the front was to where it is, and counts the whole squares that
     fit along it (a square is 2 units; a bit over is not a square
     yet, as he would count them on the tape). In free play each drive
     is measured from where the last one stopped; a lesson measures
     from where the robot stood at the start (`fromStart`), so a short
     stop on the way just measures again.
   - The stopwatch: it starts on the step the front moves off and
     stops on the step the front crosses the finish line (either way,
     within the line's ends). A robot that stands still for
     MEASURE.giveUp steps before reaching the line puts it back to
     waiting (the next move off starts it again from 0).
   --------------------------------------------------------------- */
import { robotBox } from './robot.js';
import { STEP } from './world.js';

export const SQUARE = 2;                 // units in a square (reitur) of the hall's floor
export const MEASURE = {
  start: 1,                              // the front this far (units) from where it stood: it has moved off
  still: { ticks: 60, move: 0.004 },     // standing still: the front moving less than `move` a step for this many steps (1 s)
  giveUp: 180,                           // the stopwatch waits again after the robot stood this many steps short of the line (3 s)
};

/**
 * Where a built robot's front is: { ahead – how far its nose reaches ahead of its main body's middle, side – how far
 * its widest piece reaches out to either side of it } (units, in the robot's own frame as built).
 * @param {Built} built
 */
export function frontOf(built) {
  const { lo, hi } = robotBox(built), main = built.bodies[0].frame.elements;
  if (lo[0] === Infinity) return { ahead: 0, side: 1 };
  return { ahead: Math.max(0, hi[2] - main[14]), side: Math.max(main[12] - lo[0], hi[0] - main[12]) };
}

/**
 * The whole seconds a stopwatch shows for `seconds` (the nearest – a time that has begun shows at least 1, so a quick
 * dash to the line is "1 sekúnda", never 0).
 * @param {number} seconds
 */
export const shownSeconds = seconds => (seconds > 0 ? Math.max(1, Math.round(seconds)) : 0);

/** The distance between two floor spots { x, z }. */
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * The robot's front standing still, step by step: returns { see(look) – note this step's front and return how many
 * steps in a row it has hardly moved, at – where it is now ({ x, z }) }.
 */
export function stillness() {
  const at = { x: 0, z: 0 };
  let steps = -1;
  return {
    at,
    /** Note the front's spot this step; the steps in a row it moved less than MEASURE.still.move. @param {HallLook} look */
    see(look) {
      const moved = steps < 0 ? 0 : Math.hypot(look.fx - at.x, look.fz - at.z);
      at.x = look.fx; at.z = look.fz;
      steps = moved < MEASURE.still.move ? steps + 1 : 0;
      return steps;
    },
    /** Forget: the next look is the first. */
    reset() { steps = -1; },
  };
}

/**
 * A tape that measures drives (see the top): { see(look) – one physics step; returns 'off' on the step a drive
 * begins, 'measured' on the step it is measured, else '' – reset(), and what it measured last: from, to ({ x, z }),
 * units (the straight way between them), squares (the whole squares in it), measured (true once it has measured
 * one, until the next drive begins) }. fromStart: every drive is measured from the first spot (a lesson).
 * @param {{ fromStart?: boolean }} [options]
 */
export function createTape({ fromStart = false } = {}) {
  const still = stillness();
  const t = { first: null, rest: null, from: { x: 0, z: 0 }, to: { x: 0, z: 0 }, units: 0, squares: 0, measured: false, driving: false };
  return {
    /** Start again: where the robot stands at the next look is the start, nothing measured. */
    reset() { still.reset(); Object.assign(t, { first: null, rest: null, units: 0, squares: 0, measured: false, driving: false }); },
    /** One physics step's look. @param {HallLook} look */
    see(look) {
      const steps = still.see(look), at = still.at;
      t.first ??= { ...at };
      t.rest ??= { ...at };                              // where it stands (a drive begins when it moves off from here)
      if (!t.driving) {
        if (apart(at, t.rest) <= MEASURE.start) return '';
        Object.assign(t, { driving: true, measured: false, from: { ...(fromStart ? t.first : t.rest) } });
        return 'off';
      }
      if (steps < MEASURE.still.ticks) return '';
      t.to = { ...at };
      t.units = apart(t.from, t.to);
      t.squares = Math.floor(t.units / SQUARE);
      Object.assign(t, { driving: false, measured: true, rest: { ...at } });
      return 'measured';
    },
    get from() { return t.from; },
    get to() { return t.to; },
    get units() { return t.units; },
    get squares() { return t.squares; },
    get measured() { return t.measured; },
    get driving() { return t.driving; },
  };
}

/**
 * A stopwatch that times a drive to the finish line `line` ({ z, x: [from, to] } – a line across the hall at z):
 * { see(look) – one physics step; returns 'go' on the step it starts, 'stop' on the step the front crosses the line,
 * 'wait' when it gives up waiting for the line, else '' – reset(), state ('wait' | 'run' | 'stopped'), steps(tick) –
 * the physics steps it shows at step `tick` (running: so far; stopped: the time it stopped at; waiting: the last
 * time, or 0) and seconds(tick) – the same in seconds }.
 * @param {{ z: number, x: number[] }} line
 */
export function createStopwatch(line) {
  const still = stillness();
  const w = { state: 'wait', home: null, began: 0, steps: 0, side: 0 };
  /** Which side of the line the front is on: 1 on it or past it (seen from the start pad), -1 before it. */
  const sideOf = at => (at.z <= line.z ? 1 : -1);
  return {
    /** Start again: waiting, at 0. */
    reset() { still.reset(); Object.assign(w, { state: 'wait', home: null, steps: 0, side: 0 }); },   // (side 0: not seen yet)
    /** One physics step's look. @param {HallLook} look */
    see(look) {
      const steps = still.see(look), at = still.at, side = sideOf(at), was = w.side;
      w.side = side;
      w.home ??= { ...at };
      if (w.state === 'wait') {
        if (apart(at, w.home) <= MEASURE.start) return '';
        Object.assign(w, { state: 'run', began: look.tick, steps: 0 });
        return 'go';
      }
      if (w.state === 'run') {
        const across = was !== 0 && side !== was && at.x >= line.x[0] && at.x <= line.x[1];
        if (across) { Object.assign(w, { state: 'stopped', steps: look.tick - w.began }); return 'stop'; }
        if (steps < MEASURE.giveUp) return '';
        Object.assign(w, { state: 'wait', home: { ...at }, steps: 0 });
        return 'wait';
      }
      if (steps >= MEASURE.still.ticks) Object.assign(w, { state: 'wait', home: { ...at } });   // stopped, and now standing: ready for the next go
      return '';
    },
    get state() { return w.state; },
    /** The physics steps it shows at step `tick`. @param {number} tick */
    steps: tick => (w.state === 'run' ? tick - w.began : w.steps),
    /** The seconds it shows at step `tick`. @param {number} tick */
    seconds(tick) { return this.steps(tick) * STEP; },
  };
}
