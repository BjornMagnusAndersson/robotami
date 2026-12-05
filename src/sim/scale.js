// @ts-check
/* ---------------------------------------------------------------
   The scale (Vogin) – LEARNING.md chapter 7, §4 props: a low steel
   platform on the hall floor, big enough for a robot, with a round
   dial beside it. Whatever stands on it is weighed: how hard the
   world pulls it down onto the plate. The robot stays the same
   everywhere, but on the Moon the scale reads about a sixth of what
   it reads on Earth, on Mars about three eighths.
   - addScale(w, scale): the platform in a physics world, a fixed body.
     read() is what the plate is holding up this step: the physics
     engine's own push between the plate and everything on it (the
     contact impulses, straight up, over the step), in tenths of what
     a mass of 1 weighs on Earth – the starter robot reads about 67
     on Earth, 25 on Mars, 11 on the Moon. A body that has gone to
     sleep isn't worked out again (the engine forgets its touches), so
     read() gives null while nothing awake touches the plate: what it
     read last still stands. (A robot that drives off is awake as it
     goes: the reading falls to 0 on the way.)
   - scaleSpot(built, scale): where a robot starts on it – its middle
     over the plate's middle, facing −Z as on the pad.
   - createWeigher(): the dial's sums – the reading evened out over
     the last WEIGH.window waking steps, and when it has settled
     (steady: the window's first half averages the same as the whole,
     or everything on it has come to rest). It reads the hall's look after every physics step
     (src/learn/look.js weight); the lesson check (src/learn/checks.js
     weighed) and the dial he sees (src/scenes/scale.js) use this same
     one.
   --------------------------------------------------------------- */
import { STEP, GRAVITY } from './world.js';
import { robotBox } from './robot.js';

// the dial's post: its thickness, its foot's size, how far behind the dial it stands, the dial's middle's height and the
// top of the solid box round it all (a robot bumps into the post and the dial, not through them)
export const POST = { w: 0.4, foot: 1.2, back: 0.25, up: 4.2, top: 6 };

export const WEIGH = {
  per: GRAVITY / 10,                     // the reading counts in steps of this much push (a tenth of a mass of 1 on Earth)
  window: 60,                            // the reading is the average of this many waking steps (1 s: a robot that never quite
                                         // stops humming on its wheels still gives one steady number)
  wobble: 0.04,                          // …and has settled when the window's two halves average within this share of it –
  least: 1.5,                            // …or within this much (a very light load)
  empty: 0.5,                            // less than this on the plate: nothing is weighed
};

/**
 * The scale in physics world `w` (src/sim/world.js), with its dial's post. scale = LAYOUT.scale (src/scenes/hall.js):
 * { at: [x, z] – the plate's middle, size: [w, d], high – its top over the floor, dial: [x, z] – the dial's spot }.
 * Returns { read() – what it holds up this step (see the top; null while nothing on it is awake), remove() }.
 * @param {{ RAPIER: any, world: any }} w
 * @param {{ at: number[], size: number[], high: number, dial: number[] }} scale
 */
export function addScale(w, scale) {
  const { RAPIER, world } = w, { at: [x, z], size: [sw, sd], high, dial: [dx, dz] } = scale;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, 0, z));
  const plate = world.createCollider(RAPIER.ColliderDesc.cuboid(sw / 2, high / 2, sd / 2).setTranslation(0, high / 2, 0).setFriction(0.9), body);
  world.createCollider(RAPIER.ColliderDesc.cuboid(POST.foot / 2, POST.top / 2, POST.foot / 2).setTranslation(dx - x, POST.top / 2, dz - POST.back - z), body);
  let push = 0, awake = false;
  /** Add up one contact's push straight up (its impulses over the step). */
  const add = (m) => {
    const up = Math.abs(m.normal().y);
    for (let k = 0; k < m.numContacts(); k++) push += m.contactImpulse(k) * up;
  };
  /** One body touching the plate: a waking one's push counts (a sleeping one's isn't worked out any more). */
  const touch = other => {
    if (other.parent()?.isSleeping()) return;
    awake = true;
    world.contactPair(plate, other, add);
  };
  return {
    /** What the plate holds up this step, in WEIGH.per steps – null while nothing on it is awake (all asleep, or empty). */
    read() {
      push = 0; awake = false;
      world.contactPairsWith(plate, touch);
      return awake ? push / STEP / WEIGH.per : null;
    },
    /** Take the scale out of the world. */
    remove() { world.removeRigidBody(body); },
  };
}

/**
 * Where a built robot starts on the scale: its middle over the plate's middle, standing on it, facing −Z (as on the
 * pad). Returns { pos: [x, y, z], yaw }.
 * @param {Built} built
 * @param {{ at: number[], high: number }} scale
 */
export function scaleSpot(built, scale) {
  const { lo, hi } = robotBox(built), main = built.bodies[0].frame.elements;
  // facing −Z (yaw π) the robot's own middle, (lo + hi) / 2 from its main body, turns round: x and z swap sign
  const cx = lo[0] === Infinity ? 0 : (lo[0] + hi[0]) / 2 - main[12], cz = lo[0] === Infinity ? 0 : (lo[2] + hi[2]) / 2 - main[14];
  return { pos: [scale.at[0] + cx, scale.high + 0.05, scale.at[1] + cz], yaw: Math.PI };
}

/**
 * The dial's sums (see the top): { see(look) – one physics step; returns 'steady' on the step the reading settles,
 * else '' – reset(), reading (the evened-out reading now, 0 before any), steady (the last WEIGH.window waking
 * readings average the same in both halves, or all on it has come to rest) }. A change of world (look.planet) starts it afresh: the pull is new.
 */
export function createWeigher() {
  const last = [];
  let planet = '', steady = false, reading = 0;
  return {
    /** Start afresh: nothing read. */
    reset() { last.length = 0; steady = false; reading = 0; },
    /** One physics step's look. @param {HallLook} look */
    see(look) {
      if (look.planet !== planet) { planet = look.planet; this.reset(); }
      const was = steady;
      if (look.weight === null) steady = last.length > 0 && reading >= WEIGH.empty;   // all on it has come to rest: what it read stands
      else {
        last.push(look.weight);
        if (last.length > WEIGH.window) last.shift();
        reading = last.reduce((a, b) => a + b, 0) / last.length;
        const half = WEIGH.window / 2, early = last.slice(0, half).reduce((a, b) => a + b, 0) / half;
        steady = last.length === WEIGH.window && reading >= WEIGH.empty && Math.abs(early - reading) * 2 <= Math.max(WEIGH.least, reading * WEIGH.wobble);
      }
      return steady && !was ? 'steady' : '';
    },
    get reading() { return reading; },
    get steady() { return steady; },
  };
}
