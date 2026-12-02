// @ts-check
/* ---------------------------------------------------------------
   Baking: many small meshes become a few big ones.
   Every mesh costs the GPU a "draw call" in each pass (shadow, depth
   and normals, colour), and the iPad can only do so many per frame.
   A room full of props is built from hundreds of little shapes, but
   only a dozen or so materials – so we glue together (merge) all the
   shapes that share a material into one mesh, in their final place.
   Moving things (the helper arms) are glued per material too, as a
   skinned mesh: each shape follows its own joint (bone). Robot parts
   are glued once per kind of piece and painted many times (bakePiece).
   --------------------------------------------------------------- */
import { Group, Mesh, SkinnedMesh, Skeleton, Matrix4, BufferAttribute } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const KEEP = new Set(['position', 'normal', 'uv']);     // the vertex data every shape has

/** A copy of a shape's geometry moved to where it really is (matrix), with only the vertex data we merge. */
function placed(geometry, matrix) {
  const g = geometry.clone();
  for (const name of Object.keys(g.attributes)) if (!KEEP.has(name)) g.deleteAttribute(name);
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);   // merging needs all indexed
  return g.applyMatrix4(matrix);
}

/**
 * Collect the meshes under root, grouped by material. A group casts / receives shadows if any of its meshes does
 * (splitting it would cost more draw calls than the few extra triangles in the shadow map).
 * Instanced meshes (bolts) are unpacked into one copy per instance. tag(geometry, mesh) may add data per mesh.
 * Returns { batches: [{ material, cast, receive, parts: [geometry] }], meshes: [the meshes it used] }.
 */
function collect(root, tag) {
  root.updateMatrixWorld(true);
  const batches = new Map(), meshes = [], m = new Matrix4();
  root.traverse(o => {
    if (!o.isMesh) return;
    meshes.push(o);
    if (!batches.has(o.material)) batches.set(o.material, { material: o.material, cast: false, receive: false, parts: [] });
    const batch = batches.get(o.material);
    batch.cast ||= o.castShadow;
    batch.receive ||= o.receiveShadow;
    const count = o.isInstancedMesh ? o.count : 1;
    for (let i = 0; i < count; i++) {
      if (o.isInstancedMesh) o.getMatrixAt(i, m).premultiply(o.matrixWorld); else m.copy(o.matrixWorld);
      const g = placed(o.geometry, m);
      tag?.(g, o);
      batch.parts.push(g);
    }
  });
  return { batches: [...batches.values()], meshes };
}

/**
 * Glue one batch's geometries into one, and free the pieces. The glued geometry remembers the box round each piece
 * (userData.pieces), so a test can still measure the pieces one by one (tools/fuzz.mjs).
 */
function glue(parts) {
  const merged = mergeGeometries(parts);
  merged.userData.pieces = parts.map(g => { g.computeBoundingBox(); return g.boundingBox; });
  for (const g of parts) g.dispose();
  return merged;
}

/**
 * Bake a group of things that never move: returns a new group with one mesh per material.
 * Anything that isn't a mesh (a light) is moved over as it is, in the same place.
 */
export function bake(root) {
  const out = new Group();
  const { batches } = collect(root);
  for (const { material, cast, receive, parts } of batches) {
    const mesh = new Mesh(glue(parts), material);
    mesh.castShadow = cast; mesh.receiveShadow = receive;
    out.add(mesh);
  }
  const others = [];
  root.traverse(o => { if (o !== root && !o.isMesh && !o.isGroup) others.push(o); });
  for (const o of others) out.attach(o);
  return out;
}

// stand-ins for a part's two paint slots while its pieces are baked (never drawn: the baked shapes get the real paint)
const SLOTS = { main: { slot: 'main' }, metal: { slot: 'metal' } };
const pieces = new Map();

/**
 * A robot part's piece, glued once and painted many times. make(paint) builds the piece's shapes in paint.main and
 * paint.metal (and any shared material from paint.js). The first call for a key glues them, one shape per material,
 * and keeps those shapes; every call returns a group with one mesh per material in this look's paint – so a part of
 * forty pieces costs a handful of draw calls, and building a robot glues nothing. One key = one piece, always the
 * same shapes (e.g. 'claw:fingerL'); things that change (stripes) or that a place moves or recolours (eyes) stay out.
 */
export function bakePiece(key, make, look) {
  if (!pieces.has(key)) {
    pieces.set(key, collect(make(SLOTS)).batches.map(({ material, cast, receive, parts }) => ({ material, cast, receive, geometry: glue(parts) })));
  }
  const out = new Group();
  for (const { material, cast, receive, geometry } of pieces.get(key)) {
    const mesh = new Mesh(geometry, material.slot ? look[material.slot] : material);
    mesh.castShadow = cast; mesh.receiveShadow = receive;
    out.add(mesh);
  }
  return out;
}

/**
 * Bake moving shapes that hang from joints (bones). Each mesh follows the nearest bone above it.
 * Call it with the bones in their resting pose; root must be at the origin. The shapes are removed
 * from the bones and returned as skinned meshes (one per material) sharing one skeleton.
 */
export function bakeSkinned(root, bones) {
  const { batches, meshes } = collect(root, (g, mesh) => {
    let bone = mesh.parent;
    while (!bone.isBone) bone = bone.parent;
    const n = g.attributes.position.count, index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
    index.fill(bones.indexOf(bone));          // all four slots point at the bone; only the first one counts
    for (let i = 0; i < n; i++) weight[i * 4] = 1;
    g.setAttribute('skinIndex', new BufferAttribute(index, 4));
    g.setAttribute('skinWeight', new BufferAttribute(weight, 4));
  });
  for (const m of meshes) m.removeFromParent();
  const skeleton = new Skeleton(bones);
  return batches.map(({ material, cast, receive, parts }) => {
    const mesh = new SkinnedMesh(glue(parts), material);
    mesh.bind(skeleton, new Matrix4());
    mesh.castShadow = cast; mesh.receiveShadow = receive;
    mesh.frustumCulled = false;               // its bounds move with the joints
    return mesh;
  });
}
