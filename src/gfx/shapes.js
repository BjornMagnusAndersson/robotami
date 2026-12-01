/* ---------------------------------------------------------------
   Shape helpers: the chunky, bevelled building blocks every part is
   made from. Geometries are shared (cached by their size), so twenty
   identical bolts cost one geometry. Sizes are in game units
   (1 unit = 10 cm, see PARTS.md).
   --------------------------------------------------------------- */
import { Mesh, Group, InstancedMesh, CylinderGeometry, LatheGeometry, SphereGeometry, CapsuleGeometry, Object3D, Vector2, Vector3 } from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const geoms = new Map();

/** One geometry per key, made the first time it is asked for. */
function geo(key, make) {
  if (!geoms.has(key)) geoms.set(key, make());
  return geoms.get(key);
}

/** A mesh that casts and receives shadows, placed at (x, y, z). */
function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/**
 * A rounded box: the main shape of bodies, heads and panels. Bevel = how round the edges are; segments = how smooth
 * the rounding is (fewer triangles: 1 is enough for big things seen from afar, like a hall's walls).
 */
export const roundBox = (w, h, d, material, bevel = 0.18, segments = 4) =>
  mesh(geo(`rb:${w}:${h}:${d}:${bevel}:${segments}`, () => new RoundedBoxGeometry(w, h, d, segments, Math.min(bevel, w / 2, h / 2, d / 2))), material);

/** A cylinder standing on the Y axis (axles, servo disks, rods). */
export const cylinder = (r, h, material, sides = 40) =>
  mesh(geo(`cy:${r}:${h}:${sides}`, () => new CylinderGeometry(r, r, h, sides)), material);

const UP = new Vector3(0, 1, 0);

/** A round rod from point a to point b ([x, y, z] arrays): lamp arms, antennas, struts. */
export function rod(a, b, r, material) {
  const from = new Vector3(...a), to = new Vector3(...b), len = from.distanceTo(to);
  const m = cylinder(r, len, material, 16);
  m.position.copy(from).add(to).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, to.sub(from).normalize());
  return m;
}

/** A lathe: spin a side profile ([[radius, height], …] from bottom to top) around the Y axis. Tyres, lamp shades. */
export const lathe = (profile, material) =>
  mesh(geo(`la:${profile.join(';')}`, () => new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 48)), material);

/** A ball. */
export const ball = (r, material) => mesh(geo(`ba:${r}`, () => new SphereGeometry(r, 32, 20)), material);

/** A capsule lying along the Y axis (glowing eye slits, handles). */
export const capsule = (r, len, material) => mesh(geo(`ca:${r}:${len}`, () => new CapsuleGeometry(r, len, 8, 16)), material);

/**
 * A chunky tyre around the Y axis, made by spinning a rounded profile (a lathe):
 * radius r, width w, with soft rounded shoulders like a toy tyre.
 */
export function tyre(r, w, material) {
  const shoulder = w * 0.32, profile = [[r * 0.62, -w / 2]];
  for (let i = 0; i <= 12; i++) {                       // round the outer edge in a half circle, bottom to top
    const a = -Math.PI / 2 + (i / 12) * Math.PI;
    profile.push([r - shoulder + Math.cos(a) * shoulder, Math.sin(a) * (w / 2)]);
  }
  profile.push([r * 0.62, w / 2]);
  return lathe(profile, material);
}

/**
 * Many identical bolt heads in one draw call (an instanced mesh).
 * spots: [[x, y, z, normalAxis]] where normalAxis is 'x' | 'y' | 'z' – the way the bolt faces.
 */
export function bolts(spots, material, r = 0.12) {
  const g = geo(`bolt:${r}`, () => new CylinderGeometry(r, r * 1.05, r * 0.55, 6));
  const im = new InstancedMesh(g, material, spots.length);
  const o = new Object3D();
  spots.forEach(([x, y, z, axis = 'y'], i) => {
    o.position.set(x, y, z);
    o.rotation.set(axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0);
    o.updateMatrix();
    im.setMatrixAt(i, o.matrix);
  });
  im.castShadow = im.receiveShadow = true;
  return im;
}

/**
 * For things that never move (a room, walls): bake every mesh in `group` into one mesh per material, so the whole
 * group draws in a few calls instead of one per piece. Returns a new Group; the pieces' shared shapes stay untouched.
 * shadows = whether it casts shadows (it always receives them).
 */
export function merged(group, shadows = true) {
  group.updateMatrixWorld(true);
  const byMaterial = new Map();
  group.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
    byMaterial.get(o.material).push(g.applyMatrix4(o.matrixWorld));
  });
  const out = new Group();
  for (const [material, parts] of byMaterial) {
    const m = new Mesh(mergeGeometries(parts), material);
    m.castShadow = shadows; m.receiveShadow = true;
    out.add(m);
    parts.forEach(g => g.dispose());
  }
  return out;
}
