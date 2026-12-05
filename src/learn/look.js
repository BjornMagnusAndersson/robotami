// @ts-check
/* ---------------------------------------------------------------
   What a lesson sees in the test hall: one "look" after every physics
   step, read from the real game state – the robot (how upright it
   stands, where on the floor, where its front is – the middle of its
   nose, down on the floor: what the measuring tools follow,
   src/sim/measure.js), its claws (how far open, and whether a
   toy is in a claw's mouth – closing now would catch it), every toy
   (where it is, how upright it stands, whether a claw holds it, how
   high its middle is when it stands on the floor) and every servo (whether
   it has power, and how high its tip is: the piece it carries farthest
   from its axis – the end of the arm, the claw – measured in the
   robot's own frame, so driving over the hill or leaning doesn't count
   as lifting; an arm that only twists round itself keeps its height).
   The lesson checks (src/learn/checks.js) only read looks, so the test
   hall (src/scenes/testdrive.js) and the Node tests that play the
   lessons feed them the same thing. With the tilt table out
   (src/sim/tilt.js) the look also says how far the table is tilted
   and how far the robot leans from the table's own up (on the floor:
   from straight up) – what the tilt meter reads. It also says which
   world the hall pulls like, how high the robot flies (the jump
   watch, src/sim/jump.js), what the scale holds up and when the drop
   tower's balls land (chapter 7) – and whether its wheels are told to
   turn (a drive button held: the braking watch sees him let go,
   src/sim/brake.js).
   The look is one object, filled again every step: nothing is made
   while the hall runs.
   --------------------------------------------------------------- */
import { Quaternion, Vector3 } from 'three/webgpu';
import { hanging } from '../sim/limbs.js';
import { frontOf } from '../sim/measure.js';

/**
 * How high a toy's middle is when it stands on the floor (units): half a box's height, a ball's radius, half a pin's
 * post.
 * @param {{ shape: any }} toy
 */
export function standingHeight({ shape }) {
  const s = Array.isArray(shape) ? shape[0] : shape;
  return s.type === 'box' ? s.size[1] / 2 : s.type === 'ball' ? s.r : s.h / 2;
}

/**
 * Make the look for a robot in the test hall. bot = the robot in physics (src/sim/robot.js), built = what buildRobot
 * made, limbs = its arms and claws (src/sim/limbs.js), grab = its grabbing (src/sim/grab.js), toys = [{ toy, body }]
 * (src/sim/toys.js list), gain(n) = how well part n works on its power now (0 = none), table() = the tilt table in the
 * world now (src/sim/tilt.js addTable), or null; planet() = the world the gravity switch is on; weight() = what the
 * scale holds up this step (src/sim/scale.js read: 0 without it, null while all on it sleeps); dropped() = the drop
 * tower's balls landed this step: the steps each fell (src/sim/drop.js), else null. Returns { look, read(tick) }:
 * read() fills the look for this step and returns it.
 * @param {{ bot: any, built: Built, limbs: any, grab: any, toys: { toy: any, body: any }[], gain: (n: number) => number,
 *   table?: () => ({ angle: number, normal: { x: number, y: number, z: number } } | null), planet?: () => string,
 *   weight?: () => number | null, dropped?: () => ({ heavy: number, light: number } | null) }} options
 */
export function createLook({ bot, built, limbs, grab, toys, gain, table = () => null, planet = () => 'earth', weight = () => 0, dropped = () => null }) {
  // per servo: the piece it carries farthest from its axis (the arm's tip, the claw), where it sits in its body
  const servos = limbs.joints.arm.map(j => {
    const body = built.bodies.find(b => b.key === j.key), pivot = new Vector3().setFromMatrixPosition(body.frame);
    const axis = body.joint.axis.clone().normalize(), p = new Vector3(), at = new Vector3();
    let tip = null, far = -1;
    for (const b of hanging(built, j.key)) {
      for (const c of b.colliders) {
        at.setFromMatrixPosition(c.matrix);
        p.setFromMatrixPosition(b.frame).add(at).sub(pivot);
        const lever = p.addScaledVector(axis, -p.dot(axis)).length();
        if (lever > far) { far = lever; tip = { key: b.key, at: at.clone() }; }
      }
    }
    return { n: j.n, tip };
  });
  const look = {
    tick: 0,
    up: 1,                                        // how upright the robot stands: 1 = upright, 0 = on its side
    x: 0, z: 0,                                   // where its main body is over the floor (the hall's squares meter follows the same point)
    fx: 0, fz: 0,                                 // where its front is over the floor (its nose's middle, `ahead` in front of the main body)
    table: 0,                                     // how far the tilt table is tilted (degrees; 0 without it)
    lean: 0,                                      // how far the robot leans from the table's up – or, without it, from straight up (degrees)
    going: false,                                 // its wheels are told to turn (a drive button held): false from the step he lets go
    air: 0,                                       // how high its lowest piece is over the ground under it (src/sim/robot.js clearance: about 0 unless it flies)
    planet: 'earth',                              // the world the hall pulls like now (the gravity switch: 'earth', 'moon', 'mars')
    weight: /** @type {number | null} */ (0),     // what the scale holds up (src/sim/scale.js; 0 without it, null while all on it sleeps)
    drop: /** @type {{ heavy: number, light: number } | null} */ (null),   // the drop tower's balls landed this step: the steps each fell
    claw: 0,                                      // how far its most open claw is open: 0 closed … 1 all the way (as told by the buttons, on its power)
    ready: false,                                 // a toy is in a claw's mouth: closing now catches it (src/sim/grab.js)
    toys: toys.map(({ toy }) => ({ kind: toy.kind, x: 0, y: 0, z: 0, up: 1, held: false, base: standingHeight(toy) })),   // up: as the robot's
    servos: servos.map(s => ({ n: s.n, powered: false, height: 0 })),   // height: of its tip (see the top)
  };
  const held = new Set(), p = new Vector3(), q = new Quaternion(), main = new Quaternion();
  const UP = { x: 0, y: 1, z: 0 };
  const { ahead } = frontOf(built);

  /** How high servo s's tip is now, in the robot's own frame (up from the main body's middle, along its up). */
  function tipHeight(s) {
    const t = bot.main.translation(), r = bot.main.rotation(), body = bot.body(s.tip.key), bt = body.translation(), br = body.rotation();
    p.copy(s.tip.at).applyQuaternion(q.set(br.x, br.y, br.z, br.w));
    p.x += bt.x - t.x; p.y += bt.y - t.y; p.z += bt.z - t.z;
    return p.applyQuaternion(main.set(r.x, r.y, r.z, r.w).invert()).y;
  }

  return {
    look,
    /** Fill the look for physics step `tick` and return it. @param {number} tick */
    read(tick) {
      look.tick = tick;
      const r = bot.main.rotation(), t = bot.main.translation();
      look.up = 1 - 2 * (r.x * r.x + r.z * r.z);
      look.x = t.x; look.z = t.z;
      const under = table(), n = under?.normal ?? UP;               // the robot's up (0, 1, 0) turned by its rotation, against the table's
      const along = 2 * (r.x * r.y - r.w * r.z) * n.x + look.up * n.y + 2 * (r.y * r.z + r.w * r.x) * n.z;
      look.table = under?.angle ?? 0;
      look.lean = (Math.acos(Math.max(-1, Math.min(1, along))) * 180) / Math.PI;
      const ax = 2 * (r.x * r.z + r.w * r.y), az = 1 - 2 * (r.x * r.x + r.y * r.y), flat = Math.hypot(ax, az) || 1;   // its +Z (ahead) over the floor
      look.fx = t.x + ahead * ax / flat; look.fz = t.z + ahead * az / flat;
      look.air = Math.min(bot.clearance(), 99);
      look.going = bot.going;
      look.planet = planet();
      look.weight = weight();
      look.drop = dropped();
      look.claw = 0;
      for (const j of limbs.joints.claw) if (j.span) look.claw = Math.max(look.claw, j.at / j.span);
      look.ready = !!grab?.ready;
      held.clear();
      for (const tool of grab?.tools ?? []) if (tool.joint) held.add(tool.held);
      toys.forEach(({ body }, i) => {
        const t = body.translation(), q = body.rotation(), seen = look.toys[i];
        seen.x = t.x; seen.y = t.y; seen.z = t.z; seen.held = held.has(i);
        seen.up = 1 - 2 * (q.x * q.x + q.z * q.z);
      });
      servos.forEach((s, i) => {
        look.servos[i].powered = gain(s.n) > 0;
        look.servos[i].height = tipHeight(s);
      });
      return look;
    },
  };
}
