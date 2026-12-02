// @ts-check
/* ---------------------------------------------------------------
   Baking: many small meshes become a few big ones.
   Every mesh costs the GPU a "draw call" in each pass (shadow, depth
   and normals, colour), and the iPad can only do so many per frame.
   A room full of props is built from hundreds of little shapes, but
   only a dozen or so materials – so we glue together (merge) all the
   shapes that share a material into one mesh, in their final place.
   Moving things (the helper arms, a whole robot) are glued per material
   too, as a skinned mesh: each shape follows its own joint (bone).
   Robot parts are glued once per kind of piece and painted many times
   (bakePiece); a built robot glues all its pieces again into one
   skinned mesh per material (src/parts/build.js).
   --------------------------------------------------------------- */
import { Group, Mesh, SkinnedMesh, Skeleton, Matrix4, BufferAttribute, Object3D } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const KEEP = new Set(['position', 'normal', 'uv']);     // the vertex data every shape has
const BONE_STEP = 16;                                   // a skeleton's bones are counted in steps of this (bakeSkinned)

/**
 * A copy of a shape's geometry moved to where it really is (matrix), with only the vertex data we merge. A shape made
 * without texture coordinates (a stripe ribbon) gets zeros, so it can be glued to shapes that have them.
 */
function placed(geometry, matrix) {
  const g = geometry.clone();
  for (const name of Object.keys(g.attributes)) if (!KEEP.has(name)) g.deleteAttribute(name);
  if (!g.attributes.uv) g.setAttribute('uv', new BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);   // merging needs all indexed
  return g.applyMatrix4(matrix);
}

/**
 * Collect the meshes under root, grouped by material. A group casts / receives shadows if any of its meshes does
 * (splitting it would cost more draw calls than the few extra triangles in the shadow map).
 * Instanced meshes (bolts) are unpacked into one copy per instance. tag(geometry, mesh) may add data per mesh;
 * skip(mesh) leaves a mesh out.
 * Returns { batches: [{ material, cast, receive, parts: [geometry] }], meshes: [the meshes it used] }.
 */
function collect(root, tag, skip) {
  root.updateMatrixWorld(true);
  const batches = new Map(), meshes = [], m = new Matrix4();
  root.traverse(o => {
    if (!o.isMesh || skip?.(o)) return;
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
 * A skeleton whose hidden bones hide their shapes: a bone that is not visible gets an all-zero matrix, which folds its
 * shapes into a single point (nothing to draw). The assembly show hides a robot's parts until they fly in.
 */
class ShownSkeleton extends Skeleton {
  /** Work out the bones' matrices for this frame (three.js calls it once per frame), then fold the hidden ones. */
  update() {
    super.update();
    for (let i = 0; i < this.bones.length; i++) if (!this.bones[i].visible) this.boneMatrices.fill(0, i * 16, i * 16 + 16);
  }
}

/**
 * Bake moving shapes that hang from joints (bones: any objects, e.g. a robot's pieces). Each mesh follows the nearest
 * bone above it (or itself). Call it with the bones in their resting pose; root must be at the origin. Returns the
 * shapes as skinned meshes (one per material) sharing one skeleton; a hidden bone hides its shapes. The shapes baked
 * are removed – or, with keep, left where they are but hidden (a finger can still find them: raycasting doesn't look
 * at visibility). skip(mesh) leaves a mesh out (it stays as it is).
 */
export function bakeSkinned(root, bones, { keep = false, skip = null } = {}) {
  const { batches, meshes } = collect(root, (g, mesh) => {
    let bone = mesh;
    while (!bones.includes(bone)) bone = bone.parent;
    const n = g.attributes.position.count, index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
    index.fill(bones.indexOf(bone));          // all four slots point at the bone; only the first one counts
    for (let i = 0; i < n; i++) weight[i * 4] = 1;
    g.setAttribute('skinIndex', new BufferAttribute(index, 4));
    g.setAttribute('skinWeight', new BufferAttribute(weight, 4));
  }, skip);
  for (const m of meshes) if (keep) m.visible = false; else m.removeFromParent();
  // the bones' count is written into the shader: rounded up (with bones that hold nothing), robots of many sizes and
  // the helper arms share one shader, so adding a part doesn't make the graphics chip build a new one (gfx/line.js)
  const spare = Array.from({ length: Math.ceil(bones.length / BONE_STEP) * BONE_STEP - bones.length }, () => new Object3D());
  const skeleton = new ShownSkeleton([...bones, ...spare]);
  return batches.map(({ material, cast, receive, parts }) => {
    const mesh = new SkinnedMesh(glue(parts), material);
    mesh.bind(skeleton, new Matrix4());
    mesh.castShadow = cast; mesh.receiveShadow = receive;
    mesh.frustumCulled = false;               // its bounds move with the joints
    return mesh;
  });
}
