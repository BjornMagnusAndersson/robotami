// @ts-check
/* ---------------------------------------------------------------
   The motion arrow (D-060): how a part will move, shown on the robot
   in the build screen before he drives it. When a part that moves
   (or a part riding on one: an arm on a servo) is placed, tapped, or
   its "i" is pressed:
     - a curved arrow of light goes round the joint's turning axis,
       through the farthest point of what turns (the arm's tip), over
       the swing it can make (a servo's or finger's limits; nearly all
       the way round for a wheel or a spinner), with heads at both
       ends, a gold mark where it is now, and a faint fan inside the
       arc it sweeps through; the axis itself is a dashed line
     - the moving piece does one small wiggle (out, through, back)
   It draws itself out from the middle, fades by itself after a few
   seconds and follows Snúa (shown again on the turned part). Visual
   only: the saved robot never changes; the wiggle turns the body
   nodes of the robot on the pad and puts them back.
   Before a part is placed (held over a ring on a moving piece, or
   chosen for tap-tap) the same arrow shows the motion it would have
   there – a small twist round the axis, or the big swing – and stays,
   still, until it is let go (motionThere(), preview()).
   motionOf(), motionThere() and swingAt() are plain (unit-tested in Node); the
   arrow's glow is in gfx/holo.js (motionLine, motionFan). One mesh
   of each material is kept in `samples`, so the build screen makes
   them ready on the GPU before the first arrow (no stutter).
   --------------------------------------------------------------- */
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { motionLine, motionFan } from '../gfx/holo.js';
import { partOf } from './select.js';
import { MAIN } from '../parts/robot.js';

const ROUND = Math.PI * 0.92;            // a wheel's or spinner's arrow: this far each way (nearly all the way round)
const MAX_JOINTS = 4;                    // at most this many arrows at once (a base with many wheels)
const LIFE = 5;                          // seconds an arrow shows (it fades out over the last FADE_OUT)
const FADE_IN = 0.25, FADE_OUT = 0.9, DRAW = 0.45;   // seconds: fading in, fading out, drawing itself out from the middle
const WIGGLE = { start: 0.3, time: 1.3, most: 0.6, round: 0.9 };   // the wiggle: when, how long, how far (radians) at most; wheels
const LOOK = {
  tube: 0.065, head: 0.24, headLength: 0.6, mark: 0.24, dash: 0.2, gap: 0.14, axis: 0.035,  // sizes in units
  inner: 0.15, clear: 0.3, least: 0.7,   // the fan's hole; how far the arc stays outside what turns; its smallest radius
};
const CYAN = [0.25, 0.85, 1], GOLD = [1, 0.76, 0.28], WHITE = [0.75, 0.95, 1];
// the swing mark on a ring (swingMark): its tube, head and length, the gap it keeps from the ring, how far it floats off the surface
const MARK = { tube: 0.055, head: 0.15, headLength: 0.26, length: 0.7, gap: 0.08, lift: 0.06 };

/**
 * How part n of a built robot moves: one joint for each of its own moving pieces (a servo's disk, a claw's fingers, a
 * base's wheels), or – for a part without any – the joint of the piece it rides on (an arm on a servo). For each, in
 * the robot group's own space: key (the body that turns), kind (motor, servo, finger, spin), pivot, axis (unit),
 * lo / hi (radians it can turn either way from where it is now), out (unit, from the axis towards the farthest point
 * of what is shown turning: everything the joint turns – or, for a part riding on it, that part and what sits on it),
 * radius (the arc's) and along (how far along the axis from the pivot the arc lies). Parents come first.
 * @param {Built} built
 * @param {number} n
 * @returns {Joint[]}
 */
export function motionOf(built, n) {
  const part = built.parts.find(p => p.n === n);
  if (!part) return [];
  const keys = Object.keys(part.def.links).map(name => `${n}:${name}`), riding = !keys.length;
  if (riding && part.group !== MAIN) keys.push(part.group);
  const carried = riding ? onTop(built.robot, n) : null;
  return keys.slice(0, MAX_JOINTS).map(key => jointOf(built, key, cornersOf(built, key, carried)))
    .sort((a, b) => depth(built, a.key) - depth(built, b.key));
}

/**
 * The motion a part not yet placed would have: sitting at `matrix` (the robot's space; seatOn() in place.js) on a piece
 * that moves with body `key` (a socket spot's `body`), what it can fit in being `size` ([w, h, d], PARTS.md) – the
 * arrow of that body's joint through the part's farthest corner.
 * @param {Built} built
 * @param {string} key
 * @param {Matrix4} matrix
 * @param {Vec3} size
 * @returns {Joint}
 */
export function motionThere(built, key, matrix, size) {
  const [w, h, d] = size;
  const corners = Array.from({ length: 8 }, (_, c) => new Vector3(((c & 1) - 0.5) * w, c & 2 ? h : 0, ((c >> 2 & 1) - 0.5) * d).applyMatrix4(matrix));
  return jointOf(built, key, corners);
}

/**
 * The corners (in the robot's space) of the boxes of what is shown turning when body `key` turns: every piece the
 * joint turns – or, with `carried` (part numbers), only those parts' pieces.
 * @param {Built} built
 * @param {string} key
 * @param {Set<number> | null} carried
 */
function cornersOf(built, key, carried) {
  const { group } = built, m = new Matrix4(), out = [];
  group.updateWorldMatrix(true, true);
  const toRobot = new Matrix4().copy(group.matrixWorld).invert(), turning = new Set(below(built, key).map(b => b.node));
  group.traverse(o => {
    const mesh = /** @type {import('three/webgpu').Mesh} */ (o);
    if (!mesh.isMesh || !turning.has(nodeOf(group, mesh)) || partOf(mesh) === null || (carried && !carried.has(partOf(mesh)))) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox;
    m.multiplyMatrices(toRobot, mesh.matrixWorld);
    for (let c = 0; c < 8; c++) out.push(new Vector3(c & 1 ? max.x : min.x, c & 2 ? max.y : min.y, c & 4 ? max.z : min.z).applyMatrix4(m));
  });
  return out;
}

/**
 * The joint of body `key` as its arrow shows it (see motionOf), drawn through the farthest of `corners` (points in the
 * robot's space) from its axis; further along the axis wins a tie.
 * @param {Built} built
 * @param {string} key
 * @param {Vector3[]} corners
 * @returns {Joint}
 */
function jointOf(built, key, corners) {
  const body = built.bodies.find(b => b.key === key), { link } = body.joint;
  const pivot = new Vector3().setFromMatrixPosition(body.frame), axis = body.joint.axis.clone().normalize();
  const best = { score: -1, out: new Vector3(), radial: 0, along: 0 }, p = new Vector3(), side = new Vector3();
  for (const corner of corners) {
    p.subVectors(corner, pivot);
    const along = p.dot(axis), radial = side.copy(p).addScaledVector(axis, -along).length(), score = radial + 0.05 * Math.abs(along);
    if (score > best.score) { best.score = score; best.radial = radial; best.along = along; best.out.copy(side); }
  }
  const swings = link.limits && (link.joint === 'servo' || link.joint === 'finger'), [lo, hi] = swings ? link.limits : [-ROUND, ROUND];
  // all the way round (a wheel): the "now" mark at the top, the arrow's gap at the bottom; no way out: any way across
  const up = new Vector3(0, 1, 0).addScaledVector(axis, -axis.y);
  if (!swings && up.length() > 0.3) best.out.copy(up);
  else if (best.radial < 1e-3) across(axis, best.out);
  return {
    key, kind: link.joint, pivot, axis, lo, hi, out: best.out.normalize(),
    radius: Math.max(best.radial + LOOK.clear, LOOK.least), along: best.along,
  };
}

/** The numbers of part n and every part sitting on it (and on those …). @param {SavedRobot} robot @param {number} n */
function onTop(robot, n) {
  const out = new Set([n]);
  for (let grew = true; grew;) {
    grew = false;
    for (const p of robot.parts) if (Array.isArray(p.on) && out.has(p.on[0]) && !out.has(p.n)) { out.add(p.n); grew = true; }
  }
  return out;
}

/** The bodies that turn when body `key` turns: it and every body hanging from it. @param {Built} built @param {string} key */
function below(built, key) {
  const out = built.bodies.filter(b => b.key === key);
  for (let i = 0; i < out.length; i++) out.push(...built.bodies.filter(b => b.parent === out[i].key));
  return out;
}

/** How many joints lie between body `key` and the robot's main body. @param {Built} built @param {string} key */
function depth(built, key) {
  let d = 0;
  for (let b = built.bodies.find(x => x.key === key); b?.parent; b = built.bodies.find(x => x.key === b.parent)) d++;
  return d;
}

/** A unit direction square to v (written into out). @param {Vector3} v @param {Vector3} out */
function across(v, out) {
  return out.set(Math.abs(v.x) < 0.9 ? 1 : 0, Math.abs(v.x) < 0.9 ? 0 : 1, 0).cross(v).normalize();
}

/** The body node (a child of the robot's group) an object sits in, or null. */
function nodeOf(group, object) {
  let o = object;
  while (o && o.parent !== group) o = o.parent;
  return o;
}

/**
 * How far joint j has turned t seconds into its wiggle (radians): smoothly out to one side, through to the other and
 * back to where it was – as far as its limits let it, at most WIGGLE.most (WIGGLE.round for wheels and spinners).
 * 0 before and after.
 * @param {Joint} j
 * @param {number} t
 */
export function swingAt(j, t) {
  const k = (t - WIGGLE.start) / WIGGLE.time;
  if (k <= 0 || k >= 1) return 0;
  const most = j.kind === 'motor' || j.kind === 'spin' ? WIGGLE.round : WIGGLE.most;
  const phase = k * k * (3 - 2 * k), s = Math.sin(phase * Math.PI * 2);
  return s * (s > 0 ? Math.min(j.hi, most) : Math.min(-j.lo, most)) * 0.85;
}

/**
 * Draw the arrows of joints `joints` (from motionOf) as geometry in the robot's space: `line` (arcs, heads, the "now"
 * marks and dashed axes, with vertex colours) and `fan` (the swept fans). Every vertex carries `motion` (see motionLine
 * in gfx/holo.js).
 * @param {Joint[]} joints
 */
export function arrowShapes(joints) {
  const line = { pos: [], color: [], motion: [], index: [] }, fan = { pos: [], color: [], motion: [], index: [] };
  for (const j of joints) {
    const z = j.axis, x = j.out, y = new Vector3().crossVectors(z, x), centre = j.pivot.clone().addScaledVector(z, j.along);
    const R = j.radius, headTurn = LOOK.headLength / R;
    /** The point at angle a on a circle of radius r round the arc's centre, lifted h along the axis. */
    const at = (a, r, h = 0) => centre.clone().addScaledVector(x, Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r).addScaledVector(z, h);
    /** How far to its end on its side angle a is (0–1). */
    const reach = a => (a >= 0 ? (j.hi > 0 ? a / j.hi : 0) : (j.lo < 0 ? a / j.lo : 0));
    // each side of the arc: a tube from the middle, a head at its end (when the side is long enough for one)
    for (const end of [j.hi, j.lo]) {
      const head = Math.abs(end) * R > LOOK.headLength * 1.3, stop = head ? end - Math.sign(end) * headTurn : end;
      const steps = Math.max(2, Math.ceil(Math.abs(stop) / 0.06));
      tube(line, Array.from({ length: steps + 1 }, (_, i) => (stop * i) / steps), a => at(a, R), a => [a, Math.abs(a) * R, reach(a), 1], LOOK.tube, CYAN);
      if (head) cone(line, at(stop, R), at(end, R), LOOK.head, [end, Math.abs(end) * R, 1, 0], GOLD);
    }
    // the gold "now" mark across the arc, and the dashed axis through the pivot and the arc's middle
    tube(line, [-1, 1], s => at(0, R + s * LOOK.mark), () => [0, 0, 0, 0], LOOK.tube * 1.4, GOLD);
    const from = Math.min(-j.along, 0) - 0.9, to = Math.max(-j.along, 0) + 0.9;
    for (let h = from; h < to; h += LOOK.dash + LOOK.gap) tube(line, [h, Math.min(h + LOOK.dash, to)], s => at(0, 0, s), () => [0, 0, 0, 0], LOOK.axis, WHITE);
    // the fan: rings from the hole out to the arc
    const steps = Math.max(4, Math.ceil((j.hi - j.lo) / 0.06)), rings = 4, start = fan.pos.length / 3;
    for (let i = 0; i <= steps; i++) {
      const a = j.lo + ((j.hi - j.lo) * i) / steps;
      for (let r = 0; r <= rings; r++) {
        const k = r / rings, radius = LOOK.inner + (R - LOOK.inner) * k;
        fan.pos.push(...at(a, radius).toArray());
        fan.color.push(...CYAN);
        fan.motion.push(a, Math.abs(a) * R, reach(a), k);
      }
    }
    for (let i = 0; i < steps; i++) {
      for (let r = 0; r < rings; r++) {
        const a = start + i * (rings + 1) + r, b = a + rings + 1;
        fan.index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  return { line: geometry(line), fan: geometry(fan) };
}

/**
 * The mark on a ring a part would swing on (src/workshop/ghost.js): two short curved arrows of light leaving the ring
 * on either side, along the arc it swings in round the joint's axis (turns = { pivot, axis } in the robot's space),
 * hugging the surface just in front of the ring. ring = the ring's middle, normal and radius. One geometry in the
 * robot's space.
 * @param {{ pos: Vector3, normal: Vector3, radius: number }} ring
 * @param {{ pivot: Vector3, axis: Vector3 }} turns
 */
export function swingMark(ring, { pivot, axis }) {
  const out = { pos: [], color: [], motion: [], index: [] }, still = () => [0, 0, 0, 0], q = new Quaternion();
  const from = ring.pos.clone().addScaledVector(ring.normal, MARK.lift).sub(pivot);
  const R = from.clone().addScaledVector(axis, -from.dot(axis)).length();
  /** The ring's middle (lifted) turned by angle a round the joint's axis. */
  const at = a => from.clone().applyQuaternion(q.setFromAxisAngle(axis, a)).add(pivot);
  const start = (ring.radius + MARK.gap) / R, end = start + MARK.length / R, head = MARK.headLength / R;
  for (const side of [1, -1]) {
    const steps = Math.max(2, Math.ceil((end - head - start) / 0.05));
    tube(out, Array.from({ length: steps + 1 }, (_, i) => side * (start + ((end - head - start) * i) / steps)), at, still, MARK.tube, WHITE);
    cone(out, at(side * (end - head)), at(side * end), MARK.head, still(), WHITE);
  }
  return geometry(out);
}

/**
 * Add a tube of radius r and colour rgb to `out` along a path: angles (or any numbers) `steps`, each put on the path
 * by point(s); motion(s) is the `motion` the vertices there carry.
 */
function tube(out, steps, point, motion, r, rgb) {
  const sides = 8, start = out.pos.length / 3, along = new Vector3(), a = new Vector3(), b = new Vector3();
  const points = steps.map(point);
  points.forEach((p, i) => {
    along.subVectors(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]).normalize();
    // a direction across the path (carried on from the last point, so the tube doesn't twist) and the one across both
    if (i === 0) across(along, a); else a.addScaledVector(along, -a.dot(along)).normalize();
    b.crossVectors(along, a);
    for (let k = 0; k < sides; k++) {
      const t = (k / sides) * Math.PI * 2;
      out.pos.push(...p.clone().addScaledVector(a, Math.cos(t) * r).addScaledVector(b, Math.sin(t) * r).toArray());
      out.color.push(...rgb);
      out.motion.push(...motion(steps[i]));
    }
  });
  for (let i = 0; i < points.length - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const p = start + i * sides + k, q = start + i * sides + ((k + 1) % sides);
      out.index.push(p, p + sides, q, q, p + sides, q + sides);
    }
  }
}

/** Add a cone of base radius r and colour rgb to `out`, from the middle of its base `base` to its tip `tip`. */
function cone(out, base, tip, r, motion, rgb) {
  const sides = 12, start = out.pos.length / 3, along = new Vector3().subVectors(tip, base).normalize();
  const a = across(along, new Vector3()), b = new Vector3().crossVectors(along, a);
  for (const p of [tip, base]) { out.pos.push(...p.toArray()); out.color.push(...rgb); out.motion.push(...motion); }
  for (let k = 0; k < sides; k++) {
    const t = (k / sides) * Math.PI * 2;
    out.pos.push(...base.clone().addScaledVector(a, Math.cos(t) * r).addScaledVector(b, Math.sin(t) * r).toArray());
    out.color.push(...rgb);
    out.motion.push(...motion);
    const p = start + 2 + k, q = start + 2 + ((k + 1) % sides);
    out.index.push(start, p, q, start + 1, q, p);
  }
}

/** A geometry from lists of positions, colours, motion numbers and triangle corners. */
function geometry({ pos, color, motion, index }) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(color, 3));
  g.setAttribute('motion', new Float32BufferAttribute(motion, 4));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/**
 * Make the motion arrow. calm() is true when motion should be calm (then the arrow simply fades in and out, and nothing
 * wiggles). Returns { samples, show(built, n), preview(built, joints), clear(), update(dt), busy, showing }.
 * @param {{ calm: () => boolean }} options
 */
export function createMotion({ calm }) {
  const fade = uniform(0), reveal = uniform(0);
  const looks = { line: motionLine(fade, reveal), fan: motionFan(fade, reveal) };
  /** @type {{ built: Built, n: number | null, joints: Joint[], meshes: Mesh[], t: number, wiggle: boolean, homes: Map<any, Vector3> } | null} */
  let now = null;                                    // the arrow showing (n null: a preview, which stays until cleared)
  const turn = new Quaternion(), pivot = new Vector3(), axis = new Vector3();

  /** Meshes of the arrow's two looks for these shapes, riding on the robot's group (never what a finger hits). */
  function meshesOf(shapes, group) {
    return [new Mesh(shapes.fan, looks.fan), new Mesh(shapes.line, looks.line)].map(mesh => {
      mesh.castShadow = mesh.receiveShadow = false;
      mesh.raycast = () => {};
      mesh.renderOrder = 2;
      group.add(mesh);
      return mesh;
    });
  }

  /** Put the wiggling bodies back where they belong. */
  function rest() {
    for (const [node, home] of now?.homes ?? []) { node.position.copy(home); node.quaternion.identity(); }
  }

  /** Take the arrow away now (the moving pieces back in place). */
  function clear() {
    if (!now) return;
    rest();
    for (const mesh of now.meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); }
    now = null;
  }

  /** Start showing the arrows of `joints` on built robot `built`, for part n (null: a preview). */
  function start(built, n, joints, wiggle) {
    clear();
    const homes = new Map();
    if (wiggle) for (const j of joints) for (const b of below(built, j.key)) homes.set(b.node, b.node.position.clone());
    now = { built, n, joints, meshes: meshesOf(arrowShapes(joints), built.group), t: 0, wiggle, homes };
    fade.value = 0;
    reveal.value = calm() ? 2 : 0;
  }

  /**
   * Show how part n of built robot `built` moves: the arrows, and the wiggle (not with calm motion). Returns true when
   * the part moves (or rides on something that does), false when there is nothing to show.
   * @param {Built} built
   * @param {number} n
   */
  function show(built, n) {
    const joints = motionOf(built, n);
    if (joints.length) start(built, n, joints, !calm()); else clear();
    return joints.length > 0;
  }

  /**
   * Show the motion a part being placed would have (joints from motionThere): the arrows only – nothing wiggles – and
   * they stay until clear() or another arrow (none: nothing shows).
   * @param {Built} built
   * @param {Joint[]} joints
   */
  function preview(built, joints) {
    if (joints.length) start(built, null, joints.slice(0, MAX_JOINTS), false); else clear();
  }

  /** Turn the moving bodies to where the wiggle is at time t (parents first, so a finger on an arm turns with it). */
  function wiggle(t) {
    rest();
    for (const j of now.joints) {
      const angle = swingAt(j, t);
      if (!angle) continue;
      const node = now.built.bodies.find(b => b.key === j.key).node;
      pivot.copy(node.position);
      turn.setFromAxisAngle(axis.copy(j.axis).applyQuaternion(node.quaternion), angle);
      for (const b of below(now.built, j.key)) {
        b.node.position.sub(pivot).applyQuaternion(turn).add(pivot);
        b.node.quaternion.premultiply(turn);
      }
    }
  }

  // one mesh of each look, so they can be made ready on the GPU before the first arrow
  const samples = new Group();
  const sample = { key: '', kind: 'servo', pivot: new Vector3(), axis: new Vector3(0, 1, 0), lo: -1, hi: 1, out: new Vector3(1, 0, 0), radius: 0.1, along: 0 };
  meshesOf(arrowShapes([sample]), samples);

  return /** @satisfies {Sealed} */ ({
    samples, show, preview, clear,
    /** Every frame: fade in, draw out, wiggle, fade out – and go when its time is up (a preview stays). @param {number} dt */
    update(dt) {
      if (!now) return;
      now.t += dt;
      const { t } = now, stays = now.n === null;
      fade.value = Math.max(0, Math.min(1, t / FADE_IN, stays ? 1 : (LIFE - t) / FADE_OUT));
      if (reveal.value < 2) reveal.value = Math.min(1.01, t / DRAW);
      if (now.wiggle) wiggle(t);
      if (t >= LIFE && !stays) clear();
    },
    /** True while an arrow shows (the picture is then drawn at full speed). */
    get busy() { return !!now; },
    /** The number of the part whose arrow shows, or null. */
    get showing() { return now?.n ?? null; },
  });
}
