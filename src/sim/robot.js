/* ---------------------------------------------------------------
   A built robot (src/parts/build.js) in the physics world: one Rapier
   body per rigid group, joints with motors for the moving pieces.
     'motor'  wheels: spin at a speed (driving: left side and right side)
     'servo'  turns to an angle and holds it (springy, like a real servo)
     'finger' a claw finger: a servo with limits
   The robot's own pieces never bump into each other (collision
   groups), so a weird build can't shake itself apart; they do hit the
   floor, walls and other robots.
   Drawing: after every physics step the body poses are remembered,
   and sync(alpha) draws in between the last two steps, so motion looks
   smooth at any screen rate (src/core/loop.js gives alpha).
   --------------------------------------------------------------- */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';

export const TOP_SPEED = 14;            // units per second at full forward (1.4 m/s: a fast toy)
const MOTOR_GRIP = 80;                  // how hard a wheel motor holds its speed
const MOTOR_TORQUE = 4000;              // the most a wheel motor can push
const SERVO_STIFF = 10000, SERVO_DAMP = 200;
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

/**
 * Put a built robot into a physics world `w` (from createWorld) at pos [x, y, z] turned by yaw (radians).
 * team (0–14) keeps its pieces from hitting each other but lets them hit other robots.
 */
export function addRobot(w, built, { pos = [0, 0, 0], yaw = 0, team = 0 } = {}) {
  const { RAPIER, world } = w;
  const bit = 1 << (team + 1);
  const groups = ((bit << 16) | (0xffff & ~bit)) >>> 0;      // member of its own team, hits everything else
  const list = built.bodies.map(b => ({ b, body: null }));
  const byKey = new Map(list.map(e => [e.b.key, e]));
  let wheels = [], servos = new Map(), place = { pos, yaw };

  /**
   * Make the bodies, colliders and joints at the robot's place, standing still with servos straight. reset() calls it
   * again after removing the old bodies, so a robot whose physics broke (NaN) always comes back whole.
   */
  function create() {
    const at = new Matrix4().compose(new Vector3(...place.pos), new Quaternion().setFromAxisAngle(UP, place.yaw), ONE);
    const t = new Vector3(), q = new Quaternion(), s = new Vector3();
    for (const e of list) {
      at.clone().multiply(e.b.frame).decompose(t, q, s);
      e.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(t.x, t.y, t.z).setRotation(q));
      for (const c of e.b.colliders) world.createCollider(colliderDesc(RAPIER, c).setCollisionGroups(groups), e.body);
    }
    wheels = []; servos = new Map();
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
        wheels.push({ joint, r: link.collider[0].r, sign: b.joint.axis.x < 0 ? -1 : 1, left: b.frame.elements[12] > 0 });
      } else {
        if (link.limits) joint.setLimits(link.limits[0], link.limits[1]);
        joint.configureMotorPosition(0, SERVO_STIFF, SERVO_DAMP);
        servos.set(b.key, joint);
      }
    }
  }
  create();

  // poses after the last two steps, for drawing in between (7 numbers per body: position + rotation)
  const before = new Float32Array(list.length * 7), after = new Float32Array(list.length * 7);
  /** Remember every body's pose (call after each physics step). */
  function remember() {
    before.set(after);
    for (let i = 0; i < list.length; i++) {
      const { body } = list[i], p = body.translation(), r = body.rotation(), o = i * 7;
      after[o] = p.x; after[o + 1] = p.y; after[o + 2] = p.z;
      after[o + 3] = r.x; after[o + 4] = r.y; after[o + 5] = r.z; after[o + 6] = r.w;
    }
  }
  remember(); before.set(after);

  const qa = new Quaternion(), qb = new Quaternion();
  return {
    /** The main body (the root part's group). It changes when the robot is reset. */
    get main() { return list[0].body; },

    /** The physics body of rigid group `key` ('main' or 'n:link'), or undefined. */
    body: key => byKey.get(key)?.body,

    /**
     * Drive: forward and turn from -1 to 1 (turn > 0 = turn left). Left wheels slow down to turn left; no wheel goes
     * faster than TOP_SPEED.
     * Wheels on odd places (a wheel on the head) just spin – weird is allowed.
     */
    drive(forward, turn) {
      for (const wh of wheels) {
        const v = TOP_SPEED * Math.max(-1, Math.min(1, forward + (wh.left ? -turn : turn) * 0.6));
        wh.joint.configureMotorVelocity((wh.sign * v) / wh.r, MOTOR_GRIP);
      }
      if (forward || turn) for (const e of list) e.body.wakeUp();
    },

    /** Turn the servo or claw finger of body `key` ('n:link') to an angle in radians. */
    aim(key, angle) {
      servos.get(key)?.configureMotorPosition(angle, SERVO_STIFF, SERVO_DAMP);
      list[0].body.wakeUp();
    },

    /** Remember the poses: call after every physics step. */
    remember,

    /** Move the meshes to the robot's pose between the last two steps (alpha 0–1). */
    sync(alpha) {
      for (let i = 0; i < list.length; i++) {
        const { b } = list[i], o = i * 7;
        b.node.position.set(before[o] + (after[o] - before[o]) * alpha, before[o + 1] + (after[o + 1] - before[o + 1]) * alpha,
          before[o + 2] + (after[o + 2] - before[o + 2]) * alpha);
        qa.fromArray(before, o + 3); qb.fromArray(after, o + 3);
        b.node.quaternion.slerpQuaternions(qa, qb, alpha);
      }
    },

    /** True when any piece has gone wild (NaN or flown off); the caller resets the robot and logs RA-F02. */
    isWild: () => list.some(e => w.isWild(e.body)),

    /** Put the robot back on its wheels at pos, turned by yaw, standing still. */
    reset(p = place.pos, turn = place.yaw) {
      for (const e of list) world.removeRigidBody(e.body);
      place = { pos: p, yaw: turn };
      create();
      remember(); before.set(after);
    },

    /** Take the robot out of the world (its joints go with it). */
    remove() { for (const e of list) world.removeRigidBody(e.body); },
  };
}
