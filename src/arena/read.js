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
   --------------------------------------------------------------- */
import { Matrix4, Vector3 } from 'three/webgpu';
import { hanging } from '../sim/limbs.js';
import { toolsOf } from '../sim/grab.js';

/** What kind of fight tool each tool part is (part id → kind); other parts are no tool. */
const KIND = { claw: 'claw', gripper: 'claw', flipper: 'flipper', spinner: 'spinner', scoop: 'scoop', 'arm-short': 'arm', 'arm-long': 'arm', 'arm-tentacle': 'arm' };
const CLAW_REACH = 0.7;          // units: the reach of a claw's mouth round its middle (a thing this near it is in its mouth)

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
 * - flippers: per flipper { n, servo (its arm index), zone (the plate's hit place) }; spinners and scoops: { n, zone };
 * - jets: how many boosters and how much of their push goes forward (−1 … 1 per booster, summed);
 * - horns: how many horns;
 * - tools: part n → kind ('claw', 'flipper', 'spinner', 'scoop', 'arm') for every tool part;
 * - ports: per wire { wire (its index in the robot's wires), n (the part it feeds), key, at } – where its plug sits.
 * @param {Built} built
 * @param {{ joints: { arm: { key: string, n: number, lifts: boolean }[], claw: { key: string, n: number }[] } }} limbs
 */
export function capabilities(built, limbs) {
  const byN = new Map(built.parts.map(p => [p.n, p]));
  const arms = limbs.joints.arm.map((j, index) => ({ index, key: j.key, n: j.n, id: byN.get(j.n)?.def.id, lifts: j.lifts }));
  /** The index of the lifting arm that carries body `key` (the first – the shoulder – if several do), or −1. */
  const armOf = key => arms.findIndex(a => a.lifts && hanging(built, a.key).some(b => b.key === key));
  /** Where part p's hit zone (its def's hitZone) is on the robot: { key, at, r }. */
  const zone = (p, hz) => ({ ...placeOn(built, p, hz.pos, hz.link), r: hz.r });
  const claws = toolsOf(built, limbs).map(t => ({ ...t, servo: armOf(t.palm), zone: { key: t.palm, at: t.grip.clone(), r: CLAW_REACH } }));
  /** The robot's parts of id `id`. */
  const of = id => built.parts.filter(p => p.def.id === id);
  const tools = new Map(built.parts.filter(p => KIND[p.def.id]).map(p => [p.n, KIND[p.def.id]]));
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
    flippers: of('flipper').map(p => ({ n: p.n, servo: arms.findIndex(a => a.key === `${p.n}:plate`), zone: zone(p, p.def.hitZone) })),
    spinners: of('spinner').map(p => ({ n: p.n, zone: zone(p, p.def.hitZone) })),
    scoops: of('scoop').map(p => ({ n: p.n, zone: zone(p, p.def.hitZone) })),
    jets: { count: jets, push },
    horns: built.parts.filter(p => p.def.id === 'horn').length,
    tools, ports,
  };
}

/** @typedef {ReturnType<typeof capabilities>} Sheet */
