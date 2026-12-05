// @ts-check
/* ---------------------------------------------------------------
   The tilt table (Hallaborð) and its tilt meter (Hallamælir) –
   LEARNING.md chapter 3, §4 props. A real lab prop: a steel table
   hinged along one edge on the floor, with a low stop lip along that
   edge (without it every robot would slide off long before it tips,
   as a real one would). While the tilt button is held the far edge
   rises; let go and it stays. The robot on it stands, slides down to
   the lip at about 20°, and at some slope leans over the lip and
   tips off onto the floor – how far it got is the lesson.
   - addTable(w, table): the table in a physics world – a kinematic
     body that turns round its hinge, so the robot on it really rides
     it (the world's pull is never turned: the toys and the hall stay
     as they are). step(dir) tilts it a step further while the button
     is held; reset() lays it flat again.
   - tableSpot(built, table): where a robot starts on it – a little in
     from the lip, so it tips over the lip, facing along the hinge.
   - createTiltMeter(): the meter's sums. It reads the hall's look
     after every physics step (src/learn/look.js: the table's slope and
     how far the robot leans from the table's own up) and counts
     physics steps, never a clock. The lesson check (src/learn/
     checks.js tilted) and the meter he sees (src/scenes/tilt.js,
     src/ui/measure.js) use this same one, so what he sees and what
     the lesson counts agree.
   Slopes are in degrees; a notch (hak) is TILT.notch degrees, so the
   meter counts 0 … 14 – numbers to 20, band 1's. What it tells (`at`)
   is the notch the robot began to tip at – or HELD for a robot that
   stood at the top and never tipped: one past the top notch, so a hold
   counts for more than a tip at the very top (the lessons compare
   tries by it), and he sees it as the top notch with a star ("14 ★",
   notchShown).
   --------------------------------------------------------------- */
import { robotBox } from './robot.js';
import { STEP } from './world.js';
import { stillness } from './measure.js';

export const TILT = {
  notch: 5,                              // degrees in one notch of the meter
  top: 70,                               // the table tilts this far at most (degrees: notch 14) – steeper, and nearly every robot hangs on the lip until it goes
  rate: 12,                              // degrees a second while the tilt button is held (the starter tips in about 6 s)
  ease: 0.12,                            // the table's speed eases towards that (or to a stop) by this much of the way each step, as a ram does –
  brake: 3,                              // …and slows down near the top (at most this × the degrees left, per second): no jolt that throws a robot over
  tip: 10,                               // the robot leans this much more than the table, for `lean` steps in a row: it is tipping over
  lean: 15,                              // (¼ s: a bump against the lip is not a tip)
  rest: 60,                              // after a tip, the robot this many steps still (1 s), and the meter tells –
  fall: 180,                             // …or this many steps after the tip, still or not (it may lie rocking against the lip)
  hold: 120,                             // a robot that stood on the table at the top this many steps (2 s) held
  gap: 0.15,                             // how far in from the lip a robot starts (units)
};

/** The notch a slope is at: the whole notches it has passed (the meter's number). @param {number} degrees */
export const notchOf = degrees => Math.floor(degrees / TILT.notch + 1e-6);

/** The notch at the top of the table. */
export const TOP = notchOf(TILT.top);

/** What the meter tells for a robot that held at the top (see the top of this file): one past the top notch. */
export const HELD = TOP + 1;

/**
 * A meter's answer as he sees it: the notch (the top one for a robot that held) and whether it held (the star).
 * @param {number} at
 */
export const notchShown = at => ({ notch: Math.min(at, TOP), held: at === HELD });

/**
 * The table in physics world `w` (src/sim/world.js), flat. table = LAYOUT.table (src/scenes/hall.js): { hinge: [x, z] –
 * the middle of the low edge, on the floor; width – from the hinge to the far edge (along −X); depth – along the hinge
 * (Z); thick – the plate; lip: [w, h] – the stop lip along the hinge, on the plate }. The far edge rises as it tilts,
 * so its top leans down towards +X. Returns { angle (degrees now), normal (its top's up, { x, y, z }), step(dir) –
 * one physics step with the tilt button held (dir 1) or not (0): the table's speed eases up or down (TILT.ease, brake);
 * returns true while it moves, reset() – flat and still at once, remove() – out of the world }.
 * @param {{ RAPIER: any, world: any }} w
 * @param {{ hinge: number[], width: number, depth: number, thick: number, lip: number[] }} table
 */
export function addTable(w, table) {
  const { RAPIER, world } = w, { hinge: [hx, hz], width, depth, thick, lip: [lw, lh] } = table;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(hx, 0, hz));
  world.createCollider(RAPIER.ColliderDesc.cuboid(width / 2, thick / 2, depth / 2).setTranslation(-width / 2, thick / 2, 0).setFriction(0.9), body);
  world.createCollider(RAPIER.ColliderDesc.cuboid(lw / 2, lh / 2, depth / 2).setTranslation(-lw / 2, thick + lh / 2, 0).setFriction(0.9), body);
  const normal = { x: 0, y: 1, z: 0 }, turn = { x: 0, y: 0, z: 0, w: 1 };
  let angle = 0, speed = 0;               // degrees now; degrees a second it turns at now

  /** Turn the table to `degrees` (the far edge up): from the next step on – or at once (`now`: flat again). */
  function set(degrees, now = false) {
    angle = degrees;
    const a = (degrees * Math.PI) / 180;
    normal.x = Math.sin(a); normal.y = Math.cos(a);
    turn.z = -Math.sin(a / 2); turn.w = Math.cos(a / 2);         // round the hinge (Z), the far edge (−X) going up
    if (now) body.setRotation(turn, true);
    body.setNextKinematicRotation(turn);
  }

  return {
    get angle() { return angle; },
    normal,
    /** One physics step with the tilt button held (dir 1) or not (0); returns true while it moves. @param {number} dir */
    step(dir) {
      const want = dir > 0 ? Math.min(TILT.rate, (TILT.top - angle) * TILT.brake) : 0;
      speed += (want - speed) * TILT.ease;
      if (speed < 0.05 && want < 0.05) {
        speed = 0;
        if (!(dir > 0 && angle < TILT.top)) return false;
        set(TILT.top);                   // a hair short of the top (the brake's last crawl): it settles on its stop
        return true;
      }
      set(Math.min(TILT.top, angle + speed * STEP));
      return true;
    },
    /** Flat and still again, at once ("start again"). */
    reset() { speed = 0; set(0, true); },
    /** Take the table out of the world. */
    remove() { world.removeRigidBody(body); },
  };
}

/**
 * Where a built robot starts on the table (LAYOUT.table): standing on its top, its side TILT.gap from the lip, facing
 * along the hinge (−Z, as on the pad) – so it tips sideways, over the lip. Returns { pos: [x, y, z], yaw }.
 * @param {Built} built
 * @param {{ hinge: number[], thick: number, lip: number[] }} table
 */
export function tableSpot(built, table) {
  const { lo } = robotBox(built), main = built.bodies[0].frame.elements;
  // facing −Z (yaw π) its own −X side is the world's +X: the side towards the lip
  const toLip = lo[0] === Infinity ? 1 : Math.max(main[12] - lo[0], 0);
  return { pos: [table.hinge[0] - table.lip[0] - TILT.gap - toLip, table.thick + 0.05, table.hinge[1]], yaw: Math.PI };
}

/**
 * The tilt meter (see the top): { see(look) – one physics step; returns 'tip' on the step the robot has begun to tip
 * over (it leaned TILT.tip past the table for TILT.lean steps), 'done' on the step the meter has its answer – it
 * tipped and now lies still (or has had time to), or it stood on the table at the top a while – else ''; reset(); notch – the notch
 * the table is at now; at – the notch it began to tip at, or HELD when it held (null before); tipped; held – it stood at
 * the top and never tipped; done }.
 */
export function createTiltMeter() {
  const still = stillness();
  const m = { notch: 0, at: /** @type {number | null} */ (null), from: 0, leaning: 0, atTop: 0, fell: 0, tipped: false, done: false };
  return {
    /** Start again: the table flat, nothing seen. */
    reset() { still.reset(); Object.assign(m, { notch: 0, at: null, from: 0, leaning: 0, atTop: 0, fell: 0, tipped: false, done: false }); },
    /** One physics step's look. @param {HallLook} look */
    see(look) {
      const steps = still.see(look);
      m.notch = notchOf(look.table);
      if (m.done) return '';
      if (m.at === null) {
        if (look.lean <= TILT.tip) m.leaning = 0; else if (!m.leaning++) m.from = m.notch;   // (the notch this lean began at)
        if (m.leaning >= TILT.lean) { m.at = m.from; m.tipped = true; still.reset(); return 'tip'; }   // (still from now on: lying)
        m.atTop = look.table >= TILT.top && !m.leaning ? m.atTop + 1 : 0;
        if (m.atTop < TILT.hold) return '';
        m.at = HELD;                                                 // it held all the way to the top
      } else if (steps < TILT.rest && ++m.fell < TILT.fall) return '';
      m.done = true;
      return 'done';
    },
    get notch() { return m.notch; },
    get at() { return m.at; },
    get tipped() { return m.tipped; },
    get held() { return m.at === HELD; },
    get done() { return m.done; },
  };
}
