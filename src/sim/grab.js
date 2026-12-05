// @ts-check
/* ---------------------------------------------------------------
   Picking things up with a claw or a gripper (a "tool": a part with
   fingers). Real physics does the lifting; the game does the fiddly
   part (D-077):
   - it watches where each tool's middle is (between its fingers) and
     what lies on the floor under it (src/gfx/aim.js draws a ring there);
   - the nearest toy within reach of a tool is its target (it glows),
     one at a time for the whole robot. A toy that can only be held
     across its length (a pin) is no target while the fingers would
     close along it – that is real: they can't get round it that way;
     nor is a toy wider every way than the tool's knuckles are apart
     (a crate for a claw, the big ball): its fingers never get round it;
   - when the fingers close on a toy in the tool's mouth, it is caught:
     drawn gently to the middle while they close, and once they squeeze
     it from both sides it is held there (a ball joint at the tool's
     middle) until the fingers open again. It can't slip out any more,
     yet it still turns in the fingers when it is knocked, as a held
     thing does – and its weight still hangs on the tool, so a heavy
     thing far out still strains the servo and can tip the robot over.
     Fingers that close without squeezing it (too big, too thin, or
     resting on top of it) don't hold it: that is real too.
   It only reads the arm and claw (src/sim/limbs.js), so the drive
   buttons and the program blocks grab the same way.
   Everything counts physics steps, never the clock: the same moves
   always grab the same way (replays, tests).
   --------------------------------------------------------------- */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { hanging } from './limbs.js';

export const GRAB = {
  reach: 2,                    // units: a toy this near a tool's middle is in reach (the nearest one glows)
  // units: …and it is in the tool's mouth – where closing the fingers catches it – when it is this near its middle, and
  // no further than `mouth` from it the way the fingers close (between them; a pin further to the side is under a finger)
  snap: 0.9,
  mouth: 0.45,
  window: 30,                  // steps (½ s) after the fingers were last told to close in which a grip can still take hold
  nudge: 8,                    // a caught toy comes 1/8 of the rest of the way to the tool's middle each step, until held
  // units: a finger this near a toy is closed round it. A claw's closed fingers cage a pin's post with 0.1 to 0.22 to
  // spare on each side (the pin hangs on its belly); a gripper's jaws close no nearer than 0.4 to a pin: it falls through
  touch: 0.3,
  // two fingers squeeze a toy when, under each of them, its surface faces that finger along the way they close – at
  // least this much (cosine: within 60°). Two fingertips resting on a crate's top don't squeeze it
  squeeze: 0.5,
  along: 0.7,                  // a toy held across its length can't be held when the fingers close more along it than this (cosine)
  // while he aims at a toy the drive buttons go at this share of their speed, so he can line up (a fifth-of-a-second
  // tap moves the robot about half a unit – the tool's mouth is 0.9 across – where at full speed it moves 0.7): while
  // a toy glows, and while a lowered tool comes up to one it could hold – within `lead` units (across the floor) of it,
  // so a robot driven in at full speed (7 units/s) has slowed down by the time the toy glows instead of knocking it
  // over (its gearbox takes about a unit and a half to slow). Only then: a robot that goes slow whenever its arm is
  // down is a rule he can't see (KID-REVIEW #11)
  creep: 0.3,
  low: 3.6,                    // units: a tool on an arm this near the ground under it is lowered
  lead: 4.5,                   // units: (see creep)
  look: 40,                    // units: how far down the ground under a tool is looked for
};
const MIDDLE = { line: [[0, 0, 0], [0, 0, 0]], round: 0 };   // where a toy without its own `grab` is held: by its middle

/**
 * How wide a toy is its narrowest way across (units), from its shape (src/sim/world.js addLoose): a box's smallest
 * side, a ball's or a cylinder's width. A toy of several shapes (a pin) gives 0: it is held by its slim part along its
 * grab line, which GRAB.along looks after.
 * @param {any} shape
 */
const narrowest = shape => (Array.isArray(shape) ? 0 : shape.type === 'box' ? Math.min(...shape.size) : 2 * shape.r);

/**
 * The tools of a built robot: one per part with fingers. Each: n (the part), palm (the key of the body the fingers
 * hang on), fingers (their keys), grip (the middle between the fingers as built, in the palm body's own frame), armed
 * (it hangs on a servo that lifts: it can be lowered to the ground) and widest (how far apart its two fingers' knuckles
 * are: it can never close round a toy wider than that every way; Infinity for a tool with another number of fingers).
 * @param {Built} built
 * @param {{ joints: { arm: { key: string, lifts: boolean }[], claw: { key: string, n: number }[] } }} limbs
 */
export function toolsOf(built, limbs) {
  const byPart = new Map();
  for (const j of limbs.joints.claw) byPart.set(j.n, [...(byPart.get(j.n) ?? []), j.key]);
  const at = new Vector3(), m = new Matrix4();
  return [...byPart].map(([n, fingers]) => {
    const bodies = fingers.map(key => built.bodies.find(b => b.key === key)), palm = bodies[0].parent;
    const grip = new Vector3();
    let count = 0;
    for (const b of bodies) for (const c of b.colliders) { grip.add(at.setFromMatrixPosition(m.multiplyMatrices(b.frame, c.matrix))); count++; }
    grip.divideScalar(count).applyMatrix4(m.copy(built.bodies.find(b => b.key === palm).frame).invert());
    const armed = limbs.joints.arm.some(j => j.lifts && hanging(built, j.key).some(b => b.key === palm));
    const knuckles = bodies.map(b => new Vector3().setFromMatrixPosition(b.frame));
    const widest = knuckles.length === 2 ? knuckles[0].distanceTo(knuckles[1]) : Infinity;
    return { n, palm, fingers, grip, armed, widest };
  });
}

/**
 * Grabbing for robot `bot` (src/sim/robot.js) in physics world `w`: built = what buildRobot made, limbs = its arms and
 * claws (src/sim/limbs.js), toys = [{ toy, body }] (src/sim/toys.js list; toy.grab = where a tool may hold it: { line:
 * two points in its own frame (none: its middle), round: how far off that line (none: 0) }). Call step() after every
 * physics step. Returns { tools, step(), letGo(), reset(), target, ready, creep }: tools[i] adds { at (Vector3: its
 * middle now), ground (the height of the fixed ground under it, −Infinity: none) and normal (the way that faces), held
 * (the toy it has caught or holds, −1: none), joint (set once it holds it), target (the nearest toy it could hold, in
 * reach, −1: none), ready (that toy is in its mouth: closing now catches it) }; target = the toy that glows (the
 * nearest of the tools' targets, −1: none), ready = closing the fingers now would catch it.
 * @param {any} w
 * @param {any} bot
 * @param {Built} built
 * @param {any} limbs
 * @param {{ toy: any, body: any, away?: boolean }[]} toys   (away: a prize not in the hall now – never grabbed)
 */
export function createGrab(w, bot, built, limbs, toys) {
  const { RAPIER, world } = w;
  const fingersOf = new Map(limbs.joints.claw.map(j => [j.key, j]));
  // per tool, what changes as it plays: its middle now, the ground under it, how closed its fingers are told to be,
  // the step they were last told to close, the toy it has caught or holds (and its joint once held fast), the toy it reached for
  const tools = toolsOf(built, limbs).map((t, index) => ({
    ...t, index, at: new Vector3(), ground: -Infinity, closed: 0, closedAt: -Infinity, held: -1, joint: null, trying: -1,
    across: new Vector3(),     // the way its fingers close (from the last finger to the first), when it has two
    normal: new Vector3(0, 1, 0),   // the way the ground under it faces
    target: -1, gap: Infinity, ready: false,   // the nearest toy it could hold, in reach (−1: none), how far from its middle, in its mouth
  }));
  const held = new Set();      // the toys held now
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  const p = new Vector3(), a = new Vector3(), b = new Vector3(), d = new Vector3(), q = new Quaternion(), r = new Quaternion();
  let tick = 0, fresh = true;
  const state = { target: -1, ready: false, creep: false };
  /** @type {{ kind: string, toy: string, tool: number }[]} */
  const events = [];

  /** Body `body`'s pose applied to point v (in its own frame), written into out. */
  function toWorld(body, v, out) {
    const t = body.translation(), o = body.rotation();
    return out.copy(v).applyQuaternion(q.set(o.x, o.y, o.z, o.w)).add(p.set(t.x, t.y, t.z));
  }

  /**
   * The place on toy i nearest to `point` where a tool may hold it (written into a): on its grab line, or up to `round`
   * off it towards the point. The line's direction goes into d (zero for a toy held by its middle). Returns the distance.
   */
  function nearest(i, point) {
    const { toy, body } = toys[i], { line: [from, to] = MIDDLE.line, round = 0 } = toy.grab ?? MIDDLE;
    toWorld(body, a.set(from[0], from[1], from[2]), a);
    toWorld(body, b.set(to[0], to[1], to[2]), b);
    d.subVectors(b, a);
    const len = d.lengthSq(), t = len ? Math.max(0, Math.min(1, b.subVectors(point, a).dot(d) / len)) : 0;
    a.addScaledVector(d, t);
    if (len) d.divideScalar(Math.sqrt(len));
    const off = a.distanceTo(point), towards = Math.min(round, off);
    if (off > 0) a.lerp(point, towards / off);
    return off - towards;
  }

  /**
   * Find the nearest free toy tool `tool` could hold (its fingers can get round it) within reach: its index and distance
   * go into tool.target and tool.gap (−1 and Infinity: none), and tool.ready says whether it is in the tool's mouth.
   */
  function aimOf(tool) {
    tool.target = -1; tool.gap = Infinity; tool.ready = false;
    for (let i = 0; i < toys.length; i++) {
      if (held.has(i) || toys[i].away) continue;
      const c = toys[i].body.translation();
      if (Math.abs(c.x - tool.at.x) > GRAB.reach + 2 || Math.abs(c.z - tool.at.z) > GRAB.reach + 2) continue;   // far off: skip the sums
      if (narrowest(toys[i].toy.shape) > tool.widest) continue;                // too wide for its fingers every way
      const gap = nearest(i, tool.at), two = tool.fingers.length === 2;
      if (gap >= Math.min(tool.gap, GRAB.reach) || (two && Math.abs(d.dot(tool.across)) > GRAB.along)) continue;
      tool.target = i; tool.gap = gap;
      tool.ready = gap < GRAB.snap && (!two || Math.abs(b.subVectors(a, tool.at).dot(tool.across)) < GRAB.mouth);
    }
  }

  /** True when a toy that `tool` could hold (in the hall, not held, not too wide for it) is within GRAB.lead of it across the floor. */
  function comingUp(tool) {
    for (let i = 0; i < toys.length; i++) {
      if (held.has(i) || toys[i].away || narrowest(toys[i].toy.shape) > tool.widest) continue;
      const c = toys[i].body.translation();
      if (Math.hypot(c.x - tool.at.x, c.z - tool.at.z) < GRAB.lead) return true;
    }
    return false;
  }

  /**
   * True when finger `key` is within GRAB.touch of toy i; the way the toy's surface faces at the nearest spot goes into
   * `side` (out of the toy, towards the finger).
   */
  function touch(key, i, side) {
    const finger = bot.body(key), toy = toys[i].body;
    let best = GRAB.touch;
    for (let f = 0; f < finger.numColliders(); f++) {
      for (let k = 0; k < toy.numColliders(); k++) {
        const contact = toy.collider(k).contactCollider(finger.collider(f), best);
        if (contact && contact.distance < best) { best = contact.distance; side.set(contact.normal1.x, contact.normal1.y, contact.normal1.z); }
      }
    }
    return best < GRAB.touch;
  }

  /** True when a finger of `tool` touches toy i (it is caught). */
  const caught = (tool, i) => tool.fingers.some(key => touch(key, i, a));

  /**
   * True when `tool` grips toy i: every finger touches it – and a tool with two fingers squeezes it between them (see
   * GRAB.squeeze; `across` runs from the second finger to the first).
   */
  function grips(tool, i) {
    if (!tool.fingers.every((key, k) => touch(key, i, k ? b : a))) return false;
    return tool.fingers.length !== 2 || (a.dot(tool.across) > GRAB.squeeze && b.dot(tool.across) < -GRAB.squeeze);
  }

  /** How fast the point of `body` at world point `at` moves, written into out. */
  function speedAt(body, at, out) {
    const v = body.linvel(), s = body.angvel(), c = body.worldCom();
    return out.set(s.x, s.y, s.z).cross(b.set(at.x - c.x, at.y - c.y, at.z - c.z)).add(b.set(v.x, v.y, v.z));
  }

  /**
   * Draw the toy tool `tool` caught one step nearer its middle: it moves and turns with the tool, and its grab line
   * comes 1/GRAB.nudge of the rest of the way to the tool's middle.
   */
  function nudge(tool) {
    const toy = toys[tool.held].body, palm = bot.body(tool.palm), c = toy.worldCom();
    nearest(tool.held, tool.at);
    const gap = p.subVectors(tool.at, a).divideScalar(GRAB.nudge * world.timestep);
    speedAt(palm, a.set(c.x, c.y, c.z), d).add(gap);
    toy.setLinvel({ x: d.x, y: d.y, z: d.z }, true);
    const s = palm.angvel();
    toy.setAngvel({ x: s.x, y: s.y, z: s.z }, true);
  }

  /**
   * Hold the toy tool `tool` caught: a ball joint ties the spot of it at the tool's middle to the palm, so it can't
   * slip out but can still turn in the fingers (they hold it as they touch it).
   */
  function fasten(tool) {
    const toy = toys[tool.held].body, tt = toy.translation(), to = toy.rotation();
    r.set(to.x, to.y, to.z, to.w).invert();
    const anchor = p.set(tool.at.x - tt.x, tool.at.y - tt.y, tool.at.z - tt.z).applyQuaternion(r);   // the tool's middle in the toy's frame
    const data = RAPIER.JointData.spherical({ x: tool.grip.x, y: tool.grip.y, z: tool.grip.z }, { x: anchor.x, y: anchor.y, z: anchor.z });
    tool.joint = world.createImpulseJoint(data, bot.body(tool.palm), toy, true);
  }

  /** Tool `tool` lets go of what it holds or has caught (its joint goes; the toy falls freely). */
  function release(tool) {
    if (tool.held < 0) return;
    if (tool.joint) world.removeImpulseJoint(tool.joint, true);
    toys[tool.held].body.wakeUp();
    held.delete(tool.held);
    tool.held = -1; tool.joint = null;
  }

  /**
   * One step of a tool that has caught a toy but doesn't hold it fast yet: once every finger is closed round it, it is
   * held fast ('grab'); until then it is drawn to the middle while the fingers close – and if they have stopped
   * closing for GRAB.window steps without closing round it (it is too thin for them, or got away), it is let go.
   */
  function catching(tool) {
    if (grips(tool, tool.held)) {
      events.push({ kind: 'grab', toy: toys[tool.held].toy.kind, tool: tool.index });
      fasten(tool);
    } else if (tick - tool.closedAt > GRAB.window) {
      tool.trying = tool.held;                                     // a miss (said below, like any other)
      release(tool);
    } else nudge(tool);
  }

  return {
    tools,

    /**
     * After every physics step: where each tool is and what is under it; fingers told to open let go; fingers that
     * closed on a toy near the middle hold it; the target and whether the robot should creep. Returns this step's
     * events: [{ kind: 'grab' | 'drop' | 'miss', toy: its kind, tool: which tool }] (a miss: the fingers closed while
     * a toy was in reach, and didn't get it). The list is used again next step: read it before then.
     */
    step() {
      tick++;
      events.length = 0;
      state.target = -1; state.ready = false; state.creep = false;
      let near = Infinity;
      for (const tool of tools) {
        const palm = bot.body(tool.palm);
        toWorld(palm, tool.grip, tool.at);
        ray.origin.x = tool.at.x; ray.origin.y = tool.at.y; ray.origin.z = tool.at.z;
        const hit = world.castRayAndGetNormal(ray, GRAB.look, true, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC);   // fixed ground only
        tool.ground = hit ? tool.at.y - hit.timeOfImpact : -Infinity;
        if (hit) tool.normal.set(hit.normal.x, hit.normal.y, hit.normal.z);
        if (tool.fingers.length === 2) {
          const one = bot.body(tool.fingers[0]).translation(), two = bot.body(tool.fingers[1]).translation();
          tool.across.set(one.x - two.x, one.y - two.y, one.z - two.z).normalize();
        }
        // how closed the fingers are told to be: less than last step = closing, more = opening (it lets go)
        let closed = 0;
        for (const key of tool.fingers) closed -= fingersOf.get(key).at;
        if (!fresh && closed > tool.closed) {
          if (tick - tool.closedAt > 1) tool.trying = -1;            // a new grip begins
          tool.closedAt = tick;
        }
        if (!fresh && closed < tool.closed && tool.held >= 0) {
          if (tool.joint) events.push({ kind: 'drop', toy: toys[tool.held].toy.kind, tool: tool.index });
          release(tool);
        }
        tool.closed = closed;
        if (tool.held >= 0 && w.isWild(toys[tool.held].body)) release(tool);
        if (tool.held >= 0 && !tool.joint) catching(tool);
        tool.target = -1; tool.gap = Infinity; tool.ready = false;
        if (tool.held >= 0) continue;

        aimOf(tool);
        if (tool.armed && tool.at.y - tool.ground < GRAB.low && comingUp(tool)) state.creep = true;
        const i = tool.target, gap = tool.gap;
        const closing = tick - tool.closedAt <= GRAB.window;
        if (closing && tool.trying < 0 && i >= 0) tool.trying = i;   // what he reached for when the fingers began to close
        if (closing && tool.ready && caught(tool, i)) {               // a finger closes on it in the mouth
          tool.held = i; tool.trying = -1;
          held.add(i);
          catching(tool);
          if (tool.held >= 0) continue;
        }
        if (!closing && tool.trying >= 0) { events.push({ kind: 'miss', toy: toys[tool.trying].toy.kind, tool: tool.index }); tool.trying = -1; }
        if (gap < near) { near = gap; state.target = i; state.ready = tool.ready; }
      }
      if (state.target >= 0) state.creep = true;
      fresh = false;
      return events;
    },

    /** Every tool lets go (the toys are about to be put back, or the robot is). */
    letGo() { for (const tool of tools) release(tool); },

    /** The robot was put back as built: nothing is held, and the fingers' places are read afresh (no grip from the jump). */
    reset() {
      for (const tool of tools) { release(tool); tool.closedAt = -Infinity; tool.trying = -1; }
      fresh = true;
    },

    /** The toy that glows now (an index into toys), −1 for none. */
    get target() { return state.target; },
    /** True when the target is near enough that closing the fingers now would hold it. */
    get ready() { return state.ready; },
    /** True when the robot should creep: a toy glows, or a lowered tool comes up to one (he is lining up to grab it). */
    get creep() { return state.creep; },
  };
}
