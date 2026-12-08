// @ts-check
/* ---------------------------------------------------------------
   The check library (LEARNING §2): how the game sees that a lesson
   step is done – always from real game state, never from a button he
   presses. A step's `done` names a check and its numbers (data):
   in the workshop (every change of the robot on the workbench)
     { check: 'added', part, total }                 a change put a part `part` on (total: and now it has
                                                     at least that many of them)
     { check: 'removed', part }                      a change took a part `part` off
     { check: 'undone' }                             an undo brought a part back
     { check: 'pair' }                               a part with its mirror twin on the other side (Spegla)
     { check: 'wire', from, to }                     the robot has the wire from part `from` to part `to`
   in the test hall (a look after every physics step)
     { check: 'visited' }                            he went into the test hall (pressed Prófa)
     { check: 'clawOpen', open }                     a claw with power is open at least `open` (0–1) of its way
     { check: 'inReach', ticks, kind }               a toy is in a claw's mouth (closing now would catch it) for a moment
                                                     (kind: a toy of that kind lying on its side spoils the try)
     { check: 'holding', kind }                      a claw holds a toy of `kind` (one of its kind lying on its side spoils the try)
     { check: 'armMoved', rise, give }               a servo with power moved its load at least `rise` up or down
                                                     (give: or he held an arm button `give` seconds without that
                                                     – it only turned round: a short try)
     { check: 'armHeld', seconds }                   he held an arm button `seconds` in all, whatever the arm
                                                     did (it only turned round, or had no power to move)
     { check: 'lifted', kind, rise }                 a claw holds a toy of `kind` at least `rise` above where it stands (one lying
                                                     on its side, let go, spoils the try)
     { check: 'holdUp', kind, rise, seconds, tips }  …and holds it so for `seconds` with the robot upright (tips: its
                                                     falling over ends the try too – result 'tipped', short; without it the robot
                                                     lying on its side spoils the try)
     { check: 'tried', kind, rise }                  an arm went down `rise` and up again: result 'up' (a claw or fork
                                                     brought a toy of `kind` up with it) or 'empty' (short)
     { check: 'tipped' }                             the robot lies on its side (fell over) for a moment
     { check: 'delivered', kind, near, ring, count } a toy of `kind` rests on the taped line (within `near` of it) – or
                                                     inside floor ring `ring`; `count` of them at once (result: how many)
     { check: 'piled', kind, high }                  a toy of `kind` he held stands on others: a stack `high` tall (one
                                                     he held set down on the floor, or the robot fallen over: short)
     { check: 'wave', swings, size }                 a servo swung its tip up and down: `swings` turns of at least `size`
     { check: 'travelled', min, level, to }          the tape measured a drive of at least `min` squares from the start
                                                     (level: the robot never leaned more than `level`° on the way;
                                                     to 'flag': it stopped within a square of the flag the hall
                                                     planted – a stop further off spoils it until he drives on)
     { check: 'timed', slow, rate }                  the stopwatch timed a drive from moving off to the finish line
                                                     (the visit's own line when the hall laid one: `here.finish`);
                                                     slow: a try not driven on the snail is short; rate: the result is
                                                     that many squares divided by the seconds shown (squares a second)
     { check: 'steered', min, want, names }          a drive of at least `min` squares (along the way it went) and the robot
                                                     lay still again: result 'straight', 'left' or 'right' (names: their three names) – by how far the
                                                     way its nose points turned from start to stop; want: another result
                                                     is a short try; a stop on a shorter drive spoils it until he drives on
     { check: 'raced', tol, names, want }            a race against Hannes's car in the next lane (look.rival): done once both fronts have
                                                     crossed the finish line – result 'mine', 'rival' or 'same' (names: their three
                                                     names; `same`: within `tol` seconds; `want`: another result is short, so
                                                     the step can send him back to try again); standing still short of the line while
                                                     Hannes's car has crossed spoils the try (he holds the arrow all the way)
     { check: 'crept', seconds }                     the stopwatch timed a drive that never stood still on the way: result
                                                     the seconds shown, short when under `seconds`; a stop on the way spoils
                                                     the try (start again)
     { check: 'hilled', n }                          `n` crates are over the ramp hill's top (settled): done; the robot lying
                                                     still 1 s with fewer, or on its back, or still driving after 25 s: done
                                                     and short
     { check: 'pinsDown', min }                      a drive knocked pins over and everything lay still again (it came to rest and
                                                     none fell, for a few seconds: the try is spoilt)
     { check: 'knocked', kind, min, touch, near, strict, drive }
                                                     he drove, toys of `kind` were knocked over (at least `min`:
                                                     0 counts too) and everything lay still again, the robot and
                                                     every toy – the robot's front came `near` no more than
                                                     `touch` of their places while they stood straight (strict: at
                                                     all); the rest fell by the chain, or by the ball he pushed
                                                     – or threw (drive: false – he needn't drive at all; a ball let go and
                                                     everything lying still with fewer than `min` down spoils the try)
     { check: 'seesaw', want, seat }                 a try with the lesson seesaw (the supports went out after this step opened) was
                                                     decided: want 'tip' – it tipped (result 'leftDown' / 'rightDown') or held
                                                     level (result 'levelBeam'); want 'level' – it held level for 2 s (result:
                                                     the crates on right seat `seat`), a tip is a short try
     { check: 'restarted' }                          he pressed "start again" (the toys set out for the next try)
     { check: 'spotted', rows }                      the set-ups card: he tapped every row of `rows` (what differs; a tap on a row
                                                     that is the same on both sides only says so)
     { check: 'paced', slow }                        the speed switch is on the snail (slow: true) or the hare
     { check: 'tilted' }                             on the tilt table the robot tipped over and lies still – or
                                                     held all the way to the top (result: the notch it tipped at,
                                                     or HELD: src/sim/tilt.js)
     { check: 'planet', world }                      the hall pulls like `world` ('earth', 'moon', 'mars')
     { check: 'dropped', measure }                   the drop tower's balls fell and both landed (result: which
                                                     landed first – 'together', 'heavy', 'light' – or, measure
                                                     'time', how long they fell in tenths of a second)
     { check: 'weighed', world }                     the scale has settled on what it holds, on `world` (result:
                                                     its reading)
     { check: 'jumped', measure, upright }           the robot flew off a ramp, landed and settled (result: the
                                                     whole squares it flew – or, measure 'landing', 'wheels' or
                                                     'flip'); upright: only a landing on its wheels counts (one
                                                     on its side is a short try)
     { check: 'perched', mark }                      the robot is set on the hill's mark `mark` (0 = the lowest) and held
     { check: 'rolled', mark }                       it was let go off mark `mark` and rolled down the hill's back slope
                                                     onto the sand to a stop (result: the whole squares from the slope's
                                                     foot to its front; src/sim/roll.js); driving instead spoils the try
     { check: 'braked', x }                          on the braking straight he let go at the line (x: another line across
                                                     it, x – the edge of the ice) and the robot
                                                     slid to a stop (result: the whole squares from where he let
                                                     go to where its front stopped); a let-go away from the line,
                                                     or a drive button pressed again while it slides, spoils the
                                                     try
     { check: 'skated', seconds }                    he drove about on the grip lesson's ice strip: done once the robot's middle has been on it
                                                     with its wheels told to turn for `seconds` in all (result: the whole seconds so far)
   in the test hall, its throwing corner (src/sim/throw.js, as the look has it)
     { check: 'thrown', ring, wall }                 a ball he threw came down (result: the whole squares from
                                                     the robot's front, as it let go, to where it came down – or,
                                                     with `ring`: 'in' that floor ring, 'short' of it or 'long';
                                                     with `wall` (a toy kind): 'over' past those toys, or 'bump')
     { check: 'hit', kind, i }                       a ball he threw lit floor ring i (kind 'ring') or bin i
                                                     ('bin'); for a ring, one that came down anywhere else
                                                     spoils the try (its cup is empty: start again)
     { check: 'shared', bins, each }                 the balls lie still in the bins `bins` (LAYOUT.throwing.bins, by
                                                     number): `each` in every one – done; a bin with more than
                                                     `each` is done and short (the sharing isn't equal: he tries
                                                     again, the balls home)
   in the test hall, its power (src/sim/power.js, as the look has it)
     { check: 'live', part, on }                     part `part` has a plugged-in wire from a power
                                                     source (on: true) – or none (on: false: its plug
                                                     pulled out)
     { check: 'power', state, ticks }                a part that works ran in power state `state`
                                                     ('sag', 'tired', 'hot', 'weak') for `ticks` steps
                                                     in a row
     { check: 'event', kind }                        the power model reported `kind` ('overheat': a
                                                     part ran hot, 'trip': a fuse rested, 'empty')
     { check: 'smooth', seconds }                    the robot drove (a drive button held) for `seconds`
                                                     in a row with every working part fine on its
                                                     power ('ok': no sag, not too strong, not tired)
     { check: 'crossed', strong }                    the robot drove through the shade and out the far
                                                     side (src/sim/shade.js); result: 'goes' (no part
                                                     ran tired under it) or 'crawls'; strong: a
                                                     crawl is short
   in the lab (Tæknistofan: a look after every physics step – each is
   done when a run of his row ends by itself, not when ■ stops it)
     { check: 'ran', to }                            result: where it went – 'crate' (it pushed a crate
                                                     away), 'goal' (it stopped on the gold star) or
                                                     'off'; to 'goal': a try that doesn't stop on the star
                                                     – where its blocks lead – is short
     { check: 'landed', on, loop }                   result: the number of the strip it stopped on (the
                                                     squares from the start square, straight ahead);
                                                     on: a try that stops on another number, or whose
                                                     blocks lead elsewhere (the rim stopped it), is
                                                     short – and (loop) one without an Aftur
     { check: 'danced', moves }                      result: the blocks it ran; a try whose blocks aren't
                                                     the moves `moves` (palette keys, in order; speech
                                                     between them doesn't count) is short
     { check: 'spun', quarters }                     result: its quarter turns (left minus right); a try
                                                     that doesn't turn that many one way round and face
                                                     as it began is short
     { check: 'stacked', on, want }                  result: where the crates are – 'stack' (one stands
                                                     on another), 'up' (one is up off the floor, not on
                                                     a crate) or 'floor'; on (a crate's place in the
                                                     lesson's list): a try that doesn't stand a crate
                                                     on that one is short; want: a try that ends any
                                                     other way than `want` is short
     { check: 'home', loop }                         result: its quarter turns (left minus right); a try
                                                     that doesn't end on its start square facing as it
                                                     began, or (loop) has no Aftur, is short
     { check: 'drew', sides, loop }                  result: the squares a pen between the wheels drew
                                                     along (outline, src/logic/program.js: a shape's way
                                                     round); a try whose lines aren't a rectangle of
                                                     `sides` ([long, short] squares: [2, 2] a square), or
                                                     whose blocks lead elsewhere (it bumped into the
                                                     rim), or (loop) without an Aftur, is short
     { check: 'reached', at }                        result: the name of the square it stopped on ('C4');
                                                     at ([column, row]): a try that doesn't stop there,
                                                     where its blocks lead, is short – one that stops a
                                                     square from it is `near` (Hannes: "Næstum!")
   A short try (`short`) can't be the step's: a step with a `back`
   sends him back for another (src/learn/engine.js). A lab check with
   `loop` tells a try that was right but for its missing Aftur
   (`loopless`): Hannes says "Flott! Nú með Aftur!", not "Næstum!".
   A check hears two things: edit({ why, before, after, facts }) – the
   robot on the workbench was changed ('change'), undone ('undo') or
   put there ('show'); facts = its facts (src/workshop/facts.js) – and
   see(look) after every physics step in the test hall
   (src/learn/look.js); visit() starts a new visit to the hall; a check
   with again() hears "start again" itself (restarted). Its
   `done` turns true once and stays so. Sizes are in units (1 square = 2
   units); time is counted in physics steps (60 a second), never read
   from a clock. A measuring check also has a `result` once done
   (squares driven, whole seconds, pins down, the tilt table's notch):
   the notebook keeps it beside his guess. The tape, the stopwatch and
   the tilt meter are the hall's own (src/sim/measure.js,
   src/sim/tilt.js): what he sees them measure is what the lesson
   counts.
   --------------------------------------------------------------- */
import { LAYOUT } from '../scenes/hall.js';
import { STEP } from '../sim/world.js';
import { otherSide } from '../workshop/edit.js';
import { createTape, createStopwatch, stillness, shownSeconds, SQUARE, MEASURE } from '../sim/measure.js';
import { createTiltMeter } from '../sim/tilt.js';
import { SEESAW } from '../sim/seesaw.js';
import { createJump } from '../sim/jump.js';
import { createBrake } from '../sim/brake.js';
import { createRoll } from '../sim/roll.js';
import { createWeigher } from '../sim/scale.js';
import { kindOf, unroll, outline, rectangleOf } from '../logic/program.js';
import { createCrossing } from '../sim/shade.js';
import { ON_TOP } from './look.js';
import { nameOf } from '../scenes/lab.js';

const UPRIGHT = 0.82;              // how upright counts as standing (the cosine of 35°: the "too heavy" lean, src/sim/limbs.js)
const RESTING = { ticks: 30, low: 0.3 };   // a delivered toy lies within `low` of its standing height for this many steps (½ s)
const SETTLED = 90;                // pins down: the count unchanged and the robot still this many steps (1½ s)
// knocked: a toy that moves more than `stir` in a step (units) isn't still yet (a ball rolling on towards them) – more
// than `jump` and it was put somewhere (a lesson's step set it out), not rolled; he drove once the robot's front is
// `drove` from where it stood
const KNOCK = { stir: 0.01, jump: 1, drove: 0.5 };
const DOWN = 0.5;                  // a pin whose middle is this much lower than when it stands has fallen
const READY = 20;                  // in reach: a toy in a claw's mouth this many steps in a row (⅓ s)
const TIPPED = { up: 0.35, ticks: 60 };   // fell over: this little upright (on its side) for this many steps in a row (1 s)
const OFF = 0.5;                   // tried: a held toy this much higher than when it stands is up off the floor
const RING_EDGE = 1;               // delivered in a ring: its middle in the ring or at most this far outside it (a crate half over its edge)
const GAVE_UP = 240;               // a drive or a throw that has lain still this many steps (4 s) with nothing knocked is a miss
const NEAR = 1.5;                  // knocked: the robot's front this near to where a toy stood (while it still stands straight) is a touch
const STRAIGHT = 0.97;             // …standing straight: this upright (a toy already falling leans more)
const CREPT_STILL = 30;            // crept: the front standing still this many steps (½ s) on the way is a stop
const WALL_DEPTH = 1;              // thrown over a wall: past a toy's middle by this much (half a crate) is past its far side

/** True when a toy of `kind`, not held, lies on its side (knocked over where a claw can't take it). @param {HallLook} look @param {string} kind */
const lyingToy = (look, kind) => look.toys.some(t => t.kind === kind && !t.held && t.up < UPRIGHT);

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

/** The middle of some toys over the floor ({ x, z }; the hall's middle for none). @param {{ x: number, z: number }[]} toys */
function middle(toys) {
  const n = toys.length || 1;
  return { x: toys.reduce((s, t) => s + t.x, 0) / n, z: toys.reduce((s, t) => s + t.z, 0) / n };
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
  /** A change put a part `part` on – and, with `total`, the robot has at least that many of them now. */
  added: ({ part, total = 0 }) => {
    let done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** Done when a change brings a part of that kind that wasn't there (enough of them, with a total). */
      edit({ why, before, after }) { done ||= why === 'change' && count(after, part) > count(before, part) && count(after, part) >= total; },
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
  inReach: ({ ticks = READY, kind = '' }) => {
    let steps = 0, done = false, fallen = false;
    return {
      ...quiet(),
      get done() { return done; },
      get spoilt() { return fallen; },
      /** Count the steps in a row a toy is in a claw's mouth; note a toy of its kind knocked over. */
      see(look) {
        steps = look.ready ? steps + 1 : 0;
        done ||= steps >= ticks;
        fallen = !done && !!kind && lyingToy(look, kind);
      },
    };
  },

  /** A claw holds a toy of `kind`. */
  holding: ({ kind }) => {
    let done = false, fallen = false;
    return {
      ...quiet(),
      get done() { return done; },
      get spoilt() { return fallen; },
      /** Done once a toy of its kind is held; spoilt while one lies knocked over. */
      see(look) {
        done ||= look.toys.some(t => t.kind === kind && t.held);
        fallen = !done && lyingToy(look, kind);
      },
    };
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

  /**
   * A servo with power moved what it carries at least `rise` units up or down (in one visit to the hall) – or, with
   * `give`, he held an arm button that many seconds in all without that: the arm only turned round (a short try).
   */
  armMoved: ({ rise = 2, give = 0 }) => {
    const s = spans();
    let held = 0;
    return {
      ...quiet(),
      get done() { return s.most() >= rise || (give > 0 && held * STEP >= give); },
      get short() { return s.most() < rise; },
      /** A new visit: nothing seen, nothing held. */
      visit() { s.visit(); held = 0; },
      /** Note where each servo's tip is, and count the steps an arm button is held. */
      see(look) { s.see(look); if (look.arm) held++; },
    };
  },

  /** He held an arm button `seconds` in all (this visit), whatever the arm did: it turned round, or had no power to move. */
  armHeld: ({ seconds = 1 }) => {
    let held = 0, done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** A new visit: nothing held yet. */
      visit() { held = 0; },
      /** Count the steps an arm button is held. */
      see(look) {
        if (look.arm) held++;
        done ||= held * STEP >= seconds;
      },
    };
  },

  /** A claw holds a toy of `kind` with its middle at least `rise` units above where it stands. */
  lifted: ({ kind, rise = 2 }) => {
    let done = false, fallen = false;
    return {
      ...quiet(),
      get done() { return done; },
      get spoilt() { return fallen; },
      /** Done once a held toy of its kind is high enough; spoilt while one lies knocked over. */
      see(look) {
        done ||= look.toys.some(t => t.kind === kind && t.held && t.y >= t.base + rise);
        fallen = !done && lyingToy(look, kind);
      },
    };
  },

  /**
   * A claw holds a toy of `kind` at least `rise` up, with the robot upright, for `seconds` in a row – result 'held'. With
   * `tips`, the robot falling over (as `tipped` sees it) ends the try too: result 'tipped', a short try.
   */
  holdUp: ({ kind, rise = 2, seconds = 5, tips = false }) => {
    let steps = 0, lying = 0, done = false, result = '';
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return result; },
      get short() { return result === 'tipped'; },
      /** True while the robot lies on its side with no `tips` to send him back: the try can't be done. */
      get spoilt() { return !tips && !done && lying >= TIPPED.ticks; },
      /** A new visit: the count starts again. */
      visit() { steps = 0; lying = 0; },
      /** Count the steps in a row it holds the toy up and stands – and, with tips, the steps in a row it lies. */
      see(look) {
        if (done) return;
        const up = look.up >= UPRIGHT && look.toys.some(t => t.kind === kind && t.held && t.y >= t.base + rise);
        steps = up ? steps + 1 : 0;
        lying = look.up < TIPPED.up ? lying + 1 : 0;
        if (steps * STEP >= seconds) result = 'held';
        else if (tips && lying >= TIPPED.ticks) result = 'tipped';
        done = !!result;
      },
    };
  },

  /**
   * He lowered a servo's tip at least `rise` and brought it up `rise` again (one try at picking something up): result
   * 'up' when a claw or a fork then holds a toy of `kind` up off the floor, else 'empty' – a short try.
   */
  tried: ({ kind, rise = 3 }) => {
    let high = [], low = [], went = [], done = false, result = '';
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return result; },
      get short() { return result === 'empty'; },
      /** A new visit: no try seen yet. */
      visit() { high = []; low = []; went = []; },
      /** Follow each servo's tip: down by `rise` from the highest it was, then up by `rise` from the lowest. */
      see(look) {
        if (done) return;
        look.servos.forEach((s, i) => {
          if (!s.powered) return;
          if (!went[i]) high[i] = Math.max(high[i] ?? -Infinity, s.height);
          went[i] ||= s.height <= high[i] - rise;
          low[i] = Math.min(low[i] ?? Infinity, s.height);
          if (!went[i] || s.height < low[i] + rise) return;
          result = look.toys.some(t => t.kind === kind && t.held && t.y >= t.base + OFF) ? 'up' : 'empty';
          done = true;
        });
      },
    };
  },

  /**
   * A toy of `kind`, not held, lies on the floor on the taped line (its middle within `near` of it) for half a second –
   * or, with `ring`, in that floor ring of the throwing corner (LAYOUT.throwing.rings: its middle within RING_EDGE of it);
   * `count`: that many of them lie there at once. result = how many lie there.
   */
  delivered: ({ kind, near = 1.5, ring = -1, count = 1 }) => {
    const still = new Map(), target = LAYOUT.throwing.rings[ring];
    let done = false, result = 0;
    /** True when floor point (x, z) is where the toys must go. */
    const there = (x, z) => (target ? Math.hypot(x - target.at[0], z - target.at[1]) <= target.r + RING_EDGE : fromTape(x, z) <= near);
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return result; },
      /** A new visit: no toy has lain still there yet. */
      visit() { still.clear(); },
      /** Count the steps each toy of its kind lies still there; done once `count` of them have lain there long enough. */
      see(look) {
        if (done) return;
        look.toys.forEach((t, i) => {
          if (t.kind !== kind) return;
          const on = !t.held && t.y <= t.base + RESTING.low && there(t.x, t.z);
          still.set(i, on ? (still.get(i) ?? 0) + 1 : 0);
        });
        result = [...still.values()].filter(n => n >= RESTING.ticks).length;
        done = result >= count;
      },
    };
  },

  /**
   * A crate stack he built: a toy of `kind` that a claw or fork held this visit now stands, let go, on others of its kind
   * – `high` of them, one on another (each middle a crate's height over the one below and over its top) – for half a
   * second. result = how many are in that stack. A try where one he held is set down on the floor instead, or the
   * robot falls over, is short (src/learn/engine.js sends him back).
   */
  piled: ({ kind, high = 2 }) => {
    const moved = new Set();
    let steady = 0, lying = 0, floor = 0, done = false, short = false, result = 0;
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return result; },
      get short() { return short; },
      /** A new visit: nothing held yet. */
      visit() { moved.clear(); steady = lying = floor = 0; },
      /** Measure the stack under each toy he has held; done when one is high enough and still – short when one lies on the floor. */
      see(look) {
        if (done) return;
        const toys = look.toys.filter(t => t.kind === kind);
        toys.forEach((t, i) => { if (t.held) moved.add(i); });
        /** How many toys stand in the stack topped by toy t (itself included). */
        const tall = (t, n = 1) => {
          const under = toys.find(u => u !== t && t.y - u.y >= ON_TOP.low && t.y - u.y <= ON_TOP.high && Math.hypot(t.x - u.x, t.z - u.z) <= ON_TOP.across);
          return under && n < toys.length ? tall(under, n + 1) : n;
        };
        const stacks = [...moved].map(i => toys[i]).filter(t => !t.held).map(t => tall(t));
        result = Math.max(0, ...stacks);
        steady = result >= high ? steady + 1 : 0;
        floor = [...moved].some(i => !toys[i].held && toys[i].y <= toys[i].base + RESTING.low && tall(toys[i]) === 1) ? floor + 1 : 0;
        lying = look.up < TIPPED.up ? lying + 1 : 0;
        short = floor >= RESTING.ticks || lying >= TIPPED.ticks;
        done = steady >= RESTING.ticks || short;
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
   * The tape measured a drive of at least `min` squares, from where the robot stood at the start of the visit to where
   * it stopped (a shorter drive is measured too, and the next stop measures again from the start) – with `level`, a
   * drive on which the robot leaned more than that many degrees (on its nose) doesn't count: result = the whole squares
   * on the tape. With `to` 'flag', only a stop within a square of the flag the hall planted for this visit (here.flag)
   * is the drive: one further off spoils the try while it stands there (Hannes: stop by the flag) – he drives on, and
   * the tape measures again from the start.
   */
  travelled: ({ min = 2, level = 180, to = '' }, here) => {
    const tape = createTape({ fromStart: true });
    let done = false, leaned = false, off = false;
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return tape.squares; },
      /** True while the robot stands where the tape measured it, away from the flag. */
      get spoilt() { return off; },
      /** A new visit: the tape starts where the robot stands. */
      visit() { if (!done) { tape.reset(); leaned = off = false; } },
      /** Done when the tape has measured a long enough drive – level all the way, and by the flag, when it must be. */
      see(look) {
        const e = tape.see(look);
        if (e === 'off') leaned = off = false;
        leaned ||= tape.driving && look.lean > level;
        if (done || e !== 'measured' || tape.squares < min || leaned) return;
        const flag = to === 'flag' ? here.flag : null;
        off = !!flag && Math.hypot(tape.to.x - flag.x, tape.to.z - flag.z) > SQUARE;
        done = !off;
      },
    };
  },

  /**
   * The stopwatch timed a drive: it started as the robot moved off and stopped as its front crossed the finish line –
   * the one the hall laid for this visit (`here.finish`, a paced line: src/sim/measure.js paceLine), else the hall's
   * own (LAYOUT.finish) – result = the whole seconds it shows (shownSeconds).
   */
  timed: ({ slow = false, rate = 0 }, here) => {
    let watch = null, done = false, result = 0, hare = false;
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return result; },
      /** True when the try had to be on the snail and was not (src/learn/engine.js: he tries again). */
      get short() { return hare; },
      /** A new visit: the stopwatch waits for it to move off (at the line the hall lays for it). */
      visit() { if (!done) watch = null; },
      /** Done on the step it stops at the line (the snail, when it must be, noted as it moves off). */
      see(look) {
        watch ??= createStopwatch(here.finish ?? LAYOUT.finish);
        const e = watch.see(look);
        if (e === 'go') hare = slow && !look.slow;
        if (done || e !== 'stop') return;
        done = true;
        const seconds = shownSeconds(watch.seconds(look.tick));
        result = rate ? Math.round(rate / seconds) : seconds;
      },
    };
  },

  /**
   * A drive knocked pins over (at least `min`) and then everything settled: the count of fallen pins unchanged and the
   * robot still for a moment. result = the pins down.
   */
  pinsDown: ({ min = 1 }) => {
    const still = stillness();
    /** @type {{ x: number, z: number } | null} */
    let from = null;
    let count = 0, same = 0, drove = false, missed = false, done = false;
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return count; },
      /** True once he drove, came to rest and no pin fell for a few seconds: he starts again. */
      get spoilt() { return missed; },
      /** A new visit (the toys are set up again). */
      visit() { still.reset(); count = 0; same = 0; from = null; drove = missed = false; },
      /** Count the fallen pins; done when they and the robot have settled – a miss when they never fell. */
      see(look) {
        const resting = still.see(look);
        if (done) return;
        from ??= { x: look.fx, z: look.fz };
        drove ||= Math.hypot(look.fx - from.x, look.fz - from.z) > KNOCK.drove;
        const down = look.toys.filter(p => p.kind === 'pin' && p.y < p.base - DOWN).length;
        same = down === count ? same + 1 : 0;
        count = down;
        done = count >= min && same >= SETTLED && resting >= SETTLED;
        missed = !done && drove && count === 0 && same >= GAVE_UP && resting >= GAVE_UP;
      },
    };
  },

  /**
   * He drove, toys of `kind` were knocked over – leaning more than a standing robot may (UPRIGHT) – at least `min` of
   * them (none may count, once the ball he pushed has rolled: a slow ball that stopped short), and then everything
   * settled (the count unchanged, the robot still, they and every other toy still for a moment – or rolling away from
   * them: a ball still rolling towards them may knock more). The robot's front may come `near` no more than `touch` of the places where they stood at the
   * start, while they still stood straight – one already falling may be pushed on (the chain of dominoes running ahead
   * of it) – or, `strict`, at all (the pins the ball he pushed knocked: the robot stops before them). The others fell
   * by themselves. A try where it came near more can't be done: he starts again. result = the toys of `kind` knocked
   * over. drive: false – they may fall without his driving at all (the balls he throws knock them).
   */
  knocked: ({ kind, min = 1, touch = 0, near = NEAR, strict = false, drive = true }) => {
    const still = stillness(), touched = new Set();
    /** @type {{ x: number, z: number }[] | null} */
    let home = null, last = null, mid = null, from = null;
    let count = 0, same = 0, calm = 0, drove = false, rolled = false, thrown = false, missed = false, done = false;
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return count; },
      /** True once the robot came near more of them than it may – or a ball he threw has come to rest and fewer than `min` fell: this try can't be done. */
      get spoilt() { return touched.size > touch || missed; },
      /** A new visit (the toys are set up again): where they stand at the next look is where they stood. */
      visit() { still.reset(); touched.clear(); home = last = mid = from = null; count = same = calm = 0; drove = rolled = thrown = missed = false; },
      /** Count the toys knocked over and the ones the robot came near; done when they and the robot have settled. */
      see(look) {
        const resting = still.see(look);
        if (done) return;
        from ??= { x: look.fx, z: look.fz };
        drove ||= Math.hypot(look.fx - from.x, look.fz - from.z) > KNOCK.drove;
        home ??= look.toys.map(t => ({ x: t.x, z: t.z }));
        last ??= look.toys.map(t => ({ x: t.x, y: t.y, z: t.z }));
        mid ??= middle(look.toys.filter(t => t.kind === kind));
        let down = 0, stirred = false;
        look.toys.forEach((t, i) => {
          const was = last[i], dx = t.x - was.x, dz = t.z - was.z;
          const step = Math.abs(dx) + Math.abs(t.y - was.y) + Math.abs(dz), moved = step > KNOCK.stir && step < KNOCK.jump;
          stirred ||= moved && (t.kind === kind || dx * (mid.x - t.x) + dz * (mid.z - t.z) > 0);   // (another toy: only on its way to them)
          rolled ||= moved && t.kind !== kind;
          Object.assign(was, { x: t.x, y: t.y, z: t.z });
          if (t.kind !== kind) return;
          if (t.up < UPRIGHT) down++;
          if ((strict || t.up > STRAIGHT) && Math.hypot(look.fx - home[i].x, look.fz - home[i].z) < near) touched.add(i);
        });
        same = down === count ? same + 1 : 0;
        calm = stirred ? 0 : calm + 1;
        count = down;
        thrown ||= look.throws.released > 0;
        done = (drove || !drive) && count >= min && (min > 0 || rolled) && touched.size <= touch && same >= SETTLED && calm >= SETTLED && resting >= SETTLED;
        missed = !done && !drive && thrown && count < min && same >= GAVE_UP && calm >= GAVE_UP && resting >= GAVE_UP;
      },
    };
  },

  /**
   * On the tilt table: the robot tipped over and now lies still – or stood on it all the way to the top for a moment.
   * result = the notch it began to tip at (src/sim/tilt.js createTiltMeter) – HELD, one past the top notch, when it held.
   */
  tilted: () => {
    const meter = createTiltMeter();
    let done = false;
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return meter.at ?? 0; },
      /** A new visit: the table is flat again. */
      visit() { if (!done) meter.reset(); },
      /** Done when the meter has its answer. */
      see(look) { done ||= meter.see(look) === 'done'; },
    };
  },

  /** The speed switch is where the step wants it: on the snail (slow) or on the hare. */
  paced: ({ slow = false }) => {
    let done = false;
    return { ...quiet(), get done() { return done; }, /** Done once the switch is there. */ see(look) { done ||= look.slow === slow; } };
  },

  /** The gravity switch is on `world`: the hall pulls like it. */
  planet: ({ world }) => {
    let done = false;
    return { ...quiet(), get done() { return done; }, /** Done when the look says so. */ see(look) { done ||= look.planet === world; } };
  },

  /**
   * The drop tower let its balls go and both have landed: result = which landed first ('together' on the same step,
   * else 'heavy' or 'light') – or, with measure 'time', how long the fall took in tenths of a second (the heavy ball's).
   */
  dropped: ({ measure = 'order' }) => {
    let done = false, result = /** @type {string | number} */ ('');
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return result; },
      /** Done on the step the second ball lands. */
      see(look) {
        if (done || !look.drop) return;
        const { heavy, light } = look.drop;
        result = measure === 'time' ? Math.round((heavy * STEP) * 10) : heavy === light ? 'together' : heavy < light ? 'heavy' : 'light';
        done = true;
      },
    };
  },

  /** The scale has settled on what stands on it while the hall pulls like `world`: result = its reading (whole). */
  weighed: ({ world }) => {
    const weigher = createWeigher();
    let done = false;
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return Math.round(weigher.reading); },
      /** Done once the reading has settled on that world. */
      see(look) {
        weigher.see(look);
        done ||= weigher.steady && look.planet === world;
      },
    };
  },

  /**
   * The robot flew off a ramp, landed and settled: result = the whole squares from the ramp's lip to where its front came
   * down (src/sim/jump.js)
   * – or, with measure 'landing', 'wheels' (it settled on its wheels) or 'flip' (it went over). upright: a landing on its side
   * is a short try (the step's `back` sends him back to the workshop for another).
   */
  jumped: ({ measure = 'squares', upright = false }) => {
    const jump = createJump(LAYOUT.kicker.lip);
    let done = false;
    return {
      ...quiet(),
      get done() { return done; },
      get short() { return upright && !jump.upright; },
      get result() { return measure === 'landing' ? (jump.upright ? 'wheels' : 'flip') : jump.squares; },
      /** A new visit: no jump yet. */
      visit() { if (!done) jump.reset(); },
      /** Done once a jump has settled. */
      see(look) { if (!done) done = jump.see(look) === 'done'; },
    };
  },

  /**
   * On the braking straight he let go near the line and the robot slid to a stop: result = the whole squares from where
   * he let go to where its front stopped (src/sim/brake.js). A let-go away from the line, or pressing again while it
   * slides, spoils the try (start again: the step begins afresh).
   */
  braked: ({ x = LAYOUT.brake.line.x }) => {
    const brake = createBrake({ ...LAYOUT.brake.line, x });
    let done = false;
    return {
      ...quiet(),
      get done() { return done; },
      get spoilt() { return brake.state === 'spoilt'; },
      get result() { return brake.squares; },
      /** A new visit: no run yet. */
      visit() { if (!done) brake.reset(); },
      /** Done once a slide is measured. */
      see(look) { done ||= brake.see(look) === 'measured'; },
    };
  },

  /**
   * He drove about on the grip lesson's ice strip (LAYOUT.gripLane): done once the robot's middle has been on it with its
   * wheels told to turn for `seconds` in all – steering, sliding, backing: time off the ice or standing still doesn't count.
   */
  skated: ({ seconds = 15 }) => {
    const [x0, x1] = LAYOUT.gripLane.strips[0].x, [z0, z1] = LAYOUT.gripLane.strips[0].z;
    let steps = 0;
    return {
      ...quiet(),
      get done() { return steps >= seconds / STEP; },
      get result() { return Math.floor(steps * STEP); },
      /** Count the step when the robot is driving on the ice. */
      see(look) { if (look.going && look.x >= x0 && look.x <= x1 && look.z >= z0 && look.z <= z1) steps++; },
    };
  },

  /** The robot was set on the hill's mark `mark` (a tap on it: held there – look.mark). */
  perched: ({ mark }) => {
    let done = false;
    return { ...quiet(), get done() { return done; }, /** Done on the step it is held on that mark. */ see(look) { done ||= look.mark === mark; } };
  },

  /**
   * The robot, set on the hill's mark `mark`, was let go and rolled to a stop on the sand: result = the whole squares from
   * the slope's foot to its front (src/sim/roll.js). Driving instead of letting go spoils the try (tapping the mark again
   * begins it afresh).
   */
  rolled: ({ mark }) => {
    const roll = createRoll(LAYOUT.roll);
    let done = false;
    return {
      ...quiet(),
      get done() { return done; },
      get spoilt() { return roll.state === 'spoilt'; },
      get result() { return roll.squares; },
      /** A new visit: no roll yet. */
      visit() { if (!done) roll.reset(); },
      /** Done once a roll from that mark is measured. */
      see(look) { done ||= roll.see(look) === 'measured' && roll.mark === mark; },
    };
  },

  /** He pressed "start again" in the hall (the robot back at its start, the toys set out for the next try). */
  restarted: () => {
    let done = false;
    return { ...quiet(), get done() { return done; }, /** "Start again": done. */ again() { done = true; } };
  },

  /**
   * He looks at two set-ups side by side (the lesson's set-ups card) and taps what is not the same: done once he has
   * tapped every one of `rows`, the things that differ. A row that is the same on both sides is no mistake – it only
   * says so ('same') and nothing happens.
   */
  spotted: ({ rows }) => {
    const found = new Set();
    return {
      ...quiet(),
      get done() { return rows.every(row => found.has(row)); },
      /** A tap on a row: noted when it is one of the differences. */
      tap(row) {
        if (!rows.includes(row)) return 'same';
        found.add(row);
        return 'differs';
      },
    };
  },
});

/**
 * Where the robot's front was as it last let a ball go (look.fx, fz), or null before it has: what the throwing checks
 * measure from. Returns { from, see(look) }: see() notes it after every step.
 */
function releases() {
  let from = null;
  return {
    get from() { return from; },
    /** A ball let go on this step: the front is noted. @param {HallLook} look */
    see(look) { if (look.throws.released) from = { x: look.fx, z: look.fz }; },
  };
}

Object.assign(CHECKS, {
  /**
   * A ball he threw came down: result = the whole squares from where the robot's front was as it let go to where the
   * ball came down – or, with `ring` (a floor ring of LAYOUT.throwing), 'in' when it came down in that ring, else
   * 'short' or 'long' (nearer or further from the front than the ring's middle) – or, with `wall` (a toy kind: the
   * lesson's wall of crates), 'over' when it came down further from the front than the far side of the nearest of
   * them, else 'bump'.
   */
  thrown: ({ ring = -1, wall = '' }) => {
    const watch = releases();
    let done = false, result = /** @type {string | number} */ (0);
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return result; },
      /** Done on the step a ball he threw comes down. */
      see(look) {
        watch.see(look);
        const down = look.throws.landed[0], from = watch.from;
        if (done || !down || !from) return;
        done = true;
        const far = Math.hypot(down.x - from.x, down.z - from.z);
        if (wall) {
          const near = Math.min(...look.toys.filter(t => t.kind === wall).map(t => Math.hypot(t.x - from.x, t.z - from.z)));
          result = far > near + WALL_DEPTH ? 'over' : 'bump';
          return;
        }
        if (ring < 0) { result = Math.floor(far / SQUARE); return; }
        const [x, z] = LAYOUT.throwing.rings[ring].at;
        result = down.ring === ring ? 'in' : far < Math.hypot(x - from.x, z - from.z) ? 'short' : 'long';
      },
    };
  },

  /**
   * A ball he threw lit floor ring i (kind 'ring') or bin i ('bin'). For a ring, one that came down anywhere else spoils
   * the try: his cup is empty – start again (a ball lying by the cup may hop in first, and its throw counts too).
   */
  hit: ({ kind = 'ring', i }) => {
    const watch = releases();
    let done = false, missed = false;
    return {
      ...quiet(),
      get done() { return done; },
      get spoilt() { return missed && !done; },
      /** Done on the step the ball lights it; noted as missed when one he threw comes down elsewhere. */
      see(look) {
        watch.see(look);
        if (done || !watch.from) return;
        done = look.throws.hits.some(h => h.kind === kind && h.i === i);
        missed ||= !done && look.throws.landed.length > 0 && kind === 'ring';
      },
    };
  },
});

const SETTLE = 90;       // steps the bins' balls must lie as they are (a ball bouncing about in one doesn't count yet): 1½ s

Object.assign(CHECKS, {
  /**
   * The balls in bins `bins` have settled (the same number in each for SETTLE steps): done when every one holds `each`,
   * or when one holds more – then it is short (it can't be shared equally any more: the balls must go home and he tries
   * again). Fewer in some: the sharing goes on.
   */
  shared: ({ bins, each }) => {
    let steady = 0, held = '', over = false, done = false;
    return {
      ...quiet(),
      get done() { return done; },
      get short() { return over; },
      get result() { return each; },
      /** A new visit: nothing has settled yet. */
      visit() { steady = 0; held = ''; },
      /** Count the steps the bins hold what they hold; decide once it has settled. */
      see(look) {
        if (done) return;
        const now = bins.map(i => look.throws.bins[i]);
        steady = now.join() === held ? steady + 1 : 0;
        held = now.join();
        if (steady < SETTLE) return;
        over = now.some(n => n > each);
        done = over || now.every(n => n === each);
      },
    };
  },
});

const TIP_REST = 20;                // the lesson seesaw has tipped: it has lain still at its stop this many steps (⅓ s)

Object.assign(CHECKS, {
  /**
   * A try with the lesson seesaw (src/sim/seesaw.js) – one that begins after this step opened (the supports go out; one
   * already under way that is not decided yet counts, one already decided doesn't) – has been decided: the beam came to rest down at its stop (result 'leftDown' or 'rightDown'), or held level for
   * SEESAW.seconds (result 'level'). `want: 'tip'`: either way it is done (the result is what the beam did). `want:
   * 'level'`: only a level beam is done (result: the crates on right seat `seat`, the answer to "how many?"); one that
   * tipped is a short try – the supports lift it back by themselves, and he tries again.
   */
  seesaw: ({ want, seat = 0 }) => {
    let tries = -1, done = false, short = false, result = /** @type {string | number} */ ('');   // tries: how many the beam had made when this step first saw it (the ones before don't count)
    /** True when the beam's try is decided: tipped at its stop, or held level. @param {SeesawLook} beam */
    const decided = beam => beam.rest >= TIP_REST || beam.level >= SEESAW.seconds;
    return {
      ...quiet(),
      get done() { return done; },
      get short() { return short; },
      get result() { return result; },
      /** A new visit: a new beam (its tries start again). */
      visit() { tries = -1; },
      /** Judge a try that began after the step opened: held level, or tipped. */
      see(look) {
        const beam = look.seesaw;
        if (!beam || done) return;
        if (tries < 0) tries = beam.tries - (beam.phase === 'free' && !decided(beam) ? 1 : 0);
        if (beam.tries <= tries) return;
        if (beam.level >= SEESAW.seconds) {
          done = true;
          result = want === 'level' ? beam.crates.right[seat] : 'levelBeam';
        } else if (decided(beam)) {
          done = true;
          short = want === 'level';
          result = beam.down > 0 ? 'rightDown' : 'leftDown';
        }
      },
    };
  },
});

/** True when a working part of the robot (one that works now) runs in power state `state`. @param {HallLook} look @param {string} state */
const working = (look, state) => look.power.users.some(u => u.work > 0 && u.state === state);

Object.assign(CHECKS, {
  /** Part `part` has a plugged-in wire from a power source (on) – or has none: its plug was pulled out (on: false). */
  live: ({ part, on = true }) => {
    let done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** Done when the part's wire is in (or out) as asked. */
      see(look) { done ||= look.power.users.some(u => u.n === part && (u.state !== 'off') === on); },
    };
  },

  /** A working part ran in power state `state` for `ticks` steps in a row (½ s: what Hannes waits before he says "sag"). */
  power: ({ state, ticks = 30 }) => {
    let steps = 0, done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** A new visit: nothing seen yet. */
      visit() { steps = 0; },
      /** Count the steps in a row a working part runs so. */
      see(look) {
        steps = working(look, state) ? steps + 1 : 0;
        done ||= steps >= ticks;
      },
    };
  },

  /** The power model reported `kind` on a step ('overheat', 'trip', 'empty'). */
  event: ({ kind }) => {
    let done = false;
    return { ...quiet(), get done() { return done; }, /** Done once it happens. */ see(look) { done ||= look.power.events.some(e => e.kind === kind); } };
  },

  /**
   * The robot drove for `seconds` in a row (a drive button held) with every working part fine on its power ('ok').
   * Letting go only pauses the count; a part working badly (sag, too strong, tired, resting) starts it again.
   */
  smooth: ({ seconds = 3 }) => {
    let steps = 0, done = false;
    return {
      ...quiet(),
      get done() { return done; },
      /** A new visit: the count starts again. */
      visit() { steps = 0; },
      /** Count the driven steps with every working part fine. */
      see(look) {
        if (look.power.users.some(u => u.work > 0 && u.state !== 'ok')) steps = 0;
        else if (look.going) steps++;
        done ||= steps * STEP >= seconds;
      },
    };
  },

  /**
   * The robot drove through the shade and out the far side: result 'goes' when no working part ran tired under it, else
   * 'crawls' – with `strong`, a crawl is short (src/learn/engine.js sends him back to make it go).
   */
  crossed: ({ strong = false }) => {
    const crossing = createCrossing(LAYOUT.shade);
    let done = false, result = '';
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return result; },
      get short() { return strong && result === 'crawls'; },
      /** A new visit: nothing seen yet. */
      visit() { if (!done) crossing.reset(); },
      /** Done on the step it comes out on the far side. */
      see(look) {
        if (done || crossing.see(look.x, look.z, working(look, 'tired')) !== 'through') return;
        result = crossing.crawled ? 'crawls' : 'goes';
        done = true;
      },
    };
  },
});

/** True when the blocks of a lab run had an Aftur. @param {LabLook} look */
const looped = look => look.ran.some(b => b.b === 'repeat');

const LOOP = 'loop';                     // a lab try's miss (runEnds): it hit the mark, but without the Aftur asked for

/**
 * A lab try's miss when the step asks for an Aftur (`loop`): `off` (it missed the mark itself) – else, without an
 * Aftur, LOOP; else none.
 * @param {boolean} off
 * @param {boolean} loop
 * @param {LabLook} look
 */
const missOr = (off, loop, look) => (off ? true : loop && !looped(look) ? LOOP : false);

/** True when a lab run stopped on the square its blocks lead to (nothing stopped it short). @param {LabLook} look */
const planned = look => look.square.c === look.plan.c && look.square.r === look.plan.r;

/**
 * A lab check: done on the step a run of his row ends by itself (look.ended); result = what judge(look) measured;
 * miss(look, result, from, start) – the try missed the step's mark (from: the way the robot faced as the run began, in
 * quarter turns: look.facing; start: the square it stood on then): true, or LOOP when it hit the mark but without the
 * Aftur the step asks for (short, and `loopless`).
 * @param {(look: LabLook) => string | number} judge
 * @param {(look: LabLook, result: string | number, from: number, start: { c: number, r: number }) => boolean | typeof LOOP} [miss]
 */
function runEnds(judge, miss = () => false) {
  let done = false, short = false, loopless = false, from = -1, result = /** @type {string | number} */ (0);
  const start = { c: 0, r: 0 };
  return {
    ...quiet(),
    get done() { return done; },
    get result() { return result; },
    get short() { return short; },
    get loopless() { return loopless; },
    /** Note the way it faces as a run begins; done when a run ends: measure it, and whether it missed. @param {LabLook} look */
    see(look) {
      if (done) return;
      if (!look.running && !look.ended) { from = -1; return; }
      if (from < 0) { from = look.facing; start.c = look.square.c; start.r = look.square.r; }
      if (!look.ended) return;
      result = judge(look);
      const missed = miss(look, result, from, start);
      short = !!missed;
      loopless = missed === LOOP;
      done = true;
    },
  };
}

Object.assign(CHECKS, {
  /**
   * A run ended: where it went ('crate', 'goal', 'off'); to 'goal' – short unless it stopped on the gold star, where its
   * blocks lead.
   */
  ran: ({ to = '' }) => runEnds(look => (look.bumped ? 'crate' : look.onGoal ? 'goal' : 'off'), (look, went) => !!to && (went !== to || !planned(look))),

  /**
   * A run ended: the strip number it stopped on (−1 off the strip); on – short unless it is that number, where its blocks
   * lead; loop – short without an Aftur.
   */
  landed: ({ on = -1, loop = false }) => runEnds(look => look.number, (look, n) => missOr(on >= 0 && (n !== on || !planned(look)), loop, look)),

  /** A run ended: how many blocks it ran; short unless its blocks were `moves` (palette keys, in order) – speech between them doesn't count. */
  danced: ({ moves }) => runEnds(look => look.ran.length, look => look.ran.map(kindOf).filter(k => k !== 'say').join() !== moves.join()),

  /** A run ended: where the crates are ('stack', 'up', 'floor'); short unless a crate stands on crate `on`, or unless it ended `want`. */
  stacked: ({ on, want }) => runEnds(
    look => (look.stack >= 0 ? 'stack' : look.lifted ? 'up' : 'floor'),
    (look, where) => (on !== undefined && look.stack !== on) || (want !== undefined && where !== want),
  ),

  /**
   * A run ended: its quarter turns, left minus right; short unless the robot stands on the square it began on facing the
   * way it began – and, `loop`, the run had an Aftur.
   */
  home: ({ loop = false }) => runEnds(
    look => unroll(look.ran).filter(b => b.b === 'turn').reduce((n, b) => n + (b.dir === 'left' ? 1 : -1), 0),
    (look, _, from, start) => missOr(look.facing !== from || look.square.c !== start.c || look.square.r !== start.r, loop, look),
  ),

  /**
   * A run ended: how many squares the pen between the wheels drew along; short unless its lines make a rectangle of
   * `sides` ([long, short]) and the robot stopped where its blocks lead – and, `loop`, the run had an Aftur.
   */
  drew: ({ sides, loop = false }) => runEnds(
    look => outline(look.ran).size,
    look => missOr(rectangleOf(outline(look.ran))?.join() !== sides.join() || !planned(look), loop, look),
  ),

  /**
   * A run ended: the name of the square it stopped on; with `at` ([column, row]) short unless it stopped there, where its
   * blocks lead – and `near` when it stopped a square from it (beside it, or corner to corner).
   */
  reached: ({ at = null }) => {
    let near = false;
    const check = runEnds(look => nameOf(look.square), look => {
      if (!at) return false;
      const off = Math.max(Math.abs(look.square.c - at[0]), Math.abs(look.square.r - at[1]));
      near = off === 1;
      return off > 0 || !planned(look);
    });
    return Object.defineProperty(check, 'near', { get: () => near });
  },

  /**
   * A run ended: its quarter turns, left minus right; short unless that is `quarters` one way round (either way) and
   * the robot faces as it did when the run began.
   */
  spun: ({ quarters = 4 }) => runEnds(
    look => look.ran.filter(b => b.b === 'turn').reduce((n, b) => n + (b.dir === 'left' ? 1 : -1), 0),
    (look, n, from) => Math.abs(+n) !== quarters || look.facing !== from,
  ),
});

const AHEAD = (8 * Math.PI) / 180;   // steered: a drive whose nose turned this much (8°) or less went straight
const HOLD_UP = { still: 60, over: 1500, settle: 30, moved: 0.25 };   // hilled: lying within `moved` units for this many steps (1 s) with too few over is a miss (a robot whose wheels spin shakes a hair; the slowest pass, the strong gear's, never lies still half that long: tools/test/hjolin.test.mjs); driving on for 25 s is too; n crates over this many steps in a row is done
const OVER = { x: 4.5, z: 1 };    // hilled: a crate is over the hill's top when it is past the hill's flat top's back edge (this far) and within the hill's width (this far outside it)

/** The angle between two headings, the short way round (−π … π). @param {number} a */
const wrapped = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

Object.assign(CHECKS, {
  /**
   * A drive of at least `min` squares: the way it went counts, not how far it ended from the start (a robot that drives in
   * a circle goes far and ends near). Each look adds the front's step to the way and the turn of the way its nose points
   * to the turn; once it has lain still again (MEASURE.still) a long enough drive is measured – result 'straight' (turned
   * AHEAD or less), 'left' or 'right' – and a shorter one spoils the try until he drives on. `want`: another result is short.
   */
  steered: ({ min = 6, want = '', names = ['straight', 'left', 'right'] }) => {
    const still = stillness();
    let result = '', done = false, spoilt = false, moving = false, went = 0, turned = 0, rest = null, heading = null, last = null;
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return result; },
      get short() { return done && !!want && result !== want; },
      get spoilt() { return spoilt; },
      /** A new visit: nothing driven yet. */
      visit() { if (!done) { still.reset(); moving = spoilt = false; went = turned = 0; rest = heading = last = null; } },
      /** Count the way and the turn of a drive; measure it once the robot lies still. */
      see(look) {
        const steps = still.see(look), now = Math.atan2(look.fx - look.x, look.fz - look.z);
        rest ??= { x: look.fx, z: look.fz };
        if (moving || Math.hypot(look.fx - rest.x, look.fz - rest.z) > MEASURE.start) {
          if (!moving) { moving = true; spoilt = false; went = turned = 0; }
          went += Math.hypot(look.fx - last.x, look.fz - last.z);
          turned += wrapped(now - heading);
        }
        last = { x: look.fx, z: look.fz };
        heading = now;
        if (!moving || steps < MEASURE.still.ticks || done) return;
        moving = false;
        rest = { ...last };
        if (went < min * SQUARE) { spoilt = true; return; }
        result = names[Math.abs(turned) <= AHEAD ? 0 : turned > 0 ? 1 : 2];
        done = true;
      },
    };
  },

  /**
   * A slow crossing: the stopwatch's drive to the finish line without ever standing still on the way (for a moment the
   * front moves less than a hair: a hand off the button) – result the seconds shown, short when under `seconds`. A stop
   * on the way spoils the try for good: he starts again.
   */
  crept: ({ seconds = 3 }, here) => {
    const still = stillness();
    let watch = null, done = false, result = 0, stopped = false;
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return result; },
      get short() { return done && result < seconds; },
      get spoilt() { return stopped; },
      /** A new visit: the stopwatch waits for it to move off. */
      visit() { if (!done) { watch = null; stopped = false; still.reset(); } },
      /** Time the crossing; note a stop on the way. */
      see(look) {
        watch ??= createStopwatch(here.finish ?? LAYOUT.finish);
        const e = watch.see(look), steps = still.see(look);
        if (watch.state === 'run' && steps >= CREPT_STILL) stopped = true;
        if (done || e !== 'stop' || stopped) return;
        done = true;
        result = shownSeconds(watch.seconds(look.tick));
      },
    };
  },

  /**
   * A race to the finish line against Hannes's car (look.rival): each front's first step at the line (the course runs along
   * −Z: its z at or past the line's); done when both have crossed – the one that crossed more than `tol` seconds sooner
   * won. His standing still short of the line (1½ s) after Hannes's car has crossed spoils the try: start again.
   */
  raced: ({ tol = 0.1, names = ['mine', 'rival', 'same'], want = '' }, here) => {
    const still = stillness();
    let mine = 0, other = 0, stood = 0, result = '', done = false;
    return {
      ...quiet(),
      get done() { return done; },
      get result() { return result; },
      get short() { return done && !!want && result !== want; },
      get spoilt() { return !done && other > 0 && mine === 0 && stood >= SETTLED; },
      /** A new visit: the race is not begun. */
      visit() { if (!done) { mine = other = 0; stood = 0; still.reset(); } },
      /** Note the step each front crosses the line; the winner once both have. */
      see(look) {
        if (done) return;
        const z = (here.finish ?? LAYOUT.finish).z;
        stood = still.see(look);
        if (!mine && look.fz <= z) mine = look.tick;
        if (!other && look.rival && look.rival.z <= z) other = look.tick;
        if (!mine || !other) return;
        done = true;
        result = names[Math.abs(mine - other) <= tol / STEP ? 2 : mine < other ? 0 : 1];
      },
    };
  },

  /**
   * Crates over the ramp hill: `n` of the lesson's crates lie past its flat top (z less than its back edge by OVER.z, x
   * within its width) for HOLD_UP.settle steps – done. Done and short instead when the robot lies still for HOLD_UP.still
   * steps with fewer over, lies on its back (TIPPED), or has been driving HOLD_UP.over steps: a try that cannot go on.
   */
  hilled: ({ n = 1 }) => {
    const { min, max } = LAYOUT.hill;
    let done = false, short = false, over = 0, lying = 0, driving = 0, tipped = 0, mark = null;
    return {
      ...quiet(),
      get done() { return done; },
      get short() { return short; },
      get result() { return over; },
      /** A new visit: the try begins again. */
      visit() { if (!done) { over = lying = driving = tipped = 0; mark = null; } },
      /** Count the crates over the top; give the try up when it can't go on. */
      see(look) {
        if (done) return;
        const crates = look.toys.filter(t => t.kind === 'crate' && t.x >= min[0] - OVER.x && t.x <= max[0] + OVER.x && t.z < min[1] - OVER.z).length;
        over = crates >= n ? over + 1 : 0;
        if (!look.going || !mark || Math.hypot(look.fx - mark.x, look.fz - mark.z) > HOLD_UP.moved) { mark = { x: look.fx, z: look.fz }; lying = 0; } else lying++;   // (only a robot that is being driven can lie still: time spent looking at the hall is no try)
        tipped = look.up < TIPPED.up ? tipped + 1 : 0;
        driving += look.going ? 1 : 0;
        if (over >= HOLD_UP.settle) done = true;
        else if ((lying >= HOLD_UP.still && driving > 0) || tipped >= TIPPED.ticks || driving >= HOLD_UP.over) { done = true; short = true; }
      },
    };
  },
});

/**
 * True when a step's check (its `done`) asks him to start again: the toys are set out afresh for a new try there, so a
 * later "start again" goes back to the step after it, not before (src/learn/engine.js again).
 * @param {{ check: string }} spec
 */
export const startsAfresh = spec => spec.check === 'restarted';

/**
 * Make the check a step's `done` describes (see the top). here = what the hall laid out for this visit ({ finish: a
 * paced finish line, or null }), shared with the lesson (src/learn/engine.js course) – read as it is when needed.
 * @param {{ check: string } & Record<string, any>} spec
 * @param {{ finish: any }} [here]
 * @returns {Check}
 */
export function makeCheck(spec, here = { finish: null }) {
  if (!Object.hasOwn(CHECKS, spec.check)) throw new Error(`no check called ${spec.check}`);
  return CHECKS[spec.check](spec, here);
}
