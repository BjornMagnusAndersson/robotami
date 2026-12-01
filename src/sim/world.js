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
   The world steps at a fixed 60 Hz (src/core/loop.js calls step()).
   --------------------------------------------------------------- */
import RAPIER from '@dimforge/rapier3d-deterministic-compat';

export const GRAVITY = 98.1;          // units per second², straight down
export const UNITS_PER_METRE = 10;
export const STEP = 1 / 60;           // seconds per physics step
const WILD = 400;                     // a body further than this from the middle (40 m) has flown off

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

/** Start Rapier's WebAssembly (once; later calls reuse it). The game does this early, while the title shows. */
export const startPhysics = () => (ready ??= RAPIER.init().catch(e => { ready = null; throw e; }));   // a failed start may be tried again

/** Make a physics world (starting Rapier first if needed). Returns helpers around the Rapier world. */
export async function createWorld() {
  await startPhysics();
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = STEP;
  world.lengthUnit = UNITS_PER_METRE;

  return {
    RAPIER, world,

    /** A flat, fixed floor whose top is at height y, w × d units, with rubbery friction. */
    addFloor(w, d, y = 0) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, y - 0.5, 0));
      world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, 0.5, d / 2).setFriction(0.9), body);
      return body;
    },

    /**
     * A place's fixed shapes (floor, walls, ramps …) as one fixed body. shapes: [{ type: 'box', size: [w, h, d],
     * pos: [x, y, z], rot: [x, y, z] (radians, optional) }] – the `statics` a place gives (e.g. the test hall).
     */
    addStatics(shapes) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      for (const { size: [w, h, d], pos: [x, y, z], rot = [0, 0, 0] } of shapes) {
        world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setRotation(quaternion(rot)).setFriction(0.9), body);
      }
      return body;
    },

    /** A loose box that can be pushed (a crate): size [w, h, d], its middle at pos [x, y, z], mass. Returns its body. */
    addBox(size, pos, mass) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...pos));
      world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setMass(mass).setFriction(0.6), body);
      return body;
    },

    /** Move the world forward by one fixed step. */
    step() { world.step(); },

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
