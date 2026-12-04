// @ts-check
/* ---------------------------------------------------------------
   Power cables, drawn: a chunky cable for each wire (a tube along
   the route from src/parts/wires.js) lying on the robot's skin, held
   down by small metal clips with two screws, with a brass sleeve on
   the battery's gold port, a glowing cyan ring on the part's port
   (power in) and a plug in it. Where a cable crosses a joint it runs
   hidden through the joint's middle (see wires.js). While power flows, gold pulses run along the cable from the
   battery to the part (drawn by the graphics card, so they cost
   nothing here).

   Everything the cables of one body need is written into one mesh
   (a "kit") hanging in that body's node: one draw for all of it, and
   physics carries it, so nothing is worked out while the robot
   drives. Each vertex carries its own look (colour, metal, glow) and
   whether its wire is live, so one material draws it all. Only
   plugging or unplugging rewrites a wire's last piece of cable and
   its plug (into the same buffers: nothing new is made); hiding a
   wire empties its stretch of the triangle list.
   A side of wheels is one plug with a Y-cable (src/parts/drive.js):
   the battery's cable goes into the side's plug wheel, and a short
   link runs from the back of that plug – out of a brass splitter, with
   the battery's cable – to each of the side's other wheels, ending in
   a plug of its own. The game fits the links (they are never pulled
   out): they glow while a plug that is in feeds their side, and stay
   dark while none does.
   A loose cable (createLooseCable) is one being laid by hand in the
   workshop: it is drawn again along new points while a finger moves.
   --------------------------------------------------------------- */
import { BufferGeometry, BufferAttribute, Mesh, Vector3, Matrix4, Quaternion, Color, Shape, ExtrudeGeometry, CylinderGeometry, MeshStandardNodeMaterial } from 'three/webgpu';
import { uv, fract, smoothstep, color, float, uniform, attribute, mix } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundCylinder, lathe, release } from './shapes.js';
import { METALS } from './paint.js';
import { motionTime } from './motion.js';
import { wireRoutes, unpluggedPoints, curvePoints, SPAN_SAMPLES, MAX_POINTS, RADIUS, GAP, SLEEVE, PLUG, SPLIT } from '../parts/wires.js';

const SIDES = 8;               // corners round the cable
const PULSE = { spacing: 1.6, speed: 2.4 };   // gold pulses: one every 1.6 units, moving 2.4 units a second (1.5 a second pass a spot)
const GOLD = 0xffc247, CYAN = 0x3fd8ff;
const UP = new Vector3(0, 1, 0), ACROSS = new Vector3(1, 0, 0);
const lit = uniform(0);        // 0 = the live cable's steady glow is faint; 1 = it glows (wiring: cables stand out on the hologram)
const RINGS = (MAX_POINTS - 1) * SPAN_SAMPLES + 1;   // the most rings a loose cable can have

/**
 * The looks of a kit's pieces: base colour, how metal and how rough, its glow (colour and strength), and whether
 * that glow needs power (`powered`: it goes dark when the wire is unplugged). `sheath` marks the cable itself: its
 * gold pulses run while it is live.
 */
const LOOKS = {
  sheath: { hex: 0x16202b, metal: 0.3, rough: 0.3, glow: [GOLD, 0.08], powered: 1, sheath: 1 },
  plug: { hex: METALS.steel[0], metal: 1, rough: METALS.steel[1] },
  band: { hex: METALS.gunmetal[0], metal: 1, rough: 0.4, glow: [GOLD, 4], powered: 1 },
  ring: { hex: 0x000000, metal: 0, rough: 0.4, glow: [CYAN, 3] },
  sleeve: { hex: METALS.brass[0], metal: 1, rough: METALS.brass[1] },
};
/** The look of the clips on a robot whose metal paint is `key` (steel, brass …). */
function clipLook(key) {
  const [hex, rough, shine = 1] = METALS[key] ?? METALS.steel;
  return { hex, metal: 1, rough, shine };
}

let material = null;
/**
 * The one material every kit is drawn with: each vertex says its colour, metal, roughness and glow. A cable's gold
 * pulses run along u (the distance from the battery in units); a dead wire (unplugged) loses the glow that needs power.
 */
function kitMaterial() {
  if (!material) {
    const finish = attribute('finish', 'vec4'), live = attribute('live', 'float');
    material = new MeshStandardNodeMaterial();
    material.colorNode = attribute('tint', 'vec3');
    material.metalnessNode = finish.x;
    material.roughnessNode = finish.y;
    const p = fract(uv().x.sub(motionTime.mul(PULSE.speed)).div(PULSE.spacing));
    const comet = smoothstep(0.7, 0.96, p).mul(float(1).sub(smoothstep(0.96, 1, p)));   // a soft tail, a sharp head
    material.emissiveNode = attribute('glow', 'vec3').mul(mix(float(1), live, finish.w))
      .add(color(GOLD).mul(comet.mul(5).add(lit.mul(0.5))).mul(finish.z).mul(live));
  }
  return material;
}

/** Make every live cable glow softly gold all along (on = true; wiring mode), or only where its pulses are. */
export function setCableLit(on) { lit.value = on ? 1 : 0; }

let clipShape = null;
/**
 * The shape of a clip (made once): a metal strap arching over the cable with a foot on each side, a screw in each
 * foot. Its own space: x across the cable, y out of the surface (the cable's middle at 0, the surface at −GAP), z
 * along the cable.
 */
function clipGeometry() {
  if (!clipShape) {
    const inner = RADIUS + 0.01, outer = inner + 0.06, foot = -GAP, thick = 0.05, reach = 0.34, width = 0.2;
    const s = new Shape();
    s.moveTo(reach, foot).lineTo(reach, foot + thick).lineTo(outer, foot + thick).lineTo(outer, 0);
    s.absarc(0, 0, outer, 0, Math.PI, false);
    s.lineTo(-outer, foot + thick).lineTo(-reach, foot + thick).lineTo(-reach, foot).lineTo(-inner, foot).lineTo(-inner, 0);
    s.absarc(0, 0, inner, Math.PI, 0, true);
    s.lineTo(inner, foot).lineTo(reach, foot);
    const strap = new ExtrudeGeometry(s, { depth: width, bevelEnabled: false, curveSegments: 6 });
    strap.translate(0, 0, -width / 2);
    const screws = [1, -1].map(side => new CylinderGeometry(0.055, 0.06, 0.04, 8).toNonIndexed().translate(side * (outer + reach) / 2, foot + thick + 0.02, 0));
    for (const g of [strap, ...screws]) g.deleteAttribute('uv');
    clipShape = mergeGeometries([strap, ...screws]);
    for (const g of [strap, ...screws]) g.dispose();
  }
  return clipShape;
}

// the shapes of a kit's other pieces, standing on +Y (shared, cached by shapes.js)
const SHAPES = {
  clip: clipGeometry,
  sleeve: () => roundCylinder(SLEEVE.r, SLEEVE.h, null, 0.08, 20).geometry,
  ring: () => lathe([[0.17, 0], [0.33, 0], [0.33, 0.07], [0.17, 0.07], [0.17, 0]], null, 20).geometry,
  plug: () => roundCylinder(PLUG.r, PLUG.h, null, 0.08, 20).geometry,
  band: () => roundCylinder(PLUG.r + 0.015, 0.1, null, 0.03, 20).geometry,
};

/** A matrix that stands a +Y shape along dir at pos (moved `shift` further along dir). */
const standing = (pos, dir, shift = 0) => new Matrix4().compose(pos.clone().addScaledVector(dir, shift), new Quaternion().setFromUnitVectors(UP, dir), new Vector3(1, 1, 1));

/** The pieces of a plug at a cable's last point `end`, sitting in a port that faces the way `dir` points. */
const plugPieces = (end, dir) => [{ shape: 'plug', look: LOOKS.plug, matrix: standing(end, dir, PLUG.in) }, { shape: 'band', look: LOOKS.band, matrix: standing(end, dir, PLUG.in + 0.06) }];

const tangent = new Vector3(), normal = new Vector3(), side = new Vector3(), ring = new Vector3(), corner = new Vector3();
const hue = new Color(), shine = new Color();

/**
 * A kit: pieces written into one mesh. pieces: [{ wire, look, tube? , shape?, matrix?, at? }] – a tube is { points,
 * rings, start } (the cable's middle line, room for this many rings, the cable length before it); a shape is a key of
 * SHAPES placed by `matrix`, `at` units of cable from the battery. wire: the wire's number, or -1 for a piece several
 * wires share. Pieces of one wire must come one after another. Returns { mesh, write(piece) (draw a piece again where
 * it now is), live(wire, on), hide(wire, hidden), grow(wire, u), bound() }.
 */
function makeKit(pieces) {
  let vertices = 0, indices = 0;
  for (const piece of pieces) {
    piece.vertex = vertices; piece.index = indices;
    if (piece.tube) { vertices += piece.tube.rings * (SIDES + 1); piece.count = (piece.tube.rings - 1) * SIDES * 6; } else {
      const g = SHAPES[piece.shape]();
      vertices += g.attributes.position.count; piece.count = g.index ? g.index.count : g.attributes.position.count;
    }
    indices += piece.count;
  }
  const g = new BufferGeometry();
  /** Add a vertex attribute of `size` numbers per vertex to the kit. Returns its numbers. */
  const attr = (name, size) => { const a = new BufferAttribute(new Float32Array(vertices * size), size); g.setAttribute(name, a); return a.array; };
  const pos = attr('position', 3), nor = attr('normal', 3), tint = attr('tint', 3), finish = attr('finish', 4), glow = attr('glow', 3), live = attr('live', 1);
  attr('uv', 2);
  const full = new (vertices > 65535 ? Uint32Array : Uint16Array)(indices);   // every triangle (the drawn list may have some emptied)
  live.fill(1);

  /** Give vertices [from, to) a piece's look. */
  function paint(from, to, look) {
    hue.setHex(look.hex).multiplyScalar(look.shine ?? 1);
    shine.setHex(look.glow?.[0] ?? 0).multiplyScalar(look.glow?.[1] ?? 0);
    for (let v = from; v < to; v++) {
      tint.set([hue.r, hue.g, hue.b], v * 3);
      finish.set([look.metal, look.rough, look.sheath ?? 0, look.powered ?? 0], v * 4);
      glow.set([shine.r, shine.g, shine.b], v * 3);
    }
  }

  /** Write a piece's corners into the buffers – and, the first time, its triangles and look. */
  function write(piece, first = false) {
    if (piece.tube) {
      writeTube(g, piece.tube, piece.vertex);
      if (first) {
        for (let i = 0, o = piece.index; i < piece.tube.rings - 1; i++) {
          for (let j = 0; j < SIDES; j++, o += 6) {
            const a = piece.vertex + i * (SIDES + 1) + j, b = a + SIDES + 1;
            full.set([a, b, a + 1, b, b + 1, a + 1], o);
          }
        }
        paint(piece.vertex, piece.vertex + piece.tube.rings * (SIDES + 1), piece.look);
      }
    } else {
      const shape = SHAPES[piece.shape](), n = shape.attributes.position.count;
      for (let v = 0; v < n; v++) {
        corner.fromBufferAttribute(shape.attributes.position, v).applyMatrix4(piece.matrix);
        pos.set([corner.x, corner.y, corner.z], (piece.vertex + v) * 3);
        corner.fromBufferAttribute(shape.attributes.normal, v).transformDirection(piece.matrix);
        nor.set([corner.x, corner.y, corner.z], (piece.vertex + v) * 3);
      }
      if (first) {
        const count = shape.index ? shape.index.count : n;
        for (let k = 0; k < count; k++) full[piece.index + k] = piece.vertex + (shape.index ? shape.index.getX(k) : k);
        paint(piece.vertex, piece.vertex + n, piece.look);
      }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.uv.needsUpdate = true;
  }

  for (const piece of pieces) write(piece, true);
  g.setIndex(new BufferAttribute(full.slice(0), 1));
  g.computeBoundingSphere();
  // each wire's stretch of vertices and triangles (its pieces come one after another)
  const stretches = new Map();
  pieces.forEach((piece, k) => {
    const next = pieces[k + 1] ?? { vertex: vertices, index: indices };
    const s = stretches.get(piece.wire) ?? stretches.set(piece.wire, { vertex: piece.vertex, index: piece.index }).get(piece.wire);
    s.vertexEnd = next.vertex; s.indexEnd = next.index;
  });
  const mesh = new Mesh(g, kitMaterial());
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.own = true;                           // its own geometry: freed with the robot (disposeRobot)
  /** The wire a triangle of this kit belongs to (a raycast hit's faceIndex), or null for a piece wires share. */
  mesh.userData.wireAt = face => {
    for (const [wire, s] of stretches) if (wire >= 0 && face * 3 >= s.index && face * 3 < s.indexEnd) return wire;
    return null;
  };
  return {
    mesh, write,
    /** Light wire `wire`'s pieces as live (on = true: power flows) or dead. */
    live(wire, on) {
      const s = stretches.get(wire);
      if (!s) return;
      live.fill(on ? 1 : 0, s.vertex, s.vertexEnd);
      g.attributes.live.needsUpdate = true;
    },
    /** Hide wire `wire`'s pieces (hidden = true: its triangles are emptied) or show them again. */
    hide(wire, hidden) {
      const s = stretches.get(wire);
      if (!s) return;
      if (hidden) g.index.array.fill(0, s.index, s.indexEnd); else g.index.array.set(full.subarray(s.index, s.indexEnd), s.index);
      g.index.needsUpdate = true;
    },
    /**
     * Show wire `wire`'s pieces only as far as `u` units of cable from its battery (the cable growing towards its part:
     * a tube ring by ring, a clip or plug once the cable has reached it).
     */
    grow(wire, u) {
      const index = g.index.array;
      for (const piece of pieces) {
        if (piece.wire !== wire) continue;
        let shown = piece.count;
        if (piece.tube) {
          const { points } = piece.tube;
          for (let k = 1, length = piece.tube.start; k < points.length; k++) {
            length += points[k].distanceTo(points[k - 1]);
            if (length > u) { shown = (k - 1) * SIDES * 6; break; }
          }
        } else if ((piece.at ?? 0) > u) shown = 0;
        index.set(full.subarray(piece.index, piece.index + shown), piece.index);
        index.fill(0, piece.index + shown, piece.index + piece.count);
      }
      g.index.needsUpdate = true;
    },
    /** Work out the kit's bounds again (after pieces moved). */
    bound() { g.computeBoundingSphere(); },
  };
}

/**
 * Write a tube of RADIUS round the line through `tube.points` into geometry g from vertex `first`, its u starting at
 * tube.start (the length of cable before this piece). The ring frames are carried along the line without twisting.
 * Rings the line doesn't need (tube.rings is room for more) shrink to its last point, where they draw nothing.
 */
function writeTube(g, tube, first) {
  const pos = g.attributes.position.array, nor = g.attributes.normal.array, tex = g.attributes.uv.array;
  const { points } = tube, count = points.length;
  let length = tube.start;
  for (let i = 0; i < tube.rings; i++) {
    const k = Math.min(i, count - 1), p = points[k], r = i < count ? RADIUS : 0;
    if (i < count) {
      tangent.subVectors(points[Math.min(k + 1, count - 1)], points[Math.max(k - 1, 0)]).normalize();
      if (i === 0) normal.crossVectors(tangent, Math.abs(tangent.y) < 0.9 ? UP : ACROSS);   // any side to start from
      normal.addScaledVector(tangent, -normal.dot(tangent)).normalize();      // keep the frame at right angles, untwisted
      side.crossVectors(tangent, normal);
      if (i > 0) length += p.distanceTo(points[k - 1]);
    }
    for (let j = 0; j <= SIDES; j++) {
      const a = (j / SIDES) * Math.PI * 2, o = first + i * (SIDES + 1) + j;
      ring.copy(normal).multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
      nor[o * 3] = ring.x; nor[o * 3 + 1] = ring.y; nor[o * 3 + 2] = ring.z;
      pos[o * 3] = p.x + ring.x * r; pos[o * 3 + 1] = p.y + ring.y * r; pos[o * 3 + 2] = p.z + ring.z * r;
      tex[o * 2] = length; tex[o * 2 + 1] = j / SIDES;
    }
  }
}

/** The length of a line through these points. */
const lengthOf = points => points.reduce((sum, p, i) => sum + (i ? p.distanceTo(points[i - 1]) : 0), 0);

/**
 * Draw every cable of a built robot (from buildRobot): one per plug, then the Y-cable links (src/parts/wires.js
 * wireRoutes), in one kit per body that has cable in it, in that body's node. Cable i is the i-th of `cables` ({ from,
 * to, link, wires, members }: the plugs first, so plug i is cable i). A finger on a cable, clip or plug can be told
 * apart by cable (the kit mesh's userData.wireAt). Returns { cables, plugs, plugged(i), plug(i, on), live(i, on),
 * plugPoint(i, out), grow(i, k), show(on, i) }: plug() pulls plug i out of its port or pushes it back in (nothing else
 * changes – the game decides what power does); plugPoint() writes where cable i's plug is in the world now; grow() shows
 * cable i only part of its way (laying itself); show() hides or shows cable i, or all of them.
 * @param {Built} built
 */
export function createWires(built) {
  const bodies = new Map(built.bodies.map(b => [b.key, b]));
  const shift = new Map(built.bodies.map(b => [b.key, new Vector3().setFromMatrixPosition(b.frame)]));
  /** A robot-space point in the frame of body `key` (body frames are plain shifts). */
  const local = (key, p) => p.clone().sub(shift.get(key));
  const routes = wireRoutes(built), pieces = new Map(), shared = new Set();
  /** Add a piece to the kit of body `key`. Returns it. */
  const add = (key, piece) => { (pieces.get(key) ?? pieces.set(key, []).get(key)).push(piece); return piece; };
  /** Add a piece several wires may share (a sleeve), once per spot. */
  const once = (key, shape, look, pos, dir) => {
    const spot = `${key}:${pos.toArray().map(v => v.toFixed(3))}`;
    if (!shared.has(spot)) { shared.add(spot); add(key, { wire: -1, shape, look, matrix: standing(local(key, pos), dir) }); }
  };
  for (const { source, link } of routes) if (!link) once(source.key, 'sleeve', LOOKS.sleeve, source.pos, source.dir);
  const clips = clipLook(built.parts[0]?.paint?.metal), fitted = new Set();
  const wires = routes.map((route, i) => {
    let u = 0, last = null;
    // a link starts in a plug of its own in its plug wheel's port, under the brass splitter (once per wheel; the
    // battery's plug, when it is in, is the same one)
    if (route.link && !fitted.has(route.from)) {
      const { key, pos, dir } = route.source, port = local(key, pos);
      fitted.add(route.from);
      for (const piece of plugPieces(port, dir)) add(key, { wire: i, ...piece });
      add(key, { wire: i, shape: 'sleeve', look: LOOKS.sleeve, matrix: standing(port, dir, SPLIT) });
    }
    for (const seg of route.segments) {
      const points = seg.points.map(p => local(seg.key, p));
      const pulled = seg === route.segments.at(-1) && !route.link ? unpluggedPoints(route).map(p => local(seg.key, p)) : [];
      last = add(seg.key, { wire: i, look: LOOKS.sheath, tube: { points, rings: Math.max(points.length, pulled.length), start: u }, plugged: points, pulled });
      u += lengthOf(points);
      for (const c of seg.clips) {
        const across = c.up.clone().cross(c.along);
        add(seg.key, { wire: i, shape: 'clip', look: clips, matrix: new Matrix4().makeBasis(across, c.up, c.along).setPosition(local(seg.key, c.pos)), at: u });
      }
    }
    const { plug } = route, port = local(plug.key, plug.pos);
    add(plug.key, { wire: i, shape: 'ring', look: LOOKS.ring, matrix: standing(port, plug.dir), at: u });
    const ends = plugPieces(port, plug.dir).map(piece => add(plug.key, { wire: i, ...piece, at: u }));
    const { from, to, link, members, wires: saved } = route;
    return { plugged: true, on: true, last, ends, key: plug.key, dir: plug.dir, length: u, from, to, link, members, saved };
  });
  const plugs = wires.filter(w => !w.link);
  const kits = new Map([...pieces].map(([key, list]) => {
    const kit = makeKit(list);
    bodies.get(key).node.add(kit.mesh);
    return [key, kit];
  }));

  /** Light cable i (on = true: power flows) or let it go dark, on every body it runs over. */
  function setLive(i, on) { for (const k of kits.values()) k.live(i, on); }

  /** Light each Y-cable link while a plug that is in, from a source giving power, feeds its side (dark while none does). */
  function relink() {
    wires.forEach((w, i) => { if (w.link) setLive(i, plugs.some(p => p.to === w.from && p.plugged && p.on)); });
  }
  relink();

  /** Draw plug i in its port (into = true) or pulled out of it, its cable lit or dark. */
  function setPlug(i, into) {
    const w = wires[i], kit = kits.get(w.key);       // a cable's last piece lies in its plug's body
    w.last.tube.points = into ? w.last.plugged : w.last.pulled;
    kit.write(w.last);
    plugPieces(w.last.tube.points.at(-1), w.dir).forEach((piece, k) => { w.ends[k].matrix = piece.matrix; kit.write(w.ends[k]); });
    kit.bound();
    setLive(i, into && w.on);
    relink();
  }

  return {
    /** The cables drawn, as { from, to, link, wires, members } (see above): the plugs first, then the Y-cable links. */
    cables: wires.map(({ from, to, link, saved, members }) => ({ from, to, link, wires: saved, members })),
    /** How many plugs there are (cables 0 … plugs − 1). */
    plugs: plugs.length,
    /** True when plug i is in. */
    plugged: i => wires[i].plugged,
    /** Push plug i in (on = true) or pull it out. */
    plug(i, on) {
      if (wires[i].plugged === on) return;
      wires[i].plugged = on;
      setPlug(i, on);
    },
    /** Plug i's source gives power (on = true: its cable glows and its pulses run, and so do its side's links) or rests (dark). */
    live(i, on) {
      wires[i].on = on;
      if (wires[i].plugged) setLive(i, on);
      relink();
    },
    /** Where cable i's plug is in the world now (written into out, a Vector3, and returned). */
    plugPoint(i, out) {
      const w = wires[i], node = bodies.get(w.key).node;
      node.updateWorldMatrix(true, false);
      return out.copy(w.last.tube.points.at(-1)).addScaledVector(w.dir, PLUG.in).applyMatrix4(node.matrixWorld);
    },
    /** Everything drawn for the wires (to make ready on the GPU ahead: main.js). */
    objects: [...kits.values()].map(kit => kit.mesh),
    /** Show cable i grown k of its way (0–1) from its battery (or plug wheel) to its part: a cable laying itself (1: all of it). */
    grow(i, k) { for (const kit of kits.values()) kit.grow(i, k < 1 ? k * wires[i].length : Infinity); },
    /** Show cable i (on = true) or hide it; without i, every cable and what they share. */
    show(on, i) {
      for (const kit of kits.values()) {
        if (i !== undefined) kit.hide(i, !on);
        else { kit.mesh.visible = on; wires.forEach((_, w) => kit.hide(w, !on)); }
      }
    },
  };
}

/**
 * A loose cable, being laid by hand: drawn along control points that change while a finger moves (in the space of
 * whatever its group is added to), dark until set() says it would carry power, with a plug on its free (last) end.
 * Returns { group (its mesh), set(points, live), dispose() }.
 */
export function createLooseCable() {
  const samples = Array.from({ length: RINGS }, () => new Vector3()), back = new Vector3();
  const cable = { wire: 0, look: LOOKS.sheath, tube: { points: [new Vector3(), UP], rings: RINGS, start: 0 } };
  const ends = plugPieces(new Vector3(), UP).map(piece => ({ wire: 0, ...piece }));
  const kit = makeKit([cable, ...ends]);
  kit.mesh.raycast = () => {};                        // never what a finger points at
  return {
    group: kit.mesh,
    /** Draw the cable along these control points (Vector3s, at most MAX_POINTS); live = it would carry power. */
    set(points, live) {
      cable.tube.points = samples.slice(0, curvePoints(points, samples));
      kit.write(cable);
      back.subVectors(points.at(-2), points.at(-1)).normalize();
      plugPieces(points.at(-1), back).forEach((piece, k) => { ends[k].matrix = piece.matrix; kit.write(ends[k]); });
      kit.bound();
      kit.live(0, live);
    },
    /** Take the cable away and free what belongs to it alone. */
    dispose() { kit.mesh.removeFromParent(); release(kit.mesh); kit.mesh.geometry.dispose(); },
  };
}
