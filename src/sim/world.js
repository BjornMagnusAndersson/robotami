/* ---------------------------------------------------------------
   The physics world (Rapier, the deterministic build: the same inputs
   give the same result on every device, so fights can be replayed).

   This file and Rapier are one separate download (about 2 MB), loaded
   with import() only when the game first needs physics – the shop
   doesn't. The service worker stores it ahead, so it works offline.

   Scale: physics runs directly in game units (1 unit = 10 cm, see
   PARTS.md), so nothing has to be converted between drawing and
   physics. Gravity is 9.81 m/s² = 98.1 units/s², and Rapier is told
   that 10 units make a metre so its internal tolerances fit.
   Gravity can change (the test hall's switch: Earth, Moon, Mars).
   The world steps at a fixed 60 Hz (src/core/loop.js calls step()).
   Things that must act before every step whoever steps the world (a
   robot's gearboxes, src/sim/robot.js) sign up with beforeStep().
   --------------------------------------------------------------- */
import RAPIER from '@dimforge/rapier3d-deterministic-compat';

export const GRAVITY = 98.1;          // units per second², straight down
// how hard each world pulls (units per second²: m/s² × 10). Keys are the gravity switch's buttons
export const PLANETS = { earth: GRAVITY, moon: 16.2, mars: 37.1 };
export const UNITS_PER_METRE = 10;
export const STEP = 1 / 60;           // seconds per physics step
// The solver works this many extra rounds on a toy and on whatever touches it (a robot's claw holding it, a crate on
// a crate): with only the world's 4 a pin held in a claw shook and crept out (B-041); with 8 it lies still. A robot
// that touches no toy drives as before, and a sleeping toy costs nothing
const TOY_ROUNDS = 4;
const WILD = 400;                     // a body further than this from the middle (40 m) has flown off
const FLOOR_GRIP = 0.9;               // how a place's fixed shapes grip (rubbery), unless a shape has its own grip

let ready = null;

/** A rotation given as angles around x, then y, then z (radians, like three.js) as a quaternion for Rapier. */
function quaternion([x, y, z]) {
  const [cx, cy, cz] = [Math.cos(x / 2), Math.cos(y / 2), Math.cos(z / 2)];
  const [sx, sy, sz] = [Math.sin(x / 2), Math.sin(y / 2), Math.sin(z / 2)];
  return {
    x: sx * cy * cz + cx * sy * sz, y: cx * sy * cz - sx * cy * sz,
    z: cx * cy * sz + sx * sy * cz, w: cx * cy * cz - sx * sy * sz,
  };
}

/** A point or direction [x, y, z] as a vector for Rapier. */
const vector = ([x, y, z]) => ({ x, y, z });

/** Start Rapier's WebAssembly (once; later calls reuse it). The game does this early, while the title shows. */
export const startPhysics = () => (ready ??= RAPIER.init().catch(e => { ready = null; throw e; }));   // a failed start may be tried again

/** Make a physics world (starting Rapier first if needed). Returns helpers around the Rapier world. */
export async function createWorld() {
  await startPhysics();
  return makeWorld();
}

/**
 * Make a physics world at once (Rapier must have started: startPhysics or createWorld has finished). A brand-new world
 * has no history, so the same things put into it play out the same every time – the test hall's "start again" makes a
 * new one (src/sim/hallworld.js).
 */
export function makeWorld() {
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = STEP;
  world.lengthUnit = UNITS_PER_METRE;
  const before = new Set();             // what runs before every step, in the order it signed up (the same every time)

  return {
    RAPIER, world,

    /** A flat, fixed floor whose top is at height y, w × d units, with rubbery friction. */
    addFloor(w, d, y = 0) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, y - 0.5, 0));
      world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, 0.5, d / 2).setFriction(FLOOR_GRIP), body);
      return body;
    },

    /**
     * A place's fixed shapes (floor, walls, ramps …) as one fixed body. shapes: [{ type: 'box', size: [w, h, d],
     * pos: [x, y, z], rot: [x, y, z] (radians, optional), grip (optional) } | { type: 'hull', points: [[x, y, z], …], size,
     * pos, grip (optional) }] – the `statics` a place gives (e.g. the test hall). A hull is the one convex lump round its
     * points (a ramp's whole rise and top in one piece, so a wheel never catches a seam); its size and pos are the box round it. Every shape grips like the floor (FLOOR_GRIP) unless it has its own grip: then it multiplies the grip of
     * whatever touches it – ice (less than 1: even rubber tyres slip) or a rubber mat (more than 1: tyres grip
     * harder) – so a slippery caster ball stays slippery on the mat, and a robot still steers there.
     */
    addStatics(shapes) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      for (const { size: [w, h, d], pos: [x, y, z], rot = [0, 0, 0], points, grip } of shapes) {
        const desc = (points ? RAPIER.ColliderDesc.convexHull(new Float32Array(points.flat())) : RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2))
          .setTranslation(...(points ? [0, 0, 0] : [x, y, z])).setRotation(quaternion(rot)).setFriction(grip ?? FLOOR_GRIP);
        if (grip !== undefined) desc.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply);
        world.createCollider(desc, body);
      }
      return body;
    },

    /** Take a body out of the world again: fixed shapes added with addStatics (its returned body), or a loose thing. */
    remove(body) { world.removeRigidBody(body); },

    /**
     * A loose thing that can be pushed, knocked over or kicked (a toy): shape = { type: 'box', size: [w, h, d] } |
     * { type: 'cylinder', r, h, round? } (standing up; round = how rounded its rims are) | { type: 'ball', r } |
     * { type: 'hull', points: [[x, y, z], …] } (the smallest lump round the points), each with an optional `at` [x, y, z]
     * (its middle from the body's middle) and its own `grip` – or a list of them for a lumpier thing (a bowling pin: a
     * slim post that grips the floor and a smooth round belly).
     * Its middle at pos [x, y, z], turned by yaw (radians, round the up axis). mass (shared by the shapes); friction
     * (grip); slick = its own low grip wins against anything it touches (a polished ball slides off a pin instead of
     * pressing it into the floor); bounce (0 = none, 1 = all); damping = how quickly its rolling and spinning die down
     * (so a rolling ball or pin comes to rest and can sleep); fast = it may fly fast (a thrown ball): the physics looks
     * between its steps too, so it never passes through a thin thing. hinge = { axis: [x, y, z], weight, at: [x, y, z] }:
     * it can only turn round that axis through its middle, which stays where it is (a seesaw's plank on its stand), and
     * carries an extra weight at `at` (from its middle). Returns its body.
     */
    addLoose({ shape, pos, yaw = 0, mass, friction = 0.6, slick = false, bounce = 0, damping = 0, fast = false, hinge = null }) {
      const bodyDesc = RAPIER.RigidBodyDesc.dynamic().setTranslation(...pos).setRotation(quaternion([0, yaw, 0]))
        .setAngularDamping(damping).setLinearDamping(damping * 0.3).setAdditionalSolverIterations(TOY_ROUNDS).setCcdEnabled(fast);
      if (hinge) bodyDesc.setAdditionalMassProperties(hinge.weight, vector(hinge.at), { x: 0.01, y: 0.01, z: 0.01 }, { x: 0, y: 0, z: 0, w: 1 });
      const body = world.createRigidBody(bodyDesc);
      if (hinge) {
        const stand = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...pos).setRotation(quaternion([0, yaw, 0])));
        world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, vector(hinge.axis)), stand, body, true);
      }
      const shapes = [shape].flat(), rule = RAPIER.CoefficientCombineRule;
      for (const { type, size, r, h, points, round = 0, at = [0, 0, 0], grip = friction } of shapes) {
        const desc = type === 'box' ? RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2)
          : type === 'cylinder' ? (round ? RAPIER.ColliderDesc.roundCylinder(h / 2 - round, r - round, round) : RAPIER.ColliderDesc.cylinder(h / 2, r))
          : type === 'hull' ? RAPIER.ColliderDesc.convexHull(new Float32Array(points.flat()))
          : RAPIER.ColliderDesc.ball(r);
        // the bouncier of the two surfaces wins, so a bouncy ball bounces on any floor
        desc.setTranslation(...at).setMass(mass / shapes.length).setFriction(grip).setRestitution(bounce).setRestitutionCombineRule(rule.Max);
        if (slick) desc.setFrictionCombineRule(rule.Min);
        world.createCollider(desc, body);
      }
      return body;
    },

    /**
     * Pull everything down with g units per second² from the next step on (see PLANETS). Everything wakes up: a body
     * asleep would not feel the new pull (a robot resting on the scale would keep its old weight).
     */
    setGravity(g) {
      world.gravity = { x: 0, y: -g, z: 0 };
      world.forEachRigidBody(b => { if (b.isDynamic()) b.wakeUp(); });
    },

    /** How hard the world pulls down now (units per second²). */
    get gravity() { return -world.gravity.y; },

    /** Run fn() before every step from now on. Returns a function that stops it. */
    beforeStep(fn) {
      before.add(fn);
      return () => before.delete(fn);
    },

    /**
     * Move the world forward by one fixed step (after everything that signed up with beforeStep). events: a Rapier
     * EventQueue to collect what happened in it (the ring's hits: src/arena/bout.js), or nothing.
     */
    step(events = undefined) {
      for (const fn of before) fn();
      world.step(events);
    },

    /** True when a body has gone wild: broken numbers (NaN, infinity) or flown far away. The caller resets it (RA-F02). */
    isWild(body) {
      const p = body.translation(), r = body.rotation(), v = body.linvel(), a = body.angvel();
      const near = Math.abs(p.x) < WILD && Math.abs(p.y) < WILD && Math.abs(p.z) < WILD;    // false for NaN too
      return !near || ![r.x, r.y, r.z, r.w, v.x, v.y, v.z, a.x, a.y, a.z].every(Number.isFinite);
    },

    /** Free the world's memory (WebAssembly memory is not cleaned up by itself). */
    dispose() { world.free(); },
  };
}
