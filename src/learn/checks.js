// @ts-check
/* ---------------------------------------------------------------
   The check library (LEARNING §2): how the game sees that a lesson
   step is done – always from real game state, never from a button he
   presses. A step's `done` names a check and its numbers (data):
   in the workshop (every change of the robot on the workbench)
     { check: 'added', part }                        a change put a part `part` on
     { check: 'removed', part }                      a change took a part `part` off
     { check: 'undone' }                             an undo brought a part back
     { check: 'pair' }                               a part with its mirror twin on the other side (Spegla)
     { check: 'wire', from, to }                     the robot has the wire from part `from` to part `to`
   in the test hall (a look after every physics step)
     { check: 'visited' }                            he went into the test hall (pressed Prófa)
     { check: 'clawOpen', open }                     a claw with power is open at least `open` (0–1) of its way
     { check: 'inReach', ticks }                     a toy is in a claw's mouth (closing now would catch it) for a moment
     { check: 'holding', kind }                      a claw holds a toy of `kind`
     { check: 'armMoved', rise }                     a servo with power moved its load at least `rise` up or down
     { check: 'lifted', kind, rise }                 a claw holds a toy of `kind` at least `rise` above where it stands
     { check: 'holdUp', kind, rise, seconds }        …and holds it so for `seconds` with the robot upright
     { check: 'tipped' }                             the robot lies on its side (fell over) for a moment
     { check: 'delivered', kind, near }              a toy of `kind` rests on the taped line (within `near` of it)
     { check: 'wave', swings, size }                 a servo swung its tip up and down: `swings` turns of at least `size`
     { check: 'travelled', min }                     the robot drove at least `min` squares and stopped
     { check: 'timed', z }                           the robot drove from where it stood over the line at `z`
     { check: 'pinsDown', min }                      a drive knocked pins over and everything lay still again
   A check hears two things: edit({ why, before, after, facts }) – the
   robot on the workbench was changed ('change'), undone ('undo') or
   put there ('show'); facts = its facts (src/workshop/facts.js) – and
   see(look) after every physics step in the test hall
   (src/learn/look.js); visit() starts a new visit to the hall. Its
   `done` turns true once and stays so. Sizes are in units (1 square = 2
   units); time is counted in physics steps (60 a second), never read
   from a clock. A measuring check also has a `result` once done
   (squares driven, whole seconds, pins down): the notebook keeps it
   beside his guess.
   --------------------------------------------------------------- */
import { LAYOUT } from '../scenes/hall.js';
import { STEP } from '../sim/world.js';
import { otherSide } from '../workshop/edit.js';

const UPRIGHT = 0.82;              // how upright counts as standing (the cosine of 35°: the "too heavy" lean, src/sim/limbs.js)
const RESTING = { ticks: 30, low: 0.3 };   // a delivered toy lies within `low` of its standing height for this many steps (½ s)
const SQUARE = 2;                  // units in a square (reitur) of the hall's floor
const STILL = { ticks: 60, move: 0.004 };   // standing still: moving less than `move` units a step for this many steps (1 s)
const SETTLED = 90;                // pins down: the count unchanged and the robot still this many steps (1½ s)
const DOWN = 0.5;                  // a pin whose middle is this much lower than when it stands has fallen
const STARTED = 1;                 // timed: the clock starts once the robot is this far (units) from where it stood
const READY = 20;                  // in reach: a toy in a claw's mouth this many steps in a row (⅓ s)
const TIPPED = { up: 0.35, ticks: 60 };   // fell over: this little upright (on its side) for this many steps in a row (1 s)

/** How many parts of kind `part` a saved robot has. */
const count = (robot, part) => robot.parts.filter(p => p?.part === part).length;

/**
 * How far point (x, z) is from the taped line (a rounded rectangle loop on the floor: LAYOUT.tape), in units.
 * @param {number} x
 * @param {number} z
 */
export function fromTape(x, z) {
  const { centre: [cx, cz], half: [hx, hz], round } = LAYOUT.tape;
  const qx = Math.abs(x - cx) - hx + round, qz = Math.abs(z - cz) - hz + round;
  return Math.abs(Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - round);
}

/** A check that hears nothing (the base of the others): it is done when its own test says so. */
const quiet = () => ({ done: false, result: 0, edit(_) {}, visit() {}, see(_) {} });

/**
 * Follows the robot over the floor during a visit (the look's x, z): returns { visit(), see(look), path (units
 * driven), still (steps in a row it has hardly moved), from (where it stood first, or null) }.
 */
function tracker() {
  const t = { path: 0, still: 0, from: null, at: null };
  return {
    /** A new visit: nothing driven yet. */
    visit() { Object.assign(t, { path: 0, still: 0, from: null, at: null }); },
    /** Add the step's way to the path; count the still steps. */
    see(look) {
      t.from ??= { x: look.x, z: look.z };
      const step = t.at ? Math.hypot(look.x - t.at.x, look.z - t.at.z) : 0;
      t.at = { x: look.x, z: look.z };
      if (step > 0.001) t.path += step;               // (as the hall's squares meter adds it: src/scenes/testdrive.js)
      t.still = step < STILL.move ? t.still + 1 : 0;
    },
    get path() { return t.path; },
    get still() { return t.still; },
    get from() { return t.from; },
  };
}

/**
 * Per servo, the lowest and highest its tip has been this visit while it had power (built on as each look comes):
 * returns { visit(), see(look), most() – the biggest rise or fall of any servo's tip }.
 */
function spans() {
  let low = [], high = [];
  return {
    /** A new visit: nothing seen yet. */
    visit() { low = []; high = []; },
    /** Note where each servo's tip is now. */
    see(look) {
      look.servos.forEach((s, i) => {
        if (!s.powered) return;
        low[i] = Math.min(low[i] ?? Infinity, s.height);
        high[i] = Math.max(high[i] ?? -Infinity, s.height);
      });
    },
    most: () => Math.max(0, ...high.map((h, i) => h - low[i])),
  };
}

/** The checks by name: each makes a fresh check from its numbers (see the top of this file). */
export const CHECKS = {
  /** A change put a part `part` on. */
  added: ({ part }) => {
    let done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** Done when a change brings a part of that kind that wasn't there. */
      edit({ why, before, after }) { done ||= why === 'change' && count(after, part) > count(before, part); },
    };
  },

  /** A change took a part `part` off. */
  removed: ({ part }) => {
    let done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** Done when a change leaves fewer parts of that kind. */
      edit({ why, before, after }) { done ||= why === 'change' && count(after, part) < count(before, part); },
    };
  },

  /** An undo brought a part back. */
  undone: () => {
    let done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** Done when an undo leaves more parts than before it. */
      edit({ why, before, after }) { done ||= why === 'undo' && after.parts.length > before.parts.length; },
    };
  },

  /** The robot has the power wire from part `from` to part `to`. */
  wire: ({ from, to }) => {
    let done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** Done once the robot after a change has that wire. */
      edit({ after }) { done ||= (after.wires ?? []).some(w => w?.from === from && w?.to === to); },
    };
  },

  /** He went into the test hall. */
  visited: () => {
    let done = false;
    return { ...quiet(), get done() { return done; }, /** A visit begins: done. */ visit() { done = true; } };
  },

  /** A claw with power is open at least `open` of its way (the open button held long enough). */
  clawOpen: ({ open = 0.5 }) => {
    let done = false;
    return { ...quiet(), get done() { return done; }, /** Done once a claw is open far enough. */ see(look) { done ||= look.claw >= open; } };
  },

  /**
   * A toy is in a claw's mouth – closing the claw now would catch it (the ring round it is green) – for `ticks` steps
   * in a row: well inside, not just touching its edge (the arm stops as the step ends, and settles a little).
   */
  inReach: ({ ticks = READY }) => {
    let steps = 0, done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** Count the steps in a row a toy is in a claw's mouth. */
      see(look) {
        steps = look.ready ? steps + 1 : 0;
        done ||= steps >= ticks;
      },
    };
  },

  /** A claw holds a toy of `kind`. */
  holding: ({ kind }) => {
    let done = false;
    return { ...quiet(), get done() { return done; }, /** Done once a toy of its kind is held. */ see(look) { done ||= look.toys.some(t => t.kind === kind && t.held); } };
  },

  /** The robot lies on its side (how upright it stands under `up`) for `ticks` steps in a row: it fell over. */
  tipped: ({ up = TIPPED.up, ticks = TIPPED.ticks }) => {
    let lying = 0, done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** A new visit: it stands again. */
      visit() { lying = 0; },
      /** Count the steps in a row it lies. */
      see(look) {
        lying = look.up < up ? lying + 1 : 0;
        done ||= lying >= ticks;
      },
    };
  },

  /** A servo with power moved what it carries at least `rise` units up or down (in one visit to the hall). */
  armMoved: ({ rise = 2 }) => {
    const s = spans();
    return { ...quiet(), get done() { return s.most() >= rise; }, visit: s.visit, see: s.see };
  },

  /** A claw holds a toy of `kind` with its middle at least `rise` units above where it stands. */
  lifted: ({ kind, rise = 2 }) => {
    let done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** Done once a held toy of its kind is high enough. */
      see(look) { done ||= look.toys.some(t => t.kind === kind && t.held && t.y >= t.base + rise); },
    };
  },

  /** A claw holds a toy of `kind` at least `rise` up, with the robot upright, for `seconds` in a row. */
  holdUp: ({ kind, rise = 2, seconds = 5 }) => {
    let steps = 0, done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** A new visit: the count starts again. */
      visit() { steps = 0; },
      /** Count the steps in a row it holds the toy up and stands. */
      see(look) {
        const up = look.up >= UPRIGHT && look.toys.some(t => t.kind === kind && t.held && t.y >= t.base + rise);
        steps = up ? steps + 1 : 0;
        done ||= steps * STEP >= seconds;
      },
    };
  },

  /** A toy of `kind`, not held, lies on the floor on the taped line (its middle within `near` of it) for half a second. */
  delivered: ({ kind, near = 1.5 }) => {
    const still = new Map();
    let done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** A new visit: no toy has lain still on the line yet. */
      visit() { still.clear(); },
      /** Count the steps each toy of its kind lies still on the line. */
      see(look) {
        look.toys.forEach((t, i) => {
          if (t.kind !== kind) return;
          const on = !t.held && t.y <= t.base + RESTING.low && fromTape(t.x, t.z) <= near;
          still.set(i, on ? (still.get(i) ?? 0) + 1 : 0);
          done ||= still.get(i) >= RESTING.ticks;
        });
      },
    };
  },

  /** A servo with power swung its tip up and down: `swings` turns of direction, each after moving at least `size`. */
  wave: ({ swings = 2, size = 1 }) => {
    let from = [], way = [], turns = [], done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** A new visit: no swing seen yet. */
      visit() { from = []; way = []; turns = []; },
      /** Follow each servo's tip: count a turn of direction after it moved at least `size` the other way. */
      see(look) {
        look.servos.forEach((s, i) => {
          if (!s.powered) return;
          from[i] ??= s.height;
          const moved = s.height - from[i];
          if (way[i] !== undefined && Math.sign(moved) === way[i]) from[i] = s.height;   // further the same way: the turn point moves on
          else if (Math.abs(moved) >= size) {
            if (way[i] !== undefined) turns[i] = (turns[i] ?? 0) + 1;
            way[i] = Math.sign(moved);
            from[i] = s.height;
          }
          done ||= (turns[i] ?? 0) >= swings;
        });
      },
    };
  },
};

Object.assign(CHECKS, {
  /** A part and its mirror twin: the same part on the other side's socket of the same part (Spegla makes one). */
  pair: () => {
    let done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** Look for a part whose twin sits on the other side. */
      edit({ after }) {
        done ||= after.parts.some(p => Array.isArray(p.on) && /left|right/.test(p.on[1])
          && after.parts.some(q => q.part === p.part && q.on?.[0] === p.on[0] && q.on[1] === otherSide(p.on[1])));
      },
    };
  },

  /**
   * The robot drove at least `min` squares in a visit and then stood still: result = the whole squares it drove –
   * counted like the hall's squares meter (which a lesson's visit starts at 0), so the two always agree.
   */
  travelled: ({ min = 3 }) => {
    const t = tracker();
    let done = false, result = 0;
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return result; },
      visit: t.visit,
      /** Done when it has come far enough and stopped. */
      see(look) {
        t.see(look);
        if (done || t.path < min * SQUARE || t.still < STILL.ticks) return;
        done = true;
        result = Math.floor(t.path / SQUARE);
      },
    };
  },

  /**
   * The robot drove from where it stood over the line across the hall at `z` (the robot faces −Z from the pad): the
   * clock starts as it moves off and stops on the line, counting physics steps – result = the whole seconds it took.
   */
  timed: ({ z }) => {
    const t = tracker();
    let began = -1, done = false, result = 0;
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return result; },
      /** A new visit: the clock waits for it to move off again. */
      visit() { t.visit(); began = -1; },
      /** Start the clock as it moves off; stop it on the line. */
      see(look) {
        t.see(look);
        if (done) return;
        if (began < 0 && Math.hypot(look.x - t.from.x, look.z - t.from.z) > STARTED) began = look.tick;
        if (began < 0 || look.z > z) return;
        done = true;
        result = Math.max(1, Math.round((look.tick - began) * STEP));
      },
    };
  },

  /**
   * A drive knocked pins over (at least `min`) and then everything settled: the count of fallen pins unchanged and the
   * robot still for a moment. result = the pins down.
   */
  pinsDown: ({ min = 1 }) => {
    const t = tracker();
    let count = 0, same = 0, done = false;
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return count; },
      /** A new visit (the toys are set up again). */
      visit() { t.visit(); count = 0; same = 0; },
      /** Count the fallen pins; done when they and the robot have settled. */
      see(look) {
        t.see(look);
        if (done) return;
        const down = look.toys.filter(p => p.kind === 'pin' && p.y < p.base - DOWN).length;
        same = down === count ? same + 1 : 0;
        count = down;
        done = count >= min && same >= SETTLED && t.still >= SETTLED;
      },
    };
  },
});

/**
 * Make the check a step's `done` describes (see the top).
 * @param {{ check: string } & Record<string, any>} spec
 * @returns {Check}
 */
export function makeCheck(spec) {
  if (!Object.hasOwn(CHECKS, spec.check)) throw new Error(`no check called ${spec.check}`);
  return CHECKS[spec.check](spec);
}
