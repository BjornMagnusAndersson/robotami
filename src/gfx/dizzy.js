// @ts-check
/* ---------------------------------------------------------------
   Dizzy stars: a little ring of chunky gold stars circling over a
   robot's head while it is dazed or lies on its side or back – the
   cartoon sign for "seeing stars" (the ring, src/scenes/fight.js).
   Every star of every ring is one instance of one shape: a single
   draw call for all of them. Each star turns on its own as it goes
   round, bobs a little, and the ring swells in and shrinks away when
   it starts and stops. Purely a picture.
   --------------------------------------------------------------- */
import { Shape, Vector2, Vector3, Quaternion, Euler, Matrix4, ExtrudeGeometry, InstancedMesh, MeshStandardNodeMaterial } from 'three/webgpu';
import { color } from 'three/tsl';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const STARS = 5;                                  // stars in one ring
const STAR = { outer: 0.34, inner: 0.15, depth: 0.12 };   // one star's size (units): its points, the dips between them, how thick
const RING = { r: 0.95, speed: 2.6, bob: 0.12, spin: 3.5 };  // the ring: its radius, how fast it goes round (rad/s), the bob, each star's own turn
const GROW = 5;                                   // a ring swells in or shrinks away in about 1/5 s

/** One chunky five-pointed star with rounded (bevelled) edges, its middle at 0, 0, facing +Z. */
function starShape() {
  const points = [];
  for (let k = 0; k < 10; k++) {
    const a = Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? STAR.inner : STAR.outer;
    points.push(new Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  const g = new ExtrudeGeometry(new Shape(points), { depth: STAR.depth, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 2, curveSegments: 1 });
  g.translate(0, 0, -STAR.depth / 2);
  return toCreasedNormals(g, 0.7);
}

/**
 * Make the dizzy stars for `rings` robots. Returns { mesh (add it to the scene), set(i, point | null), update(dt) }: set puts robot i's ring over point (the top of its head; null: its ring goes away).
 * @param {number} rings
 */
export function createDizzy(rings) {
  const m = new MeshStandardNodeMaterial({ color: 0xffc23a, roughness: 0.3, metalness: 0.4 });
  m.emissiveNode = color(0xffb020).mul(2.2);      // bright enough to glow a little in the bloom
  const mesh = new InstancedMesh(starShape(), m, rings * STARS);
  mesh.castShadow = mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  const at = [...Array(rings)].map(() => new Vector3()), size = new Float32Array(rings), on = new Uint8Array(rings);
  const place = new Matrix4(), turn = new Quaternion(), tilt = new Euler(), scale = new Vector3(), spot = new Vector3();
  let clock = 0;

  /** Write every star's place, turn and size for this moment (a hidden ring: size 0). */
  function draw() {
    for (let i = 0; i < rings; i++) {
      for (let k = 0; k < STARS; k++) {
        const a = clock * RING.speed + (k * 2 * Math.PI) / STARS + i;
        spot.set(at[i].x + Math.cos(a) * RING.r, at[i].y + RING.bob * Math.sin(clock * 5 + k * 1.7), at[i].z + Math.sin(a) * RING.r);
        turn.setFromEuler(tilt.set(0.35 * Math.sin(clock * 3 + k), clock * RING.spin + k, 0));
        place.compose(spot, turn, scale.setScalar(size[i] * (0.85 + 0.15 * Math.sin(clock * 7 + k * 2))));
        mesh.setMatrixAt(i * STARS + k, place);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  draw();
  mesh.visible = false;

  return {
    mesh,
    /** Robot i's ring over `point` (its head's top), or (null) away. @param {number} i @param {{ x: number, y: number, z: number } | null} point */
    set(i, point) {
      on[i] = point ? 1 : 0;
      if (point) at[i].set(point.x, point.y, point.z);
    },
    /** Every frame: the stars go round, the rings swell in or shrink away (nothing is drawn while none shows). */
    update(dt) {
      let any = false;
      for (let i = 0; i < rings; i++) {
        size[i] += Math.sign(on[i] - size[i]) * Math.min(Math.abs(on[i] - size[i]), dt * GROW);
        any ||= size[i] > 0.001;
      }
      mesh.visible = any;
      if (!any) return;
      clock += dt;
      draw();
    }
  };
}
