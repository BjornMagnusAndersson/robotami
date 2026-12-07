// @ts-check
/* ---------------------------------------------------------------
   What a lesson sees in the test hall: one "look" after every physics
   step, read from the real game state – the robot (how upright it
   stands, where on the floor, where its front is – the middle of its
   nose, down on the floor: what the measuring tools follow,
   src/sim/measure.js), its claws (how far open, and whether a
   toy is in a claw's mouth – closing now would catch it), every toy
   (where it is, how upright it stands, whether a claw holds it or a
   fork carries it on its tines, how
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
   tower's balls land (chapter 7), whether its wheels are told to
   turn (a drive button held: the braking watch sees him let go,
   src/sim/brake.js), which of the hill's rolling marks the robot is set
   on and the one it was let go from (src/sim/roll.js), whether the speed switch is on the snail
   (src/ui/drive.js) – and, for the power lessons (chapter 9), what
   the power model has now (src/sim/power.js: every part that uses
   power and its state – no wire, sagging, tired, too hot … – every
   source with its Orka left, and what happened on this step: a part
   ran hot, a fuse rested, a source ran empty) and how much light falls
   on the robot (the shade, src/sim/shade.js) – and, for the throwing
   lessons (chapter 6), what the throwing arms and the throwing corner
   did on this step (src/sim/throw.js): balls let go, where thrown
   balls came down, the rings and bins they lit.
   The look is one object, filled again every step: nothing is made
   while the hall runs.
   In the lab (Tæknistofan, createLabLook) a lesson sees the robot on
   the grid – the square it stands on, which way it faces (whole
   quarter turns from the start square's way), the number strip's
   number there, whether it stands on the gold star – whether a crate
   has been pushed off its square, whether a crate stands on another
   one (stacked by the fork) or is up off the floor, and his row's runs: running now, a
   run that has just ended by itself (not stopped with ■), the blocks
   it ran and the square they lead to from where the run began (the
   plan, src/logic/program.js – a robot stopped short by the rim or a
   crate is not where its blocks lead).
   --------------------------------------------------------------- */
import { Quaternion, Vector3 } from 'three/webgpu';
import { hanging } from '../sim/limbs.js';
import { frontOf, frontOn } from '../sim/measure.js';
import { SQUARE } from '../logic/run.js';
import { plan } from '../logic/program.js';
import { LAYOUT as LAB, numberAt } from '../scenes/lab.js';

const BUMP = 0.5;                        // a lab crate this far (units) from where it was set out has been pushed
// a lab crate stands on another when its middle is this much higher than the other's (a crate is 2 high; the fork's tines
// may still lie between them) and no further than `across` from it over the floor (its middle over the other's top); it is
// up off the floor when its middle is `up` higher than when it stands
export const ON_TOP = { low: 1.6, high: 2.6, across: 1 };
const UP = 1;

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
 * tower's balls landed this step: the steps each fell (src/sim/drop.js), else null; slow() = true while the speed
 * switch is on the snail; power = the robot's power model (src/sim/power.js createPower: its users, sources and events
 * – lists it fills again every step, read as they are); light() = how much light falls on the robot this step
 * (src/sim/shade.js lightAt; 1 without the shade); hill = the hill's physics (src/sim/roll.js addHill: the mark the robot is
 * held on, the one it rolls from – or −1); throws = what the throwing arms and the throwing corner did on the step
 * (HallThrows – the hall fills it again every step, read as it is); arm() = the arm button he holds now (1 up, −1
 * down, 0 none – only while the gate has it awake: src/ui/drive.js steer); rival() = where Hannes's car in the next lane has its front
 * ({ x, z }, src/sim/rival.js), or null without one; seesaw() = the lesson seesaw's physics, or null (src/sim/seesaw.js). Returns { look, read(tick) }: read() fills
 * the look for this step and returns it.
 * @param {{ bot: any, built: Built, limbs: any, grab: any, toys: { toy: any, body: any }[], gain: (n: number) => number,
 *   table?: () => ({ angle: number, normal: { x: number, y: number, z: number } } | null), planet?: () => string,
 *   weight?: () => number | null, dropped?: () => ({ heavy: number, light: number } | null), slow?: () => boolean,
 *   power: { users: PowerUser[], sources: PowerSource[], events: { kind: string, n: number }[] }, light?: () => number,
 *   hill?: { mark: number, from: number }, throws?: HallThrows, arm?: () => number, rival?: () => ({ x: number, z: number } | null), seesaw?: () => SeesawLook | null }} options
 */
export function createLook({ bot, built, limbs, grab, toys, gain, table = () => null, planet = () => 'earth', weight = () => 0, dropped = () => null, slow = () => false, power, light = () => 1, hill = { mark: -1, from: -1 }, throws = { released: 0, landed: [], hits: [], bins: [] }, arm = () => 0, rival = () => null, seesaw = () => null }) {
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
    arm: 0,                                       // the arm button he holds: 1 up, −1 down, 0 none (whether the arm can move or not)
    mark: -1,                                     // the hill's mark it is held on (src/sim/roll.js): −1 when it is on none
    rolling: -1,                                  // …and the mark it was let go from, rolling on (−1: none)
    air: 0,                                       // how high its lowest piece is over the ground under it (src/sim/robot.js clearance: about 0 unless it flies)
    planet: 'earth',                              // the world the hall pulls like now (the gravity switch: 'earth', 'moon', 'mars')
    weight: /** @type {number | null} */ (0),     // what the scale holds up (src/sim/scale.js; 0 without it, null while all on it sleeps)
    drop: /** @type {{ heavy: number, light: number } | null} */ (null),   // the drop tower's balls landed this step: the steps each fell
    slow: false,                                  // the speed switch is on the snail (the arrows drive at half speed)
    claw: 0,                                      // how far its most open claw is open: 0 closed … 1 all the way (as told by the buttons, on its power)
    ready: false,                                 // a toy is in a claw's mouth: closing now catches it (src/sim/grab.js)
    toys: toys.map(({ toy }) => ({ kind: toy.kind, x: 0, y: 0, z: 0, up: 1, held: false, base: standingHeight(toy) })),   // up: as the robot's
    servos: servos.map(s => ({ n: s.n, powered: false, height: 0 })),   // height: of its tip (see the top)
    light: 1,                                     // how much light falls on it: 1 in the open, 0 in the shade
    power: { users: power.users, sources: power.sources, events: power.events },   // the power model as it is now (its own lists)
    throws,                                       // what the throwing arms and the corner did on this step (the hall's own object)
    seesaw: /** @type {SeesawLook | null} */ (null),   // the lesson seesaw (src/sim/seesaw.js), while its lesson has it out
    rival: /** @type {{ x: number, z: number } | null} */ (null),   // where Hannes's car in the next lane has its front (a race: src/sim/rival.js)
  };
  const held = new Set(), p = new Vector3(), q = new Quaternion(), main = new Quaternion();
  const UP = { x: 0, y: 1, z: 0 };
  const { ahead } = frontOf(built), spot = { x: 0, z: 0 };   // (spot: where its front is, filled every step)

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
      const front = frontOn(bot.main, ahead, spot);
      look.fx = front.x; look.fz = front.z;
      look.air = Math.min(bot.clearance(), 99);
      look.going = bot.going;
      look.arm = arm();
      look.seesaw = seesaw();
      look.rival = rival();
      look.mark = hill.mark;
      look.rolling = hill.from;
      look.planet = planet();
      look.weight = weight();
      look.drop = dropped();
      look.slow = slow();
      look.light = light();
      look.claw = 0;
      for (const j of limbs.joints.claw) if (j.span) look.claw = Math.max(look.claw, j.at / j.span);
      look.ready = !!grab?.ready;
      held.clear();
      for (const tool of grab?.tools ?? []) if (tool.joint) held.add(tool.held);
      for (const fork of grab?.forks ?? []) if (fork.joint) held.add(fork.carrying);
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

/** An angle brought into −π … π (the short way round). */
const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

/**
 * Make the look for a robot in the lab. bot = the robot in physics (src/sim/robot.js), crates = the lesson's crates in
 * physics ([{ toy, body }], src/sim/toys.js list: toy.pos is where each was set out; stack: the crate another stands on,
 * by its place in this list), goal = the gold star's square ({ c, r }), or null. Returns { look,
 * read(tick, running, ended, ran) }: read() fills the look for this step – running: his row runs now, ended: a run ended
 * by itself on this step, ran: the blocks of the last run – and returns it.
 * @param {{ bot: any, crates: { toy: { pos: number[] }, body: any }[], goal: { c: number, r: number } | null }} options
 */
export function createLabLook({ bot, crates, goal }) {
  /** @type {LabLook} */
  const look = { tick: 0, square: { c: 0, r: 0 }, facing: 0, number: -1, onGoal: false, bumped: false, stack: -1, lifted: false, running: false, ended: false, ran: [], plan: { c: 0, r: 0 } };
  const at = { x: 0, z: 0 };
  return {
    look,
    /**
     * Fill the look for physics step `tick` and return it.
     * @param {number} tick
     * @param {boolean} running
     * @param {boolean} ended
     * @param {Block[]} ran
     */
    read(tick, running, ended, ran) {
      bot.standing(at);
      const r = bot.main.rotation(), heading = Math.atan2(2 * (r.x * r.z + r.w * r.y), 1 - 2 * (r.x * r.x + r.y * r.y));
      if (running && !look.running) {                     // a run begins: where its blocks lead from here
        const end = plan(ran, { x: at.x, z: at.z, heading }).at(-1);
        look.plan.c = Math.round(end.x / SQUARE);
        look.plan.r = Math.round(end.z / SQUARE);
      }
      look.tick = tick;
      look.square.c = Math.round(at.x / SQUARE);           // (the square it stands in: squareOf, src/logic/program.js – filled in, nothing made)
      look.square.r = Math.round(at.z / SQUARE);
      look.facing = (((Math.round(wrap(heading - LAB.spawn.yaw) / (Math.PI / 2))) % 4) + 4) % 4;
      look.number = numberAt(look.square);
      look.onGoal = !!goal && look.square.c === goal.c && look.square.r === goal.r;
      look.bumped = crates.some(({ toy, body }) => { const t = body.translation(); return Math.hypot(t.x - toy.pos[0], t.z - toy.pos[2]) > BUMP; });
      look.stack = -1;
      look.lifted = false;
      for (const { toy, body } of crates) {
        const t = body.translation();
        look.lifted ||= t.y > toy.pos[1] + UP;
        crates.forEach(({ body: under }, i) => {
          const u = under.translation(), up = t.y - u.y;
          if (under !== body && up >= ON_TOP.low && up <= ON_TOP.high && Math.hypot(t.x - u.x, t.z - u.z) <= ON_TOP.across) look.stack = i;
        });
      }
      look.running = running;
      look.ended = ended;
      look.ran = ran;
      return look;
    },
  };
}
