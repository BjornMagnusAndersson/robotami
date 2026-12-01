/* ---------------------------------------------------------------
   A built robot (src/parts/build.js) in the physics world: one Rapier
   body per rigid group, joints with motors for the moving pieces.
     'motor'  wheels: spin at a speed (driving: left side and right side),
              held softly like a throttle, or firmly for exact moves
     'servo'  turns to an angle and holds it (springy, like a real servo)
     'finger' a claw finger: a servo with limits
   The robot's own pieces never bump into each other (collision
   groups), so a weird build can't shake itself apart; they do hit the
   floor, walls and other robots.
   Drawing: after every physics step the body poses are remembered,
   and sync(alpha) draws in between the last two steps, so motion looks
   smooth at any screen rate (src/core/loop.js gives alpha).
   Power: power(parts) says which parts get power (src/sim/power.js);
   a wheel without power holds still and a servo without power stays
   where it is.
   Flying: lift(speed) throws the whole robot upwards (the test hall's
   geysir), and clearance() tells how high it is over whatever is
   under it (to notice a big jump).
   --------------------------------------------------------------- */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { createPoses } from './poses.js';

export const TOP_SPEED = 14;            // units per second at full forward (1.4 m/s: a fast toy)
const MOTOR_GRIP = 80;                  // how hard a wheel motor holds its speed: a soft throttle (the drive buttons)
const MOTOR_FIRM = 1000;                // …and when it must hold the speed exactly (programs): a slow wheel still turns
const MOTOR_TORQUE = 4000;              // the most a wheel motor can push
const SERVO_STIFF = 10000, SERVO_DAMP = 200;
const LOOK_DOWN = 50;                   // clearance() looks this far down (units); further counts as nothing under it
const UP = new Vector3(0, 1, 0), ONE = new Vector3(1, 1, 1);

/** A Rapier collider description for one of our collider shapes (see SHAPES in src/parts/registry.js). */
function colliderDesc(RAPIER, c) {
  const desc = c.type === 'box' ? RAPIER.ColliderDesc.cuboid(c.size[0] / 2, c.size[1] / 2, c.size[2] / 2)
    : c.type === 'ball' ? RAPIER.ColliderDesc.ball(c.r)
      : c.type === 'cylinder' ? RAPIER.ColliderDesc.cylinder(c.h / 2, c.r)
        : RAPIER.ColliderDesc.capsule(c.h / 2, c.r);
  const t = new Vector3(), q = new Quaternion();
  c.matrix.decompose(t, q, new Vector3());
  // friction: the slipperier of the two surfaces wins, so a slippery caster stays slippery on any floor
  return desc.setTranslation(t.x, t.y, t.z).setRotation(q).setMass(c.mass)
    .setFriction(c.friction ?? 0.8).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
}

/** The height of the lowest point of a collider shape placed by matrix m. */
export function lowPoint(c, m) {
  const e = m.elements, up = Math.abs(e[5]);                 // up: how much the shape's own +Y points along the world's
  const reach = c.type === 'box' ? (Math.abs(e[1]) * c.size[0] + up * c.size[1] + Math.abs(e[9]) * c.size[2]) / 2
    : c.type === 'ball' ? c.r
      : up * c.h / 2 + c.r * (c.type === 'capsule' ? 1 : Math.sqrt(Math.max(0, 1 - up * up)));
  return e[13] - reach;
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
 * Put a built robot into a physics world `w` (from createWorld) at pos [x, y, z] turned by yaw (radians): pos is the
 * floor spot it stands on. A robot that reaches below its origin is lifted by that much, so it starts standing on
 * its lowest point instead of stuck in the floor (which would throw it across the hall).
 * team (0–14) keeps its pieces from hitting each other but lets them hit other robots.
 */
export function addRobot(w, built, { pos = [0, 0, 0], yaw = 0, team = 0 } = {}) {
  const { RAPIER, world } = w;
  const bit = 1 << (team + 1);
  const groups = ((bit << 16) | (0xffff & ~bit)) >>> 0;      // member of its own team, hits everything else
  const list = built.bodies.map(b => ({ b, body: null }));
  const byKey = new Map(list.map(e => [e.b.key, e])), below = reachBelow(built);   // how far it reaches under its base
  let wheels = [], servos = new Map(), place = { pos, yaw }, powered = null;   // powered: part numbers with power (null = all)
  // the last drive order, so an unchanged one isn't given again: every motor change wakes the robot, and a robot that is
  // woken every step never falls asleep (then the physics and the picture never get to rest)
  let lastDrive = null;

  /**
   * Make the bodies, colliders and joints at the robot's place, standing still with servos straight. reset() calls it
   * again after removing the old bodies, so a robot whose physics broke (NaN) always comes back whole.
   */
  function create() {
    const at = new Matrix4().compose(new Vector3(place.pos[0], place.pos[1] + below, place.pos[2]), new Quaternion().setFromAxisAngle(UP, place.yaw), ONE);
    const t = new Vector3(), q = new Quaternion(), s = new Vector3();
    for (const e of list) {
      at.clone().multiply(e.b.frame).decompose(t, q, s);
      e.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(t.x, t.y, t.z).setRotation(q));
      for (const c of e.b.colliders) world.createCollider(colliderDesc(RAPIER, c).setCollisionGroups(groups), e.body);
    }
    wheels = []; servos = new Map(); lastDrive = null;
    for (const { b, body } of list) {
      if (!b.joint) continue;
      const parent = byKey.get(b.parent);
      const anchor = new Vector3().setFromMatrixPosition(b.frame).sub(new Vector3().setFromMatrixPosition(parent.b.frame));
      const joint = world.createImpulseJoint(RAPIER.JointData.revolute(anchor, { x: 0, y: 0, z: 0 }, b.joint.axis), parent.body, body, true);
      const { link } = b.joint;
      if (link.joint === 'motor') {
        joint.setMotorMaxForce(MOTOR_TORQUE);
        joint.configureMotorVelocity(0, MOTOR_GRIP);          // a geared motor holds its wheel still until it drives
        // which way is "forward" for this wheel: spinning about +X rolls the robot forward (+Z)
        wheels.push({ joint, body, n: b.joint.n, axis: b.joint.axis, r: link.collider[0].r, sign: b.joint.axis.x < 0 ? -1 : 1, left: b.frame.elements[12] > 0 });
      } else {
        if (link.limits) joint.setLimits(link.limits[0], link.limits[1]);
        joint.configureMotorPosition(0, SERVO_STIFF, SERVO_DAMP);
        servos.set(b.key, { joint, n: b.joint.n, target: 0, limits: link.limits ?? [-Infinity, Infinity] });
      }
    }
  }
  create();

  // poses after the last two steps, for drawing in between
  const poses = createPoses(list.length);
  /** Remember every body's pose (call after each physics step). */
  function remember() {
    poses.next();
    for (let i = 0; i < list.length; i++) poses.note(i, list[i].body);
  }
  remember(); poses.settle();

  /** True when part n gets power. */
  const on = n => !powered || powered.has(n);
  const down = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });   // reused by clearance()
  const spin = new Vector3(), axis = new Vector3(), facing = new Quaternion();
  return {
    /** The main body (the root part's group). It changes when the robot is reset. */
    get main() { return list[0].body; },

    /** The physics body of rigid group `key` ('main' or 'n:link'), or undefined. */
    body: key => byKey.get(key)?.body,

    /**
     * Drive: forward and turn from -1 to 1 (turn > 0 = turn left). Left wheels slow down to turn left; no wheel goes
     * faster than TOP_SPEED. firm = true makes the motors hold their speed exactly, also slow speeds under a heavy
     * robot (programs measure their moves); without it they follow softly, like a throttle (the drive buttons).
     * Wheels on odd places (a wheel on the head) just spin – weird is allowed.
     */
    drive(forward, turn, firm = false) {
      forward ||= 0; turn ||= 0;                               // "not a number" drives nothing
      if (lastDrive && lastDrive.forward === forward && lastDrive.turn === turn && lastDrive.firm === firm) return;
      lastDrive = { forward, turn, firm };
      for (const wh of wheels) {
        const v = on(wh.n) ? TOP_SPEED * Math.max(-1, Math.min(1, forward + (wh.left ? -turn : turn) * 0.6)) : 0;
        wh.joint.configureMotorVelocity((wh.sign * v) / wh.r, firm ? MOTOR_FIRM : MOTOR_GRIP);
      }
      if (forward || turn) for (const e of list) e.body.wakeUp();
    },

    /**
     * Turn the servo or claw finger of body `key` ('n:link') to an angle in radians (if its part has power). An angle
     * past its limits means "as far as it goes": a servo pulled towards a place it can't reach would tear its joint apart.
     */
    aim(key, angle) {
      const servo = servos.get(key);
      if (!servo || !on(servo.n) || Number.isNaN(angle)) return;
      const to = Math.max(servo.limits[0], Math.min(servo.limits[1], angle));
      if (servo.target === to) return;                                  // the same order again changes nothing
      servo.target = to;
      servo.joint.configureMotorPosition(to, SERVO_STIFF, SERVO_DAMP);
      list[0].body.wakeUp();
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
     * How high the robot is over whatever is under it (the floor, a ramp, a crate): from each piece's centre of mass
     * straight down to the first thing that isn't this robot, the lowest of them (units). About the same number
     * whenever it stands, more only when every piece is up – a jump, not a wheelie. Infinity when nothing is within
     * LOOK_DOWN units.
     */
    clearance() {
      let low = Infinity;
      for (const { body } of list) {
        const p = body.worldCom();
        down.origin.x = p.x; down.origin.y = p.y; down.origin.z = p.z;
        // the robot's own collision groups: the ray passes through its own pieces, like they pass through each other
        low = Math.min(low, world.castRay(down, LOOK_DOWN, true, undefined, groups)?.timeOfImpact ?? Infinity);
      }
      return low;
    },

    /** Which parts get power from now on: a Set of part numbers (src/sim/power.js), or null for all of them. */
    power(parts) { powered = parts; lastDrive = null; },

    /**
     * How fast the wheels turn against the robot's body, 0–1 of top speed (the average of all wheels): for the motor
     * sound. A wheel pushed round by hand counts too.
     */
    wheelSpeed() {
      if (!wheels.length) return 0;
      const r = list[0].body.rotation(), m = list[0].body.angvel();
      facing.set(r.x, r.y, r.z, r.w);
      let sum = 0;
      for (const wh of wheels) {
        const v = wh.body.angvel();
        spin.set(v.x - m.x, v.y - m.y, v.z - m.z);
        sum += Math.abs(spin.dot(axis.copy(wh.axis).applyQuaternion(facing))) * wh.r;
      }
      return Math.min(1, sum / wheels.length / TOP_SPEED);
    },

    /** Remember the poses: call after every physics step. */
    remember,

    /** Move the meshes to the robot's pose between the last two steps (alpha 0–1). */
    sync(alpha) {
      for (let i = 0; i < list.length; i++) poses.place(i, list[i].b.node, alpha);
    },

    /** True when any piece has gone wild (NaN or flown off); the caller resets the robot and logs RA-F02. */
    isWild: () => list.some(e => w.isWild(e.body)),

    /** Put the robot back on its wheels at pos, turned by yaw, standing still. */
    reset(p = place.pos, turn = place.yaw) {
      for (const e of list) world.removeRigidBody(e.body);
      place = { pos: p, yaw: turn };
      create();
      remember(); poses.settle();
    },

    /** Take the robot out of the world (its joints go with it). */
    remove() { for (const e of list) world.removeRigidBody(e.body); },
  };
}
