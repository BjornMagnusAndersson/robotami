// @ts-check
/* ---------------------------------------------------------------
   Capes: how a cape's cloth hangs and swings – only a picture.
   A cape part (src/parts/look.js) puts its cloth in a group named
   CAPE, hanging from its collar along the group's own −Z, its outside
   facing +Y. The cloth has no physics shape, so it can never stop a
   wheel or tip the robot.
   The cloth hangs on a chain of a few bones (BONES), from the collar
   to the hem. Each bone hangs straight down – worked out from where
   the cape is in the world every frame, so it hangs right on any
   socket, on a tipped robot and on the workshop's turntable – pushed
   by its own push (x, y, z in the cloth's own space): the columns of
   its meshes' userData.drape (a Matrix4; column 0's w = how much it
   flutters). Its material (swinging() in src/gfx/paint.js) bends the
   cloth along a smooth curve through the bones, on the GPU, with
   ripples running down it.
   Two things set the pushes (setDrape):
     - buildRobot (src/parts/build.js) once: the bones let fall as a
       little rope that is pushed out of its own robot and off the floor
       (hangClear there), so a cape drapes over a battery box behind it
       instead of going through – that alone is how it hangs wherever
       nothing moves it (the workshop; a part's picture: DRAPE.out)
     - the test hall (src/gfx/gadgets.js) every frame adds a spring:
       the cape trails behind as the robot drives, swings as it starts,
       stops and turns, and settles when it stands; the faster it goes
       the more it flutters
   --------------------------------------------------------------- */
import { Group, Matrix4, Vector3 } from 'three/webgpu';
import { Fn, vec3, vec4, cross, dot, step, mix, normalLocal, normalGeometry, positionGeometry, modelWorldMatrixInverse, userData } from 'three/tsl';
import { motionTime as time } from './motion.js';

/** The name of the group that holds a cape's cloth (it stays a mesh of its own when a robot is glued together). */
export const CAPE = 'cape';

/** How many bones a cape's cloth hangs on, from the collar to the hem. */
export const BONES = 4;

/** How capes hang and ripple (see the top). */
export const DRAPE = {
  out: 0.3,         // a cape falls this far out from straight down (pushed away from the robot, +Y) for each unit down
  rounds: 30,       // hangClear lets its rope fall and pushes it out this many times …
  pull: 0.25,       // … each time pulling each joint down by this share of a bone
  room: 0.12,       // the room it keeps from the robot's shapes
  floor: 0.15,      // … and from the floor
  level: 0.2,       // a bone's push is worked out as if it pointed down at least this much (cosine), so it stays a size that a spring can still move
  ripples: 7,       // ripples down its length
  run: 8,           // how fast they run down it
  slant: 2.2,       // how much they slant across it
  idle: 0.02,       // how deep they are when it hangs still (a soft stir), and …
  flutter: 0.13,    // … how much deeper at full flutter
};

/**
 * The turn that takes the cloth's own way down (−Z) to direction t (a unit vector), applied to v: Rodrigues' rule, with
 * the axis k = (−Z) × t = (t.y, −t.x, 0) and the cosine c = −t.z. t never points straight back up the cloth (it always
 * hangs a little out), so 1 + c stays above 0.
 */
const turnNode = (t, v) => {
  const k = vec3(t.y, t.x.negate(), 0), c = t.z.negate();
  return v.mul(c).add(cross(k, v)).add(k.mul(dot(k, v).div(c.add(1).max(1e-4))));
};

/**
 * The GPU bend of a cape's cloth `length` long (see the top): its new place for every point of the cloth, and its
 * normal (so it shines like a bent cloth). The curve is a smooth one through the bones: straight along the first half
 * of the first bone and the last half of the last, and round each joint from the middle of one bone to the middle of
 * the next. For a material's positionNode.
 * @param {number} length
 */
export const bend = length => Fn(() => {
  const p = positionGeometry, pushes = /** @type {any} */ (userData('drape', 'mat4')), bone = length / BONES;
  const down = modelWorldMatrixInverse.mul(vec4(0, -1, 0, 0)).xyz.normalize();            // straight down, in the cloth's own space
  const ways = [...Array(BONES).keys()].map(i => down.add(pushes.element(i).xyz).normalize());
  const s = p.z.negate().div(bone).clamp(0, BONES), u = s.div(BONES);                     // how many bones down (u: 0 collar, 1 hem)
  // round joint k (the nearest): its place, the way of the bone before it and of the one after it (the first and last
  // bones are their own neighbours: there the curve runs straight)
  let joint = /** @type {any} */ (vec3(0, 0, 0)), before = ways[0], after = ways[0];
  for (let k = 1, at = joint; k <= BONES; k++) {
    at = at.add(ways[k - 1].mul(bone));
    const here = step(k - 0.5, s);
    joint = mix(joint, at, here); before = mix(before, ways[k - 1], here); after = mix(after, ways[Math.min(k, BONES - 1)], here);
  }
  const t = s.sub(s.add(0.5).floor()).add(0.5);                                           // 0–1 from one bone's middle to the next
  const middle = joint.add(after.mul(t.mul(t)).sub(before.mul(t.oneMinus().mul(t.oneMinus()))).mul(bone / 2));
  const way = after.mul(t).add(before.mul(t.oneMinus())).normalize();
  // ripples run down the cloth, deeper towards the hem; sideways (along its normal) by `flap`, sloping it by `slope`
  const phase = u.mul(DRAPE.ripples).sub(time.mul(DRAPE.run)).add(p.x.mul(DRAPE.slant));
  const deep = pushes.element(0).w.mul(DRAPE.flutter).add(DRAPE.idle).mul(u);
  const flap = phase.sin().mul(deep), slope = phase.cos().mul(deep).mul(DRAPE.ripples / length);
  normalLocal.assign(turnNode(way, normalGeometry).sub(way.mul(slope).mul(normalGeometry.y)).normalize());
  // what lies across the middle line (x, y) – and below the hem (a hem's roll) – turns with it
  return middle.add(turnNode(way, vec3(p.x, p.y, p.z.add(s.mul(bone))))).add(turnNode(way, vec3(0, 1, 0)).mul(flap));
})();

/**
 * Tell a cape (its CAPE group) how to hang: `pushes`, each bone's push from straight down (x, y, z in the cloth's own
 * space, from the collar down), plus `swing` (the hall's spring, the same way), felt more the further down a bone is,
 * and `flutter` (0–1). Written into each of its meshes' userData.drape (see the top).
 * @param {import('three/webgpu').Object3D} cape
 * @param {Vector3[]} pushes
 * @param {Vector3 | null} [swing]
 * @param {number} [flutter]
 */
export function setDrape(cape, pushes, swing = null, flutter = 0) {
  for (const mesh of cape.children) {
    const e = mesh.userData.drape.elements;
    pushes.forEach((push, i) => {
      const felt = (i + 1) / BONES;
      e[i * 4] = push.x + (swing?.x ?? 0) * felt; e[i * 4 + 1] = push.y + (swing?.y ?? 0) * felt; e[i * 4 + 2] = push.z + (swing?.z ?? 0) * felt;
    });
    e[3] = flutter;
  }
}

/**
 * A cape's cloth as a group named CAPE, ready to hang: `meshes` (the cloth and what lies on it, all in swinging()
 * paint of this length) hanging from the group's origin along its −Z, `size` = { length, top, hem } – its length and its
 * width at the collar and at the hem (userData.size, for hangClear in src/parts/build.js). It hangs by the plain push
 * (userData.pushes) until a robot says more, and is never left out of the picture for being off its first place (the
 * bend moves it).
 * @param {import('three/webgpu').Mesh[]} meshes
 * @param {{ length: number, top: number, hem: number }} size
 */
export function capeOf(meshes, size) {
  const g = new Group();
  g.name = CAPE;
  g.userData.size = size;
  g.userData.pushes = [...Array(BONES)].map(() => new Vector3(0, DRAPE.out, 0));
  for (const m of meshes) {
    m.userData.drape = new Matrix4();
    m.frustumCulled = false;
    g.add(m);
  }
  setDrape(g, g.userData.pushes);
  return g;
}
