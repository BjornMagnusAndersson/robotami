// @ts-check
/* ---------------------------------------------------------------
   Reading a robot's build for a fight (FIGHTS.md §3.2, layer 1):
   what it has to fight with, worked out once per bout from the built
   robot – the fight brain only picks tactics the build can do (no
   claw, no grabbing), and the bout knows which of its pieces are
   tools (a hit with a tool counts more) and where its cables plug in
   (a hard knock there pulls the plug out).
   Both brains read both sheets: everything on it can be seen on the
   robot, so reading the other robot's build is fair.
   Places on the robot are kept in the frame of the physics body they
   move with ({ key, at }), so the bout can say where they are now.
   What he built against being flipped is on the sheet too (D-115,
   D-117): his Brynja wedges (a flipper's plate that meets one rides up
   it – it hasn't got under the robot) and where its weight is (heavy
   and low: it leans further before it tips – tipAngle()).
   --------------------------------------------------------------- */
import { Matrix4, Vector3 } from 'three/webgpu';
import { hanging } from '../sim/limbs.js';
import { toolsOf } from '../sim/grab.js';
import { balanceOf } from '../workshop/balance.js';

/** What kind of fight tool each tool part is (part id → kind); other parts are no tool. */
const KIND = { claw: 'claw', gripper: 'claw', flipper: 'flipper', spinner: 'spinner', scoop: 'scoop', 'lifter-fork': 'fork', thrower: 'thrower', 'arm-short': 'arm', 'arm-long': 'arm', 'arm-tentacle': 'arm' };
const CLAW_REACH = 0.7;          // units: the reach of a claw's mouth round its middle (a thing this near it is in its mouth)
const ARMOUR = 'armour-wedge';   // the part that is armour (Brynja)
const WEIGHT = 'ballast';        // the part that is a weight (Lóð)

/** Which side of the robot a part faces (its own up, turned onto the robot: the way out of the socket it sits on). */
function sideOf(p) {
  const out = new Vector3(0, 1, 0).transformDirection(p.matrix);
  return out.z > 0.7 ? 'front' : out.z < -0.7 ? 'back' : out.y > 0.7 ? 'top' : out.y < -0.7 ? 'bottom' : 'side';
}

/**
 * A place `pos` ([x, y, z] in part units: on the part, or – with `link` – on that moving piece, round its pivot) on part
 * p of a built robot, in the frame of the physics body it moves with: { key, at }.
 * @param {Built} built
 * @param {PlacedPart} p
 * @param {number[]} pos
 * @param {string} [link]
 */
function placeOn(built, p, pos, link) {
  const key = link ? `${p.n}:${link}` : p.group, body = built.bodies.find(b => b.key === key);
  const m = body.frame.clone().invert().multiply(p.matrix);
  if (link) m.multiply(new Matrix4().makeTranslation(...p.def.links[link].pos));
  return { key, at: new Vector3(...pos).applyMatrix4(m) };
}

/**
 * The fight sheet of a built robot, given its arms and claws (src/sim/limbs.js createLimbs):
 * - wheels: how many driven wheels it has; mass: how heavy it is;
 * - arms: its servo-type joints in the order the arm buttons pick them ({ index, key, n, id (the part), lifts });
 * - claws: per claw or gripper { n, palm, fingers, grip (its middle, in the palm's frame), servo (the index of the arm
 *   that lifts it, −1: none), zone ({ key, at, r }: its mouth) };
 * - flippers: per flipper { n, servo (its plate's arm index), carrier (the index of the lifting arm it sits on, −1: none), zone
 *   (the plate's hit place) }; spinners: { n, carrier, zone }; scoops: { n, zone }; forks (Lyftigaffall): { n, servo (the lifting arm
 *   it hangs on, −1: it hangs on the body), zone (the middle of its tines) }; throwers (Kastari): { n, key (its arm's body),
 *   zone (its cup) };
 * - lifters: the tools that lift the other robot by moving an arm – every flipper (its plate is the arm) and every fork on a
 *   lifting arm (that arm lifts): { n, kind ('flipper' | 'fork'), servo (the arm that lifts), carrier (the arm to lower
 *   first, −1: none), zone };
 * - jets: how many boosters and how much of their push goes forward (−1 … 1 per booster, summed);
 * - horns: how many horns;
 * - tools: part n → kind ('claw', 'flipper', 'spinner', 'scoop', 'arm') for every tool part;
 * - ports: per wire { wire (its index in the robot's wires), n (the part it feeds), key, at } – where its plug sits;
 * - armour: part n → the side it faces ('front', 'back', 'side', 'top', 'bottom') for every Brynja; weights: how many Lóð;
 * - balance: where its weight is as built, in its own space (src/workshop/balance.js): { com (Vector3), floor (the
 *   height of its lowest point), support (the corners [x, z] of what it stands on) } – see tipAngle().
 * @param {Built} built
 * @param {{ joints: { arm: { key: string, n: number, lifts: boolean }[], claw: { key: string, n: number }[] } }} limbs
 */
export function capabilities(built, limbs) {
  const byN = new Map(built.parts.map(p => [p.n, p]));
  const arms = limbs.joints.arm.map((j, index) => ({ index, key: j.key, n: j.n, id: byN.get(j.n)?.def.id, lifts: j.lifts }));
  /** The index of the lifting arm that carries body `key` (the first – the shoulder – if several do; not `but`), or −1. */
  const armOf = (key, but = '') => arms.findIndex(a => a.lifts && a.key !== but && hanging(built, a.key).some(b => b.key === key));
  /** Where part p's hit zone (its def's hitZone) is on the robot: { key, at, r }. */
  const zone = (p, hz) => ({ ...placeOn(built, p, hz.pos, hz.link), r: hz.r });
  const claws = toolsOf(built, limbs).map(t => ({ ...t, servo: armOf(t.palm), zone: { key: t.palm, at: t.grip.clone(), r: CLAW_REACH } }));
  /** The robot's parts of id `id`. */
  const of = id => built.parts.filter(p => p.def.id === id);
  const tools = new Map(built.parts.filter(p => KIND[p.def.id]).map(p => [p.n, KIND[p.def.id]]));
  const flippers = of('flipper').map(p => ({ n: p.n, servo: arms.findIndex(a => a.key === `${p.n}:plate`), carrier: armOf(p.group, `${p.n}:plate`), zone: zone(p, p.def.hitZone) }));
  const forks = of('lifter-fork').map(p => ({ n: p.n, servo: armOf(`${p.n}:hanger`), zone: zone(p, p.def.hitZone) }));
  const spinners = of('spinner').map(p => ({ n: p.n, carrier: armOf(`${p.n}:rotor`), zone: zone(p, p.def.hitZone) }));
  const forward = new Vector3();
  let jets = 0, push = 0;
  for (const p of built.parts.filter(q => q.def.jet)) {
    jets++;
    push -= forward.set(...p.def.jet.dir).transformDirection(p.matrix).z;   // the air leaves backwards: the robot goes forwards
  }
  const ports = (built.robot.wires ?? []).flatMap((w, wire) => [w.from, w.to].map(n => byN.get(n)).filter(p => p?.def.port)
    .map(p => ({ wire, n: w.to, ...placeOn(built, p, p.def.port) })));
  let mass = 0;
  for (const b of built.bodies) for (const c of b.colliders) mass += c.mass;
  return {
    wheels: built.bodies.filter(b => b.joint?.link.joint === 'motor').length,
    mass, arms, claws,
    flippers, forks,
    lifters: [
      ...flippers.map(f => ({ ...f, kind: 'flipper' })),
      ...forks.filter(f => f.servo >= 0).map(f => ({ ...f, kind: 'fork', carrier: -1 })),
    ],
    spinners, scoops: of('scoop').map(p => ({ n: p.n, zone: zone(p, p.def.hitZone) })),
    throwers: of('thrower').map(p => ({ n: p.n, key: `${p.n}:arm`, zone: zone(p, p.def.hitZone) })),
    jets: { count: jets, push },
    horns: built.parts.filter(p => p.def.id === 'horn').length,
    tools, ports,
    armour: new Map(of(ARMOUR).map(p => [p.n, sideOf(p)])),
    weights: of(WEIGHT).length,
    balance: (({ com, floor, support }) => ({ com, floor, support }))(balanceOf(built)),
  };
}

/**
 * How far (degrees) a robot leans towards (x, z) – a way in its own space, from its middle out – before it tips over
 * that way: its weight then stands over the edge of what it stands on (sheet.balance). A robot with its weight low and
 * well inside its wheels leans far before it tips; a tall one tips soon. 0 when its weight is outside already.
 * @param {Sheet} sheet
 * @param {number} x
 * @param {number} z
 */
export function tipAngle(sheet, x, z) {
  const { com, floor, support } = sheet.balance, l = Math.hypot(x, z) || 1, dx = x / l, dz = z / l;
  let reach = support.length < 3 ? 0 : Infinity;          // how far from its weight's plumb point to the edge, that way
  for (let k = 0; k < support.length && support.length >= 3; k++) {
    const [ax, az] = support[k], [bx, bz] = support[(k + 1) % support.length], ex = bx - ax, ez = bz - az;
    const det = dz * ex - dx * ez;                          // (solve com + t·d = a + s·e for t and s)
    if (Math.abs(det) < 1e-9) continue;
    const px = ax - com.x, pz = az - com.z, t = (px * -ez - pz * -ex) / det, s = (dx * pz - dz * px) / det;
    if (t >= 0 && s >= 0 && s <= 1) reach = Math.min(reach, t);
  }
  return reach === Infinity ? 0 : (Math.atan2(reach, Math.max(com.y - floor, 1e-3)) * 180) / Math.PI;
}

/** @typedef {ReturnType<typeof capabilities>} Sheet */
