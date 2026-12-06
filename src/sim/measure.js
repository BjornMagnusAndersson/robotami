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
   - A paced finish line (Skeiðklukka's lesson): before he drives,
     the game test-drives his robot on a bare floor of its own
     (trialRun – the real physics and power model, as the arrow
     button drives it), once on the speed switch's hare (full ahead)
     and once on its snail, and lays the line where a run's stopwatch
     would show 1, 2 or 3 seconds (paceLine) – a slow or heavy robot
     gets a nearer line. A 3-second try is driven on the snail (on the
     hare most robots would need more room than the hall has); a
     shorter one on the hare – or on the snail too when the hare's
     line won't fit (a very fast robot's 2 seconds, a robot whose fuse
     blows at full speed). Which line is the game's seeded pick for
     the try; only lines that fit in the hall, and only where the
     robot is still driving on (a robot that runs out of power stops
     short: no honest line after that).
   --------------------------------------------------------------- */
import { robotBox, addRobot } from './robot.js';
import { STEP, createWorld } from './world.js';
import { createPower } from './power.js';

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

/**
 * Where the front of a robot is over the floor (its nose's middle): `ahead` units in front of its main body `body`
 * (a physics body), written into `out` ({ x, z }) and returned.
 * @param {any} body
 * @param {number} ahead
 * @param {{ x: number, z: number }} out
 */
export function frontOn(body, ahead, out) {
  const r = body.rotation(), t = body.translation();
  const ax = 2 * (r.x * r.z + r.w * r.y), az = 1 - 2 * (r.x * r.x + r.y * r.y), flat = Math.hypot(ax, az) || 1;   // its +Z (ahead) over the floor
  out.x = t.x + ahead * ax / flat;
  out.z = t.z + ahead * az / flat;
  return out;
}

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

// a trial run: the robot settles this many steps, then drives this many from moving off; his drive in the hall may come
// out up to `slack` units off it, so a line is honest only where the stopwatch shows its seconds anywhere that close
const TRIAL = { settle: 60, steps: 4 * 60, slack: 0.5 };
// a paced try this many seconds long (or longer) is driven on the speed switch's snail (D-124: 3 s fits the hall then)
export const SNAIL_FROM = 3;

/**
 * Test-drive robot `built` once, the arrow forward held at `pace` (of full speed: 1 the hare, SLOW in src/ui/drive.js
 * the snail), on a bare floor in a physics world of its own (the real physics and power model, as the arrow button
 * drives it in the hall): returns how far its front has come along the way it faced – ahead[i] = units, i physics
 * steps after it moved off (MEASURE.start from where it stood: the step the stopwatch starts on) – or null when it
 * never moved off (no wheels, no power).
 * @param {Built} built
 * @param {number} pace
 * @returns {Promise<number[] | null>}
 */
export async function trialRun(built, pace) {
  const w = await createWorld();
  try {
    w.addFloor(400, 400);
    const bot = addRobot(w, built, { pos: [0, 0.05, 0], yaw: 0 }), power = createPower(built.robot), { ahead } = frontOf(built);
    bot.power(power.gains);
    const at = { x: 0, z: 0 }, run = [];
    /** One physics step with the arrow forward held (or not), the power model following what the parts do. */
    const step = go => {
      bot.drive(go ? pace : 0, 0, false);
      if (power.step(bot.work)) bot.power(power.gains);
      w.step();
    };
    for (let i = 0; i < TRIAL.settle; i++) step(false);
    const from = { ...frontOn(bot.main, ahead, at) };
    for (let i = 0; i < TRIAL.steps * 2 && run.length < TRIAL.steps; i++) {
      step(true);
      frontOn(bot.main, ahead, at);
      if (run.length || apart(at, from) > MEASURE.start) run.push(at.z - from.z);   // (it faced +Z)
    }
    return run.length ? run : null;
  } finally {
    w.dispose();
  }
}

/**
 * Where to lay a paced finish line for one try: `runs` = its robot's trial runs on the hare (`fast`) and on the snail
 * (`slow`) (trialRun), `choices` = the seconds it may take ([1, 2, 3]), `pick` = the try's seeded pick (0 … 1), `room`
 * = how far ahead of the robot's front the line may lie at most (units). A choice of SNAIL_FROM seconds or more is laid
 * from the snail's run, a shorter one from the hare's – or the snail's when the hare's line won't do. A line does when
 * it fits (at least `near` units ahead, at most `room`) and the run shows its seconds anywhere within TRIAL.slack of it
 * (the robot still driving on there: one that runs out of power and stops short has no honest line); the pick takes
 * one of the choices that have one. Returns { seconds, ahead – units ahead of the robot's front at the
 * start, slow – driven on the snail } or null (none fits: the line stays put).
 * @param {{ fast: number[] | null, slow: number[] | null }} runs
 * @param {number[]} choices
 * @param {number} pick
 * @param {{ near: number, room: number }} fits
 */
export function paceLine(runs, choices, pick, { near, room }) {
  /** The line run `run` gives for `seconds` (slow: the snail's run), or null when it won't do. */
  const lineOf = (run, seconds, slow) => {
    const ahead = run?.[Math.round(seconds / STEP)];
    if (ahead === undefined || ahead < near || ahead > room) return null;
    /** The whole seconds the stopwatch shows as the front first gets `units` ahead (NaN: it never does). */
    const shows = units => { const i = run.findIndex(u => u >= units); return i < 0 ? NaN : shownSeconds(i * STEP); };
    return shows(ahead - TRIAL.slack) === seconds && shows(ahead + TRIAL.slack) === seconds ? { seconds, ahead, slow } : null;
  };
  const lines = choices.map(s => (s < SNAIL_FROM && lineOf(runs.fast, s, false)) || lineOf(runs.slow, s, true)).filter(l => l !== null);
  return lines.length ? lines[Math.min(lines.length - 1, Math.floor(pick * lines.length))] : null;
}
