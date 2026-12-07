// @ts-check
/* ---------------------------------------------------------------
   Which pairs of robots can give each other a high five (Hannes's duet, src/logic/duet.js) – measured, not guessed.

   Two robots face each other, A on the right looking left, B on the left looking right, each with its arm swung half way
   forward (the lab's "arm: half way" block, src/sim/limbs.js). The robots stand on whole squares (the blocks drive whole
   squares only), so what can be chosen is how many columns apart they stand (n) and how many rows B stands in front
   of A (m). For each robot this file measures from the built robot – no physics – where its hand is at that arm place:
   how far out ahead of the spot it turns round on, how far to the side, how high; and how far its body reaches. Then
   plan(a, b) looks for an n and an m that put the two hands tip to tip, the bodies clear of each other and of the rim.
   No fit: null – the pair greets instead.
   --------------------------------------------------------------- */
import { Matrix4, Vector3 } from 'three/webgpu';
import { buildRobot, disposeRobot } from '../parts/build.js';
import { reachAlong, reachBelow } from '../sim/robot.js';
import { ARM, hanging, upAndDown } from '../sim/limbs.js';

/**
 * What a pair has to fit (units): how deep the hands' tips may reach into each other (the physics pushes them up
 * against each other; this much and the clink still happens, more and they press), how much two pieces of the hands must
 * meet along each way (ahead, sideways and up and down: across, ahead, height), how far the bodies stay apart, the space a robot needs to turn round (added to its farthest
 * corner), how far out a robot may stand (its back from the grid's middle: the rim is at 9), what the tip is (the hand's
 * last stretch), and how far back and to the side a robot may reach and still stand on the start squares (and turn on
 * them) without touching the rim – a bigger one only greets, as it did.
 */
const FIT = { depth: [0.1, 1.3], across: 0.3, ahead: 0.1, height: 0.3, gap: 0.8, turn: 0.5, edge: 8.5, tip: 1.5, rear: 3.2, half: 3.5 };
const SQUARE = 2;                       // one floor square, in units (src/logic/run.js SQUARE)
const MARGIN = { n: [4, 5, 6], m: [-1, 0, 1, 2, 3] };   // the columns apart and the rows of B in front of A that the choreography has room for (src/logic/duet.js)

/**
 * Where a robot's hand is when its arm is half way, and how its body reaches, measured from the robot as built and
 * relative to the spot it turns round on (x to its left, y up, z ahead): { reach (how far ahead the hand goes), tips (the boxes
 * round the pieces of the hand's last stretch: [lo, hi] along x, y and z), front, rear, half (how far its body reaches ahead,
 * behind and to either side), radius (to its farthest corner) }. null for a robot with no arm that lifts, one whose arm is not wired,
 * or an arm whose pieces don't all stay rigid (a tentacle, a hanging fork) or turn inside each other.
 * @param {SavedRobot} robot
 */
export function reachOf(robot) {
  const built = buildRobot(robot, () => {});
  try {
    const lifting = built.bodies.filter(b => b.joint?.link.joint === 'servo' && upAndDown(built, b).lifts);
    const wired = lifting.every(b => robot.wires?.some(w => w.to === Number(b.key.split(':')[0])));
    const chains = lifting.map(b => hanging(built, b.key));
    const own = new Set(chains.flat().map(b => b.key));
    const nested = chains.flat().length !== own.size;          // (one arm sits on another: not measured)
    const rigid = chains.every(c => c.every(x => ['servo', 'finger'].includes(x.joint?.link.joint)));
    if (!lifting.length || !wired || nested || !rigid) return null;
    const wheels = built.bodies.filter(b => b.joint?.link.joint === 'motor'), stand = new Vector3();
    for (const w of wheels.length ? wheels : [built.bodies[0]]) stand.add(new Vector3().setFromMatrixPosition(w.frame).divideScalar(wheels.length || 1));
    const origin = [stand.x, -reachBelow(built), stand.z];     // the spot it turns round on, and the floor it stands on (a robot that reaches below its origin is lifted)
    const hand = [], body = [], at = new Matrix4();
    for (const b of lifting) {                                // the hand: every piece of the arm turned to the place half way
      const { up, down } = upAndDown(built, b), dir = down < up ? -1 : 1, angle = up + dir * Math.min(Math.abs(down - up), ARM.middle);
      const pivot = new Vector3().setFromMatrixPosition(b.frame);
      const turn = new Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z).multiply(new Matrix4().makeRotationAxis(b.joint.axis.clone().normalize(), angle)).multiply(new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
      for (const piece of hanging(built, b.key)) for (const c of piece.colliders) hand.push({ c, m: turn.clone().multiply(piece.frame).multiply(c.matrix) });
    }
    for (const b of built.bodies) if (!own.has(b.key)) for (const c of b.colliders) body.push({ c, m: at.clone().multiplyMatrices(b.frame, c.matrix) });
    /** The box round some placed colliders, relative to the spot the robot turns round on: [lo, hi] along x, y and z. */
    const boxOf = list => [0, 1, 2].map(k => [
      Math.min(...list.map(({ c, m }) => m.elements[12 + k] - reachAlong(c, m, k))) - origin[k],
      Math.max(...list.map(({ c, m }) => m.elements[12 + k] + reachAlong(c, m, k))) - origin[k],
    ]);
    const reach = boxOf(hand)[2][1];
    const tips = hand.map(piece => boxOf([piece])).filter(box => box[2][1] >= reach - FIT.tip);
    const [x, , z] = boxOf(body);
    const corners = Math.hypot(Math.max(Math.abs(x[0]), Math.abs(x[1])), Math.max(Math.abs(z[0]), Math.abs(z[1])));
    return { reach, tips, front: z[1], rear: -z[0], half: Math.max(Math.abs(x[0]), Math.abs(x[1])), radius: corners };
  } finally { disposeRobot(built.group); }
}

/** How much two ranges [lo, hi] overlap (negative: the gap between them). */
const overlap = (p, q) => Math.min(p[1], q[1]) - Math.max(p[0], q[0]);

/**
 * How two robots with these reaches (reachOf) stand to give each other a high five, or null when they can't: { n, m } –
 * A (on the right, looking left) and B (on the left) n columns apart, B m rows in front of A (the stage's rows grow towards
 * the audience). The choice is the one with the tips nearest the middle of the allowed depth.
 * @param {ReturnType<typeof reachOf>} ra
 * @param {ReturnType<typeof reachOf>} rb
 * @returns {{ n: number, m: number } | null}
 */
export function stand(ra, rb) {
  if (!ra || !rb) return null;
  let best = null;
  for (const n of MARGIN.n) for (const m of MARGIN.m) {
    const depth = ra.reach + rb.reach - n * SQUARE;
    const meet = ra.tips.some(p => rb.tips.some(q => overlap(p[0], [m * SQUARE - q[0][1], m * SQUARE - q[0][0]]) >= FIT.across   // (B's x runs the other way: seen from A's left)
      && overlap(p[1], q[1]) >= FIT.height && overlap([n * SQUARE - p[2][1], n * SQUARE - p[2][0]], q[2]) >= FIT.ahead));
    const apart = Math.hypot(n * SQUARE, m * SQUARE) - ra.radius - rb.radius;
    const edge = Math.ceil(n / 2) * SQUARE + ra.rear;                                          // A's back, B's is on the other column
    const farB = (n - Math.ceil(n / 2)) * SQUARE + rb.rear;
    const fits = ra.rear <= FIT.rear && rb.rear <= FIT.rear && ra.half <= FIT.half && rb.half <= FIT.half && depth >= FIT.depth[0] && depth <= FIT.depth[1] && meet
      && n * SQUARE - ra.front - rb.front >= FIT.gap && apart >= FIT.turn && Math.max(edge, farB) <= FIT.edge
      && ra.half + rb.half <= 4 * SQUARE - FIT.turn;                                // (the crossing lanes are four rows apart)
    const score = -Math.abs(depth - (FIT.depth[0] + FIT.depth[1]) / 2);
    if (fits && (!best || score > best.score)) best = { n, m, score };
  }
  return best && { n: best.n, m: best.m };
}

/**
 * How the robots a and b (saved-robot data) stand to give each other a high five (stand), or null when they can't.
 * @param {SavedRobot} a
 * @param {SavedRobot} b
 */
export const plan = (a, b) => stand(reachOf(a), reachOf(b));
