// @ts-check
/* ---------------------------------------------------------------
   A path trail: a ribbon of light on the floor behind a moving robot
   (the lab: where the program really took it), or a dashed line from
   one spot to another (the lab: from his guess to where the robot
   stopped). Points are added as the robot moves; the ribbon's room is
   made once (MOST points), so nothing new is made while it grows.
   Light runs along it from its start to its end. Purely a picture.
   --------------------------------------------------------------- */
import { BufferGeometry, BufferAttribute, Mesh, MeshBasicNodeMaterial, AdditiveBlending, DoubleSide } from 'three/webgpu';
import { uv, uniform, color, float, fract, smoothstep, abs, step, mix } from 'three/tsl';
import { clock } from './holo.js';

const MOST = 1500;                 // the most points a trail holds (a long program; after that it stops growing)
const GAP = 0.15;                  // a new point only this far (units) from the last one
const LIFT = 0.025;                // above the floor (it never flickers into it)

/**
 * Make a trail `width` units wide in colour `hex`. dashed = a dashed line (for joining two spots) instead of a solid
 * ribbon. Returns { mesh, strength (a 0–1 uniform: how bright it shows), clear(), add(x, z), copy(other), length }.
 */
export function createTrail(hex, width, dashed = false) {
  const positions = new Float32Array(MOST * 2 * 3), along = new Float32Array(MOST * 2 * 2);
  const index = new Uint16Array((MOST - 1) * 6);
  for (let i = 0; i < MOST - 1; i++) index.set([2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2], i * 6);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new BufferAttribute(along, 2));     // u: across (0 … 1), v: units from the start
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.setDrawRange(0, 0);

  const strength = uniform(1);
  const across = abs(uv().x.sub(0.5)).mul(2), v = uv().y;
  const soft = float(1).sub(smoothstep(0.55, 1, across));                     // a soft edge
  const core = float(1).sub(smoothstep(0, 0.35, across)).mul(0.8);             // a brighter middle line
  const shape = dashed ? step(fract(v.mul(1.1).sub(clock.mul(1.2))), 0.55) : fract(v.mul(0.35).sub(clock.mul(0.9))).pow(6).mul(1.4).add(0.6);
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });   // (either way up: it bends both ways)
  m.colorNode = mix(color(hex), color(0xffffff), core.mul(0.35)).mul(soft.add(core)).mul(shape).mul(strength).mul(1.4);
  const mesh = new Mesh(geometry, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;

  let n = 0, distance = 0;           // points so far, and units from the first one to the last

  /** Write point i's two edge vertices: at (x, z), across the way (dx, dz) (a unit direction along the trail). */
  function edges(i, x, z, dx, dz) {
    const sx = -dz * width / 2, sz = dx * width / 2;
    positions.set([x + sx, LIFT, z + sz, x - sx, LIFT, z - sz], i * 6);
    along.set([0, distance, 1, distance], i * 4);
  }

  /** Tell the picture that the trail changed (only the part that is drawn). */
  function changed() {
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.uv.needsUpdate = true;
    geometry.setDrawRange(0, Math.max(0, n - 1) * 6);
    mesh.visible = n > 1;                                   // (nothing to draw: not drawn at all)
  }

  const last = { x: 0, z: 0 };
  return {
    mesh, strength,
    /** How many units long the trail is. */
    get length() { return distance; },
    /** Take the whole trail away. */
    clear() { n = 0; distance = 0; changed(); },
    /** The trail goes on to floor point (x, z) – if that is far enough from its last point (and there is room). */
    add(x, z) {
      if (n >= MOST) return;
      if (n > 0) {
        const dx = x - last.x, dz = z - last.z, d = Math.hypot(dx, dz);
        if (d < GAP) return;
        distance += d;
        if (n === 1) edges(0, last.x, last.z, dx / d, dz / d);     // the first point faces the way the trail goes
        edges(n, x, z, dx / d, dz / d);
      } else edges(0, x, z, 0, 1);
      last.x = x; last.z = z;
      n++;
      changed();
    },
    /** Become a copy of trail `other` (its points, not its colour): the last run's trail kept as a faint one. */
    copy(other) {
      const src = other.mesh.geometry;
      positions.set(src.attributes.position.array);
      along.set(src.attributes.uv.array);
      n = src.drawRange.count ? src.drawRange.count / 6 + 1 : 0;
      distance = other.length;
      changed();
    },
  };
}
