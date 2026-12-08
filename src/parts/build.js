// @ts-check
/* ---------------------------------------------------------------
   Build a robot from its saved data: the meshes to draw, and a plain
   description of its physics bodies (colliders, masses, joints) that
   src/sim/robot.js turns into Rapier bodies. This file never touches
   Rapier, so the shop can show robots without loading physics.

   The robot's three.js group holds one node per rigid group (see
   robot.js); physics moves those nodes, and each part's meshes sit
   inside the node of the group it belongs to.
   Drawn, the robot costs few draw calls: all its pieces are glued into
   one skinned mesh per material (gfx/merge.js), with every piece as a
   bone, so anything that moves, turns, scales or hides a piece (physics,
   the turntable, the assembly show) moves its shapes as before. The
   pieces' own meshes stay where they are, hidden: a finger still finds
   a part by them (workshop/select.js) and copies of a part are made
   from them. The robot's lights stay meshes of their own (a place
   blinks and recolours them: gfx/eyeglow.js), and so does cloth (a
   flag's material makes it wave: waving() in gfx/paint.js; a cape's
   hangs and swings: gfx/drape.js – built, each cape is told how far
   out it must hang to clear the robot: hangClear). Every part
   is built knowing how many brain ports the robot uses (portsOf): the
   brain lights that many of its port lights. A part that sits on a
   spacer (src/parts/seat.js) has the spacer's shapes among its own and
   the spacer's physics shape in the body of the socket it stands on.
   --------------------------------------------------------------- */
import { Group, Matrix4, Vector3 } from 'three/webgpu';
import { lookOf } from '../gfx/paint.js';
import { release } from '../gfx/shapes.js';
import { bakeSkinned } from '../gfx/merge.js';
import { LIGHTS } from '../gfx/eyeglow.js';
import { cleanRobot, intoBody, placeParts, portAt, shapeMatrix } from './robot.js';
import { portsOf } from './drive.js';
import { leadBlocked, depthIn } from './wires.js';
import { spacerLook, spacerShape } from './seat.js';
import { gearCog } from './gear-look.js';
import { CAPE, BONES, DRAPE, setDrape } from '../gfx/drape.js';
import { robotBox } from '../sim/robot.js';

/**
 * A placed part's meshes in its own paint, in its own space: what its build() makes, with a cog (src/parts/gear-look.js)
 * on every driven wheel of a geared part, and under it the spacer it sits on, if it has one (src/parts/seat.js) – so a
 * finger on the spacer chooses the part, and the part's show moves both.
 * ports = how many brain ports its robot uses (a brain lights that many port lights).
 * @param {PlacedPart} p
 * @param {number} [ports]
 */
export function partMeshes(p, ports = 0) {
  const look = lookOf(p.paint), mesh = p.def.build(look, ports);
  if (p.gear) for (const [name, link] of Object.entries(p.def.links)) if (link.joint === 'motor') mesh.getObjectByName(name)?.add(gearCog(p.gear, link));
  if (p.spacer) mesh.add(spacerLook(p.spacer, look).translateY(-p.spacer.height));
  return mesh;
}

const OWN = [...LIGHTS, 'cloth', CAPE];                   // the names of what stays a mesh of its own when a robot is glued together

/** True for a mesh that is (or is inside) something with one of these names. */
const named = (mesh, names) => { for (let o = mesh; o; o = o.parent) if (names.includes(o.name)) return true; return false; };

/** Copy a matrix into an object's position, rotation and scale. */
const setMatrix = (obj, m) => m.decompose(obj.position, obj.quaternion, obj.scale);

/**
 * Build a robot. `report` logs problems (RA.report in the game): unknown ids (RA-S06), a part whose build()
 * throws (RA-D01, the part is drawn without it but still works).
 * Returns { robot (cleaned data), group (three.js), parts, bodies, batches, lights } where every part is placed (see
 * placeParts) with its power port (port: see portAt), every body is
 * { key, node, frame, parent, joint, colliders: [{ ...shape, n (its part), matrix, mass }] } with matrices in the body's frame, and
 * batches are the skinned meshes that draw it (see the top of this file) and lights the meshes of its own lights.
 * @param {SavedRobot} data
 * @param {LogProblem} report
 */
export function buildRobot(data, report) {
  const robot = cleanRobot(data, report);
  const { parts: placed, groups } = placeParts(robot);
  /** @type {BuiltPart[]} */
  const parts = placed.map(p => ({ ...p, port: null }));
  const group = new Group(), ports = portsOf(robot);
  const bodies = new Map(), inverse = new Map();      // inverse: robot space as built → the body's own frame, as it sits at the start
  for (const g of groups.values()) {
    const node = new Group();
    node.name = g.key;
    setMatrix(node, g.frame);
    group.add(node);
    bodies.set(g.key, { ...g, node, colliders: [] });
    inverse.set(g.key, intoBody(g));
  }

  for (const p of parts) {
    const own = bodies.get(p.group), toOwn = inverse.get(p.group);
    const mainShapes = p.def.collider;
    for (const s of mainShapes) {
      own.colliders.push({ ...s, n: p.n, mass: p.def.mass / mainShapes.length, matrix: toOwn.clone().multiply(p.matrix).multiply(shapeMatrix(s)) });
    }
    if (p.spacer) {                                   // the spacer stands on the socket, under the part, in the socket's body
      const { mass, ...s } = spacerShape(p.spacer), seat = p.matrix.clone().multiply(new Matrix4().makeTranslation(0, -p.spacer.height, 0));
      own.colliders.push({ ...s, n: p.n, mass, matrix: toOwn.clone().multiply(seat).multiply(shapeMatrix(s)) });
    }
    for (const [name, link] of Object.entries(p.def.links)) {
      const key = `${p.n}:${name}`, pivot = inverse.get(key).clone().multiply(p.matrix).multiply(new Matrix4().makeTranslation(...link.pos));
      for (const s of link.collider) bodies.get(key).colliders.push({ ...s, n: p.n, mass: link.mass / link.collider.length, matrix: pivot.clone().multiply(shapeMatrix(s)) });
    }
    try {
      const mesh = partMeshes(p, ports);
      mesh.updateMatrixWorld(true);
      // each moving piece's meshes go into its own body node, keeping where they were on the part
      // (all pieces are found first: one piece may sit inside another, e.g. a finger on an arm)
      const pieces = Object.keys(p.def.links).map(name => /** @type {const} */ ([name, mesh.getObjectByName(name)])).filter(([, piece]) => piece);
      for (const [name, piece] of pieces) {
        const key = `${p.n}:${name}`;
        setMatrix(piece, inverse.get(key).clone().multiply(p.matrix).multiply(piece.matrixWorld));
        piece.userData.n = p.n;
        bodies.get(key).node.add(piece);
      }
      setMatrix(mesh, toOwn.clone().multiply(p.matrix));
      mesh.userData.n = p.n;
      own.node.add(mesh);
    } catch (e) { report('RA-D01', p.def.id, e); }
  }
  // every piece (a part, or a moving piece of one, straight in a body node; always a group) is a bone of the batches
  const pieces = [...bodies.values()].flatMap(b => b.node.children.filter(piece => piece.userData.n));
  const batches = bakeSkinned(group, pieces, { keep: true, skip: mesh => named(mesh, OWN) });
  for (const mesh of batches) {
    mesh.userData.own = true;                         // made for this robot alone: freed with it (disposeRobot)
    mesh.raycast = () => {};                          // a finger finds parts by their own (hidden) meshes
  }
  if (batches.length) group.add(...batches);
  const lights = [];
  group.traverse(o => {
    if (!(/** @type {import('three/webgpu').Mesh} */ (o).isMesh && named(o, LIGHTS))) return;
    o.castShadow = false;                             // a glowing light casts no shadow (and costs no draws there)
    lights.push(o);
  });
  const built = { robot, group, parts, bodies: [...bodies.values()], batches, lights };
  // each part's power port: the gland its cable goes in, now that every part is there to stand in front of one
  for (const p of parts) p.port = portAt(p.def, p.matrix, end => leadBlocked(built, end));
  hangClear(built);
  return built;
}

/**
 * The drawn piece of a part of a built robot: the group that holds the part's own (fixed) meshes, inside the node of
 * the body it moves with. Turning or scaling it moves the part's shapes (it is a bone of the batches).
 * @param {Built} built
 * @param {PlacedPart} part
 */
export const pieceOf = (built, part) => built.bodies.find(b => b.key === part.group).node.children.find(piece => piece.userData.n === part.n);

/**
 * Where a part's nozzle (its def's `jet` or `blower`: { pos, dir }) is on the rigid body the part moves with:
 * { n, key, node, at, dir } – the part's number, the body's key and drawn node, and the nozzle's place and direction in
 * that body's own frame (they move with the body, in physics and in the picture).
 * @param {Built} built
 * @param {PlacedPart} part
 * @param {Nozzle} nozzle
 */
export function nozzleOn(built, part, nozzle) {
  const body = built.bodies.find(b => b.key === part.group), local = body.frame.clone().invert().multiply(part.matrix);
  return { n: part.n, key: body.key, node: body.node, at: new Vector3(...nozzle.pos).applyMatrix4(local), dir: new Vector3(...nozzle.dir).transformDirection(local) };
}

/**
 * Take a built robot's group out of the scene and free what belongs to it alone: what the renderer kept for drawing
 * its meshes, its instanced bolt lists, and any geometry made just for it (shared shapes and materials stay cached).
 */
export function disposeRobot(group) {
  group.removeFromParent();
  release(group);                                     // the renderer's drawing data for every mesh (and instanced bolts)
  group.traverse(o => { if (o.isMesh && o.userData.own) o.geometry.dispose(); o.skeleton?.dispose(); });
}

const down = new Vector3(), fall = new Vector3(), side = new Vector3(), at = new Vector3(), out = new Vector3(), into = new Matrix4();
/**
 * How each cape of a built robot drapes, with the robot standing as built (src/gfx/drape.js): its bones as a little rope
 * held straight out from the collar, then let fall (straight down, a little out: DRAPE.out) and pushed out of the robot's collider shapes and
 * up off the floor – across the cloth's whole width – again and again, each bone keeping its length. So a cape drapes
 * over a battery box behind it and falls again past it. The way each bone ends up is told to the cape as its push
 * (setDrape), and kept as its userData.pushes (the hall's spring pushes on from there).
 * @param {Built} built
 */
function hangClear(built) {
  const capes = [];
  built.group.traverse(o => { if (o.name === CAPE) capes.push(o); });
  if (!capes.length) return;
  built.group.updateMatrixWorld(true);
  const floor = robotBox(built).lo[1] + DRAPE.floor;
  for (const cape of capes) {
    const { length, top, hem } = cape.userData.size, place = cape.matrixWorld, bone = length / BONES;
    down.set(0, -1, 0).transformDirection(into.copy(place).invert());                     // straight down, in the cape's own space
    fall.set(0, DRAPE.out, -DRAPE.out).add(down).normalize().transformDirection(place);      // the way it falls: down, a little out and away from the collar (robot space)
    side.setFromMatrixColumn(place, 0).normalize();                                        // across the cloth (robot space)
    out.setFromMatrixColumn(place, 1).normalize();                                         // straight out from the collar (robot space)
    const joints = [...Array(BONES + 1).keys()].map(k => new Vector3().setFromMatrixPosition(place).addScaledVector(out, k * bone));
    for (let round = 0; round < DRAPE.rounds; round++) {
      for (let k = 1; k <= BONES; k++) {
        const joint = joints[k], half = (top + ((hem - top) * k) / BONES) / 2;
        joint.addScaledVector(fall, DRAPE.pull * bone);
        joint.sub(joints[k - 1]).setLength(bone).add(joints[k - 1]);                       // the bone keeps its length …
        for (const x of [-half, 0, half]) {                                                 // … and is pushed out of the robot, its edges too
          const deep = depthIn(built, at.copy(joint).addScaledVector(side, x), DRAPE.room, out);
          if (deep > 0) joint.addScaledVector(out, deep);
        }
        joint.y = Math.max(joint.y, floor);
      }
    }
    // each bone's way, back in the cape's own space, as a push: the way = straight down + push (made a unit vector)
    cape.userData.pushes = joints.slice(1).map((joint, k) => {
      const way = joint.clone().sub(joints[k]).transformDirection(into);
      return way.divideScalar(Math.max(DRAPE.level, way.dot(down))).sub(down);
    });
    setDrape(cape, cape.userData.pushes);
  }
}
