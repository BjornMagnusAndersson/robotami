// @ts-check
/* ---------------------------------------------------------------
   Power cables, drawn: a chunky bendy cable for each wire (a tube
   along the Catmull-Rom curve from src/parts/wires.js) with a brass
   sleeve on the battery's gold port, a cable bushing where it crosses
   a joint, a glowing cyan socket ring on the part's port (power in)
   and a plug in it. While power flows, gold pulses run along the
   cable from the battery to the part (drawn by the graphics card, so
   they cost nothing here).

   Each cable segment hangs in the node of the body it moves with, so
   physics carries it and nothing is worked out while the robot
   drives. Only plugging or unplugging rewrites the last segment (into
   the same buffers: nothing new is made).
   A loose cable (createLooseCable) is one being laid by hand in the
   workshop: it is drawn again along new points while a finger moves.
   --------------------------------------------------------------- */
import { BufferGeometry, BufferAttribute, Group, Mesh, Vector3, MeshStandardNodeMaterial } from 'three/webgpu';
import { uv, time, fract, smoothstep, color, float, uniform } from 'three/tsl';
import { roundCylinder, lathe, release } from './shapes.js';
import { metal, glow } from './paint.js';
import { wireRoutes, unpluggedPoints, curvePoints, SPAN_SAMPLES, MAX_POINTS } from '../parts/wires.js';

const RADIUS = 0.12;           // cable thickness (units: 1 = 10 cm)
const SIDES = 8;               // corners round the cable
const PULSE = { spacing: 1.6, speed: 2.4 };   // gold pulses: one every 1.6 units, moving 2.4 units a second (1.5 a second pass a spot)
const UP = new Vector3(0, 1, 0), ACROSS = new Vector3(1, 0, 0);
const flowing = uniform(1);    // 1 = the pulses move; 0 = they stand still (reduced motion)
const lit = uniform(0);        // 0 = the live cable's steady glow is faint; 1 = it glows (wiring: cables stand out on the hologram)
const RINGS = (MAX_POINTS - 1) * SPAN_SAMPLES + 1;   // the most rings one cable segment can have

/**
 * The cable's look: a dark glossy sheath. Live: a faint gold glow with brighter pulses running from the battery to
 * the part (u along the cable = distance from the battery in units). Dead (unplugged): no glow.
 */
const materials = {};
/** The shared cable material: live (power flows) or dead. Made once each. */
function cableMaterial(live) {
  const key = live ? 'live' : 'dead';
  if (!materials[key]) {
    const m = new MeshStandardNodeMaterial({ color: 0x16202b, roughness: 0.3, metalness: 0.3 });
    if (live) {
      const p = fract(uv().x.sub(time.mul(PULSE.speed).mul(flowing)).div(PULSE.spacing));
      const comet = smoothstep(0.7, 0.96, p).mul(float(1).sub(smoothstep(0.96, 1, p)));   // a soft tail, a sharp head
      m.emissiveNode = color(0xffc247).mul(comet.mul(5).add(lit.mul(0.5)).add(0.08));
    }
    materials[key] = m;
  }
  return materials[key];
}

/** Calm mode (reduced motion): the gold pulses stand still as a steady glow pattern. */
export function setCableCalm(calm) { flowing.value = calm ? 0 : 1; }

/** Make every live cable glow softly gold all along (on = true; wiring mode), or only where its pulses are. */
export function setCableLit(on) { lit.value = on ? 1 : 0; }

/** A tube geometry with room for `rings` rings of SIDES + 1 corners (filled in by writeTube). */
function tubeGeometry(rings) {
  const g = new BufferGeometry(), count = rings * (SIDES + 1);
  g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2));
  const index = [];
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < SIDES; j++) {
      const a = i * (SIDES + 1) + j, b = a + SIDES + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  g.setIndex(index);
  return g;
}

const tangent = new Vector3(), normal = new Vector3(), side = new Vector3(), ring = new Vector3();

/**
 * Write a tube of RADIUS round the line through the first `count` of `points` (Vector3s) into geometry g, its u
 * starting at `start` (the length of cable before this piece). The ring frames are carried along the line without
 * twisting. Returns the length of this piece.
 */
function writeTube(g, points, count, start) {
  const pos = g.attributes.position.array, nor = g.attributes.normal.array, tex = g.attributes.uv.array;
  let length = start;
  for (let i = 0; i < count; i++) {
    const p = points[i];
    tangent.subVectors(points[Math.min(i + 1, count - 1)], points[Math.max(i - 1, 0)]).normalize();
    if (i === 0) normal.crossVectors(tangent, Math.abs(tangent.y) < 0.9 ? UP : ACROSS);   // any side to start from
    normal.addScaledVector(tangent, -normal.dot(tangent)).normalize();      // keep the frame at right angles, untwisted
    side.crossVectors(tangent, normal);
    if (i > 0) length += p.distanceTo(points[i - 1]);
    for (let j = 0; j <= SIDES; j++) {
      const a = (j / SIDES) * Math.PI * 2, o = i * (SIDES + 1) + j;
      ring.copy(normal).multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
      nor[o * 3] = ring.x; nor[o * 3 + 1] = ring.y; nor[o * 3 + 2] = ring.z;
      pos[o * 3] = p.x + ring.x * RADIUS; pos[o * 3 + 1] = p.y + ring.y * RADIUS; pos[o * 3 + 2] = p.z + ring.z * RADIUS;
      tex[o * 2] = length; tex[o * 2 + 1] = j / SIDES;
    }
  }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.uv.needsUpdate = true;
  g.setDrawRange(0, (count - 1) * SIDES * 6);         // a tube with room for more rings draws only these
  g.computeBoundingSphere();
  return length - start;
}

/** A mesh standing on +Y turned to point along dir, at pos. */
function pointing(mesh, pos, dir) {
  mesh.position.copy(pos);
  mesh.quaternion.setFromUnitVectors(UP, dir);
  return mesh;
}

/** A plug for the end of a cable: a steel body with a gold band (lit while power flows). Returns { plug, band }. */
function plugShape() {
  const plug = roundCylinder(0.2, 0.44, metal('steel'), 0.08, 20);
  const band = roundCylinder(0.215, 0.1, glow(0xffc247, 4), 0.03, 20);
  band.position.y = 0.06;
  plug.add(band);
  return { plug, band };
}

/**
 * Draw every wire of a built robot (from buildRobot) into its body nodes. Each cable piece and plug knows the number
 * of its wire (userData.wire), so a finger on it can be told apart. Returns { plugged(i), plug(i, on),
 * plugPoint(i, out), show(on, i) }: plug() pulls wire i's plug out of its port or pushes it back in (nothing else
 * changes – the game decides what power does); plugPoint() writes where wire i's plug is in the world now; show()
 * hides or shows wire i, or all of them.
 */
export function createWires(built) {
  const bodies = new Map(built.bodies.map(b => [b.key, b]));
  /** A robot-space point in the frame of body `key` (body frames are plain shifts). */
  const local = (key, p) => p.clone().sub(new Vector3().setFromMatrixPosition(bodies.get(key).frame));
  const samples = Array.from({ length: RINGS }, () => new Vector3());
  const wires = wireRoutes(built).map((route, i) => {
    const meshes = [], drawn = [];                    // its cable pieces; everything drawn for it (to hide and show)
    /** Hang a drawn object of this wire in the node of body `key`. Returns it. */
    const hang = (key, object) => { bodies.get(key).node.add(object); drawn.push(object); return object; };
    let length = 0;
    const segments = route.segments.map(seg => {
      const points = seg.points.map(p => local(seg.key, p));
      const rings = curvePoints(points, samples);
      const mesh = new Mesh(tubeGeometry(rings), cableMaterial(true));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.own = true;                       // this cable's own geometry: freed with the robot (disposeRobot)
      mesh.userData.wire = i;
      const start = length;
      length += writeTube(mesh.geometry, samples, rings, start);
      hang(seg.key, mesh);
      meshes.push(mesh);
      return { key: seg.key, mesh, start };
    });

    const { source, plug } = route;
    hang(source.key, pointing(roundCylinder(0.22, 0.34, metal('brass'), 0.08, 20), local(source.key, source.pos), source.dir));
    for (const j of route.joints) hang(j.key, pointing(roundCylinder(0.27, 0.34, metal('gunmetal'), 0.1, 20), local(j.key, j.pos), j.axis));
    hang(plug.key, pointing(lathe([[0.17, 0], [0.33, 0], [0.33, 0.07], [0.17, 0.07], [0.17, 0]], glow(0x3fd8ff, 3), 20), local(plug.key, plug.pos), plug.dir));
    const { plug: plugMesh, band } = plugShape();
    plugMesh.userData.wire = i;
    hang(plug.key, plugMesh);
    const last = segments[segments.length - 1];

    /** Put the plug in its port (in = true) or pulled out above it, and light or darken the cable. */
    function setPlug(into) {
      const points = (into ? route.segments.at(-1).points : unpluggedPoints(route)).map(p => local(last.key, p));
      writeTube(last.mesh.geometry, samples, curvePoints(points, samples), last.start);
      pointing(plugMesh, points.at(-1), plug.dir).position.addScaledVector(plug.dir, 0.18);   // its middle just out of the port
      for (const m of meshes) m.material = cableMaterial(into);
      band.material = into ? glow(0xffc247, 4) : metal('gunmetal');
    }
    setPlug(true);
    return { plugged: true, setPlug, plugMesh, drawn };
  });

  return {
    /** True when wire i is plugged in. */
    plugged: i => wires[i].plugged,
    /** Plug wire i in (on = true) or pull it out. */
    plug(i, on) {
      if (wires[i].plugged === on) return;
      wires[i].plugged = on;
      wires[i].setPlug(on);
    },
    /** Where wire i's plug is in the world now (written into out, a Vector3, and returned). */
    plugPoint: (i, out) => wires[i].plugMesh.getWorldPosition(out),
    /** Everything drawn for the wires (to make ready on the GPU ahead: main.js). */
    objects: wires.flatMap(w => w.drawn),
    /** Show wire i (on = true) or hide it; without i, every wire. */
    show(on, i) { for (const w of i === undefined ? wires : [wires[i]]) for (const o of w.drawn) o.visible = on; },
  };
}

const back = new Vector3();

/**
 * A loose cable, being laid by hand: drawn along control points that change while a finger moves (in the space of
 * whatever its group is added to), dark until set() says it would carry power, with a plug on its free (last) end.
 * Returns { group, set(points, live), dispose() }.
 */
export function createLooseCable() {
  const samples = Array.from({ length: RINGS }, () => new Vector3());
  const mesh = new Mesh(tubeGeometry(RINGS), cableMaterial(false));
  const { plug, band } = plugShape();
  const group = new Group();
  group.add(mesh, plug);
  for (const o of [mesh, plug, band]) o.raycast = () => {};       // never what a finger points at
  return {
    group,
    /** Draw the cable along these control points (Vector3s, at most MAX_POINTS); live = it would carry power. */
    set(points, live) {
      writeTube(mesh.geometry, samples, curvePoints(points, samples), 0);
      pointing(plug, points.at(-1), back.subVectors(points.at(-2), points.at(-1)).normalize()).position.addScaledVector(back, 0.18);
      mesh.material = cableMaterial(live);
      band.material = live ? glow(0xffc247, 4) : metal('gunmetal');
    },
    /** Take the cable away and free what belongs to it alone (the plug's shapes are shared). */
    dispose() { group.removeFromParent(); release(group); mesh.geometry.dispose(); },
  };
}
