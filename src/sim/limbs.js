// @ts-check
/* ---------------------------------------------------------------
   A robot's arms and claws: where their joints are told to be.
   A servo jumps to the angle it is given, so to move smoothly the
   target angle walks there a little every physics step (reach).
   The drive buttons (src/scenes/testdrive.js) and the program blocks
   (src/logic/run.js) both move the arm and claw through here, so they
   move the same way and never disagree about where the arm is.
   The arm buttons move one servo-type joint (servo, turntable,
   flipper) – the one he picked when the robot has more than one – and
   the claw buttons every finger (claw, gripper). Each joint walks at
   its own speed (its link's `speed`: a flipper snaps, a turntable
   turns slowly). Spinners need no button: they spin while they have
   power (src/sim/robot.js).

   Up and down (D-062): every servo goes through its whole own limits,
   decided from the pose it was built in. "Up" is the angle where the
   load it turns (the middle of the mass of the arm and all on it) is
   highest, "down" where it is lowest (a tie – an arm built pointing
   straight up goes down forward or back – is broken towards the
   robot's front). A joint whose turning lifts nothing (a turntable, a
   wrist built upright) goes from one limit (up) to the other (down). Places along the way are measured
   from up: 0 = up, `span` = all the way down. A claw the same way:
   0 = closed, `span` = as open as it goes.
   The floor: every servo also knows the place where what it turns
   first comes down to the floor the robot stands on (floorPlace) – a
   program's "arm to the floor" goes there, so the starter's claw
   reaches a crate on the floor whatever arm and tool it has – and so
   does the arm-down button (armButton, D-104): held, the arm stops with
   the tool just over the floor instead of pressing into it.
   Every servo-type joint has a number (1, 2, 3 … by part number): the
   picker in the hall shows it, and the same number will name the
   servo in the program blocks later.
   --------------------------------------------------------------- */
import { Matrix4, Vector3 } from 'three/webgpu';
import { lowPoint } from './robot.js';

/** The arm: its speed (radians per second, for a joint of speed 1) and the program blocks' places, in radians from up. */
export const ARM = { rate: 1.6, middle: 0.75, down: 1.5 };
/** Claw fingers: closed and open (radians, inside each finger's own limits) and the speed. */
export const CLAW = { min: -0.1, max: 0.6, rate: 2.2 };
/**
 * A servo straining (B-042): told to lift, it can't – it falls more than `gap` radians behind the place it was told
 * (its load is too heavy for it; an arm that lifts a crate lags ≈ 0.13), or the robot leans more than about 35° (`up`,
 * how upright it stands, under 0.82: the load tips the robot over instead of going up; a short arm with a crate leans
 * ≈ 26°) – for `ticks` physics steps (¾ s).
 */
export const STRAIN = { gap: 0.3, up: 0.82, ticks: 45 };
const FLAT = 0.05;                       // units: a load that can rise less than this is lifted by nothing
const TIE = 1e-6;                        // heights closer than this (per unit of lever) count as the same
const FLOOR = { step: 0.01, gap: 0.1 };  // floorPlace: radians per look, and units above the floor it stops
// an arm with something hanging on a free hinge (a fork), told down, goes on no further than this (radians) past where it
// really is: set down on something, it rests its load there instead of pressing on and heaving its robot up, so the
// robot can back away from a crate it set down
const REST = 0.04;

/**
 * Where an arm button held in the hall sends the servo he picked (dir 1 = up, -1 = down): up, or down to its floor place
 * – the program block's "arm to the floor", so the tool stops just over the floor (easier grabbing, D-104). A servo whose
 * turning reaches no floor goes all the way.
 * @param {number} dir
 * @returns {number | 'floor'}
 */
export const armButton = dir => (dir > 0 ? 0 : 'floor');

/**
 * Where up and down are for servo-type body `b` of a built robot: { up, down } angles in radians inside its limits,
 * lifts = false when its turning lifts nothing, and load = how hard the load is to hold (its mass times how far out
 * from the axis it sits). See the top of this file.
 * @param {Built} built
 * @param {Built['bodies'][number]} b
 */
export function upAndDown(built, b) {
  const [lo, hi] = b.joint.link.limits ?? [-Math.PI, Math.PI];
  const axis = b.joint.axis.clone().normalize(), pivot = new Vector3().setFromMatrixPosition(b.frame);
  // the load: the middle of the mass of what it turns (it and everything hanging on it), straight out from the axis – with
  // what hangs on a free hinge (a fork) as it was built, not as it hangs: the arm's places are the same for a fork as for
  // a rigid load, so a program's "half way" and the lessons' crate heights keep their places
  const out = new Vector3(), at = new Vector3();
  let mass = 0;
  for (const body of hanging(built, b.key)) {
    const asBuilt = body.rest.clone().invert();
    for (const c of body.colliders) {
      at.setFromMatrixPosition(c.matrix).applyMatrix4(body.frame).applyMatrix4(asBuilt).sub(pivot);
      out.addScaledVector(at.addScaledVector(axis, -at.dot(axis)), c.mass);
      mass += c.mass;
    }
  }
  const load = out.length(), lever = load / (mass || 1);           // the load's mass × reach; how far out from the axis it sits
  out.normalize();
  const side = new Vector3().crossVectors(axis, out);                  // where `out` goes after a quarter turn
  /** How high the load is after turning by angle t (per unit of lever). */
  const rise = t => out.y * Math.cos(t) + side.y * Math.sin(t);
  /** How far forward (+Z) it is after turning by t. */
  const ahead = t => out.z * Math.cos(t) + side.z * Math.sin(t);
  if (lever * Math.hypot(out.y, side.y) < FLAT) return { up: hi, down: lo, lifts: false, load };
  // the highest and lowest places are at a limit or where the load is straight above or below the axis
  const peak = Math.atan2(side.y, out.y);
  const turns = [lo, hi, ...[-2, -1, 0, 1, 2].map(k => peak + k * Math.PI)].filter(t => t >= lo && t <= hi);
  /** The turn where the load is highest (way = 1) or lowest (way = −1); of two as high, the one further forward. */
  const best = way => turns.reduce((a, t) => {
    const d = way * (rise(t) - rise(a));
    return d > TIE || (d > -TIE && ahead(t) > ahead(a)) ? t : a;
  });
  return { up: best(1), down: best(-1), lifts: true, load };
}

/**
 * One physics step of watching a servo strain (see STRAIN): count = the steps it has strained so far; lifting = it is
 * being told to lift (an arm-up button held just now); behind = how far it is behind its place (limbs.behind); up = how
 * upright the robot stands (1 = upright, 0 = on its side). Returns the new count: it strains once that reaches
 * STRAIN.ticks, and the count starts again from 0 whenever it isn't lifting or nothing holds it back.
 * @param {number} count
 * @param {{ lifting: boolean, behind: number, up: number }} now
 */
export function strain(count, { lifting, behind, up }) {
  return lifting && (behind > STRAIN.gap || up < STRAIN.up) ? count + 1 : 0;
}

/**
 * True when a straining servo is itself too weak for its load: it is far behind its place while the robot still stands
 * upright (see STRAIN) – a stronger servo would lift it. A robot that leans over instead needs its weight nearer or
 * lower; no servo helps that.
 * @param {{ behind: number, up: number }} now
 */
export function tooWeak({ behind, up }) {
  return behind > STRAIN.gap && up >= STRAIN.up;
}

/**
 * The floor place of servo-type body `b` of a built robot whose way goes from angle `from` to angle `to` (up to down):
 * how far along that way the lowest point of what it turns first comes down to the floor the rest of the robot stands
 * on (the lowest point of the rest of it, as built) – all the way down if it never gets there. Looked for in small
 * steps (`FLOOR.step` radians), stopping `gap` above the floor – FLOOR.gap: the tool doesn't drag (a pen: 0, its nib
 * touches). What hangs on a free hinge on the way (a fork, joint 'hang') is looked at hanging straight down from it, as
 * far as its hinge lets it.
 * @param {Built} built
 * @param {Built['bodies'][number]} b
 * @param {number} from
 * @param {number} to
 * @param {number} [gap]
 */
export function floorPlace(built, b, from, to, gap = FLOOR.gap) {
  const dir = to < from ? -1 : 1, span = Math.abs(to - from);
  const turning = hanging(built, b.key), keys = new Set(turning.map(t => t.key)), m = new Matrix4();
  let floor = Infinity;
  for (const body of built.bodies) {
    if (keys.has(body.key)) continue;
    for (const c of body.colliders) floor = Math.min(floor, lowPoint(c, m.multiplyMatrices(body.frame, c.matrix)));
  }
  const pivot = new Vector3().setFromMatrixPosition(b.frame), axis = b.joint.axis.clone().normalize();
  const turn = new Matrix4(), round = new Matrix4(), back = new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z);
  const hangs = turning.filter(b => b.joint?.link.joint === 'hang').map(b => ({ b, under: new Set(hanging(built, b.key).map(h => h.key)) }));
  const swing = new Matrix4(), at = new Vector3(), com = new Vector3(), hinge = new Vector3(), way = new Vector3();
  /** The height of the lowest point of what it turns, at place p. */
  const lowest = p => {
    turn.makeTranslation(pivot.x, pivot.y, pivot.z).multiply(round.makeRotationAxis(axis, from + dir * p)).multiply(back);
    let low = Infinity;
    for (const body of turning) {
      const hang = hangs.find(h => h.under.has(body.key));
      const place = hang ? swing.multiplyMatrices(hangDown(hang), turn) : turn;
      for (const c of body.colliders) low = Math.min(low, lowPoint(c, m.multiplyMatrices(place, body.frame).multiply(c.matrix)));
    }
    return low;
  };
  /**
   * The turn about a free hinge's axis (as `turn` now places it) that brings the middle of the mass of what hangs on it
   * straight below the hinge – kept inside the hinge's limits (its angle as built is 0).
   * @param {{ b: Built['bodies'][number], under: Set<string> }} hang
   */
  function hangDown({ b, under }) {
    hinge.setFromMatrixPosition(b.frame).applyMatrix4(turn);
    way.copy(b.joint.axis).transformDirection(turn);
    let mass = 0;
    com.set(0, 0, 0);
    for (const body of turning) {
      if (!under.has(body.key)) continue;
      for (const c of body.colliders) { com.addScaledVector(at.setFromMatrixPosition(m.multiplyMatrices(turn, body.frame).multiply(c.matrix)), c.mass); mass += c.mass; }
    }
    const out = com.divideScalar(mass).sub(hinge), down = at.set(0, -1, 0);
    out.addScaledVector(way, -out.dot(way));
    down.addScaledVector(way, -down.dot(way));
    const [lo, hi] = b.joint.link.limits ?? [-Math.PI, Math.PI];
    const angle = Math.min(hi, Math.max(lo, Math.atan2(way.dot(out.clone().cross(down)), out.dot(down))));
    return swing.makeTranslation(hinge.x, hinge.y, hinge.z).multiply(new Matrix4().makeRotationAxis(way, angle)).multiply(new Matrix4().makeTranslation(-hinge.x, -hinge.y, -hinge.z));
  }
  for (let p = 0; p < span; p += FLOOR.step) if (lowest(p) <= floor + gap) return p;
  return span;
}

/** Body `key` of a built robot and every body hanging from it (what turns when it turns). @param {Built} built @param {string} key */
export function hanging(built, key) {
  const out = built.bodies.filter(b => b.key === key);
  for (let i = 0; i < out.length; i++) out.push(...built.bodies.filter(b => b.parent === out[i].key));
  return out;
}

/**
 * The arms and claws of a robot in physics. bot = the robot (src/sim/robot.js), built = what buildRobot made,
 * dt = seconds per physics step. Returns { joints, reach(limb, place, only), behind(key), reset() }: joints.wheel, joints.arm and
 * joints.claw list the moving pieces as { key, n, … } (n = the part they belong to, for the power rule); joints.arm
 * is in number order (servo 1 first).
 * @param {any} bot
 * @param {Built} built
 * @param {number} dt
 */
export function createLimbs(bot, built, dt) {
  /**
   * The moving pieces of one kind of joint ('motor', 'servo', 'finger'), by part number: key, part n, the angle at
   * place 0 (from), which way the angle grows along the way (dir), how far the way goes (span), whether its turning
   * lifts anything, the place it is at when built (home) and is told to hold now (at), the place where it reaches the
   * floor (all the way along for what doesn't), how far one step moves it (its link's speed times the limb's rate), and
   * whether it rests what it lowers (a fork hangs on it: see REST).
   */
  const pieces = (kind, way, rate) => built.bodies
    .filter(b => b.joint?.link.joint === kind)
    .sort((a, b) => a.joint.n - b.joint.n || (a.key < b.key ? -1 : 1))
    .map(b => {
      const { from, to, lifts, floor = Infinity, rests = false } = way(b), dir = to < from ? -1 : 1, span = Math.abs(to - from);
      const home = Math.min(span, Math.max(0, -from * dir));            // the place of the angle it was built at (0)
      return { key: b.key, n: b.joint.n, from, dir, span, lifts, home, at: home, floor, rests, step: rate * (b.joint.link.speed ?? 1) * dt };
    });
  /** A servo's way: from up to down, and where on it the floor is. */
  const armWay = b => {
    const { up, down, lifts } = upAndDown(built, b);
    return { from: up, to: down, lifts, floor: lifts ? floorPlace(built, b, up, down) : Infinity, rests: hanging(built, b.key).some(h => h.joint?.link.joint === 'hang') };
  };
  /** A finger's way: from closed to open, inside its own limits. */
  const clawWay = b => {
    const [lo, hi] = b.joint.link.limits ?? [-Infinity, Infinity];
    return { from: Math.max(CLAW.min, lo), to: Math.min(CLAW.max, hi), lifts: true };
  };
  const joints = {
    wheel: built.bodies.filter(b => b.joint?.link.joint === 'motor').map(b => ({ key: b.key, n: b.joint.n })),
    arm: pieces('servo', armWay, ARM.rate),
    claw: pieces('finger', clawWay, CLAW.rate),
  };

  return {
    joints,

    /**
     * Move the joints of a limb ('arm' or 'claw') one step towards a place along their way (0 = up or closed;
     * Infinity = all the way down or open; 'floor' = each servo's own floor place; kept inside each joint's way).
     * only = the key of the one joint to move (the servo he picked); without it every joint moves – then a servo whose
     * turning lifts nothing goes back to how it was built (a program's arm blocks lift and lower). Returns true when
     * they are all there (nothing moved).
     * @param {'arm' | 'claw'} limb
     * @param {number | 'floor'} place
     * @param {string | null} [only]
     */
    reach(limb, place, only = null) {
      let there = true;
      for (const j of joints[limb]) {
        if (only !== null && j.key !== only) continue;
        const want = only === null && !j.lifts ? j.home : Math.min(j.span, Math.max(0, place === 'floor' ? j.floor : place));
        let gap = want - j.at;
        if (j.rests && gap > 0) gap = Math.min(gap, Math.max(0, (bot.angle(j.key) - j.from) * j.dir + REST - j.at));   // down: not far past where it is
        if (gap === 0) continue;
        there = false;
        const step = j.step * bot.gain(j.n);                             // on less power it walks slower
        j.at += Math.abs(gap) <= step ? gap : Math.sign(gap) * step;
        bot.aim(j.key, j.from + j.dir * j.at);
      }
      return there;
    },

    /**
     * How far joint `key` of a limb is behind the place it was told, along its way (radians): more than 0 when it is
     * further down (an arm) or open (a claw) than told – a load pulls it down – and less than 0 when it is stopped
     * short on its way down. 0 for no such joint.
     * @param {string} key
     */
    behind(key) {
      const j = joints.arm.find(x => x.key === key) ?? joints.claw.find(x => x.key === key);
      return j ? (bot.angle(key) - j.from) * j.dir - j.at : 0;
    },

    /** The robot was put back as built: every arm and claw where it was built. */
    reset() { for (const j of [...joints.arm, ...joints.claw]) j.at = j.home; },
  };
}
