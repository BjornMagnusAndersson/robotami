// @ts-check
/* ---------------------------------------------------------------
   The braking watch (LEARNING.md chapter 7, Hemlunin): how far a robot
   slides after he lets go of the drive button at full speed. Pure and
   deterministic, like the tape (src/sim/measure.js) and the jump watch
   (src/sim/jump.js): it reads the hall's look after every physics step
   (src/learn/look.js – where the robot's front is, and whether its
   wheels are told to turn: `going`) and counts physics steps.
   The robot drives along the braking straight towards −X (LAYOUT.brake
   in src/scenes/hall.js), over the let-go line.
   - A run begins when its wheels are told to turn.
   - He lets go: on the first step no wheel is told to turn any more
     (the look after it), where the front was on the step before – the
     last one driven – is where the slide begins. The slide is
     measured from there – not from the line – so a let-go a little
     early or late still measures the robot's own slide, honestly. It
     counts only near the line (BRAKE.early before it … BRAKE.late
     past it): earlier the robot isn't at full speed yet (on Mars it
     needs about 8 units from the start), later it would slide into the
     wall. A tap at the start (the front not BRAKE.tap from where it
     stood) is no run yet.
   - It has stopped once the front stands still (MEASURE.still): the
     slide is the straight way from where he let go to where the front
     stopped, in units and whole squares (as he counts them on the
     tape; a bit of steering on the way doesn't stretch it).
   - A let-go away from the line, or a drive button pressed again while
     it slides, spoils the run: nothing is measured until it is reset
     (start again).
   The lesson check (src/learn/checks.js braked) and the tape he sees
   (src/scenes/measure.js) use this same one.
   --------------------------------------------------------------- */
import { SQUARE, MEASURE, stillness } from './measure.js';

export const BRAKE = {
  early: 4,                              // a let-go this far (units) before the line still counts: the starter is at full speed there on Mars too
  late: 7,                               // …and this far past it: its longest slide (Mars) still stops short of the wall
  tap: 1,                                // a let-go with the front less than this far from where it stood: a tap, no run yet
};

/**
 * A braking watch for the let-go line `line` ({ x – the line across the hall, z: [from, to] – its ends; the robot
 * drives over it towards −X }; LAYOUT.brake.line) – see the top: { see(look) – one physics step; returns 'go' on the
 * step a run begins, 'off' on the step he lets go near the line, 'measured' on the step the slide is measured,
 * 'spoilt' on the step a run is spoilt, else '' – reset(), and the last slide's from (where the front was as he let
 * go), to (where it stopped; both { x, z }), units, squares, state ('wait' | 'run' | 'slide' | 'measured' | 'spoilt') }.
 * `early` and `late`: how far before and past the line a let-go still counts (BRAKE's, unless given).
 * @param {{ x: number, z: number[] }} line
 * @param {{ early: number, late: number }} [window]
 */
export function createBrake(line, { early, late } = BRAKE) {
  const still = stillness();
  const b = { state: 'wait', home: null, at: { x: 0, z: 0 }, from: { x: 0, z: 0 }, to: { x: 0, z: 0 }, units: 0, squares: 0 };
  return {
    /** Start again: waiting at the start, nothing measured. */
    reset() { still.reset(); Object.assign(b, { state: 'wait', home: null, units: 0, squares: 0 }); },
    /** One physics step's look. @param {HallLook} look */
    see(look) {
      b.home ??= { x: look.fx, z: look.fz };
      const was = b.at;
      b.at = { x: look.fx, z: look.fz };
      if (b.state === 'wait') {
        if (!look.going) return '';
        b.state = 'run';
        return 'go';
      }
      if (b.state === 'run') {
        if (look.going) return '';
        if (Math.hypot(was.x - b.home.x, was.z - b.home.z) < BRAKE.tap) { b.state = 'wait'; return ''; }
        const past = line.x - was.x;                       // how far past the line the front was (it drives towards −X)
        if (past < -early || past > late) { b.state = 'spoilt'; return 'spoilt'; }
        Object.assign(b, { state: 'slide', from: was });
        still.reset();
        return 'off';
      }
      if (b.state !== 'slide') return '';
      if (look.going) { b.state = 'spoilt'; return 'spoilt'; }
      if (still.see(look) < MEASURE.still.ticks) return '';
      b.to = { x: look.fx, z: look.fz };
      b.units = Math.hypot(b.to.x - b.from.x, b.to.z - b.from.z);
      b.squares = Math.floor(b.units / SQUARE);
      b.state = 'measured';
      return 'measured';
    },
    get state() { return b.state; },
    get from() { return b.from; },
    get to() { return b.to; },
    get units() { return b.units; },
    get squares() { return b.squares; },
  };
}
