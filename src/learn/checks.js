// @ts-check
/* ---------------------------------------------------------------
   The check library (LEARNING §2): how the game sees that a lesson is
   done – always from real game state, never from a button he presses.
   A lesson's `done` names a check and its numbers (data):
     { check: 'built' }                              a part put on, one taken off, and undo brought one back
     { check: 'armMoved', rise }                     a servo with power moved its load at least `rise` up or down
     { check: 'lifted', kind, rise }                 a claw holds a toy of `kind` at least `rise` above where it stands
     { check: 'holdUp', kind, rise, seconds }        …and holds it so for `seconds` with the robot upright
     { check: 'delivered', kind, near }              a toy of `kind` rests on the taped line (within `near` of it)
     { check: 'wave', swings, size }                 a servo swung its load up and down: `swings` turns of at least `size`
     { any: [ … ] } / { all: [ … ] }                 one of them / every one of them (each remembered once seen)
   A check hears two things: edit({ why, before, after, facts }) – the
   robot on the workbench was changed ('change'), undone ('undo') or
   put there ('show'); facts = its facts (src/workshop/facts.js) – and
   see(look) after every physics step in the test hall
   (src/learn/look.js); visit() starts a new visit to the hall. Its
   `done` turns true once and stays so. Sizes are in units (1 square = 2
   units); time is counted in physics steps (60 a second), never read
   from a clock. `progress` (0, 1, 2 …) grows as the steps before done
   are seen; the lesson says a line for each (its record's `steps`).
   --------------------------------------------------------------- */
import { LAYOUT } from '../scenes/hall.js';
import { STEP } from '../sim/world.js';

const UPRIGHT = 0.82;              // how upright counts as standing (the cosine of 35°: the "too heavy" lean, src/sim/limbs.js)
const RESTING = { ticks: 30, low: 0.3 };   // a delivered toy lies within `low` of its standing height for this many steps (½ s)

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
const quiet = () => ({ done: false, progress: 0, edit(_) {}, visit() {}, see(_) {} });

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
  /** A part put on, a part taken off, and an undo that brought a part back after one was taken off (in the workshop). */
  built: () => {
    const seen = { on: false, off: false, back: false };
    return {
      ...quiet(),
      get done() { return seen.on && seen.off && seen.back; },
      /** 1 once a part went on, 2 once one also came off. */
      get progress() { return seen.on ? (seen.off ? 2 : 1) : 0; },
      /** A change put a part on or took one off; an undo brought one back. */
      edit({ why, before, after }) {
        const more = after.parts.length - before.parts.length;
        if (why === 'change' && more > 0) seen.on = true;
        if (why === 'change' && more < 0) seen.off = true;
        if (why === 'undo' && more > 0 && seen.off) seen.back = true;
      },
    };
  },

  /** A servo with power moved what it carries at least `rise` units up or down (in one visit to the hall). */
  armMoved: ({ rise = 2 }) => {
    const s = spans();
    let ready = 0;
    return {
      ...quiet(),
      get done() { return s.most() >= rise; },
      /** 1 while the robot on the workbench has a servo that lifts something and has a wire (ready to try in the hall). */
      get progress() { return ready; },
      /** Ready when a servo that lifts has a wire. */
      edit({ facts }) { ready = facts.arms.some(a => a.lifts && !facts.unpowered.includes(a.n)) ? 1 : 0; },
      visit: s.visit, see: s.see,
    };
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

/**
 * Make the check a lesson's `done` describes (see the top): a named check, or any / all of several. Each part keeps
 * what it saw, so "all" may be done one part on one visit and the next on another.
 * @param {any} spec
 * @returns {Check}
 */
export function makeCheck(spec) {
  if (spec.any || spec.all) {
    const parts = (spec.any ?? spec.all).map(makeCheck), every = !!spec.all;
    return {
      get done() { return every ? parts.every(p => p.done) : parts.some(p => p.done); },
      get progress() { return Math.max(...parts.map(p => p.progress)); },
      edit(e) { for (const p of parts) p.edit(e); },
      visit() { for (const p of parts) p.visit(); },
      see(look) { for (const p of parts) p.see(look); },
    };
  }
  if (!Object.hasOwn(CHECKS, spec.check)) throw new Error(`no check called ${spec.check}`);
  return CHECKS[spec.check](spec);
}
