// @ts-check
/* ---------------------------------------------------------------
   Capes: how a cape's cloth hangs and swings – only a picture.
   A cape part (src/parts/look.js) puts its cloth in a group named
   CAPE, hanging from its collar along the group's own −Z, its outside
   facing +Y. The cloth has no physics shape, so it can never stop a
   wheel or tip the robot.
   Its material (swinging() in src/gfx/paint.js) bends it on the GPU:
   the top of the cloth leaves the collar straight, then it curves
   round to hang the way it is pulled – straight down (worked out from
   where the cape is in the world every frame, so it hangs right on
   any socket, on a tipped robot and on the workshop's turntable),
   plus the push its mesh's userData.swing says (x, y, z in the cloth's
   own space), with ripples running down it as strong as swing.w says.
   Two things set userData.swing:
     - buildRobot (src/parts/build.js) once: how far out from straight
       down each cape must hang to clear its own robot and the floor
       (hangClear there) – that alone is the push wherever nothing
       moves it (the workshop, a part's picture: DRAPE.out)
     - the test hall and the theatre (src/gfx/gadgets.js) every frame
       add a spring: the cape trails behind as the robot drives, swings
       as it starts, stops and turns, and settles when it stands; the
       faster it goes the more it flutters
   The same bend is written twice, for the GPU (bend) and here in
   JavaScript (drapePoint, for hangClear), from the same numbers.
   --------------------------------------------------------------- */
import { Group, Vector3, Vector4 } from 'three/webgpu';
import { Fn, vec3, vec4, cross, dot, normalLocal, normalGeometry, positionGeometry, modelWorldMatrixInverse, userData } from 'three/tsl';
import { motionTime as time } from './motion.js';

/** The name of the group that holds a cape's cloth (it stays a mesh of its own when a robot is glued together). */
export const CAPE = 'cape';

/** How capes hang and ripple (see the top). */
export const DRAPE = {
  stiff: 0.3,       // the share of the cloth's length that leaves the collar straight before it starts to hang
  out: 0.25,        // a cape always hangs at least this far out from straight down (its push away from the robot, +Y)
  most: 2.4,        // … and at most this far (a cape that can't clear its robot sticks out stiffly and goes through)
  steps: 0.15,      // hangClear tries the push in steps this big
  room: 0.12,       // the room it keeps from the robot's shapes
  floor: 0.15,      // … and from the floor
  ripples: 7,       // ripples down its length
  run: 8,           // how fast they run down it
  slant: 2.2,       // how much they slant across it
  idle: 0.02,       // how deep they are when it hangs still (a soft stir), and …
  flutter: 0.13,    // … how much deeper at full flutter (swing.w = 1)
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
 * normal (so it shines like a bent cloth). For a material's positionNode.
 * @param {number} length
 */
export const bend = length => Fn(() => {
  const p = positionGeometry, swing = /** @type {any} */ (userData('swing', 'vec4'));
  const u = p.z.negate().div(length).clamp(0, 1);                                         // 0 at the collar, 1 at the hem
  const down = modelWorldMatrixInverse.mul(vec4(0, -1, 0, 0)).xyz.normalize();            // straight down, in the cloth's own space
  const hang = down.add(swing.xyz).normalize();
  const a = DRAPE.stiff, top = vec3(0, 0, -a * length);
  // its middle line: a curve that leaves the collar straight (along −Z) and turns to hang; t: its way down there
  const middle = top.mul(u.mul(2).sub(u.mul(u))).add(hang.mul((1 - a) * length).mul(u.mul(u)));
  const t = top.mul(u.oneMinus()).add(hang.mul((1 - a) * length).mul(u)).normalize();
  // ripples run down the cloth, deeper towards the hem; sideways (along its normal) by `flap`, sloping it by `slope`
  const phase = u.mul(DRAPE.ripples).sub(time.mul(DRAPE.run)).add(p.x.mul(DRAPE.slant));
  const deep = swing.w.mul(DRAPE.flutter).add(DRAPE.idle).mul(u);
  const flap = phase.sin().mul(deep), slope = phase.cos().mul(deep).mul(DRAPE.ripples / length);
  const face = turnNode(t, vec3(0, 1, 0));
  normalLocal.assign(turnNode(t, normalGeometry).sub(t.mul(slope).mul(normalGeometry.y)).normalize());
  // what lies across the middle line (x, y) – and below the hem (a hem's roll) – turns with it
  return middle.add(turnNode(t, vec3(p.x, p.y, p.z.add(u.mul(length))))).add(face.mul(flap));
})();

const k = new Vector3(), v = new Vector3();         // scratch: the middle line's way down, the point across it
/**
 * Where a point of a cape's cloth hangs, the same bend as the GPU's (without ripples): u = how far down (0 collar, 1
 * hem), x = how far across, hang = the unit way it hangs, length = the cloth's length; written into `out` (the cloth's
 * own space).
 * @param {number} u
 * @param {number} x
 * @param {Vector3} hang
 * @param {number} length
 * @param {Vector3} out
 */
export function drapePoint(u, x, hang, length, out) {
  const a = DRAPE.stiff;
  const t = k.set(0, 0, -a * length * (1 - u)).addScaledVector(hang, (1 - a) * length * u).normalize();
  const c = Math.max(1e-4 - 1, -t.z);                                                      // (x, 0, 0) turned from −Z to t, as turnNode does
  v.set(x * c + (t.y * t.y * x) / (1 + c), (-t.x * t.y * x) / (1 + c), t.x * x);
  return out.set(0, 0, -a * length * (2 * u - u * u)).addScaledVector(hang, (1 - a) * length * u * u).add(v);
}


/**
 * A cape's cloth as a group named CAPE, ready to hang: `meshes` (the cloth and what lies on it, all in swinging()
 * paint of this length) hanging from the group's origin along its −Z, `size` = { length, top, hem } – its length and its
 * width at the collar and at the hem (for hangClear in src/parts/build.js). Each mesh hangs by the plain push until a
 * robot says more, and is never left out of the picture for being off its first place (the bend moves it).
 * @param {import('three/webgpu').Mesh[]} meshes
 * @param {{ length: number, top: number, hem: number }} size
 */
export function capeOf(meshes, size) {
  const g = new Group();
  g.name = CAPE;
  g.userData.drape = size;
  for (const m of meshes) {
    m.userData.swing = new Vector4(0, DRAPE.out, 0, 0);
    m.frustumCulled = false;
    g.add(m);
  }
  return g;
}
