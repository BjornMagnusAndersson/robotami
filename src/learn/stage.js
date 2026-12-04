// @ts-check
/* ---------------------------------------------------------------
   Setting a lesson's stage (LEARNING §2, D-077: the game does the
   fiddly parts):
   - the robot: his own, or one of Hannes's ready robots (EXAMPLES) –
     a lesson robot is lent to the workbench (src/workshop/bench.js
     lend) and never saved; a lesson that needs a tool on an arm uses
     the starter robot when his own has none (Hannes lends it);
   - the toys: a lesson moves a few of the hall's own toys (the last of
     their kind, so the bowling pins stay a triangle) to where the
     lesson needs them – under the robot's claw, a few squares ahead of
     it, or a spot in the hall. "Where the claw comes down" is worked
     out from the robot itself (toolSpot), so a crate is in reach of
     whatever arm he built.
   Plain data and sums: tested in Node.
   --------------------------------------------------------------- */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { starterRobot } from '../parts/starter.js';
import { hanging, upAndDown } from '../sim/limbs.js';
import { toolsOf } from '../sim/grab.js';
import { reachBelow } from '../sim/robot.js';
import { addPart } from '../workshop/edit.js';

/** A copy of the starter robot changed by fn(data), under a lesson robot's id (never saved: lent, see the top). */
function fromStarter(id, fn) {
  const data = starterRobot();
  data.id = `lesson-${id}`;
  fn(data);
  return data;
}

/**
 * Hannes's ready robots for lessons (plain saved-robot data, a fresh copy each time). The key is used by the lesson
 * records ('example:<key>'); nothing of them is saved.
 */
export const EXAMPLES = {
  /** S2: the starter without its claw, its arm on the servo's top ring – it pokes straight out and only twists round itself. */
  diskArm: () => fromStarter('disk-arm', d => {
    d.parts = d.parts.filter(p => p.n !== 6);
    d.parts[4].on = [4, 'disk'];
    d.wires = d.wires.filter(w => w.to !== 6);
  }),
  /** S4: the starter with the servo's wire missing – the arm can't move. */
  noWire: () => fromStarter('no-wire', d => { d.wires = d.wires.filter(w => w.to !== 4); }),
  /** S4 at band 3: the starter with neither the servo's nor the claw's wire – the arm and the claw can't move. */
  noWires: () => fromStarter('no-wires', d => { d.wires = d.wires.filter(w => w.to === 1); }),
  /** S5: the starter with a long arm and a gripper turned to close across a crate – it tips over when it lifts one. */
  longReach: () => fromStarter('long-reach', d => {
    d.parts[4].part = 'arm-long';
    Object.assign(d.parts[5], { part: 'gripper', turn: 1 });
  }),
};

/**
 * Ready parts Hannes puts on a lesson robot for him when he asks for the last hint (D-077: a way past any wall): each
 * kit gives the robot with its parts added on the sockets it names that are still free (a socket he used already is
 * left as it is). The robot stays lent: nothing is saved.
 */
export const BORROW = {
  /** S5: a battery on the chassis's right and one on the brain's right – the side away from the arm – as a counterweight. */
  counterweight: robot => [[1, 'right'], [2, 'right']].reduce((r, on) => addPart(r, { part: 'power-aa', on: /** @type {[number, string]} */ (on) }).robot, robot),
};

/** The servo-type joints of a built robot, as the grab help reads them (without physics): key, part n, whether it lifts. */
const armsOf = built => built.bodies.filter(b => b.joint?.link.joint === 'servo')
  .map(b => ({ key: b.key, n: b.joint.n, lifts: upAndDown(built, b).lifts }));
/** The fingers of a built robot, as the grab help reads them. */
const fingersOf = built => built.bodies.filter(b => b.joint?.link.joint === 'finger').map(b => ({ key: b.key, n: b.joint.n }));

/** True when a built robot has a tool (claw or gripper) on an arm that lifts: it can pick things up. @param {Built} built */
export const canLift = built => toolsOf(built, { joints: { arm: armsOf(built), claw: fingersOf(built) } }).some(t => t.armed);

/**
 * The robot a lesson's stage asks for: 'his' (his robot, as it is – or, when the stage `needs: 'lift'` and his robot
 * can't pick anything up, the starter, lent), 'starter', or 'example:<key>' (EXAMPLES). Returns { robot, lent }:
 * lent = it is not his (lent to the workbench, never saved).
 * @param {{ robot: string, needs?: string }} stage
 * @param {SavedRobot} his
 * @param {(robot: SavedRobot) => Built} build
 */
export function lessonRobot(stage, his, build) {
  if (stage.robot.startsWith('example:')) return { robot: EXAMPLES[stage.robot.slice(8)](), lent: true };
  if (stage.robot === 'starter' || (stage.needs === 'lift' && !canLift(build(his)))) return { robot: fromStarter('starter', () => {}), lent: true };
  return { robot: his, lent: false };
}

const ROUND = 2 * Math.PI, LOOK = 0.01;   // toolSpot: how far round a servo may be looked, and radians per look

/**
 * Where a built robot's first tool on a lifting arm comes down to `height` over the floor as its arm is lowered (the
 * robot standing as addRobot puts it, facing +Z): { x, z } in the robot's own frame, or null when it has no such
 * tool or the arm never gets that low. Worked out by turning what the servo carries round its axis, from up towards
 * down, in small steps – no physics.
 * @param {Built} built
 * @param {number} height
 */
export function toolSpot(built, height) {
  const arms = armsOf(built), tool = toolsOf(built, { joints: { arm: arms, claw: fingersOf(built) } }).find(t => t.armed);
  if (!tool) return null;
  const arm = arms.find(a => a.lifts && hanging(built, a.key).some(b => b.key === tool.palm));
  const body = built.bodies.find(b => b.key === arm.key), { up, down } = upAndDown(built, body);
  const pivot = new Vector3().setFromMatrixPosition(body.frame), axis = body.joint.axis.clone().normalize();
  const grip = tool.grip.clone().applyMatrix4(built.bodies.find(b => b.key === tool.palm).frame).sub(pivot);
  const lift = reachBelow(built), q = new Quaternion(), at = new Vector3();
  const dir = down < up ? -1 : 1;
  for (let turned = 0; turned <= Math.min(ROUND, Math.abs(down - up)); turned += LOOK) {
    at.copy(grip).applyQuaternion(q.setFromAxisAngle(axis, up + dir * turned)).add(pivot);
    if (at.y + lift <= height) return { x: at.x, z: at.z };
  }
  return null;
}

/**
 * Where a lesson's toys go in the hall: for each entry of the stage's `toys` – { kind, at: 'tool', height, ahead }
 * (where the robot's tool comes down to `height`, `ahead` units further forward) or { kind, at: [x, z] } (a spot in
 * the hall) – the hall toy it moves (the last of that kind in `layout`, then the one before …) and its place.
 * spawn = where the robot starts ({ pos, yaw }). An entry that can't be placed (no tool) is left out.
 * Returns [{ i, pos: [x, y, z], yaw }].
 * @param {{ kind: string, at: 'tool' | number[], height?: number, ahead?: number }[]} toys
 * @param {Built} built
 * @param {{ pos: number[], yaw: number }} spawn
 * @param {{ kind: string, pos: number[] }[]} layout
 * @param {(toy: any) => number} standing  the height of a toy's middle when it stands (src/learn/look.js)
 */
export function stageToys(toys, built, spawn, layout, standing) {
  const used = new Set(), turn = new Matrix4().makeRotationY(spawn.yaw), out = [];
  for (const want of toys) {
    const i = layout.findLastIndex((t, k) => t.kind === want.kind && !used.has(k));
    if (i < 0) continue;
    let x, z;
    if (want.at === 'tool') {
      const spot = toolSpot(built, want.height ?? 2);
      if (!spot) continue;
      const p = new Vector3(spot.x, 0, spot.z + (want.ahead ?? 0)).applyMatrix4(turn);
      x = spawn.pos[0] + p.x; z = spawn.pos[2] + p.z;
    } else [x, z] = want.at;
    used.add(i);
    out.push({ i, pos: [x, standing(layout[i]), z], yaw: spawn.yaw });
  }
  return out;
}
