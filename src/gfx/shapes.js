// @ts-check
/* ---------------------------------------------------------------
   Shape helpers: the chunky, bevelled building blocks every part is
   made from. Geometries are shared (cached by their size), so twenty
   identical bolts cost one geometry. Sizes are in game units
   (1 unit = 10 cm, see PARTS.md). Robot parts have a triangle budget,
   so the round shapes take an optional detail (segments or sides);
   the defaults are the smooth ones the shop uses.
   --------------------------------------------------------------- */
import { Mesh, Group, InstancedMesh, BoxGeometry, CylinderGeometry, RingGeometry, TorusGeometry, LatheGeometry, SphereGeometry, CapsuleGeometry, ExtrudeGeometry, Shape, Path, Object3D, Vector2, Vector3 } from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const geoms = new Map();

/** One geometry per key, made the first time it is asked for. */
function geo(key, make) {
  if (!geoms.has(key)) geoms.set(key, make());
  return geoms.get(key);
}

/**
 * Tell the renderer to forget what it kept for drawing everything under `root`. It keeps drawing data (GPU buffers
 * too) for every mesh it has drawn, once per pass of the picture pipeline, and frees it only when it is told the
 * mesh, its material or its geometry is gone – and our materials and geometries are shared and live on. So this
 * must be called for a robot that was built again, and for a place when its pipeline goes (gfx/pipeline.js);
 * without it every robot ever shown and every visit to a place stays in memory. Things that are drawn again get
 * fresh data by themselves. The shared geometries and materials are kept.
 */
export const release = root => root.traverse(o => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) o.dispose(); });

/** Put an object at a position (and optional rotation, radians) and return it, so a part reads as one line per piece. */
export const at = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };

/** A mesh that casts and receives shadows, placed at (x, y, z). */
function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/**
 * A rounded box: the main shape of bodies, heads and panels. Bevel = how round the edges are; segments = how smooth
 * the bevel is: 4 for robot parts seen up close, 2 for room props (a third of the triangles), 1 for big things far
 * away, like a hall's walls.
 */
export const roundBox = (w, h, d, material, bevel = 0.18, segments = 4) =>
  mesh(geo(`rb:${w}:${h}:${d}:${bevel}:${segments}`, () => new RoundedBoxGeometry(w, h, d, segments, Math.min(bevel, w / 2, h / 2, d / 2))), material);

/** A plain box with sharp edges: 12 triangles, for small bits (slats, tread blocks, thin light strips). */
export const box = (w, h, d, material) => mesh(geo(`bx:${w}:${h}:${d}`, () => new BoxGeometry(w, h, d)), material);

/**
 * A sheet of cloth standing on its edge along the Z axis: a thin box w thick, h tall and d long, in `steps` pieces
 * along its length, so a material can make it wave (a flag: waving() in paint.js).
 */
export const sheet = (w, h, d, material, steps = 12) => mesh(geo(`sh:${w}:${h}:${d}:${steps}`, () => new BoxGeometry(w, h, d, 1, 1, steps)), material);

/**
 * A cape's cloth (src/gfx/drape.js): a thick sheet hanging from its top edge (z = 0) down along −Z, its outside facing
 * +Y. cloth = { length, top, hem, thick, wrap, tongues, cut }: `top` wide at the collar and `hem` wide at the hem, its
 * middle bulging out (towards +Y) by `wrap`, and – with `tongues` – its hem cut into that many round tongues `cut` deep.
 * `across` and `down` (0–1, from–to) make only that piece of it, `lift` thicker (a stripe lying on the cloth, showing on
 * both its faces). material: one, or [outside and edges, lining] (the lining is its −Y face).
 * @param {{ length: number, top: number, hem: number, thick: number, wrap?: number, tongues?: number, cut?: number }} cloth
 * @param {any} material
 * @param {{ across?: number[], down?: number[], lift?: number }} [piece]
 */
export function drapeSheet(cloth, material, { across = [0, 1], down = [0, 1], lift = 0 } = {}) {
  const { length, top, hem, thick, wrap = 0, tongues = 0, cut = 0 } = cloth;
  const key = `dr:${length}:${top}:${hem}:${thick}:${wrap}:${tongues}:${cut}:${across}:${down}:${lift}`;
  return mesh(geo(key, () => {
    const g = new BoxGeometry(1, thick + lift, 1, Math.max(2, Math.round(Math.max(2.4 * hem, 3 * tongues) * (across[1] - across[0]))), 1, Math.max(2, Math.round(6 * length * (down[1] - down[0]))));
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const s = across[0] + (pos.getX(i) + 0.5) * (across[1] - across[0]), d = down[0] + (0.5 - pos.getZ(i)) * (down[1] - down[0]);
      const notch = tongues ? cut * (1 - Math.abs(Math.sin(Math.PI * tongues * s))) ** 2 : 0;   // how far its hem rises here
      pos.setXYZ(i, (s - 0.5) * (top + (hem - top) * d), pos.getY(i) + wrap * (1 - (2 * s - 1) ** 2), -d * (length - notch));
    }
    g.computeVertexNormals();
    g.groups.forEach((group, i) => { group.materialIndex = i === 3 ? 1 : 0; });                 // the box's −Y face is the lining
    return g;
  }), material);
}

/**
 * A chunky flat plate cut out of an outline: points [[x, up], …] going round it, with round holes [[x, up, r], …] through
 * it; h thick along +Y from y = 0 (its outline seen from +Y, `up` towards −Z: a mask's face on a front socket), every edge
 * bevelled by `bevel`.
 */
export const cutout = (points, holes, h, material, bevel = 0.05) => mesh(geo(`cu:${points}:${holes}:${h}:${bevel}`, () => {
  const shape = new Shape(points.map(([x, up]) => new Vector2(x, up)));
  for (const [x, up, r] of holes) shape.holes.push(new Path().absarc(x, up, r, 0, Math.PI * 2, true));
  const b = Math.min(bevel, h / 3);
  return new ExtrudeGeometry(shape, { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 8 })
    .translate(0, 0, b).rotateX(-Math.PI / 2);
}), material);

/** A cylinder standing on the Y axis (axles, servo disks, rods). */
export const cylinder = (r, h, material, sides = 40) =>
  mesh(geo(`cy:${r}:${h}:${sides}`, () => new CylinderGeometry(r, r, h, sides)), material);

/**
 * An open tube or cone standing on the Y axis, without caps (light beams, the scan ring): radius rTop at the top,
 * rBottom at the bottom. It neither casts nor receives shadows – it is meant for glowing, see-through things.
 */
export function tube(rTop, rBottom, h, material, sides = 48) {
  const m = mesh(geo(`tu:${rTop}:${rBottom}:${h}:${sides}`, () => new CylinderGeometry(rTop, rBottom, h, sides, 1, true)), material);
  m.castShadow = m.receiveShadow = false;
  return m;
}

/**
 * A thin round ring (a torus) lying flat round the Y axis: radius R to the middle of its tube, tube radius r. arc = how
 * much of the ring there is (radians, from +X towards +Z; less than a whole turn makes a hoop: a crown's arch).
 */
export const ring = (R, r, material, sides = 96, arc = Math.PI * 2) =>
  mesh(geo(`to:${R}:${r}:${sides}:${arc}`, () => new TorusGeometry(R, r, 12, sides, arc).rotateX(Math.PI / 2)), material);

/** A flat ring (or a disc, with rIn = 0) lying on the XZ plane, facing up: pad and floor markings. */
export const flatRing = (rIn, rOut, material, sides = 96) =>
  mesh(geo(`fr:${rIn}:${rOut}:${sides}`, () => new RingGeometry(rIn, rOut, sides, 1).rotateX(-Math.PI / 2)), material);

/**
 * A short cylinder with rounded edges standing on the Y axis (servo disks, collars, ear disks): the rounded rims
 * catch highlights the way a plain cylinder's sharp edge can't. bevel = edge radius.
 */
export const roundCylinder = (r, h, material, bevel = 0.06, sides = 32) => mesh(geo(`rc:${r}:${h}:${bevel}:${sides}`, () => {
  const b = Math.min(bevel, r / 2, h / 2), profile = [new Vector2(0, -h / 2)];
  for (const [cy, a0] of [[-h / 2 + b, -1], [h / 2 - b, 0]]) {        // the bottom rim, then the top rim
    for (let i = 0; i <= 2; i++) {
      const a = (a0 + i / 2) * (Math.PI / 2);
      profile.push(new Vector2(r - b + Math.cos(a) * b, cy + Math.sin(a) * b));
    }
  }
  profile.push(new Vector2(0, h / 2));
  return new LatheGeometry(profile, sides);
}), material);

const UP = new Vector3(0, 1, 0);

/** A round rod from point a to point b ([x, y, z] arrays): lamp arms, antennas, struts. Sides = steps round it. */
export function rod(a, b, r, material, sides = 16) {
  const from = new Vector3(...a), to = new Vector3(...b), len = from.distanceTo(to);
  const m = cylinder(r, len, material, sides);
  m.position.copy(from).add(to).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, to.sub(from).normalize());
  return m;
}

/**
 * A hydraulic piston from point a to point b ([x, y, z] arrays): a fat sleeve (body material) over the first half,
 * a ring round its mouth and a thinner polished rod (shaft material) sliding out of it to b. r = the sleeve's radius.
 */
export function piston(a, b, r, body, shaft) {
  /** The point a fraction t of the way from a to b. */
  const along = t => a.map((v, i) => v + (b[i] - v) * t);
  return new Group().add(rod(a, along(0.55), r, body, 10), rod(along(0.45), along(0.55), r * 1.3, body, 10), rod(along(0.55), b, r * 0.5, shaft, 8));
}

/**
 * A lathe: spin a side profile ([[radius, height], …] from bottom to top) around the Y axis. Tyres, lamp shades.
 * Sides = how many steps around (fewer for small things far away).
 */
export const lathe = (profile, material, sides = 48) =>
  mesh(geo(`la:${sides}:${profile.join(';')}`, () => new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides)), material);

/** A ball (sides = segments around it). */
export const ball = (r, material, sides = 32) =>
  mesh(geo(`ba:${r}:${sides}`, () => new SphereGeometry(r, sides, Math.round(sides * 0.625))), material);

/** A capsule lying along the Y axis (glowing eye slits, handles); sides = segments around it. */
export const capsule = (r, len, material, sides = 16) =>
  mesh(geo(`ca:${r}:${len}:${sides}`, () => new CapsuleGeometry(r, len, sides / 2, sides)), material);

/**
 * A chunky tyre around the Y axis, made by spinning a rounded profile (a lathe):
 * radius r, width w, with soft rounded shoulders like a toy tyre. Also used for rings (spanner ends, coils).
 * Sides = smoothness around; small rings in the room use fewer (the rounded edge gets fewer steps too).
 */
export function tyre(r, w, material, sides = 48) {
  const shoulder = w * 0.32, profile = [[r * 0.62, -w / 2]], steps = Math.max(4, Math.round(sides / 4));
  for (let i = 0; i <= steps; i++) {                    // round the outer edge in a half circle, bottom to top
    const a = -Math.PI / 2 + (i / steps) * Math.PI;
    profile.push([r - shoulder + Math.cos(a) * shoulder, Math.sin(a) * (w / 2)]);
  }
  profile.push([r * 0.62, w / 2]);
  return lathe(profile, material, sides);
}

/**
 * A chunky toothed cog lying round the Y axis, h thick, its middle at y = 0: `teeth` flat-topped teeth reaching out to
 * radius R from a body of radius R × root, every edge bevelled (a slanted band all round both faces), so the teeth catch
 * the light like a real metal toy gear. Its faces are flat-shaded: crisp facets, no smudgy round look. bevel = how wide
 * the slanted edge is.
 */
export const cog = (R, h, teeth, material, root = 0.76, bevel = 0.03) => mesh(geo(`cg:${R}:${h}:${teeth}:${root}:${bevel}`, () => {
  const step = (Math.PI * 2) / teeth, outline = [];
  for (let i = 0; i < teeth; i++) {                                 // each tooth: up its flank, across its flat top, down again
    const a = i * step;
    for (const [r, s] of [[R * root, -0.3], [R, -0.17], [R, 0.17], [R * root, 0.3]]) outline.push(new Vector2(Math.cos(a + s * step) * r, Math.sin(a + s * step) * r));
  }
  const b = Math.min(bevel, h / 3);
  return new ExtrudeGeometry(new Shape(outline), { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 1 })
    .translate(0, 0, -h / 2 + b).rotateX(-Math.PI / 2);
}), material);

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
