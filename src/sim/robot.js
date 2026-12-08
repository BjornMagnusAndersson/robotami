// @ts-check
/* ---------------------------------------------------------------
   A built robot (src/parts/build.js) in the physics world: one Rapier
   body per rigid group, joints with motors for the moving pieces.
     'motor'  wheels: spin at a speed (driving: left side and right side),
              held softly like a throttle, or firmly for exact moves.
              Like a geared toy motor, a wheel speeds up and slows down
              smoothly (a full-throttle start doesn't tip the robot up)
              and, stopped, holds its wheel where it is (a parked robot
              doesn't roll down a slope). Its gearbox works before every
              physics step (the world's beforeStep). Every wheel has the
              same motor, like a small electric motor: it turns the wheel
              at most so fast, and pushes hardest when it can't turn at
              all (pushing a wall), less the faster it turns. The wheel's
              size does the rest, as in real life: the tyre runs at
              turning speed × radius and pushes the floor with torque ÷
              radius, so a big wheel goes faster but pushes weaker – and
              speeds up more slowly. (A link's speed and strength gear a
              motor: × its turning speed, × its torque – and so does the
              gear he picks for a wheel, Hratt or Sterkt: src/parts/gear.js.)
     'free'   a wheel with no motor (a cart's or trailer's wheel): it
              turns freely on its axle, slowed only a little by its
              bearing, so it rolls when the robot is pushed or rolls
              downhill – and never brakes
     'servo'  turns to an angle and holds it (springy, like a real servo)
     'finger' a claw finger: a servo with limits
     'spin'   a spinner: spins by itself while its part has power, and
              coasts to a stop when the power goes
     'bend'   a springy joint nothing drives (a tentacle's segments): a
              real spring – the further it is bent from how it was
              built, the harder it pushes back – so a tentacle sags
              under its own weight and more under a load, and wobbles
              when the servo it hangs on swings it
     'hang'   a free hinge nothing drives (a crane fork's): what hangs
              on it starts straight below the hinge (src/parts/robot.js
              plumbTurn) and its own weight keeps it there, whichever way
              the arm above it points – so a fork's tines stay level while
              the arm lifts – and a damper calms its swinging
     'fling'  a throwing arm (the Kastari): held like a servo until
              fling() lets its spring go – the arm swings round with a
              steady push (src/sim/throw.js lets the ball go and winds
              it back)
     'pen'    a pen arm's lift (the Pennaarmur): a gentle servo that
              lowers the pen onto the floor and lifts it (src/sim/pen.js)
   Servos, fingers and spinners can be geared too (their link's
   strength: a flipper pushes harder than a servo; a bend's spring is
   that much stiffer; a hang's damper that much harder).
   The robot's own pieces never bump into each other (collision
   groups), so a weird build can't shake itself apart; they do hit the
   floor, walls and other robots.
   Drawing: after every physics step the body poses are remembered,
   and sync(alpha) draws in between the last two steps, so motion looks
   smooth at any screen rate (src/core/loop.js gives alpha).
   Power: power(gains) says how well each part works on the power it
   gets (src/sim/power.js: 0 = no power, 1 = fully, in between = weak
   or sagging, more = turbo); a wheel without power holds still and a
   servo without power stays where it is; on less power they are
   slower, but a servo holds as hard as ever (its force never drops:
   one rule fewer, D-104). work(n) tells the power model how hard part n works now;
   a part that works without a motor of its own says so with busy()
   (a booster while it blows; a bubble blower blows all the time).
   On a slope: reset() may tip the robot nose down by a pitch (a robot set on the
   ramp hill's slope lies along it, not flat), hold(true) freezes every piece where it
   is (set on a mark, until it is let go) and slow(keep) slows every piece
   (the hill's sand: a rolling cart comes to a stop on it).
   Flying: lift(speed) throws the whole robot upwards (the test hall's
   geysir), and clearance() tells how high it is over whatever is
   under it (to notice a big jump); tumble(axis, rate, about) turns
   it a little faster as one piece (a fight's helps).
   Carrying: carry(pos, quat, dt) lifts the whole robot gently, as one piece, towards a pose (the theatre's guard
   brings a stuck robot back to its mark with it); hoist(turn, by) sets it down turned and moved, standing still (the
   fight's crane and referee).
   Leaning: tilt() tells how upright it stands on the ground under it
   (the test hall warns when it leans far over).
   Coasting: coast(true) makes the wheel motors let go, like a clutch,
   so the wheels roll freely while an air jet pushes the robot
   (src/sim/boost.js) – motors holding their speed would brake the
   push away.
   --------------------------------------------------------------- */
import { Euler, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { createPoses } from './poses.js';
import { isBend } from '../parts/registry.js';
import { sideOf } from '../parts/drive.js';
import { GEARS } from '../parts/gear.js';

// A wheel motor: its top turning speed (radians per second: a ready car's wheel, radius 1, rolls at 14 units/s = 1.4 m/s,
// a fast toy) and the most it pushes, stalled (its torque). Driven by the buttons it works like a plain electric motor:
// full torque standing still, less and less towards its top speed (a soft throttle); programs hold the speed more firmly
// (MOTOR_FIRM × as hard for each bit too slow, still never past the torque), so a slow wheel under a heavy robot still turns
const TOP_SPIN = 14;
const MOTOR_TORQUE = 270;
const MOTOR_FIRM = 12.5;
// A stopped wheel: its gearbox holds it (geared motors are hard to turn by hand), so a robot parked on a slope doesn't
// creep (a firm grip still let it roll down at ≈ 0.25 units/s, B-009) – up to MOTOR_HOLD, far more than the motor pushes.
// A brake only slows (no spring back to an angle), so a robot rocking while its arm swings settles where it was
const MOTOR_BRAKE = 25000;
const MOTOR_HOLD = 4000;
// How fast a wheel's speed may change, at the tyre (units per second, each second), for a wheel of radius 1: top speed
// in about half a second. The gearbox's soft start lets the motor use only part of its torque, and the push at the tyre
// is torque ÷ radius: a bigger wheel speeds up more slowly. Faster (≈ 35+) and a full-throttle start or stop tips the
// starter robot onto its back wheels (B-010)
const SPIN_UP = 25;
// A free wheel's bearing: a little drag (the most torque it takes to turn it), taking hold at once – so a cart of four
// rolls on a long way after a push and comes slowly to a stop (≈ 2 units/s less each second), and rolls down a slope
const FREE = { drag: 1.5, grip: 50 };
// How a servo and a claw finger hold their angle: stiff and damp (a spring, scaled by what they carry), and the most
// they can push (B-002): a servo lifts a mass of about 5 held 2 units out (the starter's arm needs about 150 of its
// 1000), so an order to jump can't whip a long arm round, and nothing pushes into the floor or a wall with endless
// force. A finger carries only itself: it can be much stiffer (it hangs where it is told, not 3° lower) and pushes softly.
// A stronger servo (a link's strength k) pushes k times as hard and follows k times as quickly: its spring is k² as
// stiff and k as damped (still just damped enough not to overshoot) – so a load on it (a robot on a flipper's plate)
// holds it back less, and the flipper snaps up under a robot instead of sinking under it.
// A pen arm's lift (the Pennaarmur) holds like a servo but pushes only a little more than its pen weighs: lowered onto
// the floor it rests its nib there and never heaves the robot up
const HOLD = { servo: { stiff: 10000, damp: 200, force: 1000 }, finger: { stiff: 200000, damp: 300, force: 100 }, pen: { stiff: 10000, damp: 200, force: 40 } };
// A spinner (for a link of speed and strength 1): its top speed in radians per second (a bar 1 unit long flies round at
// 15 units/s at its tip), how hard its motor pushes (it is up to speed in about a tenth of a second, and the robot
// hardly twists the other way) and how gently it coasts to a stop without power (in about a second and a half)
const SPIN = { speed: 15, grip: 1000, force: 60, coast: 2 };
// A bend (for a link of strength 1): a spring's stiffness (torque for each radian it is bent), its damping and the most it
// pushes. A torque whatever hangs on it, as a real spring: a bare tentacle held out sideways bends ≈ 0.2 rad all along,
// with a claw on its tip ≈ 0.5. More damping makes Rapier's spring softer as well as calmer. A chain of light segments
// with a heavy tool on its end is hard for the solver: with the world's 4 rounds its springs gave way far past their
// limits, so the bodies on bends get `rounds` more
const BEND = { stiff: 1000, damp: 12, force: 800, rounds: 4 };
// A hang (for a link of strength 1): its damper – the torque against each radian per second it swings, and the most it
// pushes. Soft, so what hangs on it swings back below the hinge quickly when the arm above moves, and calms down in a
// few swings
const HANG = { damp: 30, force: 400 };
// A throwing arm (a 'fling' joint): held at rest like a servo (hold); let go, its spring swings it round at most `spin`
// radians per second, pushing as hard as fling() is told
const FLING = { hold: { stiff: 10000, damp: 200, force: 1000 }, spin: 60 };
// A heavy body on light wheels: the solver passes the body's weight through each wheel's axle and the tyre's grip one
// round at a time, so with the world's 4 rounds a robot that weighs a lot for each wheel (its weight ÷ its motor wheels ÷
// its lightest wheel) never quite settles: its brake holds, yet it creeps on at ≈ 0.1 units/s for ever (B-066; the
// starter with four Lóð is 15). A robot past `load` gets `rounds` more for each 1 over it, at most `most` (the ready
// robots are 4–7, and are solved just as before); the lighter ones that chatter are put to sleep (PARKED)
const HEAVY = { load: 11, rounds: 3, most: 24 };
// A robot standing on braked wheels is put to sleep, the world's own way of lying still, when no piece of it has moved more
// than `move` units or turned more than `turn` radians between two looks (every `every` steps) for `after` steps (3
// seconds: a robot that is just standing about). A body that weighs a few times a wheel – a Lóð on the head, a Kastari, a second arm
// – never settles to sleep by itself in the world's 4 rounds: its contacts keep chattering (shaking on the spot) and push
// it on at 0.1–0.2 units/s, awake for ever (B-066, B-009), while a robot that something is really carrying (the tilt
// table) or an arm still settling moves about ten times more. Asleep it stays exactly where it is until something wakes it,
// and nothing else about it changes (more solver rounds would have changed how its arms swing and how it tips). An order
// to an arm joint starts the wait again. Only a robot that stands fairly level (its up at least `level` straight up: the
// cosine of 37°) or lies down (its up at most `lying` straight up: on its side or back, past 72°) is put to sleep: one
// leaning against the tilt table's lip or tipping over is left to the physics. A robot lying on its back or side is the
// same chatter: its claw fingers are the lightest pieces it has and carry its whole weight between the floor and their
// stops, so they rattle at 2–3 radians per second for ever (B-090)
const PARKED = { after: 180, every: 6, move: 0.08, turn: 0.03, level: 0.8, lying: 0.3 };
// A claw finger (0.1) can have a robot of 5 or more lie on it, tipped over onto its side or back: that weight passes through
// the finger between the floor and its stops, and with the world's 4 rounds the light finger never settles – it rattles at
// 5–15 radians per second and shakes the whole robot like a fish on a deck (B-090 again, owner 8 Dec). While the robot lies
// (its up at most `down`, until it is above `up` again) and no order has moved it for `idle` steps, its fingers get `rounds` more,
// which settle them. Only then: standing, or pushing itself up with its arm, the fingers grip and swing as tuned (more rounds
// make every contact stiffer and change what the tests and the hall measure)
const FINGER = { rounds: 12, down: PARKED.lying, up: 0.5, idle: 60 };
const LOOK_DOWN = 50;                   // clearance() looks this far down (units); further counts as nothing under it
const TOUCH = 0.2;                      // tilt(): a piece whose lowest point is this near the ground under it touches it
const UP = new Vector3(0, 1, 0), RIGHT = new Vector3(1, 0, 0), ONE = new Vector3(1, 1, 1);

/** A Rapier collider description for one of our collider shapes (see SHAPES in src/parts/registry.js). */
function colliderDesc(RAPIER, c) {
  const desc = c.type === 'box' ? RAPIER.ColliderDesc.cuboid(c.size[0] / 2, c.size[1] / 2, c.size[2] / 2)
    : c.type === 'ball' ? RAPIER.ColliderDesc.ball(c.r)
      : c.type === 'cylinder' ? RAPIER.ColliderDesc.cylinder(c.h / 2, c.r)
        : RAPIER.ColliderDesc.capsule(c.h / 2, c.r);
  const t = new Vector3(), q = new Quaternion();
  c.matrix.decompose(t, q, new Vector3());
  // friction: the slipperier of the two surfaces wins, so a slippery caster stays slippery on any floor – except a
  // rubber grip pad, which grips whatever it touches
  const rule = c.pad ? RAPIER.CoefficientCombineRule.Max : RAPIER.CoefficientCombineRule.Min;
  return desc.setTranslation(t.x, t.y, t.z).setRotation(q).setMass(c.mass).setFriction(c.friction ?? 0.8).setFrictionCombineRule(rule);
}

/** How far a collider shape placed by matrix m reaches from its middle along the world's axis k (0 = x, 1 = y, 2 = z). */
export function reachAlong(c, m, k) {
  const e = m.elements, along = Math.abs(e[4 + k]);         // how much the shape's own +Y points along that axis
  return c.type === 'box' ? (Math.abs(e[k]) * c.size[0] + along * c.size[1] + Math.abs(e[8 + k]) * c.size[2]) / 2
    : c.type === 'ball' ? c.r
      : along * c.h / 2 + c.r * (c.type === 'capsule' ? 1 : Math.sqrt(Math.max(0, 1 - along * along)));
}

/** The height of the lowest point of a collider shape placed by matrix m. */
export function lowPoint(c, m) {
  return m.elements[13] - reachAlong(c, m, 1);
}

/**
 * How many extra solver rounds a built robot's bodies get (see HEAVY): 0 for one with no motor wheel, else HEAVY.rounds
 * for each 1 its load (its whole weight ÷ its motor wheels ÷ its lightest motor wheel) is over HEAVY.load, at most HEAVY.most.
 * @param {Built} built
 */
export function heavyRounds(built) {
  /** What a body weighs: its colliders' masses added up. */
  const weight = b => b.colliders.reduce((sum, c) => sum + c.mass, 0);
  const wheels = built.bodies.filter(b => b.joint?.link.joint === 'motor').map(weight);
  if (!wheels.length) return 0;
  const load = built.bodies.reduce((sum, b) => sum + weight(b), 0) / wheels.length / Math.min(...wheels);
  return Math.min(HEAVY.most, Math.max(0, Math.ceil((load - HEAVY.load) * HEAVY.rounds)));
}

/**
 * How far a built robot reaches below its own origin (0 for a robot that stands on its origin, like every ready
 * chassis). A weird build can: an arm pointing down past the wheels, or a root that isn't a chassis.
 */
export function reachBelow(built) {
  let lowest = 0;
  const m = new Matrix4();
  for (const b of built.bodies) for (const c of b.colliders) lowest = Math.min(lowest, lowPoint(c, m.multiplyMatrices(b.frame, c.matrix)));
  return lowest < -1e-6 ? -lowest : 0;                       // rounding dust is not a reach (and keeps old replays the same)
}

/**
 * The box round a built robot's colliders as it was built (its own frame: +Z ahead, +Y up): { lo, hi } – the lowest
 * and highest x, y and z any piece reaches ([Infinity …] for a robot with no colliders).
 * @param {Built} built
 */
export function robotBox(built) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], m = new Matrix4();
  for (const b of built.bodies) {
    for (const c of b.colliders) {
      m.multiplyMatrices(b.frame, c.matrix);
      for (let k = 0; k < 3; k++) {
        const r = reachAlong(c, m, k), mid = m.elements[12 + k];
        lo[k] = Math.min(lo[k], mid - r); hi[k] = Math.max(hi[k], mid + r);
      }
    }
  }
  return { lo, hi };
}

const CLEAR = 0.05;                     // clearSpot: how far a robot may touch a fixed shape and still count as clear

/**
 * Where to put a built robot down near spawn.pos ([x, y, z] on the floor, facing spawn.yaw) so that no fixed shape is
 * in its way (statics: boxes { size, pos, rot } as for world.addStatics): the spot itself when the box round the robot
 * is clear of them there, else the nearest clear spot on a 1-unit grid with x and z from -spawn.area to spawn.area.
 * A long weird robot then doesn't start inside the ramp hill, which would throw it out (B-018). A robot that fits
 * nowhere is put on spawn.pos. Returns [x, y, z].
 * @param {Built} built
 * @param {{ pos: number[], yaw: number, area: number }} spawn
 * @param {{ size: number[], pos: number[], rot?: number[] }[]} statics
 * @returns {number[]}
 */
export function clearSpot(built, spawn, statics) {
  const { lo, hi } = robotBox(built);
  const [px, py, pz] = spawn.pos;
  if (lo[0] === Infinity) return [px, py, pz];
  // the robot's box standing at the floor spot (lifted as addRobot lifts it), its corners turned by yaw round the up axis
  const cos = Math.cos(spawn.yaw), sin = Math.sin(spawn.yaw), bottom = py + reachBelow(built), xs = [], zs = [];
  for (const x of [lo[0], hi[0]]) for (const z of [lo[2], hi[2]]) { xs.push(x * cos + z * sin); zs.push(z * cos - x * sin); }
  const box = [[Math.min(...xs), Math.max(...xs)], [bottom + lo[1], bottom + hi[1]], [Math.min(...zs), Math.max(...zs)]];
  // each fixed shape's box along the world's axes (a turned one: the box round it)
  const turn = new Matrix4(), euler = new Euler();
  const walls = statics.map(({ size, pos, rot = [0, 0, 0] }) => {
    const e = turn.makeRotationFromEuler(euler.set(rot[0], rot[1], rot[2])).elements;
    return [0, 1, 2].map(k => {
      const half = (Math.abs(e[k]) * size[0] + Math.abs(e[4 + k]) * size[1] + Math.abs(e[8 + k]) * size[2]) / 2;
      return [pos[k] - half, pos[k] + half];
    });
  });
  /** True when the robot with its origin at (x, z) is clear of every fixed shape. */
  const clear = (x, z) => walls.every(([wx, wy, wz]) => wx[1] - CLEAR <= box[0][0] + x || box[0][1] + x <= wx[0] + CLEAR
    || wy[1] - CLEAR <= box[1][0] || box[1][1] <= wy[0] + CLEAR || wz[1] - CLEAR <= box[2][0] + z || box[2][1] + z <= wz[0] + CLEAR);
  if (clear(px, pz)) return [px, py, pz];
  const spots = [];
  for (let x = -spawn.area; x <= spawn.area; x++) for (let z = -spawn.area; z <= spawn.area; z++) spots.push([x, z]);
  /** How far a spot is from the spawn point. */
  const away = ([x, z]) => Math.hypot(x - px, z - pz);
  spots.sort((a, b) => away(a) - away(b) || a[0] - b[0] || a[1] - b[1]);
  const spot = spots.find(([x, z]) => clear(x, z));
  return spot ? [spot[0], py, spot[1]] : [px, py, pz];
}

/**
 * Put a robot that was just added at spawn.pos (addRobot) down again so that the middle of its wheels – the point it
 * turns round on the spot – stands on spawn.pos, clear of the fixed shapes (clearSpot). The lab needs it: a program's
 * squares are counted from where the robot really stands. Returns the floor spot of its origin ([x, y, z]).
 * @param {{ standing(out: { x: number, z: number }): void, reset(pos: number[], yaw: number): void }} bot
 * @param {Built} built
 * @param {{ pos: number[], yaw: number, area: number }} spawn
 * @param {{ size: number[], pos: number[], rot?: number[] }[]} statics
 */
export function standOn(bot, built, spawn, statics) {
  const at = { x: 0, z: 0 }, [x, y, z] = spawn.pos;
  bot.standing(at);
  const pos = clearSpot(built, { ...spawn, pos: [2 * x - at.x, y, 2 * z - at.z] }, statics);
  bot.reset(pos, spawn.yaw);
  return pos;
}

/**
 * Put a built robot into a physics world `w` (from createWorld) at pos [x, y, z] turned by yaw (radians): pos is the
 * floor spot it stands on. A robot that reaches below its origin is lifted by that much, so it starts standing on
 * its lowest point instead of stuck in the floor (which would throw it across the hall).
 * team (0–14) keeps its pieces from hitting each other but lets them hit other robots.
 */
export function addRobot(w, built, { pos = [0, 0, 0], yaw = 0, pitch = 0, team = 0 } = {}) {
  const { RAPIER, world } = w;
  const bit = 1 << (team + 1);
  const groups = ((bit << 16) | (0xffff & ~bit)) >>> 0;      // member of its own team, hits everything else
  // per body: its physics body, the joint that holds it on the body it hangs from, its colliders (in the order of b.colliders)
  const list = built.bodies.map(b => ({ b, body: null, joint: null, shapes: [] }));
  let debris = [];                       // parts knocked off in a fight: { n, body } (see drop)
  const byKey = new Map(list.map(e => [e.b.key, e])), below = reachBelow(built), heavy = heavyRounds(built);   // how far it reaches under its base
  /** How well part n works on the power it gets (0 = it has none, 1 = fully). */
  const gain = n => (powered ? powered.get(n) ?? 0 : 1);
  let wheels = [], servos = new Map(), spinners = [], place = { pos, yaw, pitch }, powered = null;   // powered: part number → gain (null = all work fully)
  // the last drive order, so an unchanged one isn't given again: every motor change wakes the robot, and a robot that is
  // woken every step never falls asleep (then the physics and the picture never get to rest)
  let lastDrive = null;
  let moving = [];                       // the servos and fingers as a list (work() and gears() go through them every step)
  // how hard the parts without a motor of their own work now, 0–1 (see busy): a bubble blower blows whenever it has power
  const busy = new Map(built.parts.filter(p => p.def.blower).map(p => [p.n, 1]));
  let looked = 0, idle = 0;              // steps counted by steady(); steps since an order moved the robot (see stir)
  let firm = false;                      // true while the claw fingers have extra solver rounds (the robot lies down, see FINGER)
  let stood = 0, calm = 0;               // steps in a row every wheel has been braked; steps in a row it barely moved as well
  let shifting = false;                  // true while a gearbox still has to bring its wheel to the speed it was given
  let coasting = false;                  // true while the wheel motors have let go (coast)
  const letGo = new Set();               // why they have let go: 'jet' (a booster blows), 'rest' (a fight's hot motors rest)
  let frozen = false;                    // true while every piece is held where it is (hold)

  /**
   * Make the bodies, colliders and joints at the robot's place, standing still with servos straight. reset() calls it
   * again after removing the old bodies, so a robot whose physics broke (NaN) always comes back whole.
   */
  function create() {
    const at = new Matrix4().compose(new Vector3(place.pos[0], place.pos[1] + below, place.pos[2]), new Quaternion().setFromAxisAngle(UP, place.yaw).multiply(new Quaternion().setFromAxisAngle(RIGHT, place.pitch)), ONE);
    const t = new Vector3(), q = new Quaternion(), s = new Vector3();
    for (const e of list) {
      at.clone().multiply(e.b.frame).decompose(t, q, s);
      const bend = !!e.b.joint && isBend(e.b.joint.link);
      e.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(t.x, t.y, t.z).setRotation(q)
        .setAdditionalSolverIterations(Math.max(heavy, bend ? BEND.rounds : 0)));
      e.shapes = e.b.colliders.map(c => world.createCollider(colliderDesc(RAPIER, c).setCollisionGroups(groups), e.body));
    }
    wheels = []; servos = new Map(); spinners = []; lastDrive = null; stood = calm = 0; firm = false; shifting = false; coasting = false; frozen = false; letGo.clear();
    for (const { b, body } of list) {
      if (!b.joint) continue;
      const parent = byKey.get(b.parent);
      const anchor = new Vector3().setFromMatrixPosition(b.frame).sub(new Vector3().setFromMatrixPosition(parent.b.frame));
      const joint = world.createImpulseJoint(RAPIER.JointData.revolute(anchor, { x: 0, y: 0, z: 0 }, b.joint.axis), parent.body, body, true);
      byKey.get(b.key).joint = joint;
      const { link } = b.joint;
      if (link.joint === 'motor') {
        // the tyre's radius, how fast its motor turns it at most and how hard it pushes (a link may gear its motor, and so
        // may he: the part's gear, Hratt or Sterkt – no gear leaves both factors exactly as the link's own)
        const gear = GEARS[b.joint.gear], r = link.collider[0].r;
        const spin = TOP_SPIN * (link.speed ?? 1) * (gear?.speed ?? 1), strength = (link.strength ?? 1) * (gear?.strength ?? 1);
        const torque = MOTOR_TORQUE * strength;
        joint.configureMotorModel(RAPIER.MotorModel.ForceBased);   // a torque, whatever the wheel weighs
        joint.setMotorMaxForce(MOTOR_HOLD);
        joint.configureMotorVelocity(0, MOTOR_BRAKE);         // a geared motor holds its wheel still until it drives
        // sign: which way is "forward" for this wheel (spinning about +X rolls the robot forward, +Z); left: it sits on
        // the robot's left (+X) half. speed: the speed its gearbox gives it now, want: the speed it was told (units per
        // second at the tyre), throttle: how hard it is told to work (−1 to 1), soft: how much harder its motor pushes
        // for each radian per second too slow (its torque spread down to its top speed), grip: that now (soft, or firm),
        // top: its top speed at the tyre, shift: how much that may change in one step, torque: the most it pushes,
        // most: the most it may push now (0 coasting, MOTOR_HOLD braked, else torque). Its side is the one its plug
        // joins (sideOf: a wheel on the middle line has none, and drives as a right one)
        wheels.push({ joint, body, n: b.joint.n, axis: b.joint.axis, r, sign: b.joint.axis.x < 0 ? -1 : 1,
          left: sideOf(b.frame.elements[12]) === 'left', speed: 0, want: 0, throttle: 0, soft: torque / spin, grip: torque / spin, top: spin * r,
          shift: (SPIN_UP * strength / r) * world.timestep, torque, most: MOTOR_HOLD });
      } else if (link.joint === 'free') {
        joint.configureMotorModel(RAPIER.MotorModel.ForceBased);
        joint.setMotorMaxForce(FREE.drag);
        joint.configureMotorVelocity(0, FREE.grip);
      } else if (isBend(link)) {
        const k = link.strength ?? 1;
        joint.configureMotorModel(RAPIER.MotorModel.ForceBased);   // a torque, as a real spring
        if (link.limits) joint.setLimits(link.limits[0], link.limits[1]);
        joint.setMotorMaxForce(BEND.force * k);
        joint.configureMotorPosition(0, BEND.stiff * k, BEND.damp * k);
      } else if (link.joint === 'hang') {
        const k = link.strength ?? 1;
        joint.configureMotorModel(RAPIER.MotorModel.ForceBased);   // a torque against its swinging, whatever hangs on it
        if (link.limits) joint.setLimits(link.limits[0], link.limits[1]);
        joint.setMotorMaxForce(HANG.force * k);
        joint.configureMotorVelocity(0, HANG.damp * k);
      } else if (link.joint === 'spin') {
        joint.setMotorMaxForce(SPIN.force * (link.strength ?? 1));
        spinners.push({ joint, body, n: b.joint.n, top: SPIN.speed * (link.speed ?? 1), gain: -1 });   // gain: what it was last told to spin on
      } else {
        if (link.limits) joint.setLimits(link.limits[0], link.limits[1]);
        const k = link.strength ?? 1, kind = link.joint === 'fling' ? FLING.hold : HOLD[link.joint];
        const hold = link.joint === 'servo' ? { ...kind, stiff: kind.stiff * k * k, damp: kind.damp * k } : kind;
        joint.setMotorMaxForce(kind.force * k);
        joint.configureMotorPosition(0, hold.stiff, hold.damp);
        servos.set(b.key, { joint, hold, n: b.joint.n, target: 0, moved: false, limits: link.limits ?? [-Infinity, Infinity] });
      }
    }
    moving = [...servos.values()];
    spinUp();
  }

  /** Every spinner with power spins up to its top speed (slower on less power); one without coasts to a stop. */
  function spinUp() {
    for (const s of spinners) {
      const g = gain(s.n);
      if (g === s.gain) continue;                            // nothing new for this one: let it sleep
      s.gain = g;
      if (g) s.joint.configureMotorVelocity(s.top * g, SPIN.grip);
      else s.joint.configureMotorVelocity(0, SPIN.coast);
      s.body.wakeUp();
    }
  }
  create();

  /** The pieces knocked off go (the robot is put back whole, or taken out). */
  function clearDebris() {
    for (const d of debris) world.removeRigidBody(d.body);
    debris = [];
  }

  /**
   * Before every physics step: each wheel's gearbox brings its speed a little closer to the speed it was told (at most
   * SPIN_UP a second, times its strength). A wheel that has stopped and is told to stay stopped gets the brake.
   * The servos' "moved" marks start again: they tell the power model which servos were moved since the last step.
   */
  function gears() {
    for (const s of moving) s.moved = false;
    park();
    steady();
    if (!shifting) return;
    shifting = false;
    for (const wh of wheels) {
      const gap = wh.want - wh.speed;
      wh.speed = Math.abs(gap) <= wh.shift ? wh.want : wh.speed + Math.sign(gap) * wh.shift;
      if (wh.speed !== wh.want) shifting = true;
      const braked = !wh.speed && !wh.want;
      wh.joint.configureMotorVelocity((wh.sign * wh.speed) / wh.r, braked ? MOTOR_BRAKE : wh.grip);
      limit(wh, braked);
    }
  }

  // every piece's pose at the last look and now (see stirred)
  const looks = list.map(() => ({ at: new Vector3(), turn: new Quaternion(), nowAt: new Vector3(), nowTurn: new Quaternion() }));
  /** True when a piece has moved or turned more than PARKED allows since the last look; remembers where they all are now. */
  function stirred() {
    let away = false;
    list.forEach((e, i) => {
      const look = looks[i], t = e.body.translation(), r = e.body.rotation();
      look.nowAt.set(t.x, t.y, t.z); look.nowTurn.set(r.x, r.y, r.z, r.w);
      away ||= look.at.distanceTo(look.nowAt) > PARKED.move || look.turn.angleTo(look.nowTurn) > PARKED.turn;
      look.at.copy(look.nowAt); look.turn.copy(look.nowTurn);
    });
    return away;
  }

  /** An order to an arm joint, or a carry: wake the robot, and it must lie quiet a while again before it sleeps (see park). */
  function stir() {
    list[0].body.wakeUp();
    calm = idle = 0;
    settle(false);
  }

  /** The claw fingers get their extra solver rounds (on) or the robot's usual ones, see FINGER. */
  function settle(on) {
    if (on === firm) return;
    firm = on;
    for (const e of list) if (e.b.joint?.link.joint === 'finger') e.body.setAdditionalSolverIterations(on ? Math.max(heavy, FINGER.rounds) : heavy);
  }

  /** Every few steps: a robot that lies down and has not been moved by an order for a moment settles its claw fingers (until it stands up again). */
  function steady() {
    idle++;
    if (++looked % PARKED.every) return;
    const r = list[0].body.rotation(), up = 1 - 2 * (r.x * r.x + r.z * r.z);
    settle(idle >= FINGER.idle && (firm ? up < FINGER.up : up <= FINGER.down));
  }

  /** Put the robot to sleep once it has stood on braked wheels and barely moved for PARKED.after steps. */
  function park() {
    if (!wheels.length || coasting || !wheels.every(wh => !wh.speed && !wh.want)) { stood = calm = 0; return; }
    if (++stood % PARKED.every || list[0].body.isSleeping()) return;
    const r = list[0].body.rotation(), up = 1 - 2 * (r.x * r.x + r.z * r.z);
    calm = stirred() || (up < PARKED.level && up > PARKED.lying) ? 0 : calm + PARKED.every;
    if (calm < PARKED.after) return;
    for (const e of list) e.body.sleep();
    calm = 0;                                                  // woken again (a knock), it must lie quiet a while before it sleeps
  }

  /** How hard wheel wh's motor may push now: nothing while coasting, the gearbox's hold while braked, else its torque. */
  function limit(wh, braked) {
    const most = coasting ? 0 : braked ? MOTOR_HOLD : wh.torque;
    if (most === wh.most) return;                              // unchanged: leave the joint (and the robot) asleep
    wh.most = most;
    wh.joint.setMotorMaxForce(most);
  }
  const stopGears = w.beforeStep(gears);

  // poses after the last two steps, for drawing in between
  const poses = createPoses(list.length);
  /** Remember every body's pose (call after each physics step). */
  function remember() {
    poses.next();
    for (let i = 0; i < list.length; i++) poses.note(i, list[i].body);
  }
  remember(); poses.settle();

  /** True when a piece is still on the robot: no joint between it and the main body has come off (shed). */
  function attached(e) {
    for (let x = e; x.b.joint; x = byKey.get(x.b.parent)) if (!x.joint) return false;
    return true;
  }
  const middle = new Vector3();                     // reused by tumble() and carry()
  /** The middle of mass of the pieces `on` (entries of the list), written into `middle`. */
  function massMiddle(on) {
    let mass = 0;
    middle.set(0, 0, 0);
    for (const { body } of on) {
      const p = body.worldCom(), m = body.mass();
      middle.x += p.x * m; middle.y += p.y * m; middle.z += p.z * m; mass += m;
    }
    middle.divideScalar(mass || 1);
  }

  const down = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });   // reused by overGround()
  const pose = new Matrix4(), placed = new Matrix4(), spot = new Vector3(), turned = new Quaternion();   // reused by overGround()
  /**
   * The ground straight under a piece ({ b, body } of the list) – the first thing under its centre of mass that isn't
   * this robot: { gap (from the piece's lowest point down to it, units; a little below 0 when it presses in), normal
   * (the ground's way up there) }, or null when nothing is within LOOK_DOWN units.
   */
  function overGround({ b, body }) {
    const p = body.worldCom();
    down.origin.x = p.x; down.origin.y = p.y; down.origin.z = p.z;
    // the robot's own collision groups: the ray passes through its own pieces, like they pass through each other
    const hit = world.castRayAndGetNormal(down, LOOK_DOWN, true, undefined, groups);
    if (!hit) return null;
    const t = body.translation(), q = body.rotation();
    pose.compose(spot.set(t.x, t.y, t.z), turned.set(q.x, q.y, q.z, q.w), ONE);
    let low = Infinity;
    for (const c of b.colliders) low = Math.min(low, lowPoint(c, placed.multiplyMatrices(pose, c.matrix)));
    return { gap: low - (p.y - hit.timeOfImpact), normal: hit.normal };
  }
  const spin = new Vector3(), axis = new Vector3(), facing = new Quaternion(), held = new Quaternion();
  /**
   * How fast a wheel's tyre runs against the robot's body, in its forward way (units per second; backwards below 0).
   * A wheel pushed round by hand counts too.
   */
  function rolling(wh) {
    const r = list[0].body.rotation(), m = list[0].body.angvel(), v = wh.body.angvel();
    spin.set(v.x - m.x, v.y - m.y, v.z - m.z);
    return spin.dot(axis.copy(wh.axis).applyQuaternion(facing.set(r.x, r.y, r.z, r.w))) * wh.r * wh.sign;
  }
  return {
    /** The collision groups of the robot's pieces: a thing given them rides along with it (it no longer bumps into the robot). */
    groups,

    /** The main body (the root part's group). It changes when the robot is reset. */
    get main() { return list[0].body; },

    /** The physics body of rigid group `key` ('main' or 'n:link'), or undefined. */
    body: key => byKey.get(key)?.body,

    /**
     * Drive: forward and turn from -1 to 1 (turn > 0 = turn left). Left wheels slow down to turn left; no wheel goes
     * faster than its top speed. firm = true makes the motors hold their speed exactly, also slow speeds under a heavy
     * robot (programs measure their moves); without it they follow softly, like a throttle (the drive buttons).
     * The gearboxes take the wheels to the new speeds smoothly, from the next physics step on (see gears).
     * Wheels on odd places (a wheel on the head) just spin – weird is allowed.
     */
    drive(forward, turn, firm = false) {
      forward ||= 0; turn ||= 0;                               // "not a number" drives nothing
      if (lastDrive && lastDrive.forward === forward && lastDrive.turn === turn && lastDrive.firm === firm) return;
      lastDrive = { forward, turn, firm };
      for (const wh of wheels) {
        wh.throttle = Math.max(-1, Math.min(1, forward + (wh.left ? -turn : turn) * 0.6));
        wh.want = wh.top * wh.throttle * gain(wh.n);
        wh.grip = firm || !wh.want ? wh.soft * MOTOR_FIRM : wh.soft;   // slowing to a stop is always firm: the wheel is still when the brake takes it
      }
      shifting = wheels.length > 0;
      if (forward || turn) for (const e of list) e.body.wakeUp();
    },

    /** True while its wheels are told to turn (a drive button held, a program driving); false from the step he lets go. */
    get going() { return wheels.some(wh => wh.want !== 0); },

    /**
     * Turn the servo or claw finger of body `key` ('n:link') to an angle in radians (if its part has power). An angle
     * past its limits means "as far as it goes": a servo pulled towards a place it can't reach would tear its joint apart.
     */
    aim(key, angle) {
      const servo = servos.get(key);
      if (!servo || !gain(servo.n) || Number.isNaN(angle)) return;
      const to = Math.max(servo.limits[0], Math.min(servo.limits[1], angle));
      if (servo.target === to) return;                                  // the same order again changes nothing
      servo.target = to;
      servo.moved = true;
      servo.joint.configureMotorPosition(to, servo.hold.stiff, servo.hold.damp);
      stir();
    },

    /**
     * A throwing arm's spring (the 'fling' joint of body `key`): push > 0 lets it go – the arm swings round towards its
     * far limit with that steady push (the caller scales it by the power the part gets); push 0 takes hold of it again,
     * at the angle it was last told (aim).
     * @param {string} key
     * @param {number} push
     */
    fling(key, push) {
      const servo = servos.get(key);
      if (!servo) return;
      if (push > 0) {
        servo.joint.setMotorMaxForce(push);
        servo.joint.configureMotorVelocity(FLING.spin, servo.hold.stiff);
      } else {
        servo.joint.setMotorMaxForce(servo.hold.force);
        servo.joint.configureMotorPosition(servo.target, servo.hold.stiff, servo.hold.damp);
      }
      servo.moved = true;
      stir();
    },

    /**
     * How far the moving piece of body `key` ('n:link') has turned against the body it hangs on, about its joint's
     * axis: radians from −π to π, 0 = as built (0 for a body without a joint).
     */
    angle(key) {
      const e = byKey.get(key);
      if (!e?.b.joint) return 0;
      const p = byKey.get(e.b.parent).body.rotation(), c = e.body.rotation(), a = e.b.joint.axis;
      held.set(p.x, p.y, p.z, p.w).invert().multiply(facing.set(c.x, c.y, c.z, c.w));
      const along = held.x * a.x + held.y * a.y + held.z * a.z;
      return 2 * Math.atan2(held.w < 0 ? -along : along, Math.abs(held.w));
    },

    /**
     * Where the robot stands on the floor: the middle of its wheels (the point it turns round on the spot), or its
     * main body if it has no wheels. Writes x and z into `out` (nothing new is made).
     */
    standing(out) {
      const p = list[0].body.translation();
      out.x = p.x; out.z = p.z;
      if (!wheels.length) return;
      out.x = 0; out.z = 0;
      for (const wh of wheels) {
        const t = wh.body.translation();
        out.x += t.x / wheels.length; out.z += t.z / wheels.length;
      }
    },

    /** Throw the whole robot upwards: every piece gets the same upward speed (units per second), so it stays in one piece. */
    lift(speed) {
      for (const { body } of list) {
        const v = body.linvel();
        body.setLinvel({ x: v.x, y: speed, z: v.z }, true);
      }
    },

    /**
     * Turn the whole robot a little faster about a line through point `about` (its middle of mass when not given; an
     * edge it rests on, so it rolls over that): every piece still on it gets `rate` radians per second more spin about
     * `axis` (a unit vector) and the speed that goes with it, as if the robot were one piece – so it stays together (a
     * fight's helps, src/arena/help.js). Pieces knocked off don't turn with it.
     * @param {{ x: number, y: number, z: number }} axis
     * @param {number} rate
     * @param {{ x: number, y: number, z: number }} [about]
     */
    tumble(axis, rate, about) {
      const on = list.filter(attached);
      if (about) middle.copy(about); else massMiddle(on);
      for (const { body } of on) {
        const p = body.worldCom(), v = body.linvel(), s = body.angvel();
        const rx = p.x - middle.x, ry = p.y - middle.y, rz = p.z - middle.z;     // (its speed grows by rate · axis × r)
        body.setLinvel({ x: v.x + rate * (axis.y * rz - axis.z * ry), y: v.y + rate * (axis.z * rx - axis.x * rz), z: v.z + rate * (axis.x * ry - axis.y * rx) }, true);
        body.setAngvel({ x: s.x + rate * axis.x, y: s.y + rate * axis.y, z: s.z + rate * axis.z }, true);
      }
    },

    /**
     * Tip the whole robot nose down (speed > 0, radians per second; nose up below 0) round its main body's middle, as one
     * piece: every piece turns with the same speed and moves as a turning robot would move it. Gravity and its wheels
     * bring it back – a bow (the theatre: src/sim/show.js).
     */
    nod(speed) {
      const main = list[0].body, r = main.rotation(), m = main.translation();
      // the main body's sideways axis (its own +X) in the world: turning round it tips its nose (+Z) down
      const ax = (1 - 2 * (r.y * r.y + r.z * r.z)) * speed, ay = 2 * (r.x * r.y + r.w * r.z) * speed, az = 2 * (r.x * r.z - r.w * r.y) * speed;
      for (const { body } of list) {
        const p = body.translation(), v = body.linvel(), w = body.angvel();
        const dx = p.x - m.x, dy = p.y - m.y, dz = p.z - m.z;
        body.setLinvel({ x: v.x + ay * dz - az * dy, y: v.y + az * dx - ax * dz, z: v.z + ax * dy - ay * dx }, true);
        body.setAngvel({ x: w.x + ax, y: w.y + ay, z: w.z + az }, true);
      }
    },

    /**
     * Hoist the whole robot the way a crane does (a fight's comic help, src/arena/bout.js; the fight lab turns robots
     * over with it): every piece still on it is turned by `turn` (a Quaternion) about the robot's middle of mass, and
     * moved by `by` (units), standing still – it stays in one piece, its arms as they are. Returns the height of its
     * lowest point afterwards.
     * @param {Quaternion} turn
     * @param {{ x: number, y: number, z: number }} by
     */
    hoist(turn, by) {
      const on = list.filter(attached);
      massMiddle(on);
      let low = Infinity;
      for (const { b, body } of on) {
        const t = body.translation(), r = body.rotation();
        spot.set(t.x, t.y, t.z).sub(middle).applyQuaternion(turn).add(middle);
        spot.x += by.x; spot.y += by.y; spot.z += by.z;
        turned.copy(turn).multiply(held.set(r.x, r.y, r.z, r.w));
        body.setTranslation(spot, true);
        body.setRotation(turned, true);
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        pose.compose(spot, turned, ONE);
        for (const c of b.colliders) low = Math.min(low, lowPoint(c, placed.multiplyMatrices(pose, c.matrix)));
      }
      return low;
    },

    /**
     * Carry the whole robot gently, as one piece: every piece gets the speed that brings the main body to pos ({ x, y, z }),
     * turned as quat ({ x, y, z, w }), dt seconds from now (call it every step with the pose it should have next). The
     * pieces turn round the main body's middle together, so nothing is torn apart (the theatre's guard, src/sim/show.js).
     */
    carry(pos, quat, dt) {
      stir();
      const main = list[0].body, m = main.translation(), have = new Quaternion().copy(main.rotation());
      const turn = new Quaternion().copy(quat).multiply(have.invert());
      if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w);          // the short way round
      const angle = 2 * Math.acos(Math.min(1, turn.w)), along = Math.hypot(turn.x, turn.y, turn.z) || 1;
      const k = angle / along / dt, wx = turn.x * k, wy = turn.y * k, wz = turn.z * k;
      for (const { body } of list) {
        const p = body.translation(), dx = p.x - m.x, dy = p.y - m.y, dz = p.z - m.z;
        body.setLinvel({ x: (pos.x - m.x) / dt + wy * dz - wz * dy, y: (pos.y - m.y) / dt + wz * dx - wx * dz, z: (pos.z - m.z) / dt + wx * dy - wy * dx }, true);
        body.setAngvel({ x: wx, y: wy, z: wz }, true);
      }
    },

    /**
     * How high the robot is over whatever is under it (the floor, a ramp, a crate): the smallest gap between a piece's
     * lowest point and the ground straight under it (units). About 0 whenever something of it lies on the ground – on
     * its wheels, or tipped onto its side – and more only when every piece is up: a jump, not a wheelie or a fall.
     * Infinity when nothing is within LOOK_DOWN units.
     */
    clearance() {
      let low = Infinity;
      for (const piece of list) low = Math.min(low, overGround(piece)?.gap ?? Infinity);
      return low;
    },

    /**
     * How upright the robot stands on the ground under it: 1 = its main body's up points straight out of the ground
     * (the floor, or a ramp it drives on), 0 = on its side, below 0 = upside down (the cosine of the angle between the
     * two). Standing on a slope doesn't count – only leaning over against the ground (wheels lifting off it). The
     * ground is looked for straight down from each piece that touches it (its lowest point within TOUCH of it), and
     * the one the robot sits best on counts (over the top of a ramp its pieces are on two slopes). null when no piece
     * touches the ground: it is in the air.
     */
    tilt() {
      const r = list[0].body.rotation();
      // the main body's up (0, 1, 0) turned by its rotation
      const ux = 2 * (r.x * r.y - r.w * r.z), uy = 1 - 2 * (r.x * r.x + r.z * r.z), uz = 2 * (r.y * r.z + r.w * r.x);
      let best = null;
      for (const piece of list) {
        const under = overGround(piece);
        if (!under || under.gap > TOUCH) continue;                     // this piece is off the ground
        const n = under.normal, along = ux * n.x + uy * n.y + uz * n.z;
        if (best === null || along > best) best = along;
      }
      return best;
    },

    /**
     * How well each part works from now on: a Map of part number → gain (src/sim/power.js; a part that isn't in it
     * gets no power), or null when all of them work fully. Call it again whenever a gain in the Map has changed.
     */
    power(gains) {
      powered = gains; lastDrive = null;
      spinUp();
    },

    /**
     * Part n, which has no motor of its own here (a booster: src/sim/boost.js), works this hard now (0–1), until it
     * says otherwise: the power model asks for it through work().
     */
    busy(n, share) { busy.set(n, share); },

    /** How well part n works on the power it gets now (0 = it has none, 1 = fully): the arm and claw walk slower on less. */
    gain,

    /**
     * How hard part n works right now, 0–1, for the power model: a wheel as hard as it is told to drive, a servo or a
     * finger fully while it is being moved (since the last physics step), a spinner all the time, a part without a
     * motor as hard as it said (busy).
     */
    work(n) {
      let most = busy.get(n) ?? 0;
      for (const wh of wheels) if (wh.n === n) most = Math.max(most, Math.abs(wh.throttle));
      for (const s of moving) if (s.n === n && s.moved) most = 1;
      for (const s of spinners) if (s.n === n) most = 1;
      return most;
    },

    /**
     * How fast the wheels turn against the robot's body, 0–1 of top speed (the average of all wheels): for the motor
     * sound. A wheel pushed round by hand counts too.
     */
    wheelSpeed() {
      if (!wheels.length) return 0;
      let sum = 0;
      for (const wh of wheels) sum += Math.abs(rolling(wh)) / wh.top;
      return Math.min(1, sum / wheels.length);
    },

    /**
     * Let the wheels roll freely (on = true: their motors let go, like a clutch), or let the motors take hold again:
     * then each gearbox starts from the speed its wheel rolls at now, and brings it back to the speed it was told.
     * why = the reason ('jet': a booster blows, 'rest': a fight's hot motors rest): they let go while any reason holds.
     */
    coast(on, why = 'jet') {
      if (on) letGo.add(why); else letGo.delete(why);
      on = letGo.size > 0;
      if (on === coasting) return;
      coasting = on;
      for (const wh of wheels) {
        limit(wh, false);
        if (!on) wh.speed = rolling(wh);
      }
      shifting = !on && wheels.length > 0;
    },

    /**
     * Hold every piece where it is (on = true: set on a hill mark – nothing moves, nothing falls), or let them go again
     * (standing still, then gravity takes them).
     */
    hold(on) {
      if (on === frozen) return;
      frozen = on;
      for (const { body } of list) {
        body.setBodyType(on ? RAPIER.RigidBodyType.Fixed : RAPIER.RigidBodyType.Dynamic, true);
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
    },

    /** True while every piece is held where it is (hold). */
    get frozen() { return frozen; },

    /** Slow every piece, moving and turning, to `keep` (0 – 1) of its speed: one step of the hill's sand taking the speed out of a rolling cart. @param {number} keep */
    slow(keep) {
      for (const { body } of list) {
        const v = body.linvel(), a = body.angvel();
        body.setLinvel({ x: v.x * keep, y: v.y, z: v.z * keep }, false);
        body.setAngvel({ x: a.x * keep, y: a.y * keep, z: a.z * keep }, false);
      }
    },

    /** Remember the poses: call after every physics step. */
    remember,

    /** A copy of every piece's pose after the last step (a ghost run keeps them: src/sim/ghost.js). */
    snapshot: () => poses.snapshot(),

    /**
     * Piece `key` ('n:link') comes off (knocked loose in a fight): the joint that holds it goes, so it falls away as a
     * real piece with everything on it, and its motor or servo no longer listens. It stays this robot's (drawn, and
     * passing through the robot's other pieces) until reset() builds the robot whole again. Returns false for a piece
     * that has no joint or has already come off.
     */
    shed(key) {
      const e = byKey.get(key);
      if (!e?.joint) return false;
      world.removeImpulseJoint(e.joint, true);
      e.joint = null;
      wheels = wheels.filter(wh => wh.body !== e.body);
      spinners = spinners.filter(sp => sp.body !== e.body);
      servos.delete(key);
      moving = [...servos.values()];
      return true;
    },

    /**
     * Part n's own shapes come off the body that carries them (a part bolted on, knocked loose in a fight): they become
     * a loose piece of their own, at the same place and speed, falling and tumbling as a real piece (still this robot's:
     * it passes through the robot's other pieces). The robot gets lighter. Returns the new piece's body, or null when the
     * part has no shapes left on the robot. reset() puts it back on.
     * @param {number} n
     */
    drop(n) {
      let piece = null;
      for (const e of list) {
        const going = e.b.colliders.map((c, k) => (c.n === n && e.shapes[k] ? k : -1)).filter(k => k >= 0);
        if (!going.length) continue;
        const t = e.body.translation(), r = e.body.rotation();
        piece = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(t.x, t.y, t.z).setRotation(r)
          .setLinvel(e.body.linvel().x, e.body.linvel().y, e.body.linvel().z).setAngvel(e.body.angvel()));
        for (const k of going) {
          world.createCollider(colliderDesc(RAPIER, e.b.colliders[k]).setCollisionGroups(groups), piece);
          world.removeCollider(e.shapes[k], true);
          e.shapes[k] = null;
        }
        debris.push({ n, body: piece });
      }
      return piece;
    },

    /** The parts knocked off so far ({ n, body }: for drawing them where they lie). */
    get debris() { return debris; },

    /** Every body's pose after the last step (7 numbers each, in the order of built.bodies; read only: src/gfx/replay.js copies it). */
    get pose() { return poses.now; },

    /** Move the meshes to the robot's pose between the last two steps (alpha 0–1). */
    sync(alpha) {
      for (let i = 0; i < list.length; i++) poses.place(i, list[i].b.node, alpha);
    },

    /** True when any piece has gone wild (NaN or flown off); the caller resets the robot and logs RA-F02. */
    isWild: () => list.some(e => w.isWild(e.body)),

    /** Put the robot back on its wheels at pos, turned by yaw (and tipped nose down by pitch), standing still (whole: what came off is back on). */
    reset(p = place.pos, turn = place.yaw, pitch = place.pitch) {
      for (const e of list) world.removeRigidBody(e.body);
      clearDebris();
      place = { pos: p, yaw: turn, pitch };
      create();
      remember(); poses.settle();
    },

    /** Take the robot out of the world (its joints and gearboxes go with it). */
    remove() {
      stopGears();
      for (const e of list) world.removeRigidBody(e.body);
      clearDebris();
    },
  };
}
